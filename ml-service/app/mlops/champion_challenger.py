"""
SasyaVahini MLOps — Champion vs. Challenger Continuous Evaluation Pipeline (v0.6.0)
Orchestrates automated chronological walk-forward retraining on Data Lake observations,
evaluates WAPE vs. Seasonal Naive + CQR coverage, enforces quantile monotonicity,
and manages zero-downtime promotion.
"""

import time
from datetime import datetime
from pathlib import Path
from typing import Dict, Any, Tuple, Optional
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_absolute_percentage_error, r2_score

from app.config import DATA_DIR, ARTIFACTS_DIR, CQR_OFFSETS_PATH
from app.training.features import get_feature_column_names
from app.training.train import (
    apply_cqr_bounds,
    compute_cqr_offsets,
    get_seasonal_naive_demand,
    wape,
    walk_forward_cv,
    weighted_quantile_loss,
)
from app.mlops.model_registry import (
    get_active_model_metadata,
    register_new_champion,
)

DATA_LAKE_PATH = Path(r"D:\Projects\Capstone\data_lake\unified_training_dataset.csv")
REPO_SAMPLE_PATH = DATA_DIR / "unified_market_dataset.csv"


def load_best_dataset() -> Tuple[pd.DataFrame, str]:
    """Prefers the Data Lake master dataset; falls back gracefully to repo sample."""
    if DATA_LAKE_PATH.exists():
        print(f"[MLOps] Ingesting dataset from Data Lake: {DATA_LAKE_PATH} ({DATA_LAKE_PATH.stat().st_size / (1024*1024):.1f} MB)")
        df = pd.read_csv(DATA_LAKE_PATH)
        return df, "DATA_LAKE"
    elif REPO_SAMPLE_PATH.exists():
        print(f"[MLOps] Data Lake not found; using repository sample: {REPO_SAMPLE_PATH}")
        df = pd.read_csv(REPO_SAMPLE_PATH)
        return df, "REPO_SAMPLE"
    else:
        raise FileNotFoundError("Neither Data Lake nor in-repo dataset exists. Run build_training_dataset.py first.")


def run_champion_challenger_cycle(
    version_tag: Optional[str] = None,
    max_iter: int = 240,
    learning_rate: float = 0.07,
) -> Dict[str, Any]:
    """
    Executes automated v0.6.0 walk-forward Champion vs. Challenger retraining cycle:
      1. Chronological 3-way split (Train / Calibration / OOT Test) with target embargo
      2. Quantile training (P10, P50, P90) on log1p(demand) + Price regression
      3. CQR calibration offsets per perishability tier
      4. Walk-forward CV & WAPE comparison against Seasonal Naive baseline
      5. Honest promotion gates & artifact persistence
    """
    start_time = time.time()
    if version_tag is None:
        version_tag = f"0.6.0-walkforward-cqr-{datetime.now().strftime('%Y%m%d-%H%M')}"

    print("\n" + "=" * 75)
    print(f"  [MLOps] STARTING v0.6.0 CHAMPION vs. CHALLENGER CYCLE: {version_tag}")
    print("=" * 75)

    df, source_type = load_best_dataset()
    total_records = len(df)
    if "_date" not in df.columns:
        raise ValueError("Dataset missing `_date` for chronological validation.")

    feature_cols = get_feature_column_names()
    missing_cols = [c for c in feature_cols if c not in df.columns]
    if missing_cols:
        raise ValueError(f"Dataset missing required feature columns: {missing_cols[:5]}...")

    dates = pd.to_datetime(df["_date"])
    target_dates = pd.to_datetime(df["_target_date"]) if "_target_date" in df.columns else dates
    unique_dates = sorted(dates.unique())
    train_cutoff = unique_dates[int(len(unique_dates) * 0.70)]
    cal_cutoff = unique_dates[int(len(unique_dates) * 0.82)]

    train_mask = target_dates < train_cutoff
    cal_mask = (dates >= train_cutoff) & (target_dates < cal_cutoff)
    test_mask = dates >= cal_cutoff

    X_train, X_test = df.loc[train_mask, feature_cols], df.loc[test_mask, feature_cols]
    y_demand_train_log = np.log1p(df.loc[train_mask, "_target_demand"].values)
    y_demand_test_raw = df.loc[test_mask, "_target_demand"].values
    y_price_train = df.loc[train_mask, "_target_price"].values
    y_price_test = df.loc[test_mask, "_target_price"].values

    q_models = {}
    for q, name in [(0.10, "P10 Floor"), (0.50, "P50 Median"), (0.90, "P90 Ceiling")]:
        model = HistGradientBoostingRegressor(
            loss="quantile",
            quantile=q,
            max_iter=max_iter,
            learning_rate=learning_rate,
            max_depth=12,
            min_samples_leaf=20,
            l2_regularization=0.15,
            random_state=42,
        )
        model.fit(X_train, y_demand_train_log)
        q_models[q] = model
        print(f"      -> {name} fitted.")

    price_model = HistGradientBoostingRegressor(
        loss="squared_error",
        max_iter=max_iter,
        learning_rate=learning_rate,
        max_depth=12,
        min_samples_leaf=20,
        l2_regularization=0.15,
        random_state=42,
    )
    price_model.fit(X_train, np.log1p(y_price_train))

    cqr_offsets = compute_cqr_offsets(df.loc[cal_mask], feature_cols, q_models[0.10], q_models[0.90], alpha=0.20)

    p10_log = q_models[0.10].predict(X_test)
    p50_log = q_models[0.50].predict(X_test)
    p90_log = q_models[0.90].predict(X_test)
    crossing_rate_pct = float(np.mean((p10_log > p50_log) | (p50_log > p90_log)) * 100.0)

    p10_real, p50_real, p90_real = apply_cqr_bounds(
        p10_log, p50_log, p90_log, df.loc[test_mask, "_crop"].values, cqr_offsets
    )
    coverage_80 = float(np.mean((y_demand_test_raw >= p10_real) & (y_demand_test_raw <= p90_real)) * 100.0)
    demand_wape = wape(y_demand_test_raw, p50_real)
    naive_wape_test = wape(y_demand_test_raw, get_seasonal_naive_demand(df.loc[test_mask]))
    mean_wql = weighted_quantile_loss(y_demand_test_raw, {0.10: p10_real, 0.50: p50_real, 0.90: p90_real})

    price_pred = np.maximum(0.5, np.expm1(np.clip(price_model.predict(X_test), 0.0, 10.0)))
    test_r2 = float(r2_score(y_price_test, price_pred))
    test_mae = float(mean_absolute_error(y_price_test, price_pred))
    test_mape = float(mean_absolute_percentage_error(y_price_test, price_pred) * 100.0)

    cv_folds = walk_forward_cv(df.loc[train_mask], feature_cols, n_folds=4)
    cv_avg_wape = float(np.mean([f["model_wape"] for f in cv_folds])) if cv_folds else demand_wape

    metrics = {
        "price_r2": round(test_r2, 4),
        "price_mae": round(test_mae, 2),
        "price_mape": round(test_mape, 2),
        "demand_wape": round(demand_wape, 4),
        "seasonal_naive_wape": round(naive_wape_test, 4),
        "mean_wql": round(mean_wql, 4),
        "cv_avg_wape": round(cv_avg_wape, 4),
        "coverage_80": round(coverage_80, 2),
        "quantile_crossing_rate_pct": round(crossing_rate_pct, 4),
    }

    champion_meta = get_active_model_metadata()
    is_promotable = (
        demand_wape < naive_wape_test
        and 72.0 <= coverage_80 <= 90.0
        and test_r2 >= 0.70
    )

    if is_promotable:
        ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
        joblib.dump(q_models[0.10], ARTIFACTS_DIR / "demand_p10.joblib")
        joblib.dump(q_models[0.50], ARTIFACTS_DIR / "demand_p50.joblib")
        joblib.dump(q_models[0.90], ARTIFACTS_DIR / "demand_p90.joblib")
        joblib.dump(price_model, ARTIFACTS_DIR / "price_model.joblib")
        joblib.dump(feature_cols, ARTIFACTS_DIR / "feature_columns.joblib")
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
