"""
SasyaVahini MLOps — Walk-Forward Champion vs. Challenger Lifecycle Manager (v0.7.0)

Uses shared v0.7.0 training logic (`log_relative_arrival` + `log_return_spot` +
Per-Horizon CQR + Dual Naive benchmark gates) with full Parquet/CSV Data Lake support
and zero duplicated model math.
"""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
import time
from typing import Any, Dict, Optional, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, r2_score

from app.config import (
    ARTIFACTS_DIR,
    CQR_OFFSETS_PATH,
    DATA_DIR,
    DEMAND_MODEL_PATH,
    DEMAND_P10_MODEL_PATH,
    DEMAND_P50_MODEL_PATH,
    DEMAND_P90_MODEL_PATH,
    FEATURE_COLUMNS_PATH,
    PRICE_MODEL_PATH,
)
from app.training.features import get_feature_column_names
from app.training.train import (
    VOLATILITY_TIERS,
    _compute_recency_weights,
    _decode_demand_log_rel,
    _decode_price_log_ret,
    _select_balanced_train_indices,
    apply_cqr_bounds,
    compute_cqr_offsets,
    get_seasonal_naive_demand,
    safe_mape,
    walk_forward_cv,
    wape,
    weighted_quantile_loss,
)
from app.mlops.model_registry import (
    get_active_model_metadata,
    register_new_champion,
)

DATA_LAKE_PARQUET = Path(r"D:\Projects\Capstone\data_lake\unified_training_dataset.parquet")
DATA_LAKE_CSV = Path(r"D:\Projects\Capstone\data_lake\unified_training_dataset.csv")
REPO_SAMPLE_PATH = DATA_DIR / "unified_market_dataset.csv"


def load_best_dataset() -> Tuple[pd.DataFrame, str]:
    """Prefer the master Parquet Data Lake; fall back gracefully to CSV or repo sample."""
    if DATA_LAKE_PARQUET.exists():
        print(f"[MLOps] Ingesting Parquet Data Lake: {DATA_LAKE_PARQUET.name}")
        return pd.read_parquet(DATA_LAKE_PARQUET), "DATA_LAKE_PARQUET"
    if DATA_LAKE_CSV.exists():
        print(f"[MLOps] Ingesting CSV Data Lake: {DATA_LAKE_CSV.name}")
        return pd.read_csv(DATA_LAKE_CSV), "DATA_LAKE_CSV"
    if REPO_SAMPLE_PATH.exists():
        print(f"[MLOps] Using repository sample: {REPO_SAMPLE_PATH.name}")
        return pd.read_csv(REPO_SAMPLE_PATH), "REPO_SAMPLE"
    raise FileNotFoundError("Neither Data Lake nor in-repo dataset exists. Run build_training_dataset.py first.")


def run_champion_challenger_cycle(
    version_tag: Optional[str] = None,
    max_iter: int = 200,
    learning_rate: float = 0.05,
) -> Dict[str, Any]:
    """Run automated v0.7.0 Challenger training, CQR calibration, CV, and honest promotion gates."""
    start_time = time.time()
    if version_tag is None:
        version_tag = f"0.7.0-multi-principle-{datetime.now().strftime('%Y%m%d-%H%M')}"

    print("\n" + "=" * 75)
    print(f"  [MLOps] STARTING v0.7.0 CHAMPION vs. CHALLENGER CYCLE: {version_tag}")
    print("=" * 75)

    df, source_type = load_best_dataset()
    total_records = len(df)
    if "_date" not in df.columns:
        raise ValueError("Dataset missing `_date` for chronological validation.")

    feature_cols = get_feature_column_names()
    missing_cols = [c for c in feature_cols if c not in df.columns]
    if missing_cols:
        raise ValueError(f"Dataset missing required v0.7.0 feature columns: {missing_cols[:5]}")

    df = df.sort_values(["_date", "_target_date", "_crop", "_district", "_horizon_h"]).reset_index(drop=True)

    # Walk-Forward CV using shared train.py evaluator
    cv_summary = walk_forward_cv(df, feature_cols, n_splits=3, embargo_days=7)

    # Chronological Train / Cal / Test split
    if (df["_date"] >= "2026-07-01").sum() > 25000 and (df["_date"] <= "2026-03-25").sum() > 100000:
        tr_end, cal_start, cal_end, test_start = "2026-03-31", "2026-04-08", "2026-06-23", "2026-07-01"
        train_mask = (df["_target_date"] <= tr_end) & (df["_date"] <= tr_end)
        cal_mask = (df["_date"] >= cal_start) & (df["_target_date"] <= cal_end)
        test_mask = df["_date"] >= test_start
    else:
        n = len(df)
        tr_cut = str(df.iloc[int(n * 0.72)]["_date"])
        cal_end = str(df.iloc[int(n * 0.86)]["_date"])
        train_mask = df["_target_date"] < tr_cut
        cal_mask = (df["_date"] >= tr_cut) & (df["_target_date"] < cal_end)
        test_mask = df["_date"] >= cal_end

    # Demand Quantiles (log-relative arrivals)
    dem_valid = (df["_target_demand"] > 0) & (df["_persistence_demand"] > 0)
    d_tr_idx = _select_balanced_train_indices(df, train_mask & dem_valid, max_pre2020=200_000, seed=42)
    d_cal = cal_mask & dem_valid
    d_te = test_mask & dem_valid

    X_d_tr = df.iloc[d_tr_idx][feature_cols].to_numpy(dtype=np.float32)
    anch_d_tr = np.maximum(100.0, df.iloc[d_tr_idx]["arrival_ema_28d"].to_numpy(dtype=np.float64))
    y_d_tr = np.log((df.iloc[d_tr_idx]["_target_demand"].to_numpy(dtype=np.float64) + 100.0) / anch_d_tr)
    w_d_tr = _compute_recency_weights(df.iloc[d_tr_idx]["_date"])

    q_models = {}
    for q, name in [(0.10, "P10"), (0.50, "P50"), (0.90, "P90")]:
        m = HistGradientBoostingRegressor(
            loss="quantile", quantile=q,
            max_iter=max_iter, max_leaf_nodes=63, min_samples_leaf=70,
            learning_rate=learning_rate, early_stopping=False, random_state=42,
        )
        m.fit(X_d_tr, y_d_tr, sample_weight=w_d_tr)
        q_models[q] = m
        print(f"      -> Challenger {name} fitted.")

    # CQR calibration on unseen Calibration split
    X_d_cal = df.loc[d_cal, feature_cols].to_numpy(dtype=np.float32)
    anch_d_cal = np.maximum(100.0, df.loc[d_cal, "arrival_ema_28d"].to_numpy(dtype=np.float64))
    y_d_cal = np.log((df.loc[d_cal, "_target_demand"].to_numpy(dtype=np.float64) + 100.0) / anch_d_cal)
    tiers_cal = df.loc[d_cal, "_crop"].map(lambda c: VOLATILITY_TIERS.get(c, "MEDIUM")).to_numpy()
    hor_cal = df.loc[d_cal, "_horizon_h"].to_numpy(dtype=int)

    cqr_offsets = compute_cqr_offsets(
        y_d_cal, q_models[0.10].predict(X_d_cal), q_models[0.90].predict(X_d_cal),
        tiers_cal, horizons_cal=hor_cal, alpha=0.20,
    )

    # Demand OOT Evaluation
    X_d_te = df.loc[d_te, feature_cols].to_numpy(dtype=np.float32)
    anch_d_te = np.maximum(100.0, df.loc[d_te, "arrival_ema_28d"].to_numpy(dtype=np.float64))
    y_d_te_raw = df.loc[d_te, "_target_demand"].to_numpy(dtype=np.float64)
    tiers_te = df.loc[d_te, "_crop"].map(lambda c: VOLATILITY_TIERS.get(c, "MEDIUM")).to_numpy()
    hor_te = df.loc[d_te, "_horizon_h"].to_numpy(dtype=int)

    raw_p10, raw_p50, raw_p90 = q_models[0.10].predict(X_d_te), q_models[0.50].predict(X_d_te), q_models[0.90].predict(X_d_te)
    crossing_rate_pct = float(np.mean((raw_p10 > raw_p50) | (raw_p50 > raw_p90)) * 100.0)
    cqr_p10, cqr_p50, cqr_p90 = apply_cqr_bounds(raw_p10, raw_p50, raw_p90, tiers_te, cqr_offsets, horizons=hor_te)

    p10_real = _decode_demand_log_rel(cqr_p10, anch_d_te)
    p50_real = _decode_demand_log_rel(cqr_p50, anch_d_te)
    p90_real = _decode_demand_log_rel(cqr_p90, anch_d_te)
    coverage_80 = float(np.mean((y_d_te_raw >= p10_real) & (y_d_te_raw <= p90_real)) * 100.0)
    demand_wape = wape(y_d_te_raw, p50_real)
    naive_wape_test = wape(y_d_te_raw, get_seasonal_naive_demand(df.loc[d_te]))
    mean_wql = weighted_quantile_loss(y_d_te_raw, {"p10": p10_real, "p50": p50_real, "p90": p90_real})

    # Price Return Forecaster
    p_valid = df["_target_price"].notna() & (df["_target_price"] >= 1.0) & (df["_persistence_price"] >= 1.0)
    p_tr_idx = _select_balanced_train_indices(df, train_mask & p_valid, max_pre2020=220_000, seed=99)
    p_te = test_mask & p_valid

    X_p_tr = df.iloc[p_tr_idx][feature_cols].to_numpy(dtype=np.float32)
    spot_p_tr = np.maximum(1.0, df.iloc[p_tr_idx]["modal_price_lag1"].to_numpy(dtype=np.float64))
    y_p_tr = np.log((df.iloc[p_tr_idx]["_target_price"].to_numpy(dtype=np.float64) + 1.0) / (spot_p_tr + 1.0))
    w_p_tr = _compute_recency_weights(df.iloc[p_tr_idx]["_date"])

    price_model = HistGradientBoostingRegressor(
        loss="absolute_error",
        max_iter=max_iter, max_leaf_nodes=63, min_samples_leaf=70,
        learning_rate=learning_rate, early_stopping=False, random_state=42,
    )
    price_model.fit(X_p_tr, y_p_tr, sample_weight=w_p_tr)

    X_p_te = df.loc[p_te, feature_cols].to_numpy(dtype=np.float32)
    spot_p_te = np.maximum(1.0, df.loc[p_te, "modal_price_lag1"].to_numpy(dtype=np.float64))
    y_p_te_raw = df.loc[p_te, "_target_price"].to_numpy(dtype=np.float64)
    price_pred = _decode_price_log_ret(price_model.predict(X_p_te), spot_p_te)

    test_r2 = float(r2_score(y_p_te_raw, price_pred))
    test_mae = float(mean_absolute_error(y_p_te_raw, price_pred))
    test_mape = safe_mape(y_p_te_raw, price_pred)
    pers_mape = safe_mape(y_p_te_raw, spot_p_te)

    metrics = {
        "price_r2": round(test_r2, 4),
        "price_mae": round(test_mae, 2),
        "price_mape": round(test_mape, 2),
        "persistence_price_mape": round(pers_mape, 2),
        "demand_wape": round(demand_wape, 4),
        "seasonal_naive_wape": round(naive_wape_test, 4),
        "mean_wql": round(mean_wql, 4),
        "cv_avg_wape": round(float(cv_summary.get("avg_model_wape", demand_wape)), 4),
        "coverage_80": round(coverage_80, 2),
        "quantile_crossing_rate_pct": round(crossing_rate_pct, 4),
    }

    champion_meta = get_active_model_metadata()
    is_promotable = (
        demand_wape < naive_wape_test
        and test_mape <= pers_mape + 0.1
        and 72.0 <= coverage_80 <= 90.0
        and test_r2 >= 0.85
    )

    if is_promotable:
        ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
        joblib.dump(q_models[0.10], DEMAND_P10_MODEL_PATH)
        joblib.dump(q_models[0.50], DEMAND_P50_MODEL_PATH)
        joblib.dump(q_models[0.90], DEMAND_P90_MODEL_PATH)
        joblib.dump(q_models[0.50], DEMAND_MODEL_PATH)
        joblib.dump(price_model, PRICE_MODEL_PATH)
        joblib.dump(feature_cols, FEATURE_COLUMNS_PATH)
        joblib.dump(cqr_offsets, CQR_OFFSETS_PATH)

        new_meta = register_new_champion(
            version=version_tag,
            trained_records=total_records,
            feature_count=len(feature_cols),
            metrics=metrics,
            macro_features_enabled=True,
        )
        decision = "PROMOTED"
    else:
        new_meta = champion_meta
        decision = "REJECTED"

    elapsed = round(time.time() - start_time, 1)
    return {
        "status": "SUCCESS",
        "decision": decision,
        "version": version_tag,
        "trained_records": total_records,
        "dataset_source": source_type,
        "feature_count": len(feature_cols),
        "metrics": metrics,
        "elapsed_seconds": elapsed,
        "metadata": new_meta,
    }


if __name__ == "__main__":
    run_champion_challenger_cycle()
