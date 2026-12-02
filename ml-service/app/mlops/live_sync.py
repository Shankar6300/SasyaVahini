"""
SasyaVahini ML Service — Automated Live Mandi Ingestor & Continuous Sync Daemon (v0.7.0)

Pulls daily wholesale APMC bulletin records from api.data.gov.in, normalizes districts,
maintains 14–28 day rolling price/arrival buffers in live_market_state.json, and feeds
observed modal rates into market_guardrails.record_observed_actual() for online bias tracking.
"""

from __future__ import annotations

import asyncio
from datetime import datetime
import json
import logging
import os
import time
from typing import Any, Dict, List, Optional
import urllib.parse
import urllib.request

from app.data.market_state_store import (
    append_history_point,
    get_live_market_state,
    save_market_state,
)
from app.models.market_guardrails import record_observed_actual
from app.mlops.drift_detector import evaluate_system_drift  # noqa: F401
from app.training.features import COMMODITY_PROFILES, KNOWN_DISTRICTS, normalize_district_name

logger = logging.getLogger("sasyavahini.live_sync")

API_KEY = os.getenv("DATA_GOV_IN_API_KEY", "579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b")
RESOURCE_ID = os.getenv("AGMARKNET_RESOURCE_ID", "9ef84268-d588-465a-a308-a864a43d0070")
BASE_URL = f"https://api.data.gov.in/resource/{RESOURCE_ID}"

SYNC_LOCK = asyncio.Lock()


def _fetch_agmarknet_batch(commodity: str, offset: int = 0, limit: int = 20, retries: int = 3) -> Optional[dict]:
    """Fetch a single batch from data.gov.in with backoff and retry."""
    params = urllib.parse.urlencode({
        "api-key": API_KEY,
        "format": "json",
        "limit": limit,
        "offset": offset,
        "filters[commodity]": commodity,
    })
    url = f"{BASE_URL}?{params}"

    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "SasyaVahini-LiveSync/2.0"})
            with urllib.request.urlopen(req, timeout=10) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as he:
            if he.code == 429:
                logger.warning(f"[LiveSync] Rate limit (429) for {commodity} at offset {offset}")
                time.sleep(2.0 * (attempt + 1))
            else:
                logger.warning(f"[LiveSync] HTTP error {he.code} for {commodity}: {he}")
                time.sleep(1.0 * (attempt + 1))
        except Exception as e:
            logger.warning(f"[LiveSync] Connection attempt {attempt+1} failed for {commodity}: {e}")
            time.sleep(1.2 * (attempt + 1))

    return None


def sync_live_agmarknet_data(target_crops: Optional[List[str]] = None, max_records_per_crop: int = 50) -> Dict[str, Any]:
    """
    Synchronize daily APMC prices & arrivals into rolling 28-day market history buffers
    and update online residual bias calibration via record_observed_actual().
    """
    start_time = time.time()
    today_iso = datetime.now().strftime("%Y-%m-%d")
    crops_to_sync = target_crops or list(COMMODITY_PROFILES.keys())

    current_state = get_live_market_state()
    if not current_state or "commodities" not in current_state:
        current_state = {"metadata": {}, "commodities": {}}

    commodities_map = current_state.get("commodities", {})
    records_fetched = 0
    updated_crops: List[str] = []
    skipped_crops: List[str] = []
    bias_updates: List[str] = []

    for crop in crops_to_sync:
        try:
            batch = _fetch_agmarknet_batch(commodity=crop, offset=0, limit=min(50, max_records_per_crop))
            records = batch.get("records", []) if batch else []
            if not records:
                skipped_crops.append(crop)
                continue

            records_fetched += len(records)
            prices_kg: List[float] = []
            arrivals_kg_list: List[float] = []

            crop_entry = commodities_map.get(crop, {"crop": crop, "districts": {}})
            prior_national = float(crop_entry.get("national_modal_price", 0.0))

            for rec in records:
                try:
                    modal_quintal = float(rec.get("modal_price", 0) or 0)
                    if modal_quintal <= 0:
                        continue
                    min_quintal = float(rec.get("min_price") or modal_quintal * 0.85)
                    max_quintal = float(rec.get("max_price") or modal_quintal * 1.15)

                    price_kg = round(modal_quintal / 100.0, 2)
                    min_kg = round(min_quintal / 100.0, 2)
                    max_kg = round(max_quintal / 100.0, 2)
                    if not (1.0 <= price_kg <= 650.0):
                        continue

                    arr_t = float(rec.get("arrivals_tonnes") or rec.get("arrivals") or rec.get("arrival_qty") or 0.0)
                    arr_kg = round(arr_t * 1000.0, 1) if arr_t > 0 else None

                    norm_dist = normalize_district_name(str(rec.get("district", "")).strip())
                    prices_kg.append(price_kg)
                    if arr_kg is not None:
                        arrivals_kg_list.append(arr_kg)

                    if norm_dist in KNOWN_DISTRICTS:
                        districts_map = crop_entry.setdefault("districts", {})
                        dist_entry = districts_map.get(norm_dist, {})
                        dist_entry.update({
                            "modal_price": price_kg,
                            "min_price": min_kg,
                            "max_price": max_kg,
                            "arrivals_tonnes": round(arr_t, 2) if arr_t > 0 else float(dist_entry.get("arrivals_tonnes", 120.0)),
                            "last_updated": today_iso,
                        })
                        append_history_point(dist_entry, price_kg, arr_kg, max_len=28)
                        districts_map[norm_dist] = dist_entry
                except (ValueError, TypeError):
                    continue

            if prices_kg:
                prices_sorted = sorted(prices_kg)
                median_modal = round(float(prices_sorted[len(prices_sorted) // 2]), 2)
                mean_arr_kg = round(float(sum(arrivals_kg_list) / len(arrivals_kg_list)), 1) if arrivals_kg_list else None

                crop_entry["national_modal_price"] = median_modal
                crop_entry["national_min_price"] = min(prices_kg)
                crop_entry["national_max_price"] = max(prices_kg)
                crop_entry["last_updated"] = today_iso
                append_history_point(crop_entry, median_modal, mean_arr_kg, max_len=28)
                commodities_map[crop] = crop_entry
                updated_crops.append(crop)

                if prior_national > 1.0:
                    record_observed_actual(crop=crop, predicted_price=prior_national, actual_price=median_modal)
                    bias_updates.append(crop)
            else:
                skipped_crops.append(crop)

            time.sleep(0.25)
        except Exception as e:
            logger.error(f"[LiveSync] Error syncing {crop}: {e}")
            skipped_crops.append(crop)

    current_state.setdefault("metadata", {})
    current_state["metadata"]["last_synced_at"] = datetime.now().isoformat()
    current_state["metadata"]["sync_status"] = "SUCCESS_UPDATED" if updated_crops else "HEALTHY_CACHED"
    current_state["metadata"]["records_fetched_this_sync"] = records_fetched
    current_state["metadata"]["last_updated_crops"] = updated_crops
    current_state["metadata"]["bias_calibrated_crops"] = bias_updates

    save_market_state(current_state)
    elapsed = round(time.time() - start_time, 2)

    return {
        "status": "success",
        "synced_at": current_state["metadata"]["last_synced_at"],
        "records_fetched": records_fetched,
        "updated_crops_count": len(updated_crops),
        "updated_crops": updated_crops,
        "skipped_crops_count": len(skipped_crops),
        "bias_calibrated_count": len(bias_updates),
        "duration_seconds": elapsed,
    }


async def run_sync_in_background(target_crops: Optional[List[str]] = None) -> Dict[str, Any]:
    """Thread-safe async executor for the sync pipeline."""
    async with SYNC_LOCK:
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(None, sync_live_agmarknet_data, target_crops)


async def live_sync_daemon_loop(interval_hours: float = 6.0):
    """Long-running background task that refreshes mandi rates at regular intervals."""
    logger.info(f"[LiveSyncDaemon] Starting autonomous daemon (Interval: {interval_hours}h)")
    await asyncio.sleep(30)

    while True:
        try:
            logger.info("[LiveSyncDaemon] Triggering scheduled market sync...")
            result = await run_sync_in_background()
            logger.info(f"[LiveSyncDaemon] Sync completed: {result['records_fetched']} records, {result['updated_crops_count']} crops updated")
        except asyncio.CancelledError:
            logger.info("[LiveSyncDaemon] Daemon loop cancelled — shutting down")
            break
        except Exception as e:
            logger.error(f"[LiveSyncDaemon] Scheduled sync error: {e}")

        await asyncio.sleep(interval_hours * 3600)
