"""
SasyaVahini ML — Live 7-Day Agrometeorological Weather Service (Open-Meteo)

Provides non-blocking, 6-hour TTL-cached 7-day weather forecasts (temperature, humidity,
precipitation, evapotranspiration, soil moisture) per district hub with instant seasonal
fallback when offline or running in offline test environments.
"""

from __future__ import annotations

from datetime import datetime, timedelta
import json
import math
import os
import time
from typing import Dict, List, Tuple
import urllib.parse
import urllib.request

from app.training.features import detect_season, normalize_district_name

# Coordinates for supported APMC hubs (lat, lon)
HUB_COORDS: Dict[str, Tuple[float, float]] = {
    "Pune": (18.52, 73.85), "Nashik": (20.00, 73.79), "Ahmednagar": (19.09, 74.74),
    "Solapur": (17.66, 75.91), "Nagpur": (21.15, 79.09), "Satara": (17.68, 74.02),
    "Kolhapur": (16.70, 74.24), "Sangli": (16.85, 74.58), "Jalgaon": (21.01, 75.56),
    "Aurangabad": (19.88, 75.34), "Mumbai": (19.07, 72.88),
    "Kadapa": (14.47, 78.82), "Kurnool": (15.83, 78.04), "Guntur": (16.31, 80.44),
    "Chittoor": (13.21, 79.10), "Anantapur": (14.68, 77.60),
    "Hyderabad": (17.38, 78.49), "Warangal": (17.97, 79.59), "Khammam": (17.25, 80.15),
    "Bengaluru": (12.97, 77.59), "Belagavi": (15.85, 74.50), "Hubballi": (15.36, 75.12),
    "Indore": (22.72, 75.86), "Bhopal": (23.26, 77.41), "Jaipur": (26.91, 75.79),
    "Lucknow": (26.85, 80.95), "Varanasi": (25.32, 82.97), "Delhi": (28.70, 77.10),
    "Ahmedabad": (23.02, 72.57), "Surat": (21.17, 72.83), "Rajkot": (22.30, 70.80),
    "Chandigarh": (30.73, 76.78), "Ludhiana": (30.90, 75.86),
    "Kolkata": (22.57, 88.36), "Patna": (25.59, 85.14), "Bhubaneswar": (20.30, 85.82),
}

_WEATHER_CACHE: Dict[str, Tuple[float, List[dict]]] = {}
_CACHE_TTL_SECONDS = 6 * 3600


def _seasonal_fallback_7day(
    base_dt: datetime,
    fallback_temp: float,
    fallback_humidity: float = 55.0,
    fallback_rain: float = 1.0,
) -> List[dict]:
    """Generate smooth seasonal meteorological defaults when external API is unreachable."""
    season = detect_season(base_dt.month)
    default_soil = 0.30 if season == "Kharif" else 0.18
    days: List[dict] = []
    rain_sum = float(fallback_rain) * (4.0 if season == "Kharif" else 2.0)
    for h in range(1, 8):
        dt = base_dt + timedelta(days=h)
        t_val = float(fallback_temp)
        h_val = float(fallback_humidity)
        r_val = float(fallback_rain)
        et0 = max(1.5, 0.16 * t_val - 0.015 * h_val)
        days.append({
            "date": dt.strftime("%Y-%m-%d"),
            "temp_c": round(t_val, 1),
            "humidity_pct": round(h_val, 1),
            "rainfall_mm": round(r_val, 1),
            "rainfall_7d_sum": round(rain_sum, 1),
            "et0_evapotranspiration_mm": round(et0, 2),
            "soil_moisture_0_7cm": round(default_soil, 3),
            "source": "seasonal_fallback",
        })
    return days


def get_7day_weather_forecast(
    district: str,
    base_dt: datetime,
    fallback_temp: float = 26.0,
) -> List[dict]:
    """
    Fetch 7-day Open-Meteo daily forecast for a district hub with 6h caching
    and fast 1.5s timeout fallback so predictions are never blocked offline.
    """
    norm_dist = normalize_district_name(district)
    fallback_season = detect_season(base_dt.month)
    fb_hum = 68.0 if fallback_season == "Kharif" else 48.0
    fb_rain = 4.5 if fallback_season == "Kharif" else 0.2

    if os.getenv("DISABLE_EXTERNAL_WEATHER", "0") == "1" or norm_dist not in HUB_COORDS:
        return _seasonal_fallback_7day(base_dt, fallback_temp, fb_hum, fb_rain)

    now_ts = time.time()
    cached = _WEATHER_CACHE.get(norm_dist)
    if cached and (now_ts - cached[0]) < _CACHE_TTL_SECONDS:
        return cached[1]

    lat, lon = HUB_COORDS[norm_dist]
    params = urllib.parse.urlencode({
        "latitude": lat,
        "longitude": lon,
        "daily": "temperature_2m_mean,relative_humidity_2m_mean,precipitation_sum,et0_fao_evapotranspiration",
        "forecast_days": 8,
        "timezone": "Asia/Kolkata",
    })
    url = f"https://api.open-meteo.com/v1/forecast?{params}"

    try:
        req = urllib.request.Request(url, headers={"User-Agent": "SasyaVahini-Weather/1.0"})
        with urllib.request.urlopen(req, timeout=1.5) as resp:
            if resp.status == 200:
                payload = json.loads(resp.read().decode("utf-8"))
                daily = payload.get("daily", {})
                dates = daily.get("time", [])
                temps = daily.get("temperature_2m_mean", [])
                hums = daily.get("relative_humidity_2m_mean", [])
                rains = daily.get("precipitation_sum", [])
                et0s = daily.get("et0_fao_evapotranspiration", [])
                if len(dates) >= 2:
                    # Drop today (index 0) to align t+1 .. t+7 cleanly
                    start_idx = 1 if len(dates) >= 8 else 0
                    recent_rain = float(sum((r or 0.0) for r in rains[:start_idx + 1]))
                    out: List[dict] = []
                    for i in range(start_idx, min(len(dates), start_idx + 7)):
                        t_v = float(temps[i]) if i < len(temps) and temps[i] is not None else fallback_temp
                        h_v = float(hums[i]) if i < len(hums) and hums[i] is not None else fb_hum
                        r_v = float(rains[i]) if i < len(rains) and rains[i] is not None else fb_rain
                        e_v = float(et0s[i]) if i < len(et0s) and et0s[i] is not None else max(1.5, 0.16 * t_v - 0.015 * h_v)
                        recent_rain = max(r_v, recent_rain)
                        out.append({
                            "date": dates[i],
                            "temp_c": round(t_v, 1),
                            "humidity_pct": round(h_v, 1),
                            "rainfall_mm": round(r_v, 1),
                            "rainfall_7d_sum": round(recent_rain, 1),
                            "et0_evapotranspiration_mm": round(e_v, 2),
                            "soil_moisture_0_7cm": round(min(0.65, 0.18 + 0.01 * min(40.0, recent_rain)), 3),
                            "source": "open_meteo_live",
                        })
                    while len(out) < 7:
                        out.append(out[-1] if out else _seasonal_fallback_7day(base_dt, fallback_temp, fb_hum, fb_rain)[0])
                    _WEATHER_CACHE[norm_dist] = (now_ts, out)
                    return out
    except Exception:
        pass

    fb = _seasonal_fallback_7day(base_dt, fallback_temp, fb_hum, fb_rain)
    _WEATHER_CACHE[norm_dist] = (now_ts - _CACHE_TTL_SECONDS + 300, fb)  # Retry after 5m if offline
    return fb
