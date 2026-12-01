"""
SasyaVahini ML — v0.6.0 Walk-Forward Quantile Training Pipeline with CQR

v0.6.0 Fixes:
  - FIX 1: Trains on leakage-free chronological daily panel dataset
  - FIX 2: Walk-forward rolling-origin cross-validation (no random split/KFold) +
           embargo-clean Train/Calibration/Test chronological split + WAPE/WQL + Seasonal Naive
  - FIX 3: Conformalized Quantile Regression (CQR) offsets per volatility tier on log1p(demand)
  - FIX 4: Direct multi-horizon prediction across horizon_h in {1..7}
  - Schema-compatible metadata for /model-info, /mlops/status, verify_models.py & serving

SIH 2026 — Ministry of Consumer Affairs, Food & Public Distribution (DoCA).
"""

import json
import os
import sys
from pathlib import Path

# Ensure imports work whether run as module or script
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from datetime import datetime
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
    MODEL_METADATA_PATH,
    MODEL_METADATA_JSON_PATH,
    MODEL_VERSION,
    PRICE_MODEL_PATH,
)
from app.training.features import COMMODITY_PROFILES, KNOWN_CROPS

VOLATILITY_TIERS = {
    crop: prof.get("perishability_tier", "MEDIUM")
    for crop, prof in COMMODITY_PROFILES.items()
}


def load_dataset() -> pd.DataFrame:
    """Load the v0.6.0 chronological multi-horizon dataset from Data Lake or repo fallback."""
    data_lake_csv = Path(r"D:\Projects\Capstone\data_lake\unified_training_dataset.csv")
    if data_lake_csv.exists():
        print(f"  [OK] Loading dataset from Data Lake: {data_lake_csv.name}")
        df = pd.read_csv(data_lake_csv)
        print(
            f"  [OK] Loaded {len(df):,} rows | Crops: {df['_crop'].nunique()} | "
            f"Dates: {df['_date'].min()} -> {df['_date'].max()}"
        )
        return df

    in_repo = DATA_DIR / "unified_market_dataset.csv"
    if in_repo.exists():
        print(f"  [OK] Loading in-repo sample dataset: {in_repo.name}")
        return pd.read_csv(in_repo)

    raise FileNotFoundError("No dataset found. Run build_training_dataset.py first.")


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
    wqls = []
    for q, preds in predictions.items():
        diff = y_true - preds
        pb_sum = float(np.sum(np.maximum(q * diff, (q - 1.0) * diff)))
        wqls.append((2.0 * pb_sum) / denom)
    return float(np.mean(wqls))


def get_seasonal_naive_demand(df_slice: pd.DataFrame) -> np.ndarray:
    """
    Returns leakage-free Seasonal Naive demand baseline (y[t+h-7]).
    Uses precomputed `_seasonal_naive_demand` stored from contiguous panel.
    """
    if "_seasonal_naive_demand" in df_slice.columns:
        return df_slice["_seasonal_naive_demand"].values.astype(float)
    # Safe index-agnostic fallback using previous_demand_kg feature
    return df_slice["previous_demand_kg"].values.astype(float)


def get_seasonal_naive_price(df_slice: pd.DataFrame) -> np.ndarray:
    """Returns leakage-free Seasonal Naive price baseline (price[t+h-7])."""
    if "_seasonal_naive_price" in df_slice.columns:
        return df_slice["_seasonal_naive_price"].values.astype(float)
    return df_slice["modal_price_lag7"].values.astype(float)


def walk_forward_cv(
    df: pd.DataFrame,
    feature_cols: list,
    n_folds: int = 5,
    min_train_frac: float = 0.30,
) -> list:
    """
    FIX 2: Walk-forward rolling-origin cross-validation across chronological folds.
    Enforces an embargo on target dates so training rows never peek into test windows.
    """
    dates = pd.to_datetime(df["_date"])
    target_dates = pd.to_datetime(df["_target_date"]) if "_target_date" in df.columns else dates
    unique_dates = sorted(dates.unique())
    n_dates = len(unique_dates)

    min_train_end = int(n_dates * min_train_frac)
    remaining_dates = max(1, n_dates - min_train_end)
    fold_size = max(1, remaining_dates // n_folds)

    fold_results = []

    for fold_idx in range(n_folds):
        test_start_idx = min_train_end + fold_idx * fold_size
        test_end_idx = min(test_start_idx + fold_size, n_dates)
        if test_start_idx >= n_dates:
            break

        test_start_date = unique_dates[test_start_idx]
        test_end_date = unique_dates[min(test_end_idx - 1, n_dates - 1)]

        # Strict temporal embargo: training target_date must finish strictly before test start
        train_mask = target_dates < test_start_date
        test_mask = (dates >= test_start_date) & (dates <= test_end_date)

        if train_mask.sum() < 200 or test_mask.sum() < 50:
            continue

        X_train = df.loc[train_mask, feature_cols]
        X_test = df.loc[test_mask, feature_cols]
        y_train_log = np.log1p(df.loc[train_mask, "_target_demand"].values)
        y_test_raw = df.loc[test_mask, "_target_demand"].values

        cv_p50 = HistGradientBoostingRegressor(
            loss="quantile",
            quantile=0.50,
            max_iter=150,
            learning_rate=0.08,
            max_depth=10,
            min_samples_leaf=20,
            l2_regularization=0.15,
            random_state=42,
        )
        cv_p50.fit(X_train, y_train_log)
        y_pred_raw = np.expm1(np.clip(cv_p50.predict(X_test), 0.0, 14.0))

        fold_wape = wape(y_test_raw, y_pred_raw)
        fold_mae = float(mean_absolute_error(y_test_raw, y_pred_raw))

        test_slice = df.loc[test_mask]
        naive_preds = get_seasonal_naive_demand(test_slice)
        naive_wape = wape(y_test_raw, naive_preds)

        fold_results.append({
            "fold": fold_idx + 1,
            "train_size": int(train_mask.sum()),
            "test_size": int(test_mask.sum()),
            "test_start": str(test_start_date)[:10],
            "test_end": str(test_end_date)[:10],
            "model_wape": round(fold_wape, 4),
            "naive_wape": round(naive_wape, 4),
            "model_mae": round(fold_mae, 1),
            "beats_naive": bool(fold_wape < naive_wape),
        })

    return fold_results


def compute_cqr_offsets(
    df_cal: pd.DataFrame,
    feature_cols: list,
    model_p10,
    model_p90,
    alpha: float = 0.20,
) -> dict:
    """
    FIX 3: Conformalized Quantile Regression (CQR, Romano et al. 2019).

    Computes non-conformity scores in log1p space per perishability volatility tier:
      E_i = max(q_hat_0.10(x_i) - y_i, y_i - q_hat_0.90(x_i))
    Finite-sample adjusted quantile Q_{1-alpha}(E) gives guaranteed distribution-free
    marginal coverage >= 1 - alpha (~80%).
    """
    X_cal = df_cal[feature_cols]
    y_cal_log = np.log1p(df_cal["_target_demand"].values)

    raw_p10 = model_p10.predict(X_cal)
    raw_p90 = model_p90.predict(X_cal)
    # Sort pair in case of minor quantile crossing before computing CQR score
    pred_p10_log = np.minimum(raw_p10, raw_p90)
    pred_p90_log = np.maximum(raw_p10, raw_p90)

    E = np.maximum(pred_p10_log - y_cal_log, y_cal_log - pred_p90_log)

    crops = df_cal["_crop"].values
    tier_offsets = {}
    unique_tiers = sorted(set(VOLATILITY_TIERS.values()))

    for tier in unique_tiers:
        tier_crops = [c for c, t in VOLATILITY_TIERS.items() if t == tier]
        tier_mask = np.isin(crops, tier_crops)

        if tier_mask.sum() < 15:
            tier_offsets[tier] = 0.05
            continue

        E_tier = E[tier_mask]
        n_cal = len(E_tier)
        q_level = min(1.0, float(np.ceil((n_cal + 1) * (1.0 - alpha)) / n_cal))
        offset = float(np.quantile(E_tier, q_level))
        tier_offsets[tier] = round(offset, 5)

    print(f"  [CQR] Calibrated log-space offsets per volatility tier (target coverage={int((1-alpha)*100)}%):")
    for tier in unique_tiers:
        tier_crops = [c for c, t in VOLATILITY_TIERS.items() if t == tier]
        print(f"      {tier:>15s}: offset = {tier_offsets[tier]:+.5f} | crops: {', '.join(tier_crops[:4])}")

    return tier_offsets


def apply_cqr_bounds(
    preds_p10_log: np.ndarray,
    preds_p50_log: np.ndarray,
    preds_p90_log: np.ndarray,
    crops: np.ndarray,
    cqr_offsets: dict,
) -> tuple:
    """
    Applies per-tier CQR offsets in log1p space and preserves monotonic order P10 <= P50 <= P90.
    Returns (p10_real, p50_real, p90_real).
    """
    offsets = np.array([cqr_offsets.get(VOLATILITY_TIERS.get(c, "MEDIUM"), 0.0) for c in crops], dtype=float)

    lo = np.minimum(preds_p10_log, preds_p90_log) - offsets
    hi = np.maximum(preds_p10_log, preds_p90_log) + offsets

    # Preserve non-crossing bounds relative to P50
    p10_cal_log = np.minimum(lo, preds_p50_log)
    p90_cal_log = np.maximum(hi, preds_p50_log)

    p10_real = np.maximum(100.0, np.expm1(np.clip(p10_cal_log, 0.0, 14.0)))
    p50_real = np.maximum(p10_real, np.expm1(np.clip(preds_p50_log, 0.0, 14.0)))
    p90_real = np.maximum(p50_real, np.expm1(np.clip(p90_cal_log, 0.0, 14.0)))
    return p10_real, p50_real, p90_real


def train_advanced_models(df: pd.DataFrame | None = None) -> dict:
    """
    v0.6.0 Training Engine:
      - Chronological Train / Calibration / Test 3-way split with target-date embargo
      - Walk-forward rolling-origin CV beating Seasonal Naive on WAPE
      - Multi-horizon quantile regression (P10, P50, P90) on log1p(demand) + CQR
      - Direct econometric price clearance regressor across horizons h in {1..7}
    """
    print("\n" + "=" * 72)
    print("  SasyaVahini ML — v0.6.0 Walk-Forward CQR Multi-Horizon Training Engine")
    print("=" * 72)

    if df is None:
        print("\n[1/8] Loading dataset...")
        df = load_dataset()
    else:
        print(f"\n[1/8] Using provided dataset ({len(df):,} rows)")

    if "_date" not in df.columns:
        raise ValueError("Dataset must contain `_date` column. Run v0.6.0 build_training_dataset.py first.")

    feature_cols = sorted([c for c in df.columns if not c.startswith("_")])
    X = df[feature_cols].copy()
    y_demand_raw = df["_target_demand"].values.astype(float)
    y_price = df["_target_price"].values.astype(float)
    y_demand_log = np.log1p(y_demand_raw)

    print(f"  Feature space: {len(feature_cols)} features | Total rows: {len(X):,}")
    if "horizon_h" in feature_cols:
        horizons_present = sorted(df["horizon_h"].unique().astype(int).tolist())
        print(f"  [OK] horizon_h present in feature set: {horizons_present}")

    # ── Chronological 3-Way Split (with target-date embargo) ─────────────────
    dates = pd.to_datetime(df["_date"])
    target_dates = pd.to_datetime(df["_target_date"]) if "_target_date" in df.columns else dates
    unique_dates = sorted(dates.unique())
    n_dates = len(unique_dates)

    train_cutoff = unique_dates[int(n_dates * 0.70)]
    cal_cutoff = unique_dates[int(n_dates * 0.82)]

    # Embargo ensures zero overlap of future target windows across splits
    train_mask = target_dates < train_cutoff
    cal_mask = (dates >= train_cutoff) & (target_dates < cal_cutoff)
    test_mask = dates >= cal_cutoff

    X_train, X_cal, X_test = X[train_mask], X[cal_mask], X[test_mask]
    y_demand_train_log = y_demand_log[train_mask]
    y_demand_test_raw = y_demand_raw[test_mask]
    y_demand_test_log = y_demand_log[test_mask]
    y_price_train = y_price[train_mask]
    y_price_test = y_price[test_mask]

    print(f"\n  Chronological Split (with target-date embargo):")
    print(f"    Train:       {train_mask.sum():>7,} rows | target_date < {str(train_cutoff)[:10]}")
    print(f"    Calibration: {cal_mask.sum():>7,} rows | {str(train_cutoff)[:10]} .. {str(cal_cutoff)[:10]}")
    print(f"    Test (OOT):  {test_mask.sum():>7,} rows | origin_date >= {str(cal_cutoff)[:10]}")

    # ── Walk-Forward Cross-Validation (FIX 2) ────────────────────────────────
    print("\n[2/8] Running walk-forward rolling-origin cross-validation (5 folds)...")
    train_df = df[train_mask].copy()
    cv_results = walk_forward_cv(train_df, feature_cols, n_folds=5)
    print(f"  {'Fold':>4s} | {'Train':>7s} | {'Test':>6s} | {'Window':>23s} | {'Model WAPE':>10s} | {'Naive WAPE':>10s} | {'Beat?':>5s}")
    print("  " + "-" * 80)
    for r in cv_results:
        flag = "YES" if r["beats_naive"] else "NO"
        print(
            f"  {r['fold']:>4d} | {r['train_size']:>7,} | {r['test_size']:>6,} | "
            f"{r['test_start']} -> {r['test_end']} | {r['model_wape']:>10.4f} | {r['naive_wape']:>10.4f} | {flag:>5s}"
        )
    avg_model_wape = float(np.mean([r["model_wape"] for r in cv_results])) if cv_results else 0.0
    avg_naive_wape = float(np.mean([r["naive_wape"] for r in cv_results])) if cv_results else 0.0
    folds_beating_naive = sum(1 for r in cv_results if r["beats_naive"])
    print(f"\n  CV Mean Model WAPE: {avg_model_wape:.4f} vs Mean Naive WAPE: {avg_naive_wape:.4f} "
          f"({folds_beating_naive}/{len(cv_results)} folds beat baseline)")

    # ── Train P10, P50, P90 Quantile Models ──────────────────────────────────
    print("\n[3/8] Training P10 Quantile Regressor (alpha=0.10) on log1p(demand)...")
    model_p10 = HistGradientBoostingRegressor(
        loss="quantile",
        quantile=0.10,
        max_iter=320,
        learning_rate=0.07,
        max_depth=12,
        min_samples_leaf=25,
        l2_regularization=0.20,
        random_state=42,
    )
    model_p10.fit(X_train, y_demand_train_log)
    test_loss_p10 = pinball_loss(y_demand_test_log, model_p10.predict(X_test), 0.10)
    print(f"  [OK] P10 Pinball Loss (log-space) -> Test: {test_loss_p10:.4f}")

    print("\n[4/8] Training P50 Quantile Regressor (alpha=0.50) on log1p(demand)...")
    model_p50 = HistGradientBoostingRegressor(
        loss="quantile",
        quantile=0.50,
        max_iter=350,
        learning_rate=0.07,
        max_depth=12,
        min_samples_leaf=20,
        l2_regularization=0.15,
        random_state=42,
    )
    model_p50.fit(X_train, y_demand_train_log)
    test_loss_p50 = pinball_loss(y_demand_test_log, model_p50.predict(X_test), 0.50)
    print(f"  [OK] P50 Pinball Loss (log-space) -> Test: {test_loss_p50:.4f}")

    print("\n[5/8] Training P90 Quantile Regressor (alpha=0.90) on log1p(demand)...")
    model_p90 = HistGradientBoostingRegressor(
        loss="quantile",
        quantile=0.90,
        max_iter=320,
        learning_rate=0.07,
        max_depth=12,
        min_samples_leaf=25,
        l2_regularization=0.20,
        random_state=42,
    )
    model_p90.fit(X_train, y_demand_train_log)
    test_loss_p90 = pinball_loss(y_demand_test_log, model_p90.predict(X_test), 0.90)
    print(f"  [OK] P90 Pinball Loss (log-space) -> Test: {test_loss_p90:.4f}")

    # ── CQR Calibration (FIX 3) ──────────────────────────────────────────────
    print("\n[6/8] Computing CQR calibration offsets on unseen Calibration slice...")
    cal_df = df[cal_mask].copy()
    cqr_offsets = compute_cqr_offsets(cal_df, feature_cols, model_p10, model_p90, alpha=0.20)

    # ── Evaluate Demand & Quantiles on OOT Test Set ──────────────────────────
    print("\n[7/8] Evaluating probabilistic demand & quantile metrics on OOT Test set...")
    preds_p10_log = model_p10.predict(X_test)
    preds_p50_log = model_p50.predict(X_test)
    preds_p90_log = model_p90.predict(X_test)

    # Track raw crossing rate before CQR / monotonicity clamp
    raw_crossings = (preds_p10_log > preds_p50_log) | (preds_p50_log > preds_p90_log)
    raw_crossing_pct = float(np.mean(raw_crossings) * 100.0)

    raw_p10_real = np.expm1(np.clip(preds_p10_log, 0.0, 14.0))
    raw_p90_real = np.expm1(np.clip(preds_p90_log, 0.0, 14.0))
    raw_coverage = float(np.mean((y_demand_test_raw >= raw_p10_real) & (y_demand_test_raw <= raw_p90_real)) * 100.0)

    test_crops = df.loc[test_mask, "_crop"].values
    preds_p10_real, preds_p50_real, preds_p90_real = apply_cqr_bounds(
        preds_p10_log, preds_p50_log, preds_p90_log, test_crops, cqr_offsets
    )
    cqr_coverage = float(np.mean((y_demand_test_raw >= preds_p10_real) & (y_demand_test_raw <= preds_p90_real)) * 100.0)

    demand_wape = wape(y_demand_test_raw, preds_p50_real)
    demand_mae = float(mean_absolute_error(y_demand_test_raw, preds_p50_real))
    mean_wql = weighted_quantile_loss(
        y_demand_test_raw, {0.10: preds_p10_real, 0.50: preds_p50_real, 0.90: preds_p90_real}
    )

    test_df = df[test_mask].copy()
    naive_demand_test = get_seasonal_naive_demand(test_df)
    naive_wape_test = wape(y_demand_test_raw, naive_demand_test)
    avg_interval_width = float(np.mean(preds_p90_real - preds_p10_real))

    print(f"\n  === DEMAND EVALUATION (Out-of-Time Test Set) ===")
    print(f"  P50 WAPE (Model):        {demand_wape:.4f} ({demand_wape*100:.2f}%)")
    print(f"  Seasonal Naive WAPE:     {naive_wape_test:.4f} ({naive_wape_test*100:.2f}%)")
    print(f"  Beats Seasonal Naive:    {'YES' if demand_wape < naive_wape_test else 'NO'} (gain = {(naive_wape_test - demand_wape)*100:+.2f} pp)")
    print(f"  P50 MAE:                 {demand_mae:.1f} kg")
    print(f"  Normalized Mean WQL:     {mean_wql:.4f}")
    print(f"  Raw 80% Coverage:        {raw_coverage:.2f}% (raw crossings: {raw_crossing_pct:.3f}%)")
    print(f"  CQR-Calibrated Coverage: {cqr_coverage:.2f}% (target: 80.0%, crossings after clamp: 0.00%)")
    print(f"  Avg Interval Width:      {avg_interval_width:.0f} kg")

    # Per-horizon breakdown
    per_horizon_metrics = {}
    if "horizon_h" in test_df.columns:
        print("\n  [PER-HORIZON ACCURACY & UNCERTAINTY SPREAD]")
        print("  " + "-" * 74)
        print(f"  {'Horizon':>8s} | {'Model WAPE':>10s} | {'Naive WAPE':>10s} | {'CQR Cov%':>9s} | {'Avg Width (kg)':>14s}")
        print("  " + "-" * 74)
        h_vals = test_df["horizon_h"].values.astype(int)
        for h in sorted(np.unique(h_vals)):
            hm = h_vals == h
            h_wape = wape(y_demand_test_raw[hm], preds_p50_real[hm])
            h_nwape = wape(y_demand_test_raw[hm], naive_demand_test[hm])
            h_cov = float(np.mean((y_demand_test_raw[hm] >= preds_p10_real[hm]) & (y_demand_test_raw[hm] <= preds_p90_real[hm])) * 100.0)
            h_width = float(np.mean(preds_p90_real[hm] - preds_p10_real[hm]))
            per_horizon_metrics[f"h{h}"] = {
                "wape": round(h_wape, 4),
                "naive_wape": round(h_nwape, 4),
                "cqr_coverage_pct": round(h_cov, 2),
                "avg_width_kg": round(h_width, 1),
            }
            print(f"  t + {h:>2d}d  | {h_wape:>10.4f} | {h_nwape:>10.4f} | {h_cov:>8.2f}% | {h_width:>13,.0f}")
        print("  " + "-" * 74)

    # ── Train Price Clearance Regressor (on log1p(price) for crop-scale invariance) ──
    print("\n[8/8] Training Econometric Price Model (HistGradientBoosting, log1p scale)...")
    price_model = HistGradientBoostingRegressor(
        loss="squared_error",
        max_iter=360,
        learning_rate=0.07,
        max_depth=12,
        min_samples_leaf=20,
        l2_regularization=0.15,
        random_state=42,
    )
    price_model.fit(X_train, np.log1p(y_price_train))

    y_price_pred_test = np.maximum(0.5, np.expm1(np.clip(price_model.predict(X_test), 0.0, 10.0)))
    test_r2 = float(r2_score(y_price_test, y_price_pred_test))
    test_mae = float(mean_absolute_error(y_price_test, y_price_pred_test))
    test_rmse = float(np.sqrt(mean_squared_error(y_price_test, y_price_pred_test)))
    price_mape = float(np.mean(np.abs((y_price_test - y_price_pred_test) / np.maximum(1.0, y_price_test))) * 100.0)
    price_wape = wape(y_price_test, y_price_pred_test)
    naive_price_test = get_seasonal_naive_price(test_df)
    naive_price_wape = wape(y_price_test, naive_price_test)

    print(f"  Price R2:          {test_r2:.4f}")
    print(f"  Price MAE:         Rs. {test_mae:.2f}/kg")
    print(f"  Price RMSE:        Rs. {test_rmse:.2f}/kg")
    print(f"  Price MAPE:        {price_mape:.2f}%")
    print(f"  Price WAPE:        {price_wape:.4f} (Seasonal Naive WAPE: {naive_price_wape:.4f})")

    # ── Per-Commodity Accuracy Breakdown ─────────────────────────────────────
    test_crops_arr = df.loc[X_test.index, "_crop"].values
    print("\n  [PER-COMMODITY ACCURACY ON OUT-OF-TIME TEST SET]")
    print("  " + "-" * 94)
    print(f"  {'Commodity':<14} | {'Demand WAPE':<11} | {'Naive WAPE':<10} | {'Price MAE':<11} | {'Price R2':<9} | {'CQR Cov%':>8s} | {'Beat?':>5s}")
    print("  " + "-" * 94)
    for c in sorted(set(test_crops_arr)):
        c_mask = (test_crops_arr == c)
        if np.sum(c_mask) > 10:
            c_d_true = y_demand_test_raw[c_mask]
            c_d_pred = preds_p50_real[c_mask]
            c_wape = wape(c_d_true, c_d_pred)
            c_nwape = wape(c_d_true, naive_demand_test[c_mask])
            c_mae = mean_absolute_error(y_price_test[c_mask], y_price_pred_test[c_mask])
            c_r2 = r2_score(y_price_test[c_mask], y_price_pred_test[c_mask]) if np.var(y_price_test[c_mask]) > 0 else 1.0
            c_cov = float(np.mean((c_d_true >= preds_p10_real[c_mask]) & (c_d_true <= preds_p90_real[c_mask])) * 100.0)
            beat = "YES" if c_wape < c_nwape else "NO"
            print(f"  {c:<14} | {c_wape:>10.4f}  | {c_nwape:>9.4f}  | Rs. {c_mae:>5.2f}/kg | {c_r2:>8.4f} | {c_cov:>7.1f}% | {beat:>5s}")
    print("  " + "-" * 94)

    # IMPORTANT: Do NOT refit on test/cal split after evaluation — keep honest calibration separation
    print("\n  -> Deploying models from chronological Train split only (honest CQR separation)")

    # ── Persist Artifacts ────────────────────────────────────────────────────
    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(model_p10, DEMAND_P10_MODEL_PATH)
    joblib.dump(model_p50, DEMAND_P50_MODEL_PATH)
    joblib.dump(model_p90, DEMAND_P90_MODEL_PATH)
    joblib.dump(model_p50, DEMAND_MODEL_PATH)  # legacy compat
    joblib.dump(price_model, PRICE_MODEL_PATH)
    joblib.dump(feature_cols, FEATURE_COLUMNS_PATH)
    joblib.dump(cqr_offsets, CQR_OFFSETS_PATH)

    # Preserve existing history from registry if available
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
        # Canonical /mlops/status registry schema fields
        "version": MODEL_VERSION,
        "status": "CHAMPION",
        "promoted_at": datetime.now().isoformat(),
        "trained_records": len(X),
        "feature_count": len(feature_cols),
        "macro_features_enabled": True,
        "metrics": {
            "price_r2": round(test_r2, 4),
            "price_mae": round(test_mae, 2),
            "price_mape": round(price_mape, 2),
            "price_wape": round(price_wape, 4),
            "demand_wape": round(demand_wape, 4),
            "seasonal_naive_wape": round(naive_wape_test, 4),
            "mean_wql": round(mean_wql, 4),
            "cv_avg_wape": round(avg_model_wape, 4),
            "coverage_80": round(cqr_coverage, 2),
            "raw_coverage_80": round(raw_coverage, 2),
            "quantile_crossing_rate_pct": round(raw_crossing_pct, 4),
        },
        "history": history[-10:],
        # Flat /model-info & verify_models.py compatible fields
        "model_version": MODEL_VERSION,
        "algorithm": "HistGradientBoosting Quantile Regression (P10, P50, P90) + CQR",
        "trained_at": datetime.now().isoformat(),
        "training_paradigm": "walk-forward chronological split with target-date embargo",
        "target_transform": "log1p(demand)",
        "price_target_transform": "log1p(price)",
        "horizons": [1, 2, 3, 4, 5, 6, 7],
        "num_total_samples": len(X),
        "num_train_samples": int(train_mask.sum()),
        "num_calibration_samples": int(cal_mask.sum()),
        "num_test_samples": int(test_mask.sum()),
        "num_features": len(feature_cols),
        "demand_wape": round(demand_wape, 4),
        "demand_mae": round(demand_mae, 1),
        "seasonal_naive_wape": round(naive_wape_test, 4),
        "model_beats_naive": bool(demand_wape < naive_wape_test),
        "mean_wql": round(mean_wql, 4),
        "raw_coverage_80pct": round(raw_coverage, 2),
        "cqr_coverage_80pct": round(cqr_coverage, 2),
        "test_coverage_80pct": round(cqr_coverage, 2),  # backward compat
        "raw_quantile_crossing_rate_pct": round(raw_crossing_pct, 4),
        "avg_interval_width_kg": round(avg_interval_width, 1),
        "test_pinball_loss_p10": round(test_loss_p10, 4),
        "test_pinball_loss_p50": round(test_loss_p50, 4),
        "test_pinball_loss_p90": round(test_loss_p90, 4),
        "test_price_r2": round(test_r2, 4),
        "test_price_mae": round(test_mae, 2),
        "test_price_rmse": round(test_rmse, 2),
        "test_price_mape": round(price_mape, 2),
        "test_price_wape": round(price_wape, 4),
        "seasonal_naive_price_wape": round(naive_price_wape, 4),
        "per_horizon_metrics": per_horizon_metrics,
        "walk_forward_cv": cv_results,
        "cv_folds_beating_naive": folds_beating_naive,
        "cv_avg_model_wape": round(avg_model_wape, 4),
        "cv_avg_naive_wape": round(avg_naive_wape, 4),
        "cqr_offsets": cqr_offsets,
        "data_source": "Official Agmarknet + Maharashtra Onion Arrivals + Open-Meteo (v0.6.0 leakage-free)",
    }

    joblib.dump(metadata, MODEL_METADATA_PATH)
    with open(MODEL_METADATA_JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2, default=str)

    print(f"  [OK] Saved artifacts to {ARTIFACTS_DIR}")
    print("=" * 72)
    print("  v0.6.0 Training Complete!")
    print(f"  Demand WAPE: {demand_wape:.4f} vs Naive {naive_wape_test:.4f} | Mean WQL: {mean_wql:.4f}")
    print(f"  Coverage: Raw {raw_coverage:.1f}% -> CQR Calibrated {cqr_coverage:.1f}%")
    print(f"  Price R2: {test_r2:.4f} | MAE: Rs. {test_mae:.2f}/kg | WAPE: {price_wape:.4f}")
    print("=" * 72 + "\n")
    return metadata


if __name__ == "__main__":
    train_advanced_models()
