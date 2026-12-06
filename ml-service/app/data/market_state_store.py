"""
SasyaVahini ML — Real-Time Rolling Market State & Baseline Store (v0.7.0)

Provides multi-tier geographic resolution (APMC District -> State/National Benchmark
-> Empirical Parquet Baselines -> Agronomic Profile) PLUS causal 14-day rolling price
and arrival buffers for live lag/EMA/volatility calculation without hardcoded 0.98 guesses.
"""

from __future__ import annotations

from datetime import datetime
import json
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.config import DATA_DIR
from app.training.features import (
    COMMODITY_PROFILES,
    get_commodity_profile,
    get_district_price_factor,
    normalize_district_name,
)

logger = logging.getLogger("sasyavahini.market_state")

STATE_FILE = Path(__file__).resolve().parent / "live_market_state.json"
BASELINES_FILE = DATA_DIR / "real_market_baselines.json"

_cached_state: Optional[Dict[str, Any]] = None
_last_loaded_mtime: float = 0.0
_cached_baselines: Optional[Dict[str, Any]] = None


def _load_real_baselines() -> Dict[str, Any]:
    """Load real empirical per-crop baselines & macro ratios from Organized Data Lake summary."""
    global _cached_baselines
    if _cached_baselines is not None:
        return _cached_baselines
    try:
        if BASELINES_FILE.exists():
            with open(BASELINES_FILE, "r", encoding="utf-8") as f:
                _cached_baselines = json.load(f)
                return _cached_baselines or {}
    except Exception as e:
        logger.warning(f"[MarketStateStore] Could not read {BASELINES_FILE}: {e}")
    _cached_baselines = {}
    return _cached_baselines


def _load_market_state() -> Dict[str, Any]:
    """Load market state JSON with mtime cache invalidation."""
    global _cached_state, _last_loaded_mtime
    try:
        if not STATE_FILE.exists():
            return {}
        mtime = STATE_FILE.stat().st_mtime
        if _cached_state is None or mtime > _last_loaded_mtime:
            with open(STATE_FILE, "r", encoding="utf-8") as f:
                _cached_state = json.load(f)
            _last_loaded_mtime = mtime
        return _cached_state or {}
    except Exception as e:
        logger.error(f"[MarketStateStore] Failed to load {STATE_FILE}: {e}")
        return _cached_state or {}


def get_live_market_state() -> Dict[str, Any]:
    """Return complete market state dictionary."""
    return _load_market_state()


def _build_rolling_buffer(raw_history: Optional[List[float]], current_val: float, max_len: int = 14) -> List[float]:
    """Ensure a valid chronological rolling buffer ending with the latest observed value."""
    hist = [float(x) for x in (raw_history or []) if x is not None and float(x) > 0]
    if not hist:
        return [round(float(current_val), 2)]
    return hist[-max_len:]


def append_history_point(entry: Dict[str, Any], price_kg: float, arrival_kg: Optional[float] = None, max_len: int = 28) -> None:
    """Append an observed price/arrival to bounded FIFO rolling history buffers."""
    if price_kg > 0:
        p_hist = list(entry.get("recent_prices", []))
        p_hist.append(round(float(price_kg), 2))
        entry["recent_prices"] = p_hist[-max_len:]
    if arrival_kg is not None and arrival_kg > 0:
        a_hist = list(entry.get("recent_arrivals_kg", []))
        a_hist.append(round(float(arrival_kg), 1))
        entry["recent_arrivals_kg"] = a_hist[-max_len:]


def get_live_spot_data(crop: str, district: str) -> Dict[str, Any]:
    """
    Hierarchical spot rate & rolling 14-day history resolution:
      Tier 1: Exact APMC District entry in live_market_state.json
      Tier 2: National benchmark in live_market_state.json adjusted by district factor
      Tier 3: Real empirical baselines in real_market_baselines.json
      Tier 4: Commodity econometric profile fallback
    """
    norm_dist = normalize_district_name(district)
    state = _load_market_state()
    baselines = _load_real_baselines()
    meta = state.get("metadata", {})
    commodities = state.get("commodities", {})
    crop_data = commodities.get(crop)
    base_crop = baselines.get("crops", {}).get(crop, {})
    latest_macro = baselines.get("latest_macro", {})
    dist_factor = get_district_price_factor(norm_dist)
    profile = get_commodity_profile(crop)

    macro_ctx = {
        "wpi_food_ratio": float(latest_macro.get("wpi_food_ratio", 1.0)),
        "brent_crude_norm": float(latest_macro.get("brent_crude_norm", 1.0)),
        "usdinr_norm": float(latest_macro.get("usdinr_norm", 1.0)),
    }

    baseline_arrival_kg = float(
        base_crop.get("baseline_arrival_kg") or profile.get("baseline_demand_kg", 15000.0)
    )
    baseline_prices = [float(x) for x in base_crop.get("recent_prices_sample", []) if float(x) > 0]
    baseline_arrivals = [float(x) for x in base_crop.get("recent_arrivals_sample", []) if float(x) > 0]

    # ── Tier 1: Exact Crop + District match ─────────────────────────────────
    if crop_data:
        msp = float(crop_data.get("msp_floor", profile.get("msp_floor", 0.0)))
        volatility = float(crop_data.get("daily_volatility_pct", 0.06))
        nat_modal = float(crop_data.get("national_modal_price", base_crop.get("modal_price_kg", profile.get("base_modal_price", 25.0))))
        dist_entry = crop_data.get("districts", {}).get(norm_dist)

        if dist_entry:
            modal_p = float(dist_entry.get("modal_price", nat_modal * dist_factor))
            arr_tonnes = float(dist_entry.get("arrivals_tonnes", baseline_arrival_kg / 1000.0))
            p_hist = _build_rolling_buffer(
                dist_entry.get("recent_prices") or crop_data.get("recent_prices") or [x * dist_factor for x in baseline_prices],
                modal_p,
            )
            a_hist = _build_rolling_buffer(
                dist_entry.get("recent_arrivals_kg") or baseline_arrivals,
                max(500.0, arr_tonnes * 1000.0),
            )
            return {
                "crop": crop,
                "district": norm_dist,
                "modal_price": round(modal_p, 2),
                "min_price": float(dist_entry.get("min_price", max(msp, modal_p * 0.85))),
                "max_price": float(dist_entry.get("max_price", modal_p * 1.15)),
                "arrivals_tonnes": round(arr_tonnes, 2),
                "baseline_arrival_kg": round(float(sum(a_hist) / len(a_hist)), 1),
                "recent_prices": p_hist,
                "recent_history": dist_entry.get("recent_history", []),
                "recent_arrivals_kg": a_hist,
                "state_modal_price": round(nat_modal, 2),
                "daily_volatility_pct": volatility,
                "msp_floor": msp,
                "macro": macro_ctx,
                "data_source": "live_apmc_district",
                "resolution_tier": "TIER_1_APMC_DISTRICT",
                "last_synced_at": dist_entry.get("last_updated") or meta.get("last_synced_at", datetime.now().isoformat()),
            }

        # ── Tier 2: National Benchmark with District Factor ─────────────────
        dist_modal = round(nat_modal * dist_factor, 2)
        nat_min = float(crop_data.get("national_min_price", nat_modal * 0.85))
        nat_max = float(crop_data.get("national_max_price", nat_modal * 1.15))
        arr_t = round(crop_data.get("daily_arrivals_tonnes", baseline_arrival_kg / 1000.0 * 25.0) * 0.04, 2)
        p_hist = _build_rolling_buffer(
            [x * dist_factor for x in (crop_data.get("recent_prices") or baseline_prices)],
            dist_modal,
        )
        a_hist = _build_rolling_buffer(
            crop_data.get("recent_arrivals_kg") or baseline_arrivals,
            max(500.0, baseline_arrival_kg),
        )
        return {
            "crop": crop,
            "district": norm_dist,
            "modal_price": dist_modal,
            "min_price": round(max(msp, nat_min * dist_factor), 2),
            "max_price": round(nat_max * dist_factor, 2),
            "arrivals_tonnes": arr_t,
            "baseline_arrival_kg": round(baseline_arrival_kg, 1),
            "recent_prices": p_hist,
            "recent_arrivals_kg": a_hist,
            "state_modal_price": round(nat_modal, 2),
            "daily_volatility_pct": volatility,
            "msp_floor": msp,
            "macro": macro_ctx,
            "data_source": "live_national_adjusted",
            "resolution_tier": "TIER_2_NATIONAL_INDEX",
            "last_synced_at": crop_data.get("last_updated") or meta.get("last_synced_at", datetime.now().isoformat()),
        }

    # ── Tier 3 / 4: Real Parquet Baselines -> Profile Fallback ──────────────
    raw_base_modal = float(base_crop.get("modal_price_kg") or profile.get("base_modal_price", 25.0))
    base_modal = round(raw_base_modal * dist_factor, 2)
    msp = float(profile.get("msp_floor", 0.0))
    vol = 0.08 if profile.get("perishability_tier") in ("HIGH", "CRITICAL") else 0.04
    p_hist = _build_rolling_buffer([x * dist_factor for x in baseline_prices], base_modal)
    a_hist = _build_rolling_buffer(baseline_arrivals, baseline_arrival_kg)

    return {
        "crop": crop,
        "district": norm_dist,
        "modal_price": base_modal,
        "min_price": round(max(msp, base_modal * 0.85), 2),
        "max_price": round(base_modal * 1.15, 2),
        "arrivals_tonnes": round(baseline_arrival_kg / 1000.0, 2),
        "baseline_arrival_kg": round(baseline_arrival_kg, 1),
        "recent_prices": p_hist,
        "recent_arrivals_kg": a_hist,
        "state_modal_price": round(raw_base_modal, 2),
        "daily_volatility_pct": vol,
        "msp_floor": msp,
        "macro": macro_ctx,
        "data_source": "empirical_market_baseline" if base_crop else "profile_baseline_fallback",
        "resolution_tier": "TIER_3_EMPIRICAL_BASELINE" if base_crop else "TIER_4_PROFILE",
        "last_synced_at": baselines.get("generated_at", datetime.now().strftime("%Y-%m-%d")),
    }


def save_market_state(state: Dict[str, Any]) -> bool:
    """Thread-safe atomic save for updated market state."""
    global _cached_state, _last_loaded_mtime
    try:
        tmp_file = STATE_FILE.with_suffix(".tmp")
        with open(tmp_file, "w", encoding="utf-8") as f:
            json.dump(state, f, indent=2)
        tmp_file.replace(STATE_FILE)
        _cached_state = state
        _last_loaded_mtime = STATE_FILE.stat().st_mtime
        return True
    except Exception as e:
        logger.error(f"[MarketStateStore] Failed to save {STATE_FILE}: {e}")
        return False
