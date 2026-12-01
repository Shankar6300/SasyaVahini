"""
SasyaVahini ML — Advanced Multi-Horizon Quantile & Market Intelligence Engine

v0.6.0 Serving Upgrade:
  - Loads Conformalized Quantile Regression (CQR) offsets for calibrated 80% intervals
  - Supports log1p(demand) target inversion with legacy v0.5.0 rollback compatibility
  - Replaces hardcoded day_weights heuristic in _generate_7day_trajectory with real
    vectorized model inference across horizons h = 1..7 (known-future calendar + horizon_h)
  - Removes festival double-counting bug (models already learn festival multiplier & ramps)

SIH 2026 — Ministry of Consumer Affairs, Food & Public Distribution (DoCA).
"""

from datetime import datetime, timedelta
import json
from typing import Dict, List, Optional
import joblib
import numpy as np
import pandas as pd

from app.config import (
    CQR_OFFSETS_PATH,
    DEMAND_P10_MODEL_PATH,
    DEMAND_P50_MODEL_PATH,
    DEMAND_P90_MODEL_PATH,
    FEATURE_COLUMNS_PATH,
    MODEL_METADATA_PATH,
    MODEL_METADATA_JSON_PATH,
    MODEL_VERSION,
    PRICE_MODEL_PATH,
)
from app.training.features import (
    COMMODITY_PROFILES,
    build_advanced_feature_row,
    compute_mandi_arbitrage,
    detect_season,
    get_district_price_factor,
)
from app.training.agronomic_matrix import (
    calculate_festival_multiplier,
    calculate_perishability_depreciation,
)
from app.data.market_state_store import get_live_spot_data
from app.models.market_guardrails import apply_market_physics_guardrails

# ─── Module Level State ──────────────────────────────────────────────────────
_model_p10 = None
_model_p50 = None
_model_p90 = None
_price_model = None
_feature_columns: List[str] = []
_cqr_offsets: Dict[str, float] = {}
_metadata: dict = {}
_uses_log_demand: bool = True
_uses_log_price: bool = True
_models_loaded = False


def load_models() -> bool:
    """Load all quantile, price, feature schema, and CQR calibration artifacts."""
    global _model_p10, _model_p50, _model_p90, _price_model, _feature_columns
    global _cqr_offsets, _metadata, _uses_log_demand, _uses_log_price, _models_loaded

    try:
        if not (DEMAND_P50_MODEL_PATH.exists() and PRICE_MODEL_PATH.exists()):
            print("[ML] Quantile model artifacts not found — falling back to heuristics")
            _models_loaded = False
            return False

        _model_p10 = joblib.load(DEMAND_P10_MODEL_PATH)
        _model_p50 = joblib.load(DEMAND_P50_MODEL_PATH)
        _model_p90 = joblib.load(DEMAND_P90_MODEL_PATH)
        _price_model = joblib.load(PRICE_MODEL_PATH)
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

        # Auto-detect log1p vs legacy linear artifacts (safe if rolled back to v0.5.0)
        _uses_log_demand = "log1p" in str(_metadata.get("target_transform", ""))
        _uses_log_price = "log1p" in str(_metadata.get("price_target_transform", ""))

        _models_loaded = True
        active_ver = _metadata.get("version") or _metadata.get("model_version", MODEL_VERSION)
        print(
            f"[ML] Models Loaded — Version: {active_ver} | "
            f"Log-Transform(D/P): {_uses_log_demand}/{_uses_log_price} | CQR Tiers: {len(_cqr_offsets)}"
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


def _postprocess_quantiles(raw_p10: float, raw_p50: float, raw_p90: float, crop: str, fest_mult: float) -> tuple:
    """
    Converts raw quantile outputs to calibrated physical demand (kg) with
    Conformalized Quantile Regression (CQR) bounds and non-crossing monotonicity.
    """
    profile = COMMODITY_PROFILES.get(crop, COMMODITY_PROFILES["Tomato"])
    tier = profile.get("perishability_tier", "MEDIUM")

    if _uses_log_demand:
        offset = float(_cqr_offsets.get(tier, 0.0))
        lo_log = min(raw_p10, raw_p90) - offset
        hi_log = max(raw_p10, raw_p90) + offset
        lo_log = min(lo_log, raw_p50)
        hi_log = max(hi_log, raw_p50)

        p10 = float(np.expm1(np.clip(lo_log, 0.0, 14.0)))
        p50 = float(np.expm1(np.clip(raw_p50, 0.0, 14.0)))
        p90 = float(np.expm1(np.clip(hi_log, 0.0, 14.0)))
    else:
        # Legacy v0.5.0 linear rollback support
        mult = fest_mult if fest_mult > 1.0 else 1.0
        p10 = raw_p10 * mult
        p50 = raw_p50 * mult
        p90 = raw_p90 * mult

    p10 = max(100.0, round(p10))
    p50 = max(p10, round(p50))
    p90 = max(p50, round(p90))
    return p10, p50, p90


def _build_horizon_df(
    crop: str,
    district: str,
    target_dts: List[datetime],
    horizons: List[int],
    festival_period: bool,
    prev_demand: float,
    supply: float,
    temp: float,
    spot_price: float,
) -> pd.DataFrame:
    """Builds aligned feature batch for target dates [t+h] and origin state [t]."""
    rows = []
    lag7_approx = round(spot_price * 0.98, 2)
    for dt, h in zip(target_dts, horizons):
        row = build_advanced_feature_row(
            crop=crop,
            district=district,
            year=dt.year,
            month=dt.month,
            day=dt.day,
            season=detect_season(dt.month),
            festival_period=festival_period,
            previous_demand_kg=prev_demand,
            current_supply_kg=supply,
            supply_lag7_kg=supply * 0.98,
            temperature_celsius=temp,
            modal_price_lag1=spot_price,
            modal_price_lag7=lag7_approx,
            horizon_h=h,
        )
        rows.append(row)

    df = pd.DataFrame(rows)
    # Fill any legacy columns safely if needed (e.g. during rollback)
    for col in _feature_columns:
        if col not in df.columns:
            df[col] = 0.0
    return df[_feature_columns]


def _generate_7day_trajectory_ml(
    crop: str,
    district: str,
    base_dt: datetime,
    festival: bool,
    prev_demand: float,
    supply: float,
    temp: float,
    spot_price: float,
    msp_floor: float,
    daily_volatility: float,
    arrivals_tonnes: float,
    elasticity: float,
) -> List[dict]:
    """
    v0.6.0 FIX 4: Generates 7-day forecast trajectory using real batched
    multi-horizon ML inference across h = 1..7 with CQR calibration.
    """
    target_dts = [base_dt + timedelta(days=h) for h in range(1, 8)]
    horizons = list(range(1, 8))

    df_batch = _build_horizon_df(
        crop=crop,
        district=district,
        target_dts=target_dts,
        horizons=horizons,
        festival_period=festival,
        prev_demand=prev_demand,
        supply=supply,
        temp=temp,
        spot_price=spot_price,
    )

    raw_p10s = _model_p10.predict(df_batch)
    raw_p50s = _model_p50.predict(df_batch)
    raw_p90s = _model_p90.predict(df_batch)
    raw_price_outs = _price_model.predict(df_batch)
    raw_prices = (
        np.maximum(0.5, np.expm1(np.clip(raw_price_outs, 0.0, 10.0)))
        if _uses_log_price
        else raw_price_outs
    )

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
    """
    Predicts multi-horizon probabilistic crop demand (P10, P50, P90),
    evaluates inter-mandi spatial arbitrage, and computes pricing dynamics
    strictly anchored to live market spot rates and institutional guardrails.
    """
    now = datetime.now()
    if month is not None and month != now.month:
        base_dt = datetime(now.year, month, min(now.day, 28))
    else:
        base_dt = now
        month = now.month

    if season is None:
        season = detect_season(month)

    profile = COMMODITY_PROFILES.get(crop, COMMODITY_PROFILES["Tomato"])
    base_demand = profile["baseline_demand_kg"]
    elasticity = profile["price_elasticity"]

    # ── Spot Price Resolution ────────────────────────────────────────────────
    spot_info = get_live_spot_data(crop, district)
    if current_price_per_kg is not None and current_price_per_kg > 0:
        spot_price = float(current_price_per_kg)
        spot_source = "user_specified"
    else:
        spot_price = float(spot_info["modal_price"])
        spot_source = spot_info.get("data_source", "live_agmarknet_apmc")

    msp_floor = float(spot_info.get("msp_floor", profile.get("msp_floor", 0.0)))
    daily_vol = float(spot_info.get("daily_volatility_pct", 0.06))
    arrivals_tonnes = float(spot_info.get("arrivals_tonnes", 120.0))

    supply = current_supply_kg if current_supply_kg is not None else float(base_demand * 0.95)
    prev_demand = previous_demand_kg if previous_demand_kg is not None else float(base_demand)
    temp = temperature_celsius if temperature_celsius is not None else 26.0

    # Auto-detect festival proximity from calendar for tomorrow (Day 1 target)
    day1_dt = base_dt + timedelta(days=1)
    fest_mult, active_fest = calculate_festival_multiplier(day1_dt, crop)
    effective_festival = bool(festival_period) or (fest_mult > 1.05)

    guardrails_applied = []

    if _models_loaded and _model_p50 is not None and _model_p10 is not None and _model_p90 is not None:
        # ── Multi-Horizon Batched ML Inference (Days 1..7 + CQR) ────────────
        raw_trajectory = _generate_7day_trajectory_ml(
            crop=crop,
            district=district,
            base_dt=base_dt,
            festival=effective_festival,
            prev_demand=prev_demand,
            supply=supply,
            temp=temp,
            spot_price=spot_price,
            msp_floor=msp_floor,
            daily_volatility=daily_vol,
            arrivals_tonnes=arrivals_tonnes,
            elasticity=elasticity,
        )

        # Day-1 forecast serves top-level summary fields consistently with daily_trajectory[0]
        day1 = raw_trajectory[0]
        p10 = day1["p10_kg"]
        p50 = day1["p50_kg"]
        p90 = day1["p90_kg"]
        predicted_demand = p50
        recommended_price = day1["expected_price_per_kg"]
        guardrails_applied = list(day1.get("_guardrail_flags", []))

        # Clean internal guardrail field from public response items
        daily_trajectory = [
            {k: v for k, v in item.items() if k != "_guardrail_flags"}
            for item in raw_trajectory
        ]

        cov = (
            _metadata.get("cqr_coverage_80pct")
            or _metadata.get("metrics", {}).get("coverage_80")
            or _metadata.get("test_coverage_80pct")
            or 80.0
        )
        confidence_score = float(cov) / 100.0
        is_fallback = False

    else:
        # ── Microeconomic Heuristic Fallback ─────────────────────────────────
        heuristic_mult = fest_mult if fest_mult > 1.0 else (1.25 if festival_period else 1.0)
        p50 = round(base_demand * 0.5 + prev_demand * 0.4 * heuristic_mult)
        p10 = round(p50 * 0.78)
        p90 = round(p50 * 1.28)
        predicted_demand = p50

        gap_fb = predicted_demand - supply
        raw_price = spot_price + (gap_fb / max(1000.0, supply)) * 2.0
        guard_res = apply_market_physics_guardrails(
            crop=crop,
            district=district,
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

        fb_level = "HIGH" if gap_fb > 1500 else ("LOW" if gap_fb < -1500 else "MEDIUM")
        daily_trajectory = _generate_7day_trajectory_fallback(
            p10_base=p10,
            p50_base=p50,
            p90_base=p90,
            base_price=recommended_price,
            spot_price=spot_price,
            crop=crop,
            district=district,
            msp_floor=msp_floor,
            daily_volatility=daily_vol,
            demand_level=fb_level,
            festival=effective_festival,
            base_dt=base_dt,
        )

    gap = predicted_demand - supply
    if gap > 1500:
        demand_level = "HIGH"
    elif gap < -1500:
        demand_level = "LOW"
    else:
        demand_level = "MEDIUM"

    arbitrage_advisory = compute_mandi_arbitrage(crop, district, recommended_price, supply)

    explanations = [
        f"Agmarknet Spot Reference: Rs. {spot_price:.2f}/kg ({spot_source.replace('_', ' ').title()})",
    ]
    if msp_floor > 0:
        explanations.append(f"Statutory GoI MSP Floor: Rs. {msp_floor:.2f}/kg legally protected")
    if guardrails_applied:
        explanations.append(f"Market Guardrails Applied: {', '.join(guardrails_applied)}")
    if active_fest:
        explanations.append(
            f"Indian Festival Calendar: Proximity to {active_fest} generates a {fest_mult:.2f}x demand surge multiplier"
        )
    elif festival_period:
        explanations.append(f"Festival period creates a projected demand surge for {crop} (DoCA calendar lift)")
    if gap > 0:
        gap_pct = round((gap / max(1.0, supply)) * 100.0, 1)
        explanations.append(f"Supply deficit of {gap:,.0f} kg (+{gap_pct}%) provides favorable farmer pricing leverage")
    else:
        surplus_pct = round((abs(gap) / max(1.0, supply)) * 100.0, 1)
        explanations.append(f"Supply surplus of {abs(gap):,.0f} kg ({surplus_pct}%) suggests targeting bulk institutional buyers")

    if temp > 28.0 and profile["perishability_tier"] in ("HIGH", "CRITICAL"):
        explanations.append(f"Ambient heat ({temp} C) accelerates {crop} shelf-life decay - rapid mandi dispatch advised")

    if arbitrage_advisory["signal"] != "SELL_LOCAL":
        explanations.append(
            f"Cross-mandi arbitrage opportunity: +Rs. {arbitrage_advisory['net_arbitrage_gain_per_kg']}/kg net gain at "
            f"{arbitrage_advisory['recommended_mandi']} after transport"
        )

    return {
        "crop": crop,
        "district": district,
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
    """
    Recommends a fair listing price grounded in microeconomic price elasticity (eps = %dQ / %dP),
    perishable transit decay discounting, and institutional APMC guardrails.
    """
    profile = COMMODITY_PROFILES.get(crop, COMMODITY_PROFILES["Tomato"])
    base_demand = profile["baseline_demand_kg"]
    elasticity = profile["price_elasticity"]

    # ── Spot Price Resolution ────────────────────────────────────────────────
    spot_info = get_live_spot_data(crop, district)
    if current_price_per_kg is not None and current_price_per_kg > 0:
        spot_price = float(current_price_per_kg)
        spot_source = "user_specified"
    elif historical_price_per_kg is not None and historical_price_per_kg > 0:
        spot_price = float(historical_price_per_kg)
        spot_source = "historical_override"
    else:
        spot_price = float(spot_info["modal_price"])
        spot_source = spot_info.get("data_source", "live_agmarknet_apmc")

    msp_floor = float(spot_info.get("msp_floor", profile.get("msp_floor", 0.0)))
    daily_vol = float(spot_info.get("daily_volatility_pct", 0.06))
    arrivals_tonnes = float(spot_info.get("arrivals_tonnes", 120.0))

    supply = current_supply_kg if current_supply_kg is not None else float(base_demand)
    demand = predicted_demand_kg if predicted_demand_kg is not None else float(base_demand)
    transit = float(transit_days) if transit_days is not None else 1.5

    guardrails_applied = []

    if _models_loaded and _price_model is not None:
        target_dt = datetime.now() + timedelta(days=1)
        df_input = _build_horizon_df(
            crop=crop,
            district=district,
            target_dts=[target_dt],
            horizons=[1],
            festival_period=False,
            prev_demand=demand,
            supply=supply,
            temp=26.0,
            spot_price=spot_price,
        )
        raw_price_out = float(_price_model.predict(df_input)[0])
        raw_price = (
            float(max(0.5, np.expm1(np.clip(raw_price_out, 0.0, 10.0))))
            if _uses_log_price
            else raw_price_out
        )

        guard_res = apply_market_physics_guardrails(
            crop=crop,
            district=district,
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
        price_adj = spot_price * (volume_disbalance * (0.5 / abs(elasticity)))
        raw_price = spot_price + price_adj
        guard_res = apply_market_physics_guardrails(
            crop=crop,
            district=district,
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
        f"Agmarknet Spot Baseline: Rs. {spot_price:.2f}/kg ({spot_source.replace('_', ' ').title()})",
    ]
    if msp_floor > 0:
        explanations.append(f"Statutory GoI MSP Floor: Rs. {msp_floor:.2f}/kg legally protected")
    if guardrails_applied:
        explanations.append(f"Market Guardrails Applied: {', '.join(guardrails_applied)}")
    explanations.extend([
        f"Price elasticity (ε = {elasticity:.2f}) informs farmer price sensitivity and clearance capacity",
        f"At Rs. {rec_price}/kg, estimated market absorption is {clearing_vol:,.0f} kg ({round((clearing_vol/quantity_kg)*100)}% of lot)",
        f"Agronomic Decay Discount: {depreciation_info['respiration_tier']} (gamma*C_perish discount: -Rs. {depreciation_info['discount_per_kg']}/kg, status: {depreciation_info['urgency_status']})",
        "Direct platform sale retains intermediary margin (avg +18-24% higher than field agent quotes)",
    ])

    return {
        "crop": crop,
        "district": district,
        "recommended_price_per_kg": rec_price,
        "price_range_min": price_min,
        "price_range_max": price_max,
        "currency": "INR",
        "spot_price_used": spot_price,
        "spot_price_source": spot_source,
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
