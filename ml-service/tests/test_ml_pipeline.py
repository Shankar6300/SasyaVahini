"""
SasyaVahini ML v0.7.0 — Automated Regression & Leakage Test Suite
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

os.environ.setdefault("DISABLE_EXTERNAL_WEATHER", "1")
ML_SERVICE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ML_SERVICE_DIR))

import numpy as np
from fastapi.testclient import TestClient

from app.main import app
from app.models.demand_model import _postprocess_quantiles, load_models
from app.training.build_training_dataset import verify_zero_future_leakage
from app.training.features import (
    build_advanced_feature_row,
    get_district_state,
    get_feature_column_names,
    normalize_district_name,
)
from app.training.train import apply_cqr_bounds, compute_cqr_offsets


def test_zero_future_leakage_strict():
    rng = np.random.default_rng(7)
    prices_orig = np.full(40, 26.0) + rng.normal(0, 1.0, 40)
    arrivals_orig = np.full(40, 14000.0) + rng.normal(0, 600.0, 40)
    prices_perturbed = prices_orig.copy()
    arrivals_perturbed = arrivals_orig.copy()
    # Perturb every future timestamp strictly after origin=18
    prices_perturbed[19:] += 120.0
    arrivals_perturbed[19:] += 25000.0

    for h in [1, 3, 7]:
        assert verify_zero_future_leakage(
            prices_orig,
            prices_perturbed,
            arrivals_orig,
            arrivals_perturbed,
            origin_idx=18,
            horizon_h=h,
        )


def test_feature_contract_and_district_normalization():
    cols = get_feature_column_names()
    assert len(cols) == 144
    assert len(set(cols)) == 144
    for expected in [
        "horizon_h",
        "days_since_last_trade",
        "wpi_food_ratio",
        "brent_crude_norm",
        "upag_log_production",
        "et0_evapotranspiration_mm",
        "soil_moisture_0_7cm",
        "target_dow_sin",
    ]:
        assert expected in cols

    row = build_advanced_feature_row(crop="Wheat", district="Patna", horizon_h=4)
    assert len(row) == len(cols)
    assert normalize_district_name("Bangalore") == "Bengaluru"
    assert normalize_district_name("Ahilyanagar") == "Ahmednagar"
    assert get_district_state("Patna") == "Bihar"
    assert get_district_state("Ludhiana") == "Punjab"


def test_cqr_calibration_and_monotonicity_guard():
    rng = np.random.default_rng(11)
    y_cal = rng.normal(0.0, 0.25, 250)
    p10_raw = y_cal - 0.10
    p90_raw = y_cal + 0.10
    tiers = np.array(["HIGH"] * 250)
    horizons = np.array([((i % 7) + 1) for i in range(250)])

    offsets = compute_cqr_offsets(y_cal, p10_raw, p90_raw, tiers, horizons_cal=horizons, alpha=0.20)
    assert "__global__" in offsets
    assert ("HIGH", 1) in offsets

    # Intentionally crossed raw predictions must become strictly monotonic after apply_cqr_bounds
    c_p10, c_p50, c_p90 = apply_cqr_bounds(
        np.array([0.8, 0.2]),
        np.array([0.1, 0.1]),
        np.array([-0.5, 0.0]),
        np.array(["HIGH", "HIGH"]),
        offsets,
        horizons=np.array([1, 7]),
    )
    assert np.all(c_p10 <= c_p50)
    assert np.all(c_p50 <= c_p90)

    # Serving quantile decoder also fixes crossing cleanly
    p10, p50, p90 = _postprocess_quantiles(0.9, 0.1, -0.4, crop="Tomato", fest_mult=1.0, horizon_h=2, arrival_anchor_kg=12000.0)
    assert 100.0 <= p10 <= p50 <= p90


def test_fastapi_endpoints_with_custom_spot_and_7day_trajectory():
    loaded = load_models()
    assert loaded is True

    with TestClient(app) as client:
        h_resp = client.get("/health")
        assert h_resp.status_code == 200
        h_data = h_resp.json()
        assert h_data["models_loaded"] is True
        assert "0.7.0" in h_data["model_version"]

        d_resp = client.post(
            "/predict-demand",
            json={
                "crop": "Onion",
                "district": "Patna",
                "state": "Bihar",
                "current_supply_kg": 18000,
                "current_price_per_kg": 42.5,
            },
        )
        assert d_resp.status_code == 200
        d_data = d_resp.json()
        assert d_data["spot_price_used"] == 42.5
        assert d_data["spot_price_source"] == "user_specified"
        assert len(d_data["daily_trajectory"]) == 7
        for day in d_data["daily_trajectory"]:
            assert day["p10_kg"] <= day["p50_kg"] <= day["p90_kg"]
            assert day["expected_price_per_kg"] > 0

        p_resp = client.post(
            "/recommend-price",
            json={
                "crop": "Wheat",
                "district": "Ludhiana",
                "state": "Punjab",
                "quantity_kg": 5000,
                "current_price_per_kg": 27.5,
            },
        )
        assert p_resp.status_code == 200
        p_data = p_resp.json()
        assert p_data["price_range_min"] <= p_data["recommended_price_per_kg"] <= p_data["price_range_max"]

        s_resp = client.get("/mlops/status")
        assert s_resp.status_code == 200
        assert s_resp.json()["feature_count"] == 144
