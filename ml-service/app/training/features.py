"""
SasyaVahini ML — Causal Multi-Principle Agricultural Feature Engineering v0.7.0

Centralizes causal feature engineering, 24-commodity econometric profiles, state-level spatial
price/supply spreads, Fourier seasonal harmonics, weather/soil stress indices, UPAG production,
MoSPI WPI food inflation, global futures pressure, and censored-mandi trade gap signals.
"""

import math
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Tuple
import numpy as np
import pandas as pd

from app.training.agronomic_matrix import (
    calculate_festival_multiplier,
    calculate_festival_proximity,
    calculate_fourier_harmonics,
    calculate_perishability_depreciation,
)


# ─── Commodity Catalog & Econometric Elasticity Baselines (24 Commodities) ───
# Agricultural demand elasticity (ε = %ΔQ / %ΔP) is characteristically inelastic (< 1.0)
# for staples, with higher elasticity for luxury fruits.
# Base modal prices are calibrated directly to empirical Agmarknet 2026 wholesale bulletins.
COMMODITY_PROFILES: Dict[str, dict] = {
    # ── Vegetables & Tubers ──────────────────────────────────────────────────
    "Tomato": {
        "baseline_demand_kg": 16000,
        "base_modal_price": 30.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.45,
        "perishability_days": 7,
        "perishability_tier": "HIGH",
        "category": "Vegetable",
    },
    "Onion": {
        "baseline_demand_kg": 18500,
        "base_modal_price": 54.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.32,
        "perishability_days": 45,
        "perishability_tier": "MEDIUM",
        "category": "Vegetable",
    },
    "Potato": {
        "baseline_demand_kg": 15000,
        "base_modal_price": 21.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.28,
        "perishability_days": 60,
        "perishability_tier": "LOW",
        "category": "Tuber",
    },
    "Brinjal": {
        "baseline_demand_kg": 6000,
        "base_modal_price": 22.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.50,
        "perishability_days": 7,
        "perishability_tier": "HIGH",
        "category": "Vegetable",
    },
    "Cauliflower": {
        "baseline_demand_kg": 6800,
        "base_modal_price": 20.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.52,
        "perishability_days": 7,
        "perishability_tier": "HIGH",
        "category": "Vegetable",
    },
    "Cabbage": {
        "baseline_demand_kg": 6500,
        "base_modal_price": 16.5,
        "msp_floor": 0.0,
        "price_elasticity": -0.48,
        "perishability_days": 10,
        "perishability_tier": "MEDIUM",
        "category": "Vegetable",
    },
    "Capsicum": {
        "baseline_demand_kg": 5000,
        "base_modal_price": 46.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.55,
        "perishability_days": 8,
        "perishability_tier": "HIGH",
        "category": "Vegetable",
    },
    "Cucumber": {
        "baseline_demand_kg": 7500,
        "base_modal_price": 22.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.50,
        "perishability_days": 6,
        "perishability_tier": "HIGH",
        "category": "Vegetable",
    },

    # ── Cereals & Grains ─────────────────────────────────────────────────────
    "Wheat": {
        "baseline_demand_kg": 12000,
        "base_modal_price": 28.5,
        "msp_floor": 22.75,
        "price_elasticity": -0.20,
        "perishability_days": 365,
        "perishability_tier": "DRY_GRAIN",
        "category": "Grain",
    },
    "Rice": {
        "baseline_demand_kg": 13000,
        "base_modal_price": 45.0,
        "msp_floor": 23.00,
        "price_elasticity": -0.24,
        "perishability_days": 365,
        "perishability_tier": "DRY_GRAIN",
        "category": "Grain",
    },
    "Maize": {
        "baseline_demand_kg": 9500,
        "base_modal_price": 26.0,
        "msp_floor": 22.25,
        "price_elasticity": -0.35,
        "perishability_days": 120,
        "perishability_tier": "DRY_GRAIN",
        "category": "Grain",
    },

    # ── Oilseeds & Commercial / Cash Crops ────────────────────────────────────
    "Soybean": {
        "baseline_demand_kg": 8500,
        "base_modal_price": 45.0,
        "msp_floor": 48.92,
        "price_elasticity": -0.38,
        "perishability_days": 150,
        "perishability_tier": "DRY_GRAIN",
        "category": "Oilseed",
    },
    "Cotton": {
        "baseline_demand_kg": 7200,
        "base_modal_price": 88.0,
        "msp_floor": 75.21,
        "price_elasticity": -0.42,
        "perishability_days": 240,
        "perishability_tier": "NON_PERISHABLE",
        "category": "Commercial",
    },
    "Sugarcane": {
        "baseline_demand_kg": 25000,
        "base_modal_price": 3.8,
        "msp_floor": 3.40,
        "price_elasticity": -0.15,
        "perishability_days": 3,
        "perishability_tier": "CRITICAL",
        "category": "Commercial",
    },

    # ── Fruits ───────────────────────────────────────────────────────────────
    "Banana": {
        "baseline_demand_kg": 12000,
        "base_modal_price": 48.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.40,
        "perishability_days": 6,
        "perishability_tier": "HIGH",
        "category": "Fruit",
    },
    "Grapes": {
        "baseline_demand_kg": 6500,
        "base_modal_price": 105.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.72,
        "perishability_days": 5,
        "perishability_tier": "HIGH",
        "category": "Fruit",
    },
    "Pomegranate": {
        "baseline_demand_kg": 5500,
        "base_modal_price": 140.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.65,
        "perishability_days": 20,
        "perishability_tier": "MEDIUM",
        "category": "Fruit",
    },
    "Mango": {
        "baseline_demand_kg": 7000,
        "base_modal_price": 120.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.68,
        "perishability_days": 8,
        "perishability_tier": "HIGH",
        "category": "Fruit",
    },
    "Papaya": {
        "baseline_demand_kg": 8000,
        "base_modal_price": 26.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.45,
        "perishability_days": 7,
        "perishability_tier": "HIGH",
        "category": "Fruit",
    },
    "Lemon": {
        "baseline_demand_kg": 4800,
        "base_modal_price": 56.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.36,
        "perishability_days": 15,
        "perishability_tier": "MEDIUM",
        "category": "Fruit",
    },

    # ── Spices & Aromatics ───────────────────────────────────────────────────
    "Chilli": {
        "baseline_demand_kg": 4500,
        "base_modal_price": 48.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.30,
        "perishability_days": 14,
        "perishability_tier": "MEDIUM",
        "category": "Spice",
    },
    "Garlic": {
        "baseline_demand_kg": 3800,
        "base_modal_price": 165.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.28,
        "perishability_days": 90,
        "perishability_tier": "LOW",
        "category": "Spice",
    },
    "Ginger": {
        "baseline_demand_kg": 4200,
        "base_modal_price": 92.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.35,
        "perishability_days": 30,
        "perishability_tier": "MEDIUM",
        "category": "Spice",
    },
    "Turmeric": {
        "baseline_demand_kg": 4000,
        "base_modal_price": 155.0,
        "msp_floor": 0.0,
        "price_elasticity": -0.30,
        "perishability_days": 300,
        "perishability_tier": "NON_PERISHABLE",
        "category": "Spice",
    },
}

KNOWN_CROPS = list(COMMODITY_PROFILES.keys())

# 36 Major Regional Production & Terminal APMC Districts
KNOWN_DISTRICTS = [
    # Maharashtra (11)
    "Pune", "Nashik", "Ahmednagar", "Solapur", "Nagpur",
    "Satara", "Kolhapur", "Sangli", "Jalgaon", "Aurangabad", "Mumbai",
    # Andhra Pradesh & Telangana (8)
    "Kadapa", "Kurnool", "Guntur", "Chittoor", "Hyderabad", 
    "Warangal", "Khammam", "Anantapur",
    # Karnataka (3)
    "Bengaluru", "Belagavi", "Hubballi",
    # Madhya Pradesh (2)
    "Indore", "Bhopal",
    # Rajasthan (1)
    "Jaipur",
    # Uttar Pradesh (2)
    "Lucknow", "Varanasi",
    # Delhi NCT (1)
    "Delhi",
    # Gujarat (3)
    "Ahmedabad", "Surat", "Rajkot",
    # Punjab & Haryana (2)
    "Chandigarh", "Ludhiana",
    # Eastern & Central Belts (3)
    "Kolkata", "Patna", "Bhubaneswar",
]

# Regional Spatial Price Index Multipliers (M_loc)
# Terminal consumption hubs trade at a premium; rural harvest belts trade at farm-gate discount.
DISTRICT_PRICE_FACTORS: Dict[str, float] = {
    # Terminal Mega-Hubs (Heavy urban demand, freight & handling added)
    "Mumbai": 1.28,      # Vashi APMC (+28%)
    "Delhi": 1.24,       # Azadpur APMC (+24%)
    "Bengaluru": 1.22,   # Yeshwanthpur APMC (+22%)
    "Kolkata": 1.20,     # Posta / Koley (+20%)
    "Hyderabad": 1.18,   # Bowenpally APMC (+18%)

    # Secondary Metro & Regional Commercial Hubs
    "Pune": 1.12,        # Gultekdi APMC (+12%)
    "Ahmedabad": 1.11,   # Jamalpur / Vasna (+11%)
    "Surat": 1.10,       # Industrial consumption (+10%)
    "Chandigarh": 1.08,  # Northern regional hub (+8%)
    "Ludhiana": 1.08,    # Punjab grain and commercial hub (+8%)
    "Nagpur": 1.07,      # Kalamna Market (+7%)
    "Jaipur": 1.06,      # Muhana Mandi (+6%)
    "Indore": 1.05,      # Choithram Mandi (+5%)
    "Lucknow": 1.05,     # Dubagga Mandi (+5%)
    "Patna": 1.05,       # Eastern distribution (+5%)
    "Bhopal": 1.04,      # Karond Mandi (+4%)
    "Bhubaneswar": 1.04, # Coastal eastern hub (+4%)
    "Rajkot": 1.02,      # Saurashtra commercial center (+2%)

    # Semi-Urban Trade Centers & Inter-state Gateways
    "Kolhapur": 0.98,
    "Aurangabad": 0.98,
    "Belagavi": 0.98,
    "Hubballi": 0.97,
    "Sangli": 0.97,
    "Varanasi": 0.97,
    "Satara": 0.96,
    "Warangal": 0.96,
    "Khammam": 0.95,
    "Chittoor": 0.95,

    # Primary Rural Harvest Belts (Heavy producer surplus, farm-gate wholesale origin)
    "Solapur": 0.95,
    "Guntur": 0.94,      # Major spice & agricultural origin (-6%)
    "Nashik": 0.93,      # Lasalgaon / Pimpalgaon harvest basin (-7%)
    "Jalgaon": 0.93,     # Banana & pulse belt (-7%)
    "Kadapa": 0.92,      # Rayalaseema farm belt (-8%)
    "Anantapur": 0.92,   # Groundnut & horticulture basin (-8%)
    "Kurnool": 0.91,     # Andhra farming hub (-9%)
    "Ahmednagar": 0.91,  # Rural production cluster (-9%)
}


def get_district_price_factor(district: str) -> float:
    """Return regional price multiplier for a district/mandi hub relative to national benchmark."""
    return DISTRICT_PRICE_FACTORS.get(normalize_district_name(district), 1.00)


DISTRICT_STATE_MAP: Dict[str, str] = {
    "Pune": "Maharashtra", "Nashik": "Maharashtra", "Ahmednagar": "Maharashtra",
    "Solapur": "Maharashtra", "Nagpur": "Maharashtra", "Satara": "Maharashtra",
    "Kolhapur": "Maharashtra", "Sangli": "Maharashtra", "Jalgaon": "Maharashtra",
    "Aurangabad": "Maharashtra", "Mumbai": "Maharashtra",
    "Kadapa": "Andhra Pradesh", "Kurnool": "Andhra Pradesh",
    "Guntur": "Andhra Pradesh", "Chittoor": "Andhra Pradesh",
    "Anantapur": "Andhra Pradesh", "Madanapalle": "Andhra Pradesh",
    "Hyderabad": "Telangana", "Warangal": "Telangana", "Khammam": "Telangana",
    "Bengaluru": "Karnataka", "Belagavi": "Karnataka", "Hubballi": "Karnataka",
    "Indore": "Madhya Pradesh", "Bhopal": "Madhya Pradesh",
    "Jaipur": "Rajasthan",
    "Lucknow": "Uttar Pradesh", "Varanasi": "Uttar Pradesh",
    "Delhi": "Delhi",
    "Ahmedabad": "Gujarat", "Surat": "Gujarat", "Rajkot": "Gujarat",
    "Chandigarh": "Chandigarh", "Ludhiana": "Punjab",
    "Kolkata": "West Bengal", "Patna": "Bihar", "Bhubaneswar": "Odisha",
    "Raipur": "Chhattisgarh",
}

DISTRICT_ALIASES: Dict[str, str] = {
    "ahilyanagar": "Ahmednagar",
    "ahmadnagar": "Ahmednagar",
    "chattrapati sambhajinagar": "Aurangabad",
    "chhatrapati sambhajinagar": "Aurangabad",
    "sambhajinagar": "Aurangabad",
    "bangalore": "Bengaluru",
    "bangalore urban": "Bengaluru",
    "bangalore rural": "Bengaluru",
    "bengaluru urban": "Bengaluru",
    "bengaluru rural": "Bengaluru",
    "belgaum": "Belagavi",
    "hubli": "Hubballi",
    "bombay": "Mumbai",
    "mumbai suburban": "Mumbai",
    "calcutta": "Kolkata",
    "new delhi": "Delhi",
    "cuddapah": "Kadapa",
    "ysr kadapa": "Kadapa",
    "nellore": "Nellore",
    "madanapalle": "Chittoor",
}

COMMODITY_CATEGORIES: List[str] = [
    "Vegetable", "Fruit", "Grain", "Cash Crop", "Spice", "PulseOilseed",
]

CATEGORY_DEFAULTS: Dict[str, dict] = {
    "Vegetable": {"baseline_demand_kg": 12000.0, "base_modal_price": 32.0, "msp_floor": 0.0, "price_elasticity": -0.45, "perishability_days": 10, "perishability_tier": "HIGH", "category": "Vegetable"},
    "Fruit": {"baseline_demand_kg": 8000.0, "base_modal_price": 55.0, "msp_floor": 0.0, "price_elasticity": -0.75, "perishability_days": 12, "perishability_tier": "HIGH", "category": "Fruit"},
    "Grain": {"baseline_demand_kg": 45000.0, "base_modal_price": 26.0, "msp_floor": 23.0, "price_elasticity": -0.22, "perishability_days": 365, "perishability_tier": "NON_PERISHABLE", "category": "Grain"},
    "Cash Crop": {"baseline_demand_kg": 25000.0, "base_modal_price": 55.0, "msp_floor": 48.0, "price_elasticity": -0.25, "perishability_days": 365, "perishability_tier": "NON_PERISHABLE", "category": "Cash Crop"},
    "Spice": {"baseline_demand_kg": 4500.0, "base_modal_price": 110.0, "msp_floor": 0.0, "price_elasticity": -0.32, "perishability_days": 90, "perishability_tier": "LOW", "category": "Spice"},
    "PulseOilseed": {"baseline_demand_kg": 18000.0, "base_modal_price": 68.0, "msp_floor": 58.0, "price_elasticity": -0.28, "perishability_days": 365, "perishability_tier": "NON_PERISHABLE", "category": "PulseOilseed"},
}

COMMODITY_ALIAS_MAP: Dict[str, Tuple[str, str]] = {
    "arhar (tur)": ("Arhar", "PulseOilseed"),
    "red gram": ("Arhar", "PulseOilseed"),
    "bengal gram": ("Gram", "PulseOilseed"),
    "black gram": ("Urad", "PulseOilseed"),
    "black gram (urd beans)(whole)": ("Urad", "PulseOilseed"),
    "green gram": ("Moong", "PulseOilseed"),
    "green gram (moong)(whole)": ("Moong", "PulseOilseed"),
    "lentil (masur)(whole)": ("Masur", "PulseOilseed"),
    "mustard": ("Mustard", "PulseOilseed"),
    "groundnut": ("Groundnut", "PulseOilseed"),
    "paddy(dhan)(common)": ("Rice", "Grain"),
    "paddy(dhan)": ("Rice", "Grain"),
    "paddy(common)": ("Rice", "Grain"),
    "bajra(pearl millet/cumbu)": ("Bajra", "Grain"),
    "jowar(sorghum)": ("Jowar", "Grain"),
    "bhindi(ladies finger)": ("Okra", "Vegetable"),
    "green chilli": ("Chilli", "Spice"),
    "chilli red": ("Chilli", "Spice"),
    "turmeric(raw)": ("Turmeric", "Spice"),
    "apple": ("Apple", "Fruit"),
    "arecanut(betelnut/supari)": ("Arecanut", "Spice"),
}


def normalize_district_name(district: str) -> str:
    """Normalize historical / variant Indian district spellings to canonical hub names."""
    if not district:
        return "Pune"
    clean = str(district).strip()
    return DISTRICT_ALIASES.get(clean.lower(), clean)


def get_district_state(district: str) -> str:
    """Return actual Indian state for any canonical district hub."""
    norm = normalize_district_name(district)
    return DISTRICT_STATE_MAP.get(norm, "Maharashtra")


def get_commodity_profile(crop: str, category_override: Optional[str] = None) -> dict:
    """Return commodity econometric profile without silently masquerading unknown crops as Tomato."""
    if crop in COMMODITY_PROFILES:
        return COMMODITY_PROFILES[crop]
    alias = COMMODITY_ALIAS_MAP.get(str(crop).strip().lower())
    if alias and alias[0] in COMMODITY_PROFILES:
        return COMMODITY_PROFILES[alias[0]]
    cat = category_override or (alias[1] if alias else "PulseOilseed")
    return CATEGORY_DEFAULTS.get(cat, CATEGORY_DEFAULTS["PulseOilseed"])


KNOWN_SEASONS = ["Kharif", "Rabi", "Zaid"]


# ─── APMC Road Distance Matrix (Kilometers) ──────────────────────────────────
# Connects agricultural production clusters with major terminal APMC consumption centers.
MANDI_DISTANCE_MATRIX: Dict[Tuple[str, str], float] = {
    # Maharashtra / Western Corridors
    ("Pune", "Mumbai"): 152.0,
    ("Pune", "Nashik"): 210.0,
    ("Pune", "Ahmednagar"): 120.0,
    ("Pune", "Satara"): 115.0,
    ("Pune", "Solapur"): 250.0,
    ("Pune", "Kolhapur"): 235.0,
    ("Pune", "Sangli"): 240.0,
    ("Nashik", "Mumbai"): 168.0,
    ("Nashik", "Ahmednagar"): 160.0,
    ("Nashik", "Jalgaon"): 235.0,
    ("Ahmednagar", "Mumbai"): 255.0,
    ("Solapur", "Mumbai"): 395.0,
    ("Kolhapur", "Mumbai"): 380.0,
    ("Nagpur", "Mumbai"): 815.0,
    ("Nagpur", "Pune"): 720.0,
    ("Nagpur", "Bhopal"): 350.0,
    ("Jalgaon", "Mumbai"): 415.0,
    ("Aurangabad", "Pune"): 235.0,
    ("Aurangabad", "Mumbai"): 335.0,
    ("Ahmedabad", "Mumbai"): 525.0,
    ("Surat", "Mumbai"): 285.0,
    ("Ahmedabad", "Surat"): 265.0,

    # South Corridors (Kadapa, Kurnool, Guntur, Hyderabad, Bengaluru)
    ("Kadapa", "Bengaluru"): 280.0,
    ("Kadapa", "Hyderabad"): 410.0,
    ("Kurnool", "Hyderabad"): 215.0,
    ("Kurnool", "Bengaluru"): 360.0,
    ("Guntur", "Hyderabad"): 270.0,
    ("Hyderabad", "Bengaluru"): 570.0,
    ("Hyderabad", "Mumbai"): 710.0,
    ("Bengaluru", "Mumbai"): 980.0,

    # Central / North Corridors
    ("Indore", "Bhopal"): 195.0,
    ("Indore", "Mumbai"): 585.0,
    ("Bhopal", "Delhi"): 780.0,
    ("Jaipur", "Delhi"): 280.0,
    ("Chandigarh", "Delhi"): 245.0,
    ("Lucknow", "Delhi"): 530.0,
    ("Kolkata", "Delhi"): 1470.0,
}


def get_mandi_distance(origin: str, destination: str) -> float:
    """Return highway road transit distance between two APMC districts in km."""
    if origin == destination:
        return 0.0
    return MANDI_DISTANCE_MATRIX.get(
        (origin, destination),
        MANDI_DISTANCE_MATRIX.get((destination, origin), 220.0),
    )


def compute_mandi_arbitrage(
    crop: str,
    origin_district: str,
    local_modal_price: float,
    current_supply_kg: float,
) -> dict:
    """
    Calculates whether a farmer/FPO should sell locally or dispatch produce to
    a neighboring regional consumption hub (e.g. Pune -> Vashi/Mumbai APMC).
    Accounts for commercial freight (diesel rate ₹90/L + standard truck freight ₹3.50/t-km).
    """
    profile = COMMODITY_PROFILES.get(crop, COMMODITY_PROFILES["Tomato"])

    # Determine regional terminal candidates
    if origin_district in ["Kadapa", "Kurnool", "Guntur", "Hyderabad", "Bengaluru"]:
        candidate_mandis = ["Bengaluru", "Hyderabad", "Mumbai"]
    elif origin_district in ["Indore", "Bhopal", "Jaipur", "Lucknow", "Delhi", "Chandigarh"]:
        candidate_mandis = ["Delhi", "Indore", "Jaipur"]
    elif origin_district in ["Kolkata"]:
        candidate_mandis = ["Kolkata"]
    else:
        candidate_mandis = ["Mumbai", "Pune", "Nashik", "Nagpur", "Ahmedabad"]

    if origin_district in candidate_mandis:
        candidate_mandis = [m for m in candidate_mandis if m != origin_district]

    best_advisory = {
        "origin_mandi": f"{origin_district} APMC",
        "recommended_mandi": f"{origin_district} APMC",
        "origin_modal_price": round(local_modal_price, 2),
        "target_modal_price": round(local_modal_price, 2),
        "freight_cost_per_kg": 0.0,
        "net_arbitrage_gain_per_kg": 0.0,
        "distance_km": 0.0,
        "signal": "SELL_LOCAL",
    }

    best_net_gain = 0.0

    # Large consumption terminal mandis generally trade at a premium over production centers
    mandi_premium_factors = {
        "Mumbai": 1.28,  # Vashi APMC has high terminal demand & premium buyers
        "Delhi": 1.25,   # Azadpur APMC
        "Bengaluru": 1.22, # Yeshwanthpur APMC
        "Hyderabad": 1.18, # Bowenpally APMC
        "Kolkata": 1.20,
        "Pune": 1.15,
        "Ahmedabad": 1.12,
        "Nashik": 1.05,
        "Nagpur": 1.12,
        "Indore": 1.10,
        "Jaipur": 1.10,
    }

    for target in candidate_mandis:
        dist = get_mandi_distance(origin_district, target)
        if dist > 550 and profile["perishability_tier"] in ("CRITICAL", "HIGH"):
            continue  # Avoid high spoilage risk on distant routes for perishable items

        # Freight: ₹3.50 per tonne-km = ₹0.0035 per kg-km + ₹0.35/kg loading/unloading
        freight_per_kg = (dist * 0.0035) + 0.35
        expected_target_price = local_modal_price * mandi_premium_factors.get(target, 1.10)
        net_gain = expected_target_price - local_modal_price - freight_per_kg

        if net_gain > best_net_gain and net_gain >= 1.5:  # Require at least ₹1.5/kg net buffer to justify haulage
            best_net_gain = net_gain
            best_advisory = {
                "origin_mandi": f"{origin_district} APMC",
                "recommended_mandi": f"{target} APMC",
                "origin_modal_price": round(local_modal_price, 2),
                "target_modal_price": round(expected_target_price, 2),
                "freight_cost_per_kg": round(freight_per_kg, 2),
                "net_arbitrage_gain_per_kg": round(net_gain, 2),
                "distance_km": round(dist, 1),
                "signal": "STRONG_ARBITRAGE" if net_gain > 3.0 else "MODERATE_ARBITRAGE",
            }

    return best_advisory


def detect_season(month: int) -> str:
    """Infer Indian agricultural season from month number."""
    if month in (6, 7, 8, 9, 10):
        return "Kharif"
    elif month in (11, 12, 1, 2, 3):
        return "Rabi"
    else:
        return "Zaid"


def month_cyclical_features(month: int) -> dict:
    """Encode month into cyclical sin/cos coordinates."""
    angle = 2 * math.pi * (month - 1) / 12
    return {
        "month_sin": round(math.sin(angle), 6),
        "month_cos": round(math.cos(angle), 6),
    }


def _clip(val: float, lo: float, hi: float) -> float:
    return float(min(hi, max(lo, float(val))))


def _safe_ratio(num: float, den: float, floor: float = 0.1, lo: float = -0.95, hi: float = 5.0) -> float:
    return _clip(float(num) / max(floor, float(den)), lo, hi)


def build_advanced_feature_row(
    crop: str,
    district: str,
    month: Optional[int] = None,
    day: Optional[int] = None,
    year: Optional[int] = None,
    season: Optional[str] = None,
    festival_period: bool = False,
    previous_demand_kg: Optional[float] = None,
    current_supply_kg: Optional[float] = None,
    supply_lag7_kg: Optional[float] = None,
    temperature_celsius: Optional[float] = None,
    humidity_pct: Optional[float] = None,
    rainfall_mm: Optional[float] = None,
    modal_price_lag1: Optional[float] = None,
    modal_price_lag7: Optional[float] = None,
    export_ban_active: Optional[float] = None,  # kept for backward caller compatibility (unused in causal feature vector)
    diesel_friction_index: Optional[float] = None,
    climate_anomaly_risk: Optional[float] = None,  # kept for backward caller compatibility
    macro_buffer_release: Optional[float] = None,
    horizon_h: Optional[int] = None,
    # ── v0.7.0 Causal Multi-Principle Inputs ─────────────────────────────────
    origin_dt: Optional[datetime] = None,
    modal_price_lag3: Optional[float] = None,
    modal_price_lag14: Optional[float] = None,
    price_ema_7d: Optional[float] = None,
    price_ema_14d: Optional[float] = None,
    price_ema_28d: Optional[float] = None,
    price_volatility_7d: Optional[float] = None,
    price_volatility_14d: Optional[float] = None,
    price_std_14d: Optional[float] = None,
    price_spread_pct: Optional[float] = None,
    state_modal_price_lag1: Optional[float] = None,
    state_arrival_lag1: Optional[float] = None,
    arrival_ema_7d: Optional[float] = None,
    arrival_ema_28d: Optional[float] = None,
    arrival_volatility_14d: Optional[float] = None,
    days_since_last_trade: Optional[float] = None,
    rainfall_7d_sum: Optional[float] = None,
    et0_evapotranspiration_mm: Optional[float] = None,
    soil_moisture_0_7cm: Optional[float] = None,
    wpi_food_ratio: Optional[float] = None,
    brent_crude_norm: Optional[float] = None,
    usdinr_norm: Optional[float] = None,
    global_agri_index: Optional[float] = None,
    upag_log_production: Optional[float] = None,
    upag_yield_norm: Optional[float] = None,
    category_override: Optional[str] = None,
    days_until_festival_override: Optional[float] = None,
    days_since_festival_override: Optional[float] = None,
) -> dict:
    """
    Construct a strictly causal, multi-principle agricultural feature vector (v0.7.0).
    Combines multi-scale lagged market prices & arrivals, spatial state spreads,
    censored-mandi trade gap telemetry, Open-Meteo weather/soil stress, UPAG production,
    lagged MoSPI WPI inflation, and global commodity pressure without hardcoded year heuristics.
    """
    _ = (export_ban_active, climate_anomaly_risk)
    now = datetime.now()
    if origin_dt is not None:
        sample_dt = origin_dt
        year, month, day = sample_dt.year, sample_dt.month, sample_dt.day
    else:
        if year is None:
            year = now.year
        if month is None:
            month = now.month
        if day is None:
            day = min(now.day, 28)
        try:
            sample_dt = datetime(year, month, day)
        except ValueError:
            sample_dt = datetime(year, month, 15)

    h_days = int(max(1, min(30, round(float(horizon_h or 1.0)))))
    target_dt = sample_dt + timedelta(days=h_days)

    norm_district = normalize_district_name(district)
    if season is None:
        season = detect_season(target_dt.month)

    profile = get_commodity_profile(crop, category_override=category_override)
    category = profile.get("category", "Vegetable")
    base_demand = float(profile["baseline_demand_kg"])
    dist_factor = get_district_price_factor(norm_district)
    base_price = round(float(profile["base_modal_price"]) * dist_factor, 2)
    msp_floor = float(profile.get("msp_floor", 0.0))

    # Causal arrival baselines & smooth defaults when offline
    if previous_demand_kg is None:
        previous_demand_kg = float(base_demand)
    if current_supply_kg is None:
        current_supply_kg = float(previous_demand_kg)
    if supply_lag7_kg is None:
        supply_lag7_kg = float(current_supply_kg)
    if arrival_ema_7d is None:
        arrival_ema_7d = 0.55 * float(previous_demand_kg) + 0.45 * float(supply_lag7_kg)
    if arrival_ema_28d is None:
        arrival_ema_28d = 0.40 * float(arrival_ema_7d) + 0.60 * float(supply_lag7_kg)
    if arrival_volatility_14d is None:
        arrival_volatility_14d = abs(float(previous_demand_kg) - float(arrival_ema_28d)) / max(100.0, float(arrival_ema_28d))
    if state_arrival_lag1 is None:
        state_arrival_lag1 = float(arrival_ema_28d)
    if days_since_last_trade is None:
        days_since_last_trade = 1.0

    # Causal price baselines & smooth defaults when offline
    if modal_price_lag1 is None:
        modal_price_lag1 = base_price
    if modal_price_lag7 is None:
        modal_price_lag7 = float(modal_price_lag1)
    if modal_price_lag3 is None:
        modal_price_lag3 = 0.65 * float(modal_price_lag1) + 0.35 * float(modal_price_lag7)
    if modal_price_lag14 is None:
        modal_price_lag14 = float(modal_price_lag7)
    if price_ema_7d is None:
        price_ema_7d = 0.5 * float(modal_price_lag1) + 0.3 * float(modal_price_lag3) + 0.2 * float(modal_price_lag7)
    if price_ema_14d is None:
        price_ema_14d = 0.4 * float(price_ema_7d) + 0.3 * float(modal_price_lag7) + 0.3 * float(modal_price_lag14)
    if price_ema_28d is None:
        price_ema_28d = 0.55 * float(price_ema_14d) + 0.45 * float(modal_price_lag14)
    if price_volatility_7d is None:
        price_volatility_7d = abs(float(modal_price_lag1) - float(modal_price_lag7)) / max(0.5, float(price_ema_7d))
    if price_volatility_14d is None:
        price_volatility_14d = abs(float(modal_price_lag1) - float(modal_price_lag14)) / max(0.5, float(price_ema_14d))
    if price_std_14d is None:
        price_std_14d = float(price_volatility_14d) * max(0.5, float(price_ema_14d))
    if price_spread_pct is None:
        price_spread_pct = 0.12
    if state_modal_price_lag1 is None:
        state_modal_price_lag1 = float(modal_price_lag1)

    # Weather / soil defaults
    if temperature_celsius is None:
        temperature_celsius = 26.0 + 7.5 * math.sin((target_dt.month - 4) * math.pi / 6)
    if humidity_pct is None:
        humidity_pct = 68.0 if season == "Kharif" else 48.0
    if rainfall_mm is None:
        rainfall_mm = 4.5 if season == "Kharif" else 0.2
    if rainfall_7d_sum is None:
        rainfall_7d_sum = float(rainfall_mm) * (4.0 if season == "Kharif" else 2.0)
    if et0_evapotranspiration_mm is None:
        et0_evapotranspiration_mm = max(1.5, 0.16 * float(temperature_celsius) - 0.015 * float(humidity_pct))
    if soil_moisture_0_7cm is None:
        soil_moisture_0_7cm = 0.30 if season == "Kharif" else 0.18

    # Macro defaults (neutral ratios = 1.0 when unavailable pre-2021)
    wpi_val = float(wpi_food_ratio) if wpi_food_ratio is not None else 1.0
    brent_val = (
        float(brent_crude_norm)
        if brent_crude_norm is not None
        else (float(diesel_friction_index) if diesel_friction_index is not None else 1.0)
    )
    usdinr_val = float(usdinr_norm) if usdinr_norm is not None else 1.0
    global_agri_val = float(global_agri_index) if global_agri_index is not None else 1.0
    upag_prod_val = float(upag_log_production) if upag_log_production is not None else math.log1p(max(1000.0, base_demand * 12.0))
    upag_yield_val = float(upag_yield_norm) if upag_yield_norm is not None else 1.0

    # Festival & harmonic signals evaluated strictly on known target date (t + h)
    fest_mult, _fest_name, days_until_fest, days_since_fest = calculate_festival_proximity(target_dt, crop)
    if days_until_festival_override is not None:
        days_until_fest = float(days_until_festival_override)
    if days_since_festival_override is not None:
        days_since_fest = float(days_since_festival_override)
    effective_fest_flag = 1.0 if (festival_period or fest_mult > 1.08 or days_until_fest <= 2) else 0.0

    harmonics = calculate_fourier_harmonics(target_dt)
    origin_dow = sample_dt.weekday()
    target_dow = target_dt.weekday()
    origin_dow_angle = 2.0 * math.pi * origin_dow / 7.0
    target_dow_angle = 2.0 * math.pi * target_dow / 7.0
    target_month_angle = 2.0 * math.pi * (target_dt.month - 1) / 12.0

    row = {}

    # 1. Cyclical origin & target calendar seasonality
    row.update(month_cyclical_features(sample_dt.month))
    row["target_month_sin"] = round(math.sin(target_month_angle), 6)
    row["target_month_cos"] = round(math.cos(target_month_angle), 6)
    row["doy_sin"] = harmonics["doy_sin"]
    row["doy_cos"] = harmonics["doy_cos"]
    row["semi_sin"] = harmonics["semi_sin"]
    row["semi_cos"] = harmonics["semi_cos"]
    row["dow_sin"] = round(math.sin(origin_dow_angle), 6)
    row["dow_cos"] = round(math.cos(origin_dow_angle), 6)
    row["is_weekend"] = 1.0 if origin_dow in (5, 6) else 0.0
    row["target_dow_sin"] = round(math.sin(target_dow_angle), 6)
    row["target_dow_cos"] = round(math.cos(target_dow_angle), 6)
    row["target_is_weekend"] = 1.0 if target_dow in (5, 6) else 0.0
    row["horizon_h"] = float(h_days)

    # 2. Causal arrival / demand dynamics & censored trade gap
    prev_q = max(0.0, float(previous_demand_kg))
    curr_s = max(0.0, float(current_supply_kg))
    lag7_q = max(0.0, float(supply_lag7_kg))
    ema7_q = max(0.0, float(arrival_ema_7d))
    ema28_q = max(1.0, float(arrival_ema_28d))

    row["previous_demand_kg"] = prev_q
    row["current_supply_kg"] = curr_s
    row["supply_tonnes"] = round(curr_s / 1000.0, 3)
    row["supply_lag7_kg"] = lag7_q
    row["arrival_ema_7d"] = round(ema7_q, 2)
    row["arrival_ema_28d"] = round(ema28_q, 2)
    row["log_arrival_lag1"] = round(math.log(prev_q + 100.0), 5)
    row["log_arrival_lag7"] = round(math.log(lag7_q + 100.0), 5)
    row["log_arrival_ema7"] = round(math.log(ema7_q + 100.0), 5)
    row["log_arrival_ema28"] = round(math.log(ema28_q + 100.0), 5)
    row["demand_supply_ratio"] = round(_safe_ratio(prev_q, ema28_q, floor=100.0, lo=0.05, hi=8.0), 4)
    row["supply_momentum_7d"] = round(_safe_ratio(ema7_q - ema28_q, ema28_q, floor=100.0, lo=-0.95, hi=5.0), 4)
    row["arrival_volatility_14d"] = round(_clip(float(arrival_volatility_14d), 0.0, 3.0), 4)
    row["arrival_glut_ratio"] = round(_safe_ratio(ema28_q, base_demand, floor=100.0, lo=0.02, hi=25.0), 4)
    row["state_arrival_ratio_lag1"] = round(_safe_ratio(prev_q, float(state_arrival_lag1), floor=100.0, lo=0.02, hi=10.0), 4)
    row["days_since_last_trade"] = round(_clip(float(days_since_last_trade), 0.0, 45.0), 1)

    # 3. Causal multi-scale market price dynamics & spatial spreads
    p1 = max(0.5, float(modal_price_lag1))
    p3 = max(0.5, float(modal_price_lag3))
    p7 = max(0.5, float(modal_price_lag7))
    p14 = max(0.5, float(modal_price_lag14))
    p_ema3 = max(0.5, 0.55 * p1 + 0.45 * p3)
    p_ema7 = max(0.5, float(price_ema_7d))
    p_ema14 = max(0.5, float(price_ema_14d))
    p_ema28 = max(0.5, float(price_ema_28d))
    vol7 = _clip(float(price_volatility_7d), 0.0, 2.5)
    vol14 = _clip(float(price_volatility_14d), 0.0, 2.5)
    std14 = max(0.2, float(price_std_14d))

    row["modal_price_lag1"] = round(p1, 2)
    row["modal_price_lag3"] = round(p3, 2)
    row["modal_price_lag7"] = round(p7, 2)
    row["modal_price_lag14"] = round(p14, 2)
    row["log_spot_price"] = round(math.log(p1 + 1.0), 5)
    row["price_ema_3d"] = round(p_ema3, 2)
    row["price_ema_7d"] = round(p_ema7, 2)
    row["price_ema_14d"] = round(p_ema14, 2)
    row["price_ema_28d"] = round(p_ema28, 2)
    row["price_momentum_3d"] = round(_safe_ratio(p1 - p3, p3, floor=0.5, lo=-0.85, hi=3.0), 4)
    row["price_momentum_7d"] = round(_safe_ratio(p1 - p7, p7, floor=0.5, lo=-0.85, hi=3.0), 4)
    row["price_momentum_14d"] = round(_safe_ratio(p1 - p14, p14, floor=0.5, lo=-0.85, hi=3.0), 4)
    row["price_ratio_ema28"] = round(_safe_ratio(p1, p_ema28, floor=0.5, lo=0.2, hi=4.0), 4)
    row["price_volatility_7d"] = round(vol7, 4)
    row["price_volatility_14d"] = round(vol14, 4)
    row["bollinger_bandwidth"] = round(4.0 * vol14, 4)
    row["bollinger_zscore"] = round(_clip((p1 - p_ema14) / std14, -4.0, 4.0), 4)
    row["price_spread_pct"] = round(_clip(float(price_spread_pct), 0.0, 2.5), 4)
    row["state_modal_price_lag1"] = round(max(0.5, float(state_modal_price_lag1)), 2)
    row["local_vs_state_price_ratio"] = round(_safe_ratio(p1, float(state_modal_price_lag1), floor=0.5, lo=0.25, hi=3.5), 4)
    row["msp_floor_ratio"] = round(_safe_ratio(p1, msp_floor, floor=1.0, lo=0.3, hi=4.0), 4) if msp_floor > 0 else 1.0

    # 4. Exogenous weather, soil moisture, evapotranspiration & festivals
    row["festival_flag"] = effective_fest_flag
    row["festival_multiplier"] = round(float(fest_mult), 3)
    row["days_until_festival"] = round(_clip(float(days_until_fest), 0.0, 60.0), 1)
    row["days_since_festival"] = round(_clip(float(days_since_fest), 0.0, 60.0), 1)
    row["temperature_celsius"] = round(_clip(float(temperature_celsius), -5.0, 52.0), 1)
    row["humidity_pct"] = round(_clip(float(humidity_pct), 5.0, 100.0), 1)
    row["rainfall_mm"] = round(_clip(float(rainfall_mm), 0.0, 350.0), 1)
    row["rainfall_7d_sum"] = round(_clip(float(rainfall_7d_sum), 0.0, 800.0), 1)
    row["heat_stress_index"] = round(row["temperature_celsius"] + 0.05 * row["humidity_pct"], 2)
    row["et0_evapotranspiration_mm"] = round(_clip(float(et0_evapotranspiration_mm), 0.0, 18.0), 2)
    row["soil_moisture_0_7cm"] = round(_clip(float(soil_moisture_0_7cm), 0.0, 0.8), 3)

    # 5. Perishability degradation & economic elasticity
    is_perishable = 1.0 if profile["perishability_tier"] in ("CRITICAL", "HIGH") else 0.0
    row["perishability_heat_penalty"] = round(max(0.0, (row["temperature_celsius"] - 28.0)) * is_perishable, 3)
    row["price_elasticity_coeff"] = float(profile["price_elasticity"])
    row["perishability_baseline_days"] = float(profile["perishability_days"])

    deprec = calculate_perishability_depreciation(
        crop=crop,
        base_modal_price=p1,
        transit_days=1.5,
        temp_c=row["temperature_celsius"],
    )
    row["shelf_life_depreciation_factor"] = deprec["decay_fraction"]

    # 6. Causal Macro Inflation, Global Energy/FX & UPAG Structural Production
    row["wpi_food_ratio"] = round(_clip(wpi_val, 0.5, 2.5), 4)
    row["brent_crude_norm"] = round(_clip(brent_val, 0.3, 3.0), 4)
    row["usdinr_norm"] = round(_clip(usdinr_val, 0.5, 2.0), 4)
    row["global_agri_index"] = round(_clip(global_agri_val, 0.3, 3.0), 4)
    row["upag_log_production"] = round(_clip(upag_prod_val, 0.0, 20.0), 4)
    row["upag_yield_norm"] = round(_clip(upag_yield_val, 0.2, 4.0), 4)
    row["macro_buffer_release"] = (
        float(macro_buffer_release)
        if macro_buffer_release is not None
        else (1.0 if (crop in ("Onion", "Tomato", "Potato", "Wheat", "Rice") and row["price_ratio_ema28"] > 1.35) else 0.0)
    )
    row["gravity_transit_cost"] = round(dist_factor * 0.88, 4)

    # 7. Categoricals: crop (24), category (6), district (36), season (3)
    for c in KNOWN_CROPS:
        row[f"crop_{c}"] = 1.0 if c == crop else 0.0
    for cat in COMMODITY_CATEGORIES:
        row[f"category_{cat}"] = 1.0 if cat == category else 0.0
    for d in KNOWN_DISTRICTS:
        row[f"district_{d}"] = 1.0 if d == norm_district else 0.0
    for s in KNOWN_SEASONS:
        row[f"season_{s}"] = 1.0 if s == season else 0.0

    return row


def get_feature_column_names() -> List[str]:
    """Return sorted canonical feature column list for v0.7.0."""
    sample = build_advanced_feature_row(crop="Tomato", district="Pune", month=6)
    return sorted(sample.keys())
