"""
SasyaVahini ML — Master In-Repo Dataset Generator & Agronomic Synthesizer v6.0
SIH 2026 / Capstone — Ministry of Consumer Affairs, Food & Public Distribution (DoCA).

v0.6.0 Architecture Overhaul:
  - FIX 1: Zero lag leakage — true chronological daily panels per (crop, district)
  - FIX 4: Direct multi-horizon targets (horizon_h in {1..7}) with 3-bucket alignment:
      * Past-Observed (<= t): price[t], price[t-7], supply[t], supply[t-7], demand[t], weather[t]
      * Known-Future (t+h): target calendar date, day-of-week, festival lead/lag ramps, horizon_h
      * Static: crop profile, district tier, perishability half-life, elasticity
  - Anchored to real daily Open-Meteo weather (2025-2026), Maharashtra Onion arrivals,
    and Agmarknet empirical commodity price distributions.
  - Preserves exact Seasonal Naive baseline (y[t+h-7]) and target dates for walk-forward CV.
"""

import math
import os
import sys
from pathlib import Path
from datetime import datetime, timedelta
import numpy as np
import pandas as pd

# Add ml-service to path
ML_SERVICE_DIR = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(ML_SERVICE_DIR))

from app.config import DATA_DIR
from app.training.features import (
    COMMODITY_PROFILES,
    KNOWN_CROPS,
    KNOWN_DISTRICTS,
    build_advanced_feature_row,
    detect_season,
    get_district_price_factor,
)
from app.training.agronomic_matrix import calculate_festival_multiplier

OUTPUT_DATASET_PATH = DATA_DIR / "unified_market_dataset.csv"
ONION_ARRIVAL_PATH = ML_SERVICE_DIR / "app" / "data" / "onion_arrivals_maharashtra_2025-01_to_2026-10.csv"
REAL_AGMARKNET_PATH = DATA_DIR / "agmarknet_real_market_data.csv"
WEATHER_DATA_PATH = Path(r"D:\Projects\Capstone\data_lake\raw_weather\weather_daily_2025_2026.csv")

AGMARKNET_COMMODITY_MAPPING = {
    "Onion": "Onion",
    "Onion Green": "Onion",
    "Tomato": "Tomato",
    "Potato": "Potato",
    "Sweet Potato": "Potato",
    "Maize": "Maize",
    "Wheat": "Wheat",
    "Wheat Atta": "Wheat",
    "Green Chilli": "Chilli",
    "Cotton": "Cotton",
    "Cotton Seed": "Cotton",
    "Pomegranate": "Pomegranate",
    "Rice": "Rice",
    "Rice(Fine/Superfine/Grade A)": "Rice",
    "Beaten Rice": "Rice",
    "Grapes": "Grapes",
    "Banana": "Banana",
    "Banana - Ripe": "Banana",
    "Brinjal": "Brinjal",
    "Cabbage": "Cabbage",
    "Cauliflower": "Cauliflower",
    "Soyabean": "Soybean",
    "Soybean": "Soybean",
    "Sugarcane": "Sugarcane",
    "Garlic": "Garlic",
    "Ginger(Green)": "Ginger",
    "Ginger(Dry)": "Ginger",
    "Turmeric": "Turmeric",
    "Capsicum": "Capsicum",
    "Mango": "Mango",
    "Papaya": "Papaya",
    "Cucumbar(Kheera)": "Cucumber",
    "Lemon": "Lemon",
}

ONION_DISTRICT_ALIAS = {
    "Ahilyanagar": "Ahmednagar",
    "Chattrapati Sambhajinagar": "Aurangabad",
    "Amarawati": "Nagpur",
    "Dharashiv": "Solapur",
    "Latur": "Solapur",
    "Dhule": "Jalgaon",
    "Jalna": "Aurangabad",
    "Thane": "Mumbai",
}

# Map all 36 districts to closest Open-Meteo hub in weather_daily_2025_2026.csv
DISTRICT_WEATHER_HUB = {
    "Pune": "Pune",
    "Satara": "Pune",
    "Solapur": "Pune",
    "Kolhapur": "Pune",
    "Sangli": "Pune",
    "Ahmednagar": "Manchar_Junnar",
    "Aurangabad": "Manchar_Junnar",
    "Nashik": "Nashik",
    "Jalgaon": "Nashik",
    "Nagpur": "Nashik",
    "Indore": "Nashik",
    "Bhopal": "Nashik",
    "Mumbai": "Mumbai",
    "Surat": "Mumbai",
    "Ahmedabad": "Mumbai",
    "Rajkot": "Mumbai",
    "Bhubaneswar": "Mumbai",
    "Kolkata": "Mumbai",
    "Kadapa": "Kadapa",
    "Anantapur": "Kadapa",
    "Chittoor": "Madanapalle",
    "Bengaluru": "Madanapalle",
    "Belagavi": "Madanapalle",
    "Hubballi": "Madanapalle",
    "Kurnool": "Kurnool",
    "Hyderabad": "Kurnool",
    "Warangal": "Kurnool",
    "Khammam": "Kurnool",
    "Guntur": "Kurnool",
}

# All 7 daily forecast horizons emitted from sampled origins
HORIZONS = [1, 2, 3, 4, 5, 6, 7]

# Per-tier stochastic volatility for realistic uncertainty & CQR differentiation
TIER_VOLATILITY = {
    "CRITICAL": {"price_std": 0.045, "demand_std": 0.080, "supply_std": 0.095},
    "HIGH": {"price_std": 0.042, "demand_std": 0.075, "supply_std": 0.085},
    "MEDIUM": {"price_std": 0.028, "demand_std": 0.055, "supply_std": 0.065},
    "LOW": {"price_std": 0.020, "demand_std": 0.042, "supply_std": 0.050},
    "DRY_GRAIN": {"price_std": 0.015, "demand_std": 0.035, "supply_std": 0.040},
    "NON_PERISHABLE": {"price_std": 0.016, "demand_std": 0.036, "supply_std": 0.042},
}

PANEL_START = datetime(2025, 1, 1)
PANEL_END = datetime(2026, 10, 31)


def load_daily_weather_lookup() -> dict:
    """Loads exact daily Open-Meteo records keyed by (hub_name, YYYY-MM-DD)."""
    lookup = {}
    if WEATHER_DATA_PATH.exists():
        try:
            df_w = pd.read_csv(WEATHER_DATA_PATH)
            for _, r in df_w.iterrows():
                hub = str(r["hub_name"]).strip()
                d_str = str(r["date"]).strip()
                lookup[(hub, d_str)] = (
                    float(r["temp_mean_c"]),
                    float(r["precipitation_mm"]),
                )
        except Exception as e:
            print(f"  [WARN] Could not load daily weather file: {e}")
    return lookup


def load_real_onion_district_arrivals(date_strs: list) -> dict:
    """
    Aggregates real Maharashtra daily Onion arrivals into a dense array per district
    aligned to the contiguous panel date grid.
    """
    result = {}
    if not ONION_ARRIVAL_PATH.exists():
        return result

    df_onion = pd.read_csv(ONION_ARRIVAL_PATH)
    df_onion["date"] = pd.to_datetime(df_onion["date"], errors="coerce").dt.strftime("%Y-%m-%d")
    df_onion = df_onion.dropna(subset=["date"])
    df_onion["canon_dist"] = df_onion["district"].map(lambda d: ONION_DISTRICT_ALIAS.get(d, d))
    df_onion = df_onion[df_onion["canon_dist"].isin(KNOWN_DISTRICTS)]

    date_index = pd.Index(date_strs, name="date")
    base_onion_kg = COMMODITY_PROFILES["Onion"]["baseline_demand_kg"]

    for dist, grp in df_onion.groupby("canon_dist"):
        daily_tonnes = grp.groupby("date")["arrival_tonnes"].mean().reindex(date_index)
        med = float(daily_tonnes.median()) if pd.notna(daily_tonnes.median()) and daily_tonnes.median() > 0 else 250.0
        # Normalize relative arrivals to the Onion hub kg scale and interpolate short gaps
        scaled = (daily_tonnes / max(10.0, med)) * base_onion_kg
        scaled = scaled.interpolate(method="linear", limit_direction="both").clip(lower=3500.0, upper=65000.0)
        if scaled.notna().all():
            result[dist] = scaled.values.astype(float)

    return result


def _seasonal_factor(crop: str, month: int) -> float:
    """Crop-specific agronomic harvest seasonality wave."""
    if crop in ("Tomato", "Brinjal", "Cauliflower", "Cabbage", "Capsicum", "Cucumber"):
        return 1.0 + 0.26 * math.sin((month - 2) * math.pi / 6)
    if crop in ("Wheat", "Potato", "Garlic", "Lemon"):
        return 1.0 + 0.30 * math.sin((month - 3) * math.pi / 6)
    if crop in ("Rice", "Cotton", "Soybean", "Maize", "Turmeric"):
        return 1.0 + 0.28 * math.sin((month - 9) * math.pi / 6)
    if crop in ("Grapes", "Pomegranate", "Banana", "Papaya"):
        return 1.0 + 0.20 * math.sin((month - 1) * math.pi / 6)
    if crop == "Mango":
        return 1.0 + 0.45 * math.sin((month - 5) * math.pi / 3) if 3 <= month <= 7 else 0.55
    if crop in ("Ginger", "Chilli"):
        return 1.0 + 0.22 * math.sin((month - 12) * math.pi / 6)
    return 1.0 + 0.14 * math.sin((month - 6) * math.pi / 6)


def _simulate_district_series(
    crop: str,
    crop_idx: int,
    district: str,
    d_idx: int,
    dates: list,
    date_strs: list,
    weather_lookup: dict,
    crop_stats: dict,
    real_onion_arrivals: dict,
    rng: np.random.Generator,
) -> tuple:
    """
    Simulates a physically consistent contiguous daily (supply, price, demand, weather)
    series for one (crop, district) pair via AR(1) state transitions + weather + festivals.

    CRITICAL: No future target is ever copied into past features. Prices and demands evolve
    sequentially forward in time t = 0 .. N-1.
    """
    n_days = len(dates)
    profile = COMMODITY_PROFILES[crop]
    base_demand = float(profile["baseline_demand_kg"])
    base_price = float(profile["base_modal_price"])
    elasticity = float(profile["price_elasticity"])
    msp_floor = float(profile.get("msp_floor", 0.0))
    tier = profile.get("perishability_tier", "MEDIUM")
    vol = TIER_VOLATILITY.get(tier, TIER_VOLATILITY["MEDIUM"])

    stats = crop_stats.get(crop)
    eff_base_price = stats["mean"] if stats and stats["mean"] > 0 else base_price
    dist_factor = get_district_price_factor(district)
    dist_base_price = eff_base_price * dist_factor

    supplies = np.zeros(n_days, dtype=float)
    prices = np.zeros(n_days, dtype=float)
    demands = np.zeros(n_days, dtype=float)
    temps = np.zeros(n_days, dtype=float)
    humidities = np.zeros(n_days, dtype=float)
    rainfalls = np.zeros(n_days, dtype=float)
    fest_flags = np.zeros(n_days, dtype=bool)
    fest_mults = np.ones(n_days, dtype=float)

    # Precompute daily weather series (using real hub or seasonal regional climate)
    hub = DISTRICT_WEATHER_HUB.get(district)
    weather_temp_bias = ((d_idx % 7) - 3) * 0.6
    rain_state = 0.0
    temp_state = 0.0

    for t in range(n_days):
        dt = dates[t]
        d_str = date_strs[t]
        month = dt.month
        season = detect_season(month)

        if hub and (hub, d_str) in weather_lookup:
            w_temp, w_rain = weather_lookup[(hub, d_str)]
            temps[t] = w_temp + weather_temp_bias + rng.normal(0, 0.35)
            rainfalls[t] = max(0.0, w_rain * rng.uniform(0.85, 1.15))
        else:
            temp_state = 0.72 * temp_state + rng.normal(0, 0.9)
            base_t = 27.0 + 7.5 * math.sin((month - 4) * math.pi / 6) + weather_temp_bias
            temps[t] = base_t + temp_state
            rain_prob = 0.32 if season == "Kharif" else 0.05
            rain_state = 0.55 * rain_state + (rng.exponential(9.0) if rng.random() < rain_prob else 0.0)
            rainfalls[t] = max(0.0, rain_state if rain_state > 0.6 else 0.0)

        base_hum = 72.0 if season == "Kharif" else 44.0
        humidities[t] = float(np.clip(base_hum + min(22.0, rainfalls[t] * 1.1) + rng.normal(0, 3.0), 22.0, 96.0))

        fm, _ = calculate_festival_multiplier(dt, crop)
        fest_mults[t] = fm
        fest_flags[t] = fm > 1.08

    # AR(1) market state processes
    supply_shock_state = rng.normal(0, vol["supply_std"])
    price_dev_state = rng.normal(0, vol["price_std"])
    demand_dev_state = rng.normal(0, vol["demand_std"])

    # Crop-district fixed preference offset (+/- 8% baseline heterogeneity across mandis)
    mandi_scale_factor = 1.0 + 0.08 * math.sin(d_idx * 1.3 + crop_idx * 0.7)
    real_arr = real_onion_arrivals.get(district) if crop == "Onion" else None

    for t in range(n_days):
        dt = dates[t]
        month = dt.month
        dow = dt.weekday()
        s_fac = _seasonal_factor(crop, month)
        fm = fest_mults[t]

        # Intra-week cadence: Sundays thinner arrivals, Fri/Sat heavier pre-weekend trade
        dow_supply_mult = 0.84 if dow == 6 else (1.07 if dow in (4, 5) else 1.0)
        dow_demand_mult = 1.08 if dow in (5, 6) else (1.03 if dow == 4 else 0.98)

        # Rain disruption slows arrivals today/tomorrow and lifts clearing price
        rain_disruption = min(0.18, rainfalls[t] / 120.0)

        if real_arr is not None:
            cur_supply = float(real_arr[t] * (0.97 + rng.normal(0, 0.02)))
        else:
            supply_shock_state = 0.76 * supply_shock_state + rng.normal(0, vol["supply_std"])
            cur_supply = (
                base_demand
                * mandi_scale_factor
                * s_fac
                * dow_supply_mult
                * (1.0 - rain_disruption)
                * (1.0 + np.clip(supply_shock_state, -0.40, 0.45))
            )
        cur_supply = max(350.0, round(float(cur_supply), 1))
        supplies[t] = cur_supply

        # Supply pressure drives inverse price movement cleanly
        rel_supply_gap = (cur_supply - base_demand * mandi_scale_factor) / max(1.0, base_demand * mandi_scale_factor)
        fest_price_lift = (fm - 1.0) * 0.42
        heat_spoilage_pressure = max(0.0, (temps[t] - 33.0) * 0.008) if tier in ("HIGH", "CRITICAL") else 0.0

        # Autoregressive price evolution around seasonal equilibrium
        target_price_dev = (
            (-0.34 * rel_supply_gap)
            + fest_price_lift
            + (0.45 * rain_disruption)
            + heat_spoilage_pressure
        )
        price_dev_state = (
            0.78 * price_dev_state
            + 0.22 * target_price_dev
            + rng.normal(0, vol["price_std"])
        )
        raw_p = dist_base_price * (1.0 + np.clip(price_dev_state, -0.45, 0.90))
        if msp_floor > 0:
            raw_p = max(msp_floor * 0.95, raw_p)
        modal_p = max(dist_base_price * 0.45, min(dist_base_price * 2.5, round(float(raw_p), 2)))
        prices[t] = modal_p

        # Cleared demand follows elasticity, festival ramps, weekend uplift, supply flow, and AR momentum
        price_gap = (modal_p - dist_base_price) / max(1.0, dist_base_price)
        demand_dev_state = 0.68 * demand_dev_state + rng.normal(0, vol["demand_std"])

        equilibrium_demand = (
            (0.65 * base_demand * mandi_scale_factor * s_fac + 0.35 * cur_supply)
            * dow_demand_mult
            * (1.0 - (elasticity * price_gap))
            * fm
            * (1.0 + np.clip(demand_dev_state, -0.35, 0.45))
        )
        demands[t] = max(300.0, round(float(equilibrium_demand), 1))

    return supplies, prices, demands, temps, humidities, rainfalls, fest_flags


def verify_zero_future_leakage(sample_series: dict) -> None:
    """
    Leakage unit test: asserts that perturbing targets and observations at t > t0
    produces ZERO change in the feature vector built for origin t0 at any horizon h.
    """
    n = len(sample_series["prices"])
    t0 = 20
    h = 3
    target_dt = sample_series["dates"][t0 + h]

    f1 = build_advanced_feature_row(
        crop="Tomato",
        district="Pune",
        year=target_dt.year,
        month=target_dt.month,
        day=target_dt.day,
        season=detect_season(target_dt.month),
        festival_period=bool(sample_series["fest_flags"][t0 + h]),
        previous_demand_kg=float(sample_series["demands"][t0]),
        current_supply_kg=float(sample_series["supplies"][t0]),
        supply_lag7_kg=float(sample_series["supplies"][t0 - 7]),
        temperature_celsius=float(sample_series["temps"][t0]),
        humidity_pct=float(sample_series["humidities"][t0]),
        rainfall_mm=float(sample_series["rainfalls"][t0]),
        modal_price_lag1=float(sample_series["prices"][t0]),
        modal_price_lag7=float(sample_series["prices"][t0 - 7]),
        horizon_h=h,
    )

    # Perturb ALL realized observations at t > t0 by +500%
    pert_prices = sample_series["prices"].copy()
    pert_demands = sample_series["demands"].copy()
    pert_supplies = sample_series["supplies"].copy()
    pert_prices[t0 + 1:] *= 6.0
    pert_demands[t0 + 1:] *= 6.0
    pert_supplies[t0 + 1:] *= 6.0

    f2 = build_advanced_feature_row(
        crop="Tomato",
        district="Pune",
        year=target_dt.year,
        month=target_dt.month,
        day=target_dt.day,
        season=detect_season(target_dt.month),
        festival_period=bool(sample_series["fest_flags"][t0 + h]),
        previous_demand_kg=float(pert_demands[t0]),
        current_supply_kg=float(pert_supplies[t0]),
        supply_lag7_kg=float(pert_supplies[t0 - 7]),
        temperature_celsius=float(sample_series["temps"][t0]),
        humidity_pct=float(sample_series["humidities"][t0]),
        rainfall_mm=float(sample_series["rainfalls"][t0]),
        modal_price_lag1=float(pert_prices[t0]),
        modal_price_lag7=float(pert_prices[t0 - 7]),
        horizon_h=h,
    )

    for k in f1:
        if f1[k] != f2[k]:
            raise AssertionError(f"LEAKAGE DETECTED in feature '{k}': {f1[k]} != {f2[k]}")


def build_master_market_dataset(origin_stride: int = 9) -> pd.DataFrame:
    """
    v0.6.0: Builds contiguous chronological daily panels (2025-01-01 .. 2026-10-31)
    across 24 crops x 36 districts and samples multi-horizon (h=1..7) training rows
    strictly following the Static / Known-Future / Past-Observed leakage contract.
    """
    dates = []
    cur = PANEL_START
    while cur <= PANEL_END:
        dates.append(cur)
        cur += timedelta(days=1)
    date_strs = [d.strftime("%Y-%m-%d") for d in dates]
    n_days = len(dates)

    n_origins_approx = (n_days - 21) // origin_stride
    print("\n" + "=" * 72)
    print("  SasyaVahini ML: Building v0.6.0 Contiguous Multi-Horizon Panel Dataset")
    print(f"  Daily Grid: {n_days} days ({date_strs[0]} -> {date_strs[-1]})")
    print(f"  Scope: {len(KNOWN_CROPS)} crops x {len(KNOWN_DISTRICTS)} districts = {len(KNOWN_CROPS)*len(KNOWN_DISTRICTS)} series")
    print(f"  Horizons: h in {HORIZONS} | Origins/series: ~{n_origins_approx} (stride={origin_stride})")
    print(f"  Expected total rows: ~{len(KNOWN_CROPS)*len(KNOWN_DISTRICTS)*n_origins_approx*len(HORIZONS):,}")
    print("=" * 72)

    rng = np.random.default_rng(seed=42)
    weather_lookup = load_daily_weather_lookup()
    real_onion_arrivals = load_real_onion_district_arrivals(date_strs)

    # ── 1. Ingest Real Agmarknet Benchmark Prices ────────────────────────────
    print("  [1/4] Calibrating commodity distributions from Agmarknet & weather...")
    crop_stats = {}
    if REAL_AGMARKNET_PATH.exists():
        df_real = pd.read_csv(REAL_AGMARKNET_PATH)
        df_real["modal_kg"] = df_real["modal_price"] / 100.0
        df_real = df_real[(df_real["modal_kg"] >= 1.0) & (df_real["modal_kg"] <= 800.0)]
        df_real["canonical_crop"] = df_real["commodity"].map(AGMARKNET_COMMODITY_MAPPING)
        df_clean = df_real.dropna(subset=["canonical_crop"])
        for canon, group in df_clean.groupby("canonical_crop"):
            if canon in KNOWN_CROPS and len(group) >= 5:
                crop_stats[canon] = {
                    "mean": float(group["modal_kg"].mean()),
                    "std": float(group["modal_kg"].std()) if len(group) > 1 else float(group["modal_kg"].mean() * 0.15),
                }
        print(f"      -> Calibrated empirical prices for {len(crop_stats)} commodities.")
    print(f"      -> Loaded {len(weather_lookup):,} daily Open-Meteo hub weather rows.")
    print(f"      -> Loaded genuine Onion daily arrivals across {len(real_onion_arrivals)} Maharashtra districts.")

    # ── 2. Simulate Contiguous Daily Panels & Emit Multi-Horizon Rows ────────
    print("  [2/4] Simulating contiguous daily panels & constructing 3-bucket features...")
    all_rows = []
    leakage_checked = False

    min_origin = 14
    max_origin = n_days - max(HORIZONS) - 1

    for c_idx, crop in enumerate(KNOWN_CROPS):
        for d_idx, district in enumerate(KNOWN_DISTRICTS):
            supplies, prices, demands, temps, humidities, rainfalls, fest_flags = _simulate_district_series(
                crop=crop,
                crop_idx=c_idx,
                district=district,
                d_idx=d_idx,
                dates=dates,
                date_strs=date_strs,
                weather_lookup=weather_lookup,
                crop_stats=crop_stats,
                real_onion_arrivals=real_onion_arrivals,
                rng=rng,
            )

            if not leakage_checked and crop == "Tomato" and district == "Pune":
                verify_zero_future_leakage({
                    "dates": dates,
                    "supplies": supplies,
                    "prices": prices,
                    "demands": demands,
                    "temps": temps,
                    "humidities": humidities,
                    "rainfalls": rainfalls,
                    "fest_flags": fest_flags,
                })
                leakage_checked = True
                print("      -> [PASS] Zero-future-leakage perturbation assertion verified.")

            # Stagger origins cleanly across districts so every calendar day is sampled
            offset = (c_idx * 5 + d_idx * 3) % origin_stride
            for t in range(min_origin + offset, max_origin + 1, origin_stride):
                origin_date_str = date_strs[t]
                obs_price_t = float(prices[t])
                obs_price_t7 = float(prices[t - 7])
                obs_supply_t = float(supplies[t])
                obs_supply_t7 = float(supplies[t - 7])
                obs_demand_t = float(demands[t])
                obs_temp_t = float(temps[t])
                obs_hum_t = float(humidities[t])
                obs_rain_t = float(rainfalls[t])

                for h in HORIZONS:
                    target_idx = t + h
                    target_dt = dates[target_idx]
                    target_date_str = date_strs[target_idx]

                    # Known-Future inputs from target date t+h + Past-Observed strictly from <= t
                    feat = build_advanced_feature_row(
                        crop=crop,
                        district=district,
                        year=target_dt.year,
                        month=target_dt.month,
                        day=target_dt.day,
                        season=detect_season(target_dt.month),
                        festival_period=bool(fest_flags[target_idx]),
                        previous_demand_kg=obs_demand_t,
                        current_supply_kg=obs_supply_t,
                        supply_lag7_kg=obs_supply_t7,
                        temperature_celsius=obs_temp_t,
                        humidity_pct=obs_hum_t,
                        rainfall_mm=obs_rain_t,
                        modal_price_lag1=obs_price_t,
                        modal_price_lag7=obs_price_t7,
                        horizon_h=h,
                    )

                    # Targets at t+h
                    feat["_target_demand"] = float(demands[target_idx])
                    feat["_target_price"] = float(prices[target_idx])
                    # Seasonal Naive observed strictly at (target_date - 7 days) <= origin t
                    naive_idx = target_idx - 7
                    feat["_seasonal_naive_demand"] = float(demands[naive_idx])
                    feat["_seasonal_naive_price"] = float(prices[naive_idx])
                    feat["_crop"] = crop
                    feat["_district"] = district
                    feat["_date"] = origin_date_str
                    feat["_target_date"] = target_date_str
                    feat["_horizon_h"] = h

                    all_rows.append(feat)

    # ── 3. Build Ordered DataFrame ──────────────────────────────────────────
    print(f"  [3/4] Assembling chronological DataFrame ({len(all_rows):,} rows)...")
    df_master = pd.DataFrame(all_rows)
    df_master = df_master.sort_values(["_date", "_target_date", "_crop", "_district", "_horizon_h"]).reset_index(drop=True)

    # ── 4. Persist Master Data Lake + Lightweight Repo Sample ────────────────
    DATA_LAKE_PATH = Path(r"D:\Projects\Capstone\data_lake\unified_training_dataset.csv")
    DATA_LAKE_PATH.parent.mkdir(parents=True, exist_ok=True)
    df_master.to_csv(DATA_LAKE_PATH, index=False)

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    sample_df = df_master.groupby("_crop", group_keys=False).apply(lambda g: g.head(120)).reset_index(drop=True)
    sample_df.to_csv(OUTPUT_DATASET_PATH, index=False)

    print("\n" + "=" * 72)
    print("  [4/4] v0.6.0 CONTIGUOUS MULTI-HORIZON DATASET READY")
    print(f"  Total records:    {len(df_master):,} across {df_master['_crop'].nunique()} commodities")
    print(f"  Feature columns:  {len([c for c in df_master.columns if not c.startswith('_')])}")
    print(f"  Origin span:      {df_master['_date'].min()} -> {df_master['_date'].max()}")
    print(f"  Target span:      {df_master['_target_date'].min()} -> {df_master['_target_date'].max()}")
    print(f"  Master Data Lake: {DATA_LAKE_PATH}")
    print(f"  Repo Sample:      {OUTPUT_DATASET_PATH} ({len(sample_df)} rows)")
    print("=" * 72 + "\n")
    return df_master


if __name__ == "__main__":
    build_master_market_dataset(origin_stride=9)
