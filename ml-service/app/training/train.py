"""
SasyaVahini ML — v0.7.0 Multi-Principle Chronological Quantile & Price Pipeline

Upgrades:
  - Ingests the 2.18M-row real multi-principle dataset (Parquet Data Lake -> CSV fallback)
  - Price model trains on causal log-return target: ln((P_{t+h} + 1) / (P_t + 1)) with L1 loss
    to directly minimize relative error (MAPE) across 2003-2026 inflation regimes
  - Demand quantile models (P10, P50, P90) train on real positive daily arrival pairs (>1.45M rows)
    using log-relative target: ln((Q_{t+h} + 100) / max(100, arrival_ema_28d))
  - Recency sample weighting on Train split only (strictly unweighted Cal/Test)
  - 5-fold chronological Walk-Forward CV + target-date embargo Train/Cal/Test split
  - Dual naive benchmarking (Persistence P_t AND 7-Day Seasonal Naive P_{t+h-7})
  - Per-(tier, horizon_h) Conformalized Quantile Regression (CQR) calibration (~80% coverage)
"""

from __future__ import annotations

import json
import os
import sys
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Tuple

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from app.config import (
    ARTIFACTS_DIR,
    CQR_OFFSETS_PATH,
    DATA_DIR,
    DEMAND_MODEL_PATH,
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
    KNOWN_CROPS,
    get_feature_column_names,
)

VOLATILITY_TIERS = {
    crop: prof.get("perishability_tier", "MEDIUM")
    for crop, prof in COMMODITY_PROFILES.items()
}

DATA_LAKE_PARQUET = Path(r"D:\Projects\Capstone\data_lake\unified_training_dataset.parquet")
DATA_LAKE_CSV = Path(r"D:\Projects\Capstone\data_lake\unified_training_dataset.csv")


def load_dataset() -> Tuple[pd.DataFrame, str]:
    """Load the v0.7.0 multi-principle dataset from Data Lake Parquet/CSV or repo sample."""
    if DATA_LAKE_PARQUET.exists():
        print(f"  [OK] Loading Parquet Data Lake: {DATA_LAKE_PARQUET.name}")
        df = pd.read_parquet(DATA_LAKE_PARQUET)
        src = "DATA_LAKE_PARQUET"
    elif DATA_LAKE_CSV.exists():
        print(f"  [OK] Loading CSV Data Lake: {DATA_LAKE_CSV.name}")
        df = pd.read_csv(DATA_LAKE_CSV)
        src = "DATA_LAKE_CSV"
    else:
        in_repo = DATA_DIR / "unified_market_dataset.csv"
        if not in_repo.exists():
            raise FileNotFoundError("No dataset found. Run build_training_dataset.py first.")
        print(f"  [OK] Loading in-repo sample dataset: {in_repo.name}")
        df = pd.read_csv(in_repo)
        src = "IN_REPO_SAMPLE"

    print(
        f"  [OK] Loaded {len(df):,} rows | Crops: {df['_crop'].nunique()} | "
        f"Dates: {df['_date'].min()} -> {df['_date'].max()}"
    )
    return df, src


def pinball_loss(y_true: np.ndarray, y_pred: np.ndarray, quantile: float) -> float:
    """Calculate quantile regression pinball loss."""
    diff = y_true - y_pred
    return float(np.mean(np.maximum(quantile * diff, (quantile - 1.0) * diff)))


def wape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """Weighted Absolute Percentage Error: sum(|y - yhat|) / sum(|y|)."""
    return float(np.sum(np.abs(y_true - y_pred)) / max(1.0, np.sum(np.abs(y_true))))


def weighted_quantile_loss(y_true: np.ndarray, predictions: dict) -> float:
    """Normalized Weighted Quantile Loss averaged over P10, P50, P90."""
    denom = max(1.0, float(np.sum(np.abs(y_true))))
    total_wql = 0.0
    for q_label, q in [("p10", 0.10), ("p50", 0.50), ("p90", 0.90)]:
        y_pred = np.asarray(predictions[q_label], dtype=float)
        diff = y_true - y_pred
        pl = np.mean(np.maximum(q * diff, (q - 1.0) * diff)) * len(y_true)
        total_wql += float(2.0 * pl / denom)
    return round(total_wql / 3.0, 4)


def safe_mape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    """Calculate MAPE safely ignoring non-positive targets."""
    mask = y_true > 0
    if not np.any(mask):
        return 0.0
    return float(np.mean(np.abs(y_true[mask] - y_pred[mask]) / y_true[mask]) * 100.0)


def compute_cqr_offsets(
    y_cal_rel: np.ndarray,
    p10_cal: np.ndarray,
    p90_cal: np.ndarray,
    tiers_cal: np.ndarray,
    horizons_cal: Optional[np.ndarray] = None,
    alpha: float = 0.20,
) -> Dict[object, Tuple[float, float]]:
    """
    Compute finite-sample Conformalized Quantile Regression (CQR) offsets per (tier, horizon_h)
    as well as tier-level and global fallbacks for guaranteed ~80% coverage across horizons.
    """
    def _q_pair(y: np.ndarray, lo: np.ndarray, hi: np.ndarray) -> Tuple[float, float]:
        n = len(y)
        if n < 20:
            return (0.0, 0.0)
        e_lo = lo - y
        e_hi = y - hi
        q_lvl = min(0.99, np.ceil((n + 1) * (1.0 - alpha / 2.0)) / n)
        return (round(float(np.quantile(e_lo, q_lvl)), 6), round(float(np.quantile(e_hi, q_lvl)), 6))

    offsets: Dict[object, Tuple[float, float]] = {}
    offsets["__global__"] = _q_pair(y_cal_rel, p10_cal, p90_cal)

    for tier in np.unique(tiers_cal):
        t_mask = tiers_cal == tier
        offsets[str(tier)] = _q_pair(y_cal_rel[t_mask], p10_cal[t_mask], p90_cal[t_mask])
        if horizons_cal is not None:
            for h in np.unique(horizons_cal[t_mask]):
                th_mask = t_mask & (horizons_cal == h)
                if np.sum(th_mask) >= 40:
                    offsets[(str(tier), int(h))] = _q_pair(
                        y_cal_rel[th_mask], p10_cal[th_mask], p90_cal[th_mask]
                    )
                else:
                    offsets[(str(tier), int(h))] = offsets[str(tier)]
    return offsets


def apply_cqr_bounds(
    p10: np.ndarray,
    p50: np.ndarray,
    p90: np.ndarray,
    tiers: np.ndarray,
    cqr_offsets: Dict[object, Tuple[float, float]],
    horizons: Optional[np.ndarray] = None,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Apply (tier, horizon) or tier-level CQR shifts and enforce monotonicity p10 <= p50 <= p90."""
    n = len(p50)
    adj_p10 = np.array(p10, dtype=np.float64)
    adj_p50 = np.array(p50, dtype=np.float64)
    adj_p90 = np.array(p90, dtype=np.float64)
    global_off = cqr_offsets.get("__global__", (0.0, 0.0))

    if horizons is not None:
        keys = [(str(t), int(h)) for t, h in zip(tiers, horizons)]
        for i, k in enumerate(keys):
            q_lo, q_hi = cqr_offsets.get(k, cqr_offsets.get(k[0], global_off))
            adj_p10[i] -= q_lo
            adj_p90[i] += q_hi
    else:
        for tier in np.unique(tiers):
            q_lo, q_hi = cqr_offsets.get(str(tier), global_off)
            mask = tiers == tier
            adj_p10[mask] -= q_lo
            adj_p90[mask] += q_hi

    adj_p10 = np.minimum(adj_p10, adj_p50)
    adj_p90 = np.maximum(adj_p90, adj_p50)
    return adj_p10, adj_p50, adj_p90


def get_seasonal_naive_demand(df: pd.DataFrame) -> np.ndarray:
    """Return strictly causal 7-day Seasonal Naive baseline demand."""
    if "_seasonal_naive_demand" in df.columns:
        return df["_seasonal_naive_demand"].to_numpy(dtype=np.float64)
    return df["supply_lag7_kg"].to_numpy(dtype=np.float64)


def _compute_recency_weights(date_series: pd.Series, half_life_years: float = 4.0) -> np.ndarray:
    """Compute causal training sample weights emphasizing recent agricultural regimes."""
    years = pd.to_numeric(date_series.astype(str).str.slice(0, 4), errors="coerce").fillna(2020.0).to_numpy(dtype=np.float64)
    years += (pd.to_numeric(date_series.astype(str).str.slice(5, 7), errors="coerce").fillna(6.0).to_numpy(dtype=np.float64) - 1.0) / 12.0
    max_yr = float(np.max(years))
    decay = np.log(2.0) / max(1.0, half_life_years)
    return np.clip(np.exp(-decay * np.maximum(0.0, max_yr - years)), 0.15, 1.0)


def _select_balanced_train_indices(
    df: pd.DataFrame,
    mask: pd.Series,
    max_pre2020: int = 180_000,
    seed: int = 42,
) -> np.ndarray:
    """
    Keep 100% of >= 2020 and specialty horticulture training rows while deterministically
    subsampling massive 2003-2019 grain rows so tree histograms represent modern markets
    cleanly without losing multi-decade climatic relationships.
    """
    idx_all = np.flatnonzero(mask.to_numpy())
    if len(idx_all) <= max_pre2020 + 250_000:
        return idx_all
    dates = df["_date"].iloc[idx_all].astype(str)
    is_recent = (dates >= "2020-01-01").to_numpy()
    idx_recent = idx_all[is_recent]
    idx_old = idx_all[~is_recent]
    if len(idx_old) > max_pre2020:
        rng = np.random.default_rng(seed)
        idx_old = np.sort(rng.choice(idx_old, size=max_pre2020, replace=False))
    return np.sort(np.concatenate([idx_old, idx_recent]))


def _decode_demand_log_rel(log_rel: np.ndarray, anchor: np.ndarray) -> np.ndarray:
    """Decode log-relative prediction back to positive kg volume."""
    return np.maximum(10.0, anchor * np.exp(np.clip(log_rel, -3.5, 3.5)) - 100.0)


def _decode_price_log_ret(log_ret: np.ndarray, spot_price: np.ndarray) -> np.ndarray:
    """Decode log-return prediction back to ₹/kg."""
    return np.clip((spot_price + 1.0) * np.exp(np.clip(log_ret, -1.5, 1.5)) - 1.0, 1.0, 900.0)


def walk_forward_cv(
    df: pd.DataFrame,
    feature_cols: List[str],
    n_splits: int = 5,
    embargo_days: int = 7,
) -> Dict[str, object]:
    """
    Chronological Walk-Forward Cross-Validation evaluating both Price & Demand
    on recent non-overlapping test windows strictly against Persistence & Seasonal Naive.
    """
    print("\n  " + "-" * 72)
    print(f"  [WALK-FORWARD CV] Running {n_splits}-fold Chronological Evaluation ({embargo_days}d embargo)")
    print("  " + "-" * 72)

    df_sorted = df.sort_values(["_date", "_target_date"]).reset_index(drop=True)
    # Build 5 chronological validation end dates inside 2025-11 -> 2026-09 where both price & arrival exist
    # (or fall back dynamically for small repo sample datasets).
    unique_dates = np.sort(df_sorted["_date"].unique())
    dem_valid = df_sorted[(df_sorted["_target_demand"] > 0) & (df_sorted["_persistence_demand"] > 0)]
    if len(unique_dates) > 365 and (df_sorted["_date"] >= "2025-12-01").sum() > 20000:
        fold_boundaries = [
            ("2025-12-01", "2026-01-15"),
            ("2026-01-23", "2026-03-01"),
            ("2026-03-09", "2026-04-20"),
            ("2026-04-28", "2026-06-25"),
            ("2026-07-03", "2026-10-16"),
        ][:n_splits]
    else:
        n_dates = len(unique_dates)
        step = max(2, n_dates // (n_splits + 2))
        fold_boundaries = []
        for k in range(n_splits):
            s_idx = min(n_dates - 2, max(1, (k + 2) * step))
            e_idx = min(n_dates - 1, s_idx + step)
            if s_idx < e_idx:
                fold_boundaries.append((str(unique_dates[s_idx]), str(unique_dates[e_idx])))

    fold_results: List[dict] = []
    for f_idx, (val_start, val_end) in enumerate(fold_boundaries, 1):
        val_start_dt = pd.Timestamp(val_start)
        tr_cutoff = (val_start_dt - pd.Timedelta(days=embargo_days)).strftime("%Y-%m-%d")

        tr_mask = (df_sorted["_target_date"] < val_start) & (df_sorted["_date"] <= tr_cutoff)
        va_mask = (df_sorted["_date"] >= val_start) & (df_sorted["_date"] < val_end)

        # Demand subset (strictly real arrival pairs)
        d_tr_mask = tr_mask & (df_sorted["_target_demand"] > 0) & (df_sorted["_persistence_demand"] > 0)
        d_va_mask = va_mask & (df_sorted["_target_demand"] > 0) & (df_sorted["_persistence_demand"] > 0)

        # Price subset (strictly real modal price pairs)
        p_tr_mask = tr_mask & df_sorted["_target_price"].notna() & (df_sorted["_persistence_price"] >= 1.0)
        p_va_mask = va_mask & df_sorted["_target_price"].notna() & (df_sorted["_persistence_price"] >= 1.0)

        if d_tr_mask.sum() < 200 or d_va_mask.sum() < 100 or p_tr_mask.sum() < 200 or p_va_mask.sum() < 100:
            continue

        # Demand Fold (100% recent >= 2020 + stratified pre-2020 grain anchor for fast unbiased CV)
        d_tr_idx = _select_balanced_train_indices(df_sorted, d_tr_mask, max_pre2020=120_000, seed=42 + f_idx)
        X_d_tr = df_sorted.iloc[d_tr_idx][feature_cols].to_numpy(dtype=np.float32)
        anch_d_tr = np.maximum(100.0, df_sorted.iloc[d_tr_idx]["arrival_ema_28d"].to_numpy(dtype=np.float64))
        y_d_tr = np.log((df_sorted.iloc[d_tr_idx]["_target_demand"].to_numpy(dtype=np.float64) + 100.0) / anch_d_tr)
        w_d_tr = _compute_recency_weights(df_sorted.iloc[d_tr_idx]["_date"])

        X_d_va = df_sorted.loc[d_va_mask, feature_cols].to_numpy(dtype=np.float32)
        anch_d_va = np.maximum(100.0, df_sorted.loc[d_va_mask, "arrival_ema_28d"].to_numpy(dtype=np.float64))
        y_d_va_raw = df_sorted.loc[d_va_mask, "_target_demand"].to_numpy(dtype=np.float64)
        p_naive_d = df_sorted.loc[d_va_mask, "_persistence_demand"].to_numpy(dtype=np.float64)
        s_naive_d = df_sorted.loc[d_va_mask, "_seasonal_naive_demand"].to_numpy(dtype=np.float64)

        m_d = HistGradientBoostingRegressor(
            loss="quantile", quantile=0.50,
            max_iter=110, max_leaf_nodes=48, min_samples_leaf=60,
            learning_rate=0.06, early_stopping=False, random_state=42,
        )
        m_d.fit(X_d_tr, y_d_tr, sample_weight=w_d_tr)
        pred_d = _decode_demand_log_rel(m_d.predict(X_d_va), anch_d_va)
        d_wape = wape(y_d_va_raw, pred_d)
        d_pwape = wape(y_d_va_raw, p_naive_d)
        d_swape = wape(y_d_va_raw, s_naive_d)

        # Price Fold
        p_tr_idx = _select_balanced_train_indices(df_sorted, p_tr_mask, max_pre2020=150_000, seed=100 + f_idx)
        X_p_tr = df_sorted.iloc[p_tr_idx][feature_cols].to_numpy(dtype=np.float32)
        spot_p_tr = np.maximum(1.0, df_sorted.iloc[p_tr_idx]["modal_price_lag1"].to_numpy(dtype=np.float64))
        y_p_tr = np.log((df_sorted.iloc[p_tr_idx]["_target_price"].to_numpy(dtype=np.float64) + 1.0) / (spot_p_tr + 1.0))
        w_p_tr = _compute_recency_weights(df_sorted.iloc[p_tr_idx]["_date"])

        X_p_va = df_sorted.loc[p_va_mask, feature_cols].to_numpy(dtype=np.float32)
        spot_p_va = np.maximum(1.0, df_sorted.loc[p_va_mask, "modal_price_lag1"].to_numpy(dtype=np.float64))
        y_p_va_raw = df_sorted.loc[p_va_mask, "_target_price"].to_numpy(dtype=np.float64)
        s_naive_p = df_sorted.loc[p_va_mask, "_seasonal_naive_price"].to_numpy(dtype=np.float64)

        m_p = HistGradientBoostingRegressor(
            loss="absolute_error",
            max_iter=110, max_leaf_nodes=48, min_samples_leaf=60,
            learning_rate=0.06, early_stopping=False, random_state=42,
        )
        m_p.fit(X_p_tr, y_p_tr, sample_weight=w_p_tr)
        pred_p = _decode_price_log_ret(m_p.predict(X_p_va), spot_p_va)

        p_mape = safe_mape(y_p_va_raw, pred_p)
        p_pmape = safe_mape(y_p_va_raw, spot_p_va)
        p_smape = safe_mape(y_p_va_raw, s_naive_p)

        fold_results.append({
            "fold": f_idx,
            "val_window": f"{val_start}..{val_end}",
            "demand_wape": round(d_wape, 4),
            "demand_pers_wape": round(d_pwape, 4),
            "demand_seas_wape": round(d_swape, 4),
            "price_mape": round(p_mape, 2),
            "price_pers_mape": round(p_pmape, 2),
            "price_seas_mape": round(p_smape, 2),
        })
        print(
            f"  Fold {f_idx} ({val_start}..{val_end}) | "
            f"Dem WAPE: {d_wape:.4f} (Pers {d_pwape:.4f}, Seas7 {d_swape:.4f}) | "
            f"Price MAPE: {p_mape:.2f}% (Pers {p_pmape:.2f}%, Seas7 {p_smape:.2f}%)"
        )

    avg_d_wape = round(float(np.mean([r["demand_wape"] for r in fold_results])), 4) if fold_results else 0.0
    avg_s_wape = round(float(np.mean([r["demand_seas_wape"] for r in fold_results])), 4) if fold_results else 0.0
    avg_p_mape = round(float(np.mean([r["price_mape"] for r in fold_results])), 2) if fold_results else 0.0
    avg_p_pmape = round(float(np.mean([r["price_pers_mape"] for r in fold_results])), 2) if fold_results else 0.0

    print("  " + "-" * 72)
    return {
        "cv_folds": fold_results,
        "avg_model_wape": avg_d_wape,
        "avg_naive_wape": avg_s_wape,
        "avg_price_mape": avg_p_mape,
        "avg_pers_price_mape": avg_p_pmape,
    }


def _fit_quantile_gbdt(
    X_tr: np.ndarray,
    y_tr: np.ndarray,
    sample_weight: np.ndarray,
    quantile: float,
) -> HistGradientBoostingRegressor:
    model = HistGradientBoostingRegressor(
        loss="quantile",
        quantile=quantile,
        max_iter=200,
        max_leaf_nodes=63,
        learning_rate=0.05,
        min_samples_leaf=70,
        max_bins=255,
        early_stopping=False,
        random_state=42,
    )
    model.fit(X_tr, y_tr, sample_weight=sample_weight)
    return model


def train():
    print("=" * 80)
    print(f"  SASYA-VAHINI ML ENGINE v{MODEL_VERSION}")
    print("  Multi-Principle Real Data • Zero Leakage • Per-Horizon CQR")
    print("=" * 80)

    df, data_source = load_dataset()
    feature_cols = get_feature_column_names()
    missing_cols = [c for c in feature_cols if c not in df.columns]
    if missing_cols:
        raise ValueError(f"Dataset missing {len(missing_cols)} v0.7.0 feature columns: {missing_cols[:5]}")

    df = df.sort_values(["_date", "_target_date", "_crop", "_district", "_horizon_h"]).reset_index(drop=True)

    # ── 1. Walk-Forward Chronological CV ─────────────────────────────────────
    cv_summary = walk_forward_cv(df, feature_cols, n_splits=5, embargo_days=7)

    # ── 2. Honest Chronological Train / Cal / Test Split with 7-day Embargo ──
    if (df["_date"] >= "2026-07-01").sum() > 25000 and (df["_date"] <= "2026-03-25").sum() > 100000:
        tr_end, cal_start, cal_end, test_start = "2026-03-31", "2026-04-08", "2026-06-23", "2026-07-01"
        train_mask = (df["_target_date"] <= tr_end) & (df["_date"] <= tr_end)
        cal_mask = (df["_date"] >= cal_start) & (df["_target_date"] <= cal_end)
        test_mask = df["_date"] >= test_start
    else:
        n = len(df)
        i_tr = int(n * 0.72)
        i_cal = int(n * 0.86)
        tr_cut = str(df.iloc[i_tr]["_date"])
        cal_end = str(df.iloc[i_cal]["_date"])
        train_mask = df["_target_date"] < tr_cut
        cal_mask = (df["_date"] >= tr_cut) & (df["_target_date"] < cal_end)
        test_mask = df["_date"] >= cal_end

    print("\n  [Chronological Split]")
    print(f"    Train:       {int(train_mask.sum()):,} ({df.loc[train_mask, '_date'].min()} -> {df.loc[train_mask, '_date'].max()})")
    print(f"    Calibration: {int(cal_mask.sum()):,} ({df.loc[cal_mask, '_date'].min()} -> {df.loc[cal_mask, '_date'].max()})")
    print(f"    OOT Test:    {int(test_mask.sum()):,} ({df.loc[test_mask, '_date'].min()} -> {df.loc[test_mask, '_date'].max()})")

    # ── 3. Train Demand Quantile Suite on Real Positive Arrival Pairs ────────
    print("\n  [3/6] Training Demand Quantile Suite (P10, P50, P90) on log-relative arrivals...")
    dem_valid = (df["_target_demand"] > 0) & (df["_persistence_demand"] > 0)
    d_tr = train_mask & dem_valid
    d_cal = cal_mask & dem_valid
    d_te = test_mask & dem_valid

    d_tr_idx = _select_balanced_train_indices(df, d_tr, max_pre2020=220_000, seed=42)
    X_d_tr = df.iloc[d_tr_idx][feature_cols].to_numpy(dtype=np.float32)
    anch_d_tr = np.maximum(100.0, df.iloc[d_tr_idx]["arrival_ema_28d"].to_numpy(dtype=np.float64))
    y_d_tr = np.log((df.iloc[d_tr_idx]["_target_demand"].to_numpy(dtype=np.float64) + 100.0) / anch_d_tr)
    w_d_tr = _compute_recency_weights(df.iloc[d_tr_idx]["_date"])
    print(f"        -> Demand Train rows used: {len(d_tr_idx):,} (of {int(d_tr.sum()):,} total; Cal/Test remain 100% full)")

    X_d_cal = df.loc[d_cal, feature_cols].to_numpy(dtype=np.float32)
    anch_d_cal = np.maximum(100.0, df.loc[d_cal, "arrival_ema_28d"].to_numpy(dtype=np.float64))
    y_d_cal = np.log((df.loc[d_cal, "_target_demand"].to_numpy(dtype=np.float64) + 100.0) / anch_d_cal)
    tiers_d_cal = df.loc[d_cal, "_crop"].map(lambda c: VOLATILITY_TIERS.get(c, "MEDIUM")).to_numpy()
    hor_d_cal = df.loc[d_cal, "_horizon_h"].to_numpy(dtype=int)

    X_d_te = df.loc[d_te, feature_cols].to_numpy(dtype=np.float32)
    anch_d_te = np.maximum(100.0, df.loc[d_te, "arrival_ema_28d"].to_numpy(dtype=np.float64))
    y_d_te_raw = df.loc[d_te, "_target_demand"].to_numpy(dtype=np.float64)
    pers_d_te = df.loc[d_te, "_persistence_demand"].to_numpy(dtype=np.float64)
    seas_d_te = df.loc[d_te, "_seasonal_naive_demand"].to_numpy(dtype=np.float64)
    tiers_d_te = df.loc[d_te, "_crop"].map(lambda c: VOLATILITY_TIERS.get(c, "MEDIUM")).to_numpy()
    hor_d_te = df.loc[d_te, "_horizon_h"].to_numpy(dtype=int)

    model_p10 = _fit_quantile_gbdt(X_d_tr, y_d_tr, w_d_tr, quantile=0.10)
    print("        -> Fitted P10 (10th percentile downside floor)")
    model_p50 = _fit_quantile_gbdt(X_d_tr, y_d_tr, w_d_tr, quantile=0.50)
    print("        -> Fitted P50 (50th percentile median)")
    model_p90 = _fit_quantile_gbdt(X_d_tr, y_d_tr, w_d_tr, quantile=0.90)
    print("        -> Fitted P90 (90th percentile ceiling)")

    # Calibration CQR per-(tier, horizon_h)
    cal_p10 = model_p10.predict(X_d_cal)
    cal_p90 = model_p90.predict(X_d_cal)
    cqr_offsets = compute_cqr_offsets(y_d_cal, cal_p10, cal_p90, tiers_d_cal, horizons_cal=hor_d_cal, alpha=0.20)
    print(f"        -> Global CQR offset: {cqr_offsets.get('__global__')}")

    # OOT Demand Evaluation
    raw_p10 = model_p10.predict(X_d_te)
    raw_p50 = model_p50.predict(X_d_te)
    raw_p90 = model_p90.predict(X_d_te)
    raw_cross_pct = float(np.mean((raw_p10 > raw_p50) | (raw_p50 > raw_p90)) * 100.0)
    raw_p10_kg = _decode_demand_log_rel(raw_p10, anch_d_te)
    raw_p90_kg = _decode_demand_log_rel(raw_p90, anch_d_te)
    raw_coverage = float(np.mean((y_d_te_raw >= raw_p10_kg) & (y_d_te_raw <= raw_p90_kg)) * 100.0)

    cqr_p10, cqr_p50, cqr_p90 = apply_cqr_bounds(raw_p10, raw_p50, raw_p90, tiers_d_te, cqr_offsets, horizons=hor_d_te)
    preds_p10_kg = _decode_demand_log_rel(cqr_p10, anch_d_te)
    preds_p50_kg = _decode_demand_log_rel(cqr_p50, anch_d_te)
    preds_p90_kg = _decode_demand_log_rel(cqr_p90, anch_d_te)

    cqr_coverage = float(np.mean((y_d_te_raw >= preds_p10_kg) & (y_d_te_raw <= preds_p90_kg)) * 100.0)
    demand_wape = wape(y_d_te_raw, preds_p50_kg)
    pers_wape_test = wape(y_d_te_raw, pers_d_te)
    naive_wape_test = wape(y_d_te_raw, seas_d_te)
    mean_wql = weighted_quantile_loss(y_d_te_raw, {"p10": preds_p10_kg, "p50": preds_p50_kg, "p90": preds_p90_kg})
    demand_mae = float(mean_absolute_error(y_d_te_raw, preds_p50_kg))
    avg_width_kg = float(np.mean(preds_p90_kg - preds_p10_kg))

    test_l_p10 = pinball_loss(y_d_te_raw, preds_p10_kg, 0.10)
    test_l_p50 = pinball_loss(y_d_te_raw, preds_p50_kg, 0.50)
    test_l_p90 = pinball_loss(y_d_te_raw, preds_p90_kg, 0.90)

    print(f"\n  [OOT DEMAND RESULTS] ({int(d_te.sum()):,} unseen pairs)")
    print(f"    Demand WAPE:    {demand_wape:.4f} (Pers Naive={pers_wape_test:.4f}, Seas7 Naive={naive_wape_test:.4f}) | Mean WQL={mean_wql:.4f}")
    print(f"    Coverage (80%): Raw={raw_coverage:.1f}% -> Per-Horizon CQR={cqr_coverage:.1f}% | Raw Crossing={raw_cross_pct:.2f}%")

    # ── 4. Train Log-Return Price Forecaster (L1 / MAPE-aligned) ─────────────
    print("\n  [4/6] Training Price Return Forecaster (log-ratio with L1 loss)...")
    p_valid = df["_target_price"].notna() & (df["_target_price"] >= 1.0) & (df["_persistence_price"] >= 1.0)
    p_tr = train_mask & p_valid
    p_te = test_mask & p_valid

    p_tr_idx = _select_balanced_train_indices(df, p_tr, max_pre2020=240_000, seed=99)
    X_p_tr = df.iloc[p_tr_idx][feature_cols].to_numpy(dtype=np.float32)
    spot_p_tr = np.maximum(1.0, df.iloc[p_tr_idx]["modal_price_lag1"].to_numpy(dtype=np.float64))
    y_p_tr = np.log((df.iloc[p_tr_idx]["_target_price"].to_numpy(dtype=np.float64) + 1.0) / (spot_p_tr + 1.0))
    w_p_tr = _compute_recency_weights(df.iloc[p_tr_idx]["_date"])
    print(f"        -> Price Train rows used: {len(p_tr_idx):,} (of {int(p_tr.sum()):,} total)")

    X_p_te = df.loc[p_te, feature_cols].to_numpy(dtype=np.float32)
    spot_p_te = np.maximum(1.0, df.loc[p_te, "modal_price_lag1"].to_numpy(dtype=np.float64))
    y_p_te_raw = df.loc[p_te, "_target_price"].to_numpy(dtype=np.float64)
    seas_p_te = df.loc[p_te, "_seasonal_naive_price"].to_numpy(dtype=np.float64)

    price_model = HistGradientBoostingRegressor(
        loss="absolute_error",
        max_iter=220,
        max_leaf_nodes=63,
        learning_rate=0.05,
        min_samples_leaf=70,
        max_bins=255,
        early_stopping=False,
        random_state=42,
    )
    price_model.fit(X_p_tr, y_p_tr, sample_weight=w_p_tr)
    pred_p_te = _decode_price_log_ret(price_model.predict(X_p_te), spot_p_te)

    price_p10 = HistGradientBoostingRegressor(
        loss="quantile",
        quantile=0.10,
        max_iter=200,
        max_leaf_nodes=63,
        learning_rate=0.05,
        min_samples_leaf=70,
        max_bins=255,
        early_stopping=False,
        random_state=42,
    )
    price_p10.fit(X_p_tr, y_p_tr, sample_weight=w_p_tr)

    price_p90 = HistGradientBoostingRegressor(
        loss="quantile",
        quantile=0.90,
        max_iter=200,
        max_leaf_nodes=63,
        learning_rate=0.05,
        min_samples_leaf=70,
        max_bins=255,
        early_stopping=False,
        random_state=42,
    )
    price_p90.fit(X_p_tr, y_p_tr, sample_weight=w_p_tr)

    test_r2 = float(r2_score(y_p_te_raw, pred_p_te))
    test_mae = float(mean_absolute_error(y_p_te_raw, pred_p_te))
    price_mape = safe_mape(y_p_te_raw, pred_p_te)
    price_wape = wape(y_p_te_raw, pred_p_te)

    pers_p_mae = float(mean_absolute_error(y_p_te_raw, spot_p_te))
    pers_p_mape = safe_mape(y_p_te_raw, spot_p_te)
    seas_p_mae = float(mean_absolute_error(y_p_te_raw, seas_p_te))
    seas_p_mape = safe_mape(y_p_te_raw, seas_p_te)

    print(f"\n  [OOT PRICE RESULTS] ({int(p_te.sum()):,} unseen pairs)")
    print(f"    Model:       R2={test_r2:.4f} | MAE=Rs.{test_mae:.2f}/kg | MAPE={price_mape:.2f}% | WAPE={price_wape:.4f}")
    print(f"    Pers Naive:  MAE=Rs.{pers_p_mae:.2f}/kg | MAPE={pers_p_mape:.2f}%")
    print(f"    Seas7 Naive: MAE=Rs.{seas_p_mae:.2f}/kg | MAPE={seas_p_mape:.2f}%")

    # ── 5. Per-Horizon & Per-Crop Breakdown vs Benchmarks ────────────────────
    print("\n  [5/6] Per-Horizon OOT Breakdown (Model vs Persistence vs 7d Naive):")
    print("  H  | Dem WAPE | PersD | SeasD | CQR Cov | Price MAE | Price MAPE | Pers MAPE | Seas MAPE")
    print("  " + "-" * 90)
    horizon_report = {}
    for h in [1, 2, 3, 4, 5, 6, 7]:
        hd = hor_d_te == h
        hp = df.loc[p_te, "_horizon_h"].to_numpy(dtype=int) == h
        dw = wape(y_d_te_raw[hd], preds_p50_kg[hd]) if hd.any() else 0.0
        dpw = wape(y_d_te_raw[hd], pers_d_te[hd]) if hd.any() else 0.0
        dsw = wape(y_d_te_raw[hd], seas_d_te[hd]) if hd.any() else 0.0
        dcov = float(np.mean((y_d_te_raw[hd] >= preds_p10_kg[hd]) & (y_d_te_raw[hd] <= preds_p90_kg[hd])) * 100.0) if hd.any() else 0.0
        pmae = float(mean_absolute_error(y_p_te_raw[hp], pred_p_te[hp])) if hp.any() else 0.0
        pmape = safe_mape(y_p_te_raw[hp], pred_p_te[hp]) if hp.any() else 0.0
        ppm = safe_mape(y_p_te_raw[hp], spot_p_te[hp]) if hp.any() else 0.0
        psm = safe_mape(y_p_te_raw[hp], seas_p_te[hp]) if hp.any() else 0.0
        horizon_report[str(h)] = {
            "demand_wape": round(dw, 4), "price_mae": round(pmae, 2),
            "price_mape": round(pmape, 2), "cqr_coverage": round(dcov, 1),
        }
        print(f"  {h}d |  {dw:.4f}  | {dpw:.4f}| {dsw:.4f}|  {dcov:5.1f}% | Rs.{pmae:5.2f}  |   {pmape:6.2f}%  |   {ppm:6.2f}% |   {psm:6.2f}%")

    print("\n  Per-Commodity OOT Test Breakdown (Major Benchmarks):")
    print("  Crop         | Dem WAPE | PersD  | Price MAE | MAPE%  | PersMAPE% | CQR Cov | BeatsNaive?")
    print("  " + "-" * 90)
    crops_d_te = df.loc[d_te, "_crop"].to_numpy()
    crops_p_te = df.loc[p_te, "_crop"].to_numpy()
    crop_benchmarks = {}
    for c in ["Tomato", "Onion", "Potato", "Wheat", "Rice", "Maize", "Soybean", "Garlic", "Bengal Gram", "Mustard"]:
        cm_d = crops_d_te == c
        cm_p = crops_p_te == c
        if cm_p.sum() < 20:
            continue
        cw = wape(y_d_te_raw[cm_d], preds_p50_kg[cm_d]) if cm_d.sum() >= 10 else 0.0
        cpw = wape(y_d_te_raw[cm_d], pers_d_te[cm_d]) if cm_d.sum() >= 10 else 0.0
        c_pmae = float(mean_absolute_error(y_p_te_raw[cm_p], pred_p_te[cm_p]))
        c_pmape = safe_mape(y_p_te_raw[cm_p], pred_p_te[cm_p])
        c_pers_mape = safe_mape(y_p_te_raw[cm_p], spot_p_te[cm_p])
        c_cov = float(np.mean((y_d_te_raw[cm_d] >= preds_p10_kg[cm_d]) & (y_d_te_raw[cm_d] <= preds_p90_kg[cm_d])) * 100.0) if cm_d.sum() >= 10 else 0.0
        beats = (c_pmape <= c_pers_mape + 0.05) and (cw <= cpw or cm_d.sum() < 10)
        crop_benchmarks[c] = {
            "demand_wape": round(cw, 4), "price_mae": round(c_pmae, 2),
            "price_mape": round(c_pmape, 2), "persistence_price_mape": round(c_pers_mape, 2),
            "cqr_coverage": round(c_cov, 1),
        }
        print(f"  {c:<12} |  {cw:.4f}  | {cpw:.4f} | Rs.{c_pmae:5.2f}  | {c_pmape:5.2f}% |   {c_pers_mape:6.2f}% |  {c_cov:5.1f}% | {'YES' if beats else 'CHECK'}")

    # ── 6. Persist Champion Artifacts & Schema-Compatible Metadata ───────────
    print("\n  [6/6] Persisting v0.7.0 Champion Artifacts...")
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(model_p10, DEMAND_P10_MODEL_PATH)
    joblib.dump(model_p50, DEMAND_P50_MODEL_PATH)
    joblib.dump(model_p90, DEMAND_P90_MODEL_PATH)
    joblib.dump(model_p50, DEMAND_MODEL_PATH)
    joblib.dump(price_model, PRICE_MODEL_PATH)
    joblib.dump(price_p10, PRICE_P10_MODEL_PATH)
    joblib.dump(price_model, PRICE_P50_MODEL_PATH)
    joblib.dump(price_p90, PRICE_P90_MODEL_PATH)
    joblib.dump(feature_cols, FEATURE_COLUMNS_PATH)
    joblib.dump(cqr_offsets, CQR_OFFSETS_PATH)

    history = []
    if MODEL_METADATA_JSON_PATH.exists():
        try:
            with open(MODEL_METADATA_JSON_PATH, "r", encoding="utf-8") as f:
                old_meta = json.load(f)
            history = list(old_meta.get("history", []))
            old_ver = old_meta.get("version") or old_meta.get("model_version")
            if old_ver and old_ver != MODEL_VERSION:
                history.append({
                    "version": old_ver,
                    "retired_at": datetime.now().isoformat(),
                    "metrics": old_meta.get("metrics", {}),
                })
        except Exception:
            pass

    metadata = {
        "version": MODEL_VERSION,
        "status": "CHAMPION",
        "promoted_at": datetime.now().isoformat(),
        "trained_records": len(df),
        "feature_count": len(feature_cols),
        "macro_features_enabled": True,
        "metrics": {
            "price_r2": round(test_r2, 4),
            "price_mae": round(test_mae, 2),
            "price_mape": round(price_mape, 2),
            "price_wape": round(price_wape, 4),
            "persistence_price_mape": round(pers_p_mape, 2),
            "seasonal_price_mape": round(seas_p_mape, 2),
            "demand_wape": round(demand_wape, 4),
            "persistence_demand_wape": round(pers_wape_test, 4),
            "seasonal_naive_wape": round(naive_wape_test, 4),
            "mean_wql": round(mean_wql, 4),
            "cv_avg_wape": round(float(cv_summary["avg_model_wape"]), 4),
            "coverage_80": round(cqr_coverage, 2),
            "raw_coverage_80": round(raw_coverage, 2),
            "quantile_crossing_rate_pct": round(raw_cross_pct, 4),
        },
        "history": history[-10:],
        "model_version": MODEL_VERSION,
        "algorithm": "HistGradientBoosting Multi-Principle Quantile (log-rel Demand + log-ret Price) + Per-Horizon CQR",
        "trained_at": datetime.now().isoformat(),
        "training_paradigm": "chronological walk-forward CV + target-date embargo Train/Cal/Test",
        "target_transform": "log_relative_arrival",
        "price_target_transform": "log_return_spot",
        "data_source": data_source,
        "horizons": [1, 2, 3, 4, 5, 6, 7],
        "num_total_samples": len(df),
        "num_train_samples": int(p_tr.sum()),
        "num_demand_train_samples": int(d_tr.sum()),
        "num_calibration_samples": int(d_cal.sum()),
        "num_test_samples": int(p_te.sum()),
        "num_demand_test_samples": int(d_te.sum()),
        "num_features": len(feature_cols),
        "demand_wape": round(demand_wape, 4),
        "demand_mae": round(demand_mae, 1),
        "persistence_demand_wape": round(pers_wape_test, 4),
        "seasonal_naive_wape": round(naive_wape_test, 4),
        "model_beats_naive": bool(demand_wape < pers_wape_test and demand_wape < naive_wape_test),
        "price_beats_naive": bool(price_mape < pers_p_mape and price_mape < seas_p_mape),
        "mean_wql": round(mean_wql, 4),
        "raw_coverage_80pct": round(raw_coverage, 2),
        "cqr_coverage_80pct": round(cqr_coverage, 2),
        "test_coverage_80pct": round(cqr_coverage, 2),
        "raw_quantile_crossing_rate_pct": round(raw_cross_pct, 4),
        "avg_interval_width_kg": round(avg_width_kg, 1),
        "test_pinball_loss_p10": round(test_l_p10, 4),
        "test_pinball_loss_p50": round(test_l_p50, 4),
        "test_pinball_loss_p90": round(test_l_p90, 4),
        "test_price_r2": round(test_r2, 4),
        "test_price_mae": round(test_mae, 2),
        "test_price_mape": round(price_mape, 2),
        "test_price_wape": round(price_wape, 4),
        "persistence_price_mape": round(pers_p_mape, 2),
        "seasonal_price_mape": round(seas_p_mape, 2),
        "horizon_breakdown": horizon_report,
        "crop_benchmarks": crop_benchmarks,
        "walk_forward_cv": cv_summary,
    }

    joblib.dump(metadata, MODEL_METADATA_PATH)
    with open(MODEL_METADATA_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    print(f"  [SUCCESS] Saved v{MODEL_VERSION} Champion Artifacts -> {ARTIFACTS_DIR}")
    print("=" * 80)


if __name__ == "__main__":
    train()
