"""
SasyaVahini ML — Multi-Horizon Quantile & Market Intelligence Engine v0.7.0

Serving Upgrades:
  - Decodes v0.7.0 log-relative arrival quantiles: Q_q = anchor * exp(y_q) - 100
  - Decodes v0.7.0 log-return spot price: P = (spot + 1) * exp(y_ret) - 1
  - Backward compatible with v0.6.0 (`log1p`) and v0.5.0 linear artifacts
  - Uses true 14-day rolling buffers from market_state_store + live Open-Meteo 7d weather
  - Per-(tier, horizon_h) Conformalized Quantile Regression (CQR) bounds with monotonicity
"""

from __future__ import annotations

from datetime import datetime, timedelta
import json
from typing import Any, Dict, List, Optional, Tuple
import joblib
import numpy as np
import pandas as pd

from app.config import (
    CQR_OFFSETS_PATH,
    DEMAND_P10_MODEL_PATH,
    DEMAND_P50_MODEL_PATH,
    DEMAND_P90_MODEL_PATH,
    FEATURE_COLUMNS_PATH,
    MODEL_METADATA_JSON_PATH,
    MODEL_METADATA_PATH,
    MODEL_VERSION,
    PRICE_MODEL_PATH,
    PRICE_P10_MODEL_PATH,
    PRICE_P50_MODEL_PATH,
    PRICE_P90_MODEL_PATH,
)
from app.training.features import (
    COMMODITY_PROFILES,
    build_advanced_feature_row,
    compute_mandi_arbitrage,
    detect_season,
    get_commodity_profile,
    normalize_district_name,
)
from app.training.agronomic_matrix import (
    calculate_festival_multiplier,
    calculate_perishability_depreciation,
)
from app.data.market_state_store import get_live_spot_data
from app.data.weather_service import get_7day_weather_forecast
from app.models.market_guardrails import apply_market_physics_guardrails

# ─── Module Level State ──────────────────────────────────────────────────────
_model_p10 = None
_model_p50 = None
_model_p90 = None
_price_model = None
_price_p10 = None
_price_p50 = None
_price_p90 = None
_feature_columns: List[str] = []
_cqr_offsets: Dict[Any, Any] = {}
_metadata: dict = {}
_demand_transform: str = "log_relative_arrival"
_price_transform: str = "log_return_spot"
_models_loaded = False


def load_models() -> bool:
    """Load all quantile, price, feature schema, and CQR calibration artifacts."""
    global _model_p10, _model_p50, _model_p90, _price_model, _price_p10, _price_p50, _price_p90, _feature_columns
    global _cqr_offsets, _metadata, _demand_transform, _price_transform, _models_loaded

    try:
        if not (DEMAND_P50_MODEL_PATH.exists() and PRICE_MODEL_PATH.exists()):
            print("[ML] Quantile model artifacts not found — falling back to heuristics")
            _models_loaded = False
            return False

        _model_p10 = joblib.load(DEMAND_P10_MODEL_PATH)
        _model_p50 = joblib.load(DEMAND_P50_MODEL_PATH)
        _model_p90 = joblib.load(DEMAND_P90_MODEL_PATH)
        _price_model = joblib.load(PRICE_MODEL_PATH)
        _price_p10 = joblib.load(PRICE_P10_MODEL_PATH) if PRICE_P10_MODEL_PATH.exists() else _price_model
        _price_p50 = joblib.load(PRICE_P50_MODEL_PATH) if PRICE_P50_MODEL_PATH.exists() else _price_model
        _price_p90 = joblib.load(PRICE_P90_MODEL_PATH) if PRICE_P90_MODEL_PATH.exists() else _price_model
        _feature_columns = joblib.load(FEATURE_COLUMNS_PATH)

        if CQR_OFFSETS_PATH.exists():
            _cqr_offsets = joblib.load(CQR_OFFSETS_PATH)
        else:
            _cqr_offsets = {}

        if MODEL_METADATA_JSON_PATH.exists():
            try:
                with open(MODEL_METADATA_JSON_PATH, "r", encoding="utf-8") as f:
                    _metadata = json.load(f)
            except Exception:
                _metadata = {}
        elif MODEL_METADATA_PATH.exists():
            _metadata = joblib.load(MODEL_METADATA_PATH)

        d_tf = str(_metadata.get("target_transform", "log_relative_arrival"))
        p_tf = str(_metadata.get("price_target_transform", "log_return_spot"))
        _demand_transform = "log_relative_arrival" if "log_relative" in d_tf else ("log1p" if "log1p" in d_tf else "linear")
        _price_transform = "log_return_spot" if "log_return" in p_tf else ("log1p" if "log1p" in p_tf else "linear")

        _models_loaded = True
        active_ver = _metadata.get("version") or _metadata.get("model_version", MODEL_VERSION)
        print(
            f"[ML] Models Loaded — Version: {active_ver} | "
            f"Transforms(D/P): {_demand_transform}/{_price_transform} | CQR keys: {len(_cqr_offsets)}"
        )
        return True

    except Exception as e:
        print(f"[ML] Warning: Could not load quantile models ({e}) — using heuristic fallback")
        _models_loaded = False
        return False


def are_models_loaded() -> bool:
    return _models_loaded


def get_model_version() -> str:
    return _metadata.get("version") or _metadata.get("model_version", MODEL_VERSION)


def get_model_metadata() -> dict:
    return dict(_metadata)


def _lookup_cqr_shift(tier: str, horizon_h: int) -> Tuple[float, float]:
    """Resolve symmetric or asymmetric CQR shift across (tier, horizon_h) -> tier -> global."""
    raw = (
        _cqr_offsets.get((str(tier), int(horizon_h)))
        or _cqr_offsets.get(str(tier))
        or _cqr_offsets.get("__global__")
        or 0.0
    )
    if isinstance(raw, (tuple, list)) and len(raw) == 2:
        return float(raw[0]), float(raw[1])
    val = float(raw)
    return val, val


def _postprocess_quantiles(
    raw_p10: float,
    raw_p50: float,
    raw_p90: float,
    crop: str,
    fest_mult: float,
    horizon_h: int = 1,
    arrival_anchor_kg: float = 15000.0,
) -> tuple:
    """
    Convert raw model outputs to physical demand (kg) with Per-Horizon CQR bounds
    and strict non-crossing monotonicity (p10 <= p50 <= p90).
    """
    profile = get_commodity_profile(crop)
    tier = profile.get("perishability_tier", "MEDIUM")
    q_lo, q_hi = _lookup_cqr_shift(tier, horizon_h)

    if _demand_transform == "log_relative_arrival":
        anchor = max(100.0, float(arrival_anchor_kg))
        lo_rel = min(raw_p10, raw_p90) - q_lo
        hi_rel = max(raw_p10, raw_p90) + q_hi
        lo_rel = min(lo_rel, raw_p50)
        hi_rel = max(hi_rel, raw_p50)

        p10 = anchor * float(np.exp(np.clip(lo_rel, -3.5, 3.5))) - 100.0
        p50 = anchor * float(np.exp(np.clip(raw_p50, -3.5, 3.5))) - 100.0
        p90 = anchor * float(np.exp(np.clip(hi_rel, -3.5, 3.5))) - 100.0
    elif _demand_transform == "log1p":
        lo_log = min(raw_p10, raw_p90) - q_lo
        hi_log = max(raw_p10, raw_p90) + q_hi
        lo_log = min(lo_log, raw_p50)
        hi_log = max(hi_log, raw_p50)
        p10 = float(np.expm1(np.clip(lo_log, 0.0, 14.0)))
        p50 = float(np.expm1(np.clip(raw_p50, 0.0, 14.0)))
        p90 = float(np.expm1(np.clip(hi_log, 0.0, 14.0)))
    else:
        mult = fest_mult if fest_mult > 1.0 else 1.0
        p10, p50, p90 = raw_p10 * mult, raw_p50 * mult, raw_p90 * mult

    p10 = max(100.0, round(p10))
    p50 = max(p10, round(p50))
    p90 = max(p50, round(p90))
    return p10, p50, p90


def _decode_price_predictions(raw_outs: np.ndarray, spot_price: float) -> np.ndarray:
    """Invert price prediction according to trained model target transform."""
    if _price_transform == "log_return_spot":
        return np.clip((spot_price + 1.0) * np.exp(np.clip(raw_outs, -1.5, 1.5)) - 1.0, 1.0, 900.0)
    if _price_transform == "log1p":
        return np.maximum(0.5, np.expm1(np.clip(raw_outs, 0.0, 10.0)))
    return np.maximum(0.5, raw_outs)


def _derive_rolling_stats(
    recent_prices: List[float],
    recent_arrivals: List[float],
    spot_price: float,
    supply_kg: float,
    prev_demand_kg: float,
) -> Dict[str, float]:
    """Compute robust causal rolling lags, EMAs, and volatilities anchored safely to spot & supply."""
    p_arr = np.asarray(recent_prices if recent_prices else [spot_price], dtype=np.float64)
    med_p = float(np.median(p_arr)) if len(p_arr) else spot_price
    if med_p > 0:
        # Scale reference price curve proportionally around current hub spot rate without multi-mandi jump distortion
        p_arr = np.clip(p_arr * (spot_price / med_p), max(1.0, spot_price * 0.5), min(900.0, spot_price * 1.8))
    p_arr[-1] = spot_price

    p1 = float(p_arr[-1])
    p3 = float(p_arr[-min(3, len(p_arr))])
    p7 = float(p_arr[-min(7, len(p_arr))])
    p14 = float(p_arr[0])

    w7_p = p_arr[-min(7, len(p_arr)):]
    w14_p = p_arr[-min(14, len(p_arr)):]
    m7_p = float(np.median(w7_p))
    m14_p = float(np.median(w14_p))
    m28_p = float(np.median(p_arr))
    s7_p = float(np.std(w7_p)) if len(w7_p) > 1 else abs(p1 - p7) * 0.5
    s14_p = float(np.std(w14_p)) if len(w14_p) > 1 else s7_p

    a_arr = np.asarray(recent_arrivals if recent_arrivals else [supply_kg], dtype=np.float64)
    med_a = float(np.median(a_arr)) if len(a_arr) else supply_kg
    anchor_scale = max(500.0, float(supply_kg))
    if med_a > 0:
        a_arr = np.clip(a_arr * (anchor_scale / med_a), anchor_scale * 0.35, anchor_scale * 2.5)
    a1 = max(100.0, float(prev_demand_kg))
    a7 = max(100.0, float(a_arr[-min(7, len(a_arr))]))
    w7_a = a_arr[-min(7, len(a_arr)):]
    am7 = float(np.median(w7_a))
    am28 = float(np.median(a_arr))
    am14 = float(np.median(a_arr[-min(14, len(a_arr)):]))
    as14 = float(np.std(a_arr[-min(14, len(a_arr)):])) if len(a_arr) > 1 else abs(a1 - am14) * 0.4

    return {
        "p1": p1, "p3": p3, "p7": p7, "p14": p14,
        "p_ema7": m7_p, "p_ema14": m14_p, "p_ema28": m28_p,
        "p_vol7": s7_p / max(0.5, m7_p),
        "p_vol14": s14_p / max(0.5, m14_p),
        "p_std14": max(0.2, s14_p),
        "a7": a7, "a_ema7": am7, "a_ema28": am28,
        "a_vol14": as14 / max(100.0, am14),
    }


def _build_horizon_df(
    crop: str,
    district: str,
    base_dt: datetime,
    horizons: List[int],
    festival_period: bool,
    prev_demand: float,
    supply: float,
    temp_fallback: float,
    spot_price: float,
    spot_info: Dict[str, Any],
    weather_7d: List[dict],
) -> Tuple[pd.DataFrame, float]:
    """Build multi-horizon feature batch with 100% parity to v0.7.0 causal training schema."""
    stats = _derive_rolling_stats(
        recent_prices=spot_info.get("recent_prices", []),
        recent_arrivals=spot_info.get("recent_arrivals_kg", []),
        spot_price=spot_price,
        supply_kg=supply,
        prev_demand_kg=prev_demand,
    )
    macro = spot_info.get("macro", {})
    spread_pct = (
        max(0.0, float(spot_info.get("max_price", spot_price)) - float(spot_info.get("min_price", spot_price)))
        / max(1.0, spot_price)
    )
    state_modal = float(spot_info.get("state_modal_price", spot_price))
    wpi_ratio = float(macro.get("wpi_food_ratio", 1.0))
    brent_norm = float(macro.get("brent_crude_norm", 1.0))
    usdinr_norm = float(macro.get("usdinr_norm", 1.0))

    rows = []
    for h in horizons:
        w = weather_7d[min(h - 1, len(weather_7d) - 1)] if weather_7d else {}
        t_c = float(w.get("temp_c", temp_fallback))
        h_pct = float(w.get("humidity_pct", 58.0))
        r_mm = float(w.get("rainfall_mm", 1.0))
        r_7d = float(w.get("rainfall_7d_sum", r_mm * 3.0))
        et0 = float(w.get("et0_evapotranspiration_mm", 4.0))
        soil = float(w.get("soil_moisture_0_7cm", 0.22))

        row = build_advanced_feature_row(
            crop=crop,
            district=district,
            origin_dt=base_dt,
            horizon_h=h,
            festival_period=festival_period,
            previous_demand_kg=prev_demand,
            current_supply_kg=supply,
            supply_lag7_kg=stats["a7"],
            arrival_ema_7d=stats["a_ema7"],
            arrival_ema_28d=stats["a_ema28"],
            arrival_volatility_14d=stats["a_vol14"],
            days_since_last_trade=1.0,
            modal_price_lag1=stats["p1"],
            modal_price_lag3=stats["p3"],
            modal_price_lag7=stats["p7"],
            modal_price_lag14=stats["p14"],
            price_ema_7d=stats["p_ema7"],
            price_ema_14d=stats["p_ema14"],
            price_ema_28d=stats["p_ema28"],
            price_volatility_7d=stats["p_vol7"],
            price_volatility_14d=stats["p_vol14"],
            price_std_14d=stats["p_std14"],
            price_spread_pct=spread_pct,
            state_modal_price_lag1=state_modal,
            state_arrival_lag1=stats["a_ema28"],
            temperature_celsius=t_c,
            humidity_pct=h_pct,
            rainfall_mm=r_mm,
            rainfall_7d_sum=r_7d,
            et0_evapotranspiration_mm=et0,
            soil_moisture_0_7cm=soil,
            wpi_food_ratio=wpi_ratio,
            brent_crude_norm=brent_norm,
            usdinr_norm=usdinr_norm,
        )
        rows.append(row)

    df = pd.DataFrame(rows)
    for col in _feature_columns:
        if col not in df.columns:
            df[col] = 0.0
    return df[_feature_columns], stats["a_ema28"]


def _generate_7day_trajectory_ml(
    crop: str,
    district: str,
    base_dt: datetime,
    festival: bool,
    prev_demand: float,
    supply: float,
    temp: float,
    spot_price: float,
    spot_info: Dict[str, Any],
    msp_floor: float,
    daily_volatility: float,
    arrivals_tonnes: float,
    elasticity: float,
) -> List[dict]:
    """Generate 7-day forecast trajectory via vectorized batch inference & per-horizon CQR."""
    horizons = list(range(1, 8))
    target_dts = [base_dt + timedelta(days=h) for h in horizons]
    weather_7d = get_7day_weather_forecast(district, base_dt, fallback_temp=temp)

    df_batch, arrival_anchor = _build_horizon_df(
        crop=crop,
        district=district,
        base_dt=base_dt,
        horizons=horizons,
        festival_period=festival,
        prev_demand=prev_demand,
        supply=supply,
        temp_fallback=temp,
        spot_price=spot_price,
        spot_info=spot_info,
        weather_7d=weather_7d,
    )

    X_batch = df_batch.to_numpy(dtype=np.float32)
    raw_p10s = _model_p10.predict(X_batch)
    raw_p50s = _model_p50.predict(X_batch)
    raw_p90s = _model_p90.predict(X_batch)
    raw_prices = _decode_price_predictions(_price_model.predict(X_batch), spot_price=spot_price)

    trajectory = []
    for idx, day_idx in enumerate(horizons):
        dt = target_dts[idx]
        fest_mult, _ = calculate_festival_multiplier(dt, crop)
        p10, p50, p90 = _postprocess_quantiles(
            float(raw_p10s[idx]),
            float(raw_p50s[idx]),
            float(raw_p90s[idx]),
            crop=crop,
            fest_mult=fest_mult,
            horizon_h=day_idx,
            arrival_anchor_kg=arrival_anchor,
        )

        guard_res = apply_market_physics_guardrails(
            crop=crop,
            district=district,
            raw_predicted_price=float(raw_prices[idx]),
            spot_price=spot_price,
            msp_floor=msp_floor,
            daily_volatility=daily_volatility,
            arrivals_today_tonnes=arrivals_tonnes,
            arrivals_avg_tonnes=arrivals_tonnes,
            elasticity=elasticity,
            horizon_day=day_idx,
        )

        trajectory.append({
            "day": day_idx,
            "date": dt.strftime("%Y-%m-%d"),
            "p10_kg": p10,
            "p50_kg": p50,
            "p90_kg": p90,
            "expected_price_per_kg": guard_res["guarded_price"],
            "_guardrail_flags": guard_res["flags"],
        })

    return trajectory


def _generate_7day_trajectory_fallback(
    p10_base: float,
    p50_base: float,
    p90_base: float,
    base_price: float,
    spot_price: float,
    crop: str,
    district: str,
    msp_floor: float,
    daily_volatility: float,
    demand_level: str,
    festival: bool,
    base_dt: datetime,
) -> List[dict]:
    """Heuristic trajectory fallback used only when ML model artifacts are absent."""
    trajectory = []
    day_weights = (
        [1.00, 1.02, 1.05, 1.08, 1.12, 1.15, 1.07]
        if festival
        else [1.00, 0.98, 1.01, 1.03, 1.06, 1.10, 0.99]
    )
    price_drift = 0.012 if demand_level == "HIGH" else -0.012 if demand_level == "LOW" else 0.002

    for day_idx in range(1, 8):
        dt = base_dt + timedelta(days=day_idx)
        w = day_weights[day_idx - 1]
        p10 = round(max(300.0, p10_base * w * (1.0 - 0.04 * (day_idx - 1))))
        p50 = round(max(500.0, p50_base * w))
        p90 = round(max(700.0, p90_base * w * (1.0 + 0.03 * (day_idx - 1))))

        raw_p = base_price * (1.0 + price_drift * day_idx)
        guard_res = apply_market_physics_guardrails(
            crop=crop,
            district=district,
            raw_predicted_price=raw_p,
            spot_price=spot_price,
            msp_floor=msp_floor,
            daily_volatility=daily_volatility,
            horizon_day=day_idx,
        )

        trajectory.append({
            "day": day_idx,
            "date": dt.strftime("%Y-%m-%d"),
            "p10_kg": p10,
            "p50_kg": p50,
            "p90_kg": p90,
            "expected_price_per_kg": guard_res["guarded_price"],
        })
    return trajectory


def predict_demand(
    crop: str,
    district: str,
    state: str,
    month: Optional[int] = None,
    season: Optional[str] = None,
    festival_period: bool = False,
    previous_demand_kg: Optional[float] = None,
    current_supply_kg: Optional[float] = None,
    temperature_celsius: Optional[float] = None,
    current_price_per_kg: Optional[float] = None,
) -> dict:
    """Predict 7-day crop demand quantiles and expected local price trajectory."""
    now = datetime.now()
    base_dt = datetime(now.year, month, min(now.day, 28)) if (month is not None and month != now.month) else now
    month = base_dt.month
    if season is None:
        season = detect_season(month)

    norm_district = normalize_district_name(district)
    profile = get_commodity_profile(crop)
    elasticity = float(profile["price_elasticity"])

    spot_info = get_live_spot_data(crop, norm_district)
    if current_price_per_kg is not None and current_price_per_kg > 0:
        spot_price = float(current_price_per_kg)
        spot_source = "user_specified"
    else:
        spot_price = float(spot_info["modal_price"])
        spot_source = spot_info.get("data_source", "live_apmc_district")

    base_demand = float(spot_info.get("baseline_arrival_kg") or profile["baseline_demand_kg"])
    msp_floor = float(spot_info.get("msp_floor", profile.get("msp_floor", 0.0)))
    daily_vol = float(spot_info.get("daily_volatility_pct", 0.06))
    arrivals_tonnes = float(spot_info.get("arrivals_tonnes", base_demand / 1000.0))

    supply = current_supply_kg if current_supply_kg is not None else float(base_demand)
    prev_demand = previous_demand_kg if previous_demand_kg is not None else float(base_demand)
    temp = temperature_celsius if temperature_celsius is not None else 26.0

    day1_dt = base_dt + timedelta(days=1)
    fest_mult, active_fest = calculate_festival_multiplier(day1_dt, crop)
    effective_festival = bool(festival_period) or (fest_mult > 1.05)

    guardrails_applied = []

    if _models_loaded and _model_p50 is not None and _model_p10 is not None and _model_p90 is not None:
        raw_trajectory = _generate_7day_trajectory_ml(
            crop=crop,
            district=norm_district,
            base_dt=base_dt,
            festival=effective_festival,
            prev_demand=prev_demand,
            supply=supply,
            temp=temp,
            spot_price=spot_price,
            spot_info=spot_info,
            msp_floor=msp_floor,
            daily_volatility=daily_vol,
            arrivals_tonnes=arrivals_tonnes,
            elasticity=elasticity,
        )

        day1 = raw_trajectory[0]
        p10, p50, p90 = day1["p10_kg"], day1["p50_kg"], day1["p90_kg"]
        predicted_demand = p50
        recommended_price = day1["expected_price_per_kg"]
        guardrails_applied = list(day1.get("_guardrail_flags", []))
        daily_trajectory = [
            {k: v for k, v in item.items() if k != "_guardrail_flags"}
            for item in raw_trajectory
        ]

        cov = (
            _metadata.get("cqr_coverage_80pct")
            or _metadata.get("metrics", {}).get("coverage_80")
            or 80.0
        )
        confidence_score = float(cov) / 100.0
        is_fallback = False
    else:
        heuristic_mult = fest_mult if fest_mult > 1.0 else (1.25 if festival_period else 1.0)
        p50 = round(base_demand * 0.5 + prev_demand * 0.4 * heuristic_mult)
        p10 = round(p50 * 0.78)
        p90 = round(p50 * 1.28)
        predicted_demand = p50

        gap_fb = predicted_demand - supply
        raw_price = spot_price + (gap_fb / max(1000.0, supply)) * 2.0
        guard_res = apply_market_physics_guardrails(
            crop=crop,
            district=norm_district,
            raw_predicted_price=raw_price,
            spot_price=spot_price,
            msp_floor=msp_floor,
            daily_volatility=daily_vol,
            arrivals_today_tonnes=arrivals_tonnes,
            arrivals_avg_tonnes=arrivals_tonnes,
            elasticity=elasticity,
            horizon_day=1,
        )
        recommended_price = guard_res["guarded_price"]
        guardrails_applied = guard_res["flags"]
        confidence_score = 0.75
        is_fallback = True

        fb_level = "HIGH" if gap_fb > base_demand * 0.08 else ("LOW" if gap_fb < -base_demand * 0.08 else "MEDIUM")
        daily_trajectory = _generate_7day_trajectory_fallback(
            p10_base=p10,
            p50_base=p50,
            p90_base=p90,
            base_price=recommended_price,
            spot_price=spot_price,
            crop=crop,
            district=norm_district,
            msp_floor=msp_floor,
            daily_volatility=daily_vol,
            demand_level=fb_level,
            festival=effective_festival,
            base_dt=base_dt,
        )

    gap = predicted_demand - supply
    gap_threshold = max(1200.0, base_demand * 0.08)
    if gap > gap_threshold:
        demand_level = "HIGH"
    elif gap < -gap_threshold:
        demand_level = "LOW"
    else:
        demand_level = "MEDIUM"

    arbitrage_advisory = compute_mandi_arbitrage(crop, norm_district, recommended_price, supply)

    explanations = [
        f"Local market reference: Rs. {spot_price:.2f}/kg",
    ]
    if msp_floor > 0:
        explanations.append(f"Government minimum support floor protected at Rs. {msp_floor:.2f}/kg")
    if active_fest:
        explanations.append(f"Upcoming holiday/festival period ({active_fest}) increases fresh market buying")
    if gap > 0:
        explanations.append("Buyer demand is slightly stronger than current local supply")
    else:
        explanations.append("Steady mandi arrivals are keeping local supply comfortable")

    raw_hist = list(spot_info.get("recent_history", []))[-6:]
    arr_buf = [round(float(x) / 1000.0, 1) for x in spot_info.get("recent_arrivals_kg", [])[-6:] if float(x) > 0]
    default_arr_t = round(float(spot_info.get("arrivals_tonnes") or (supply / 1000.0)), 1)
    if len(raw_hist) < 6:
        existing_dates = {h.get("date") for h in raw_hist}
        anchor_p = float(raw_hist[0]["price_per_kg"]) if raw_hist else float(spot_price)
        padded = []
        for d_off in range(6, 0, -1):
            lbl = (base_dt - timedelta(days=d_off)).strftime("%d %b")
            if lbl not in existing_dates:
                padded.append({"date": lbl, "price_per_kg": round(anchor_p, 2)})
        raw_hist = (padded + raw_hist)[-6:]
    for i, h in enumerate(raw_hist):
        if "arrivals_tonnes" not in h:
            h["arrivals_tonnes"] = arr_buf[i] if i < len(arr_buf) else default_arr_t

    return {
        "crop": crop,
        "district": norm_district,
        "state": state,
        "predicted_demand_kg": predicted_demand,
        "demand_p10_kg": p10,
        "demand_p90_kg": p90,
        "current_supply_kg": supply,
        "demand_gap_kg": gap,
        "demand_level": demand_level,
        "recommended_price_per_kg": recommended_price,
        "spot_price_used": spot_price,
        "spot_price_source": spot_source,
        "recent_prices": [h["price_per_kg"] for h in raw_hist],
        "recent_history": raw_hist,
        "arrivals_tonnes": spot_info.get("arrivals_tonnes"),
        "msp_floor": msp_floor if msp_floor > 0 else None,
        "guardrails_applied": guardrails_applied,
        "price_elasticity": elasticity,
        "confidence_score": round(confidence_score, 3),
        "daily_trajectory": daily_trajectory,
        "arbitrage_advisory": arbitrage_advisory,
        "model_version": get_model_version(),
        "is_fallback": is_fallback,
        "explanations": explanations,
    }


def predict_price(
    crop: str,
    district: str,
    state: str,
    quantity_kg: float,
    current_supply_kg: Optional[float] = None,
    predicted_demand_kg: Optional[float] = None,
    historical_price_per_kg: Optional[float] = None,
    current_price_per_kg: Optional[float] = None,
    transit_days: Optional[float] = 1.5,
) -> dict:
    """Recommend fair farm-gate listing price anchored to live local market conditions."""
    norm_district = normalize_district_name(district)
    profile = get_commodity_profile(crop)
    elasticity = float(profile["price_elasticity"])

    spot_info = get_live_spot_data(crop, norm_district)
    if current_price_per_kg is not None and current_price_per_kg > 0:
        spot_price = float(current_price_per_kg)
        spot_source = "user_specified"
    elif historical_price_per_kg is not None and historical_price_per_kg > 0:
        spot_price = float(historical_price_per_kg)
        spot_source = "historical_override"
    else:
        spot_price = float(spot_info["modal_price"])
        spot_source = spot_info.get("data_source", "live_apmc_district")

    base_demand = float(spot_info.get("baseline_arrival_kg") or profile["baseline_demand_kg"])
    msp_floor = float(spot_info.get("msp_floor", profile.get("msp_floor", 0.0)))
    daily_vol = float(spot_info.get("daily_volatility_pct", 0.06))
    arrivals_tonnes = float(spot_info.get("arrivals_tonnes", base_demand / 1000.0))

    supply = current_supply_kg if current_supply_kg is not None else float(base_demand)
    demand = predicted_demand_kg if predicted_demand_kg is not None else float(base_demand)
    transit = float(transit_days) if transit_days is not None else 1.5

    guardrails_applied = []

    if _models_loaded and _price_model is not None:
        base_dt = datetime.now()
        weather_7d = get_7day_weather_forecast(norm_district, base_dt, fallback_temp=26.0)
        df_input, _ = _build_horizon_df(
            crop=crop,
            district=norm_district,
            base_dt=base_dt,
            horizons=[1],
            festival_period=False,
            prev_demand=demand,
            supply=supply,
            temp_fallback=26.0,
            spot_price=spot_price,
            spot_info=spot_info,
            weather_7d=weather_7d,
        )
        raw_price_out = np.asarray([float(_price_model.predict(df_input.to_numpy(dtype=np.float32))[0])])
        raw_price = float(_decode_price_predictions(raw_price_out, spot_price=spot_price)[0])

        guard_res = apply_market_physics_guardrails(
            crop=crop,
            district=norm_district,
            raw_predicted_price=raw_price,
            spot_price=spot_price,
            msp_floor=msp_floor,
            daily_volatility=daily_vol,
            arrivals_today_tonnes=arrivals_tonnes,
            arrivals_avg_tonnes=arrivals_tonnes,
            elasticity=elasticity,
            horizon_day=1,
        )
        rec_price = guard_res["guarded_price"]
        guardrails_applied = guard_res["flags"]
        is_fallback = False
    else:
        volume_disbalance = (demand - supply) / max(1000.0, supply)
        price_adj = spot_price * (volume_disbalance * (0.5 / max(0.2, abs(elasticity))))
        raw_price = spot_price + price_adj
        guard_res = apply_market_physics_guardrails(
            crop=crop,
            district=norm_district,
            raw_predicted_price=raw_price,
            spot_price=spot_price,
            msp_floor=msp_floor,
            daily_volatility=daily_vol,
            arrivals_today_tonnes=arrivals_tonnes,
            arrivals_avg_tonnes=arrivals_tonnes,
            elasticity=elasticity,
            horizon_day=1,
        )
        rec_price = guard_res["guarded_price"]
        guardrails_applied = guard_res["flags"]
        is_fallback = True

    band_pct = 0.08 if abs(elasticity) < 0.4 else 0.14
    price_min = max(msp_floor or 3.0, round(rec_price * (1.0 - band_pct), 2))
    price_max = round(rec_price * (1.0 + band_pct), 2)

    depreciation_info = calculate_perishability_depreciation(
        crop=crop,
        base_modal_price=rec_price,
        transit_days=transit,
        harvest_age_days=0.5,
        temp_c=28.0,
        gamma=0.30,
    )
    spoilage_adjusted_price = depreciation_info["fair_gate_price_per_kg"]

    clearing_vol = round(
        quantity_kg
        * (1.0 if rec_price <= spot_price else max(0.65, 1.0 + elasticity * ((rec_price - spot_price) / spot_price)))
    )

    explanations = [
        f"Local market reference: Rs. {spot_price:.2f}/kg",
        f"Safe selling range estimated at Rs. {price_min:.2f} – Rs. {price_max:.2f}/kg",
    ]
    if msp_floor > 0:
        explanations.append(f"Minimum Support Price floor protected at Rs. {msp_floor:.2f}/kg")

    p10_price = round(float(_decode_price_predictions(np.asarray([float(_price_p10.predict(df_input.to_numpy(dtype=np.float32))[0])]), spot_price=spot_price)[0]), 2) if (_models_loaded and _price_p10 is not None) else price_min
    p50_price = rec_price
    p90_price = round(float(_decode_price_predictions(np.asarray([float(_price_p90.predict(df_input.to_numpy(dtype=np.float32))[0])]), spot_price=spot_price)[0]), 2) if (_models_loaded and _price_p90 is not None) else price_max
    if p10_price > p50_price:
        p10_price = round(min(p10_price, p50_price * 0.96), 2)
    if p90_price < p50_price:
        p90_price = round(max(p90_price, p50_price * 1.04), 2)

    return {
        "crop": crop,
        "district": norm_district,
        "recommended_price_per_kg": rec_price,
        "price_p10_per_kg": p10_price,
        "price_p50_per_kg": p50_price,
        "price_p90_per_kg": p90_price,
        "price_range_min": price_min,
        "price_range_max": price_max,
        "currency": "INR",
        "spot_price_used": spot_price,
        "spot_price_source": spot_source,
        "recent_prices": [round(float(x), 2) for x in spot_info.get("recent_prices", [])[-7:]],
        "recent_history": spot_info.get("recent_history", [])[-6:],
        "arrivals_tonnes": spot_info.get("arrivals_tonnes"),
        "msp_floor": msp_floor if msp_floor > 0 else None,
        "guardrails_applied": guardrails_applied,
        "elasticity_coefficient": elasticity,
        "market_clearing_volume_kg": clearing_vol,
        "spoilage_adjusted_gate_price": spoilage_adjusted_price,
        "explanations": explanations,
        "model_version": get_model_version(),
        "is_fallback": is_fallback,
    }


recommend_price = predict_price
