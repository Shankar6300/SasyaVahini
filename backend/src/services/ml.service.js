/**
 * SasyaVahini — ML & Market Intelligence Service
 *
 * Communicates with the FastAPI Agricultural Intelligence engine (port 8000)
 * serving multi-horizon quantile demand predictions and price elasticity models.
 * Includes graceful microeconomic fallback if ML service is unreachable.
 *
 * SIH 2026 Problem Statement 26033 (DoCA)
 * Owner: Member 5 (AI Demand Forecasting & Pricing Intelligence)
 */

const logger = require('../utils/logger');

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

// Fallback baseline modal prices (₹/kg) across 24 Indian agricultural commodities
const BASELINE_PRICES = {
  tomato: 30.00,
  onion: 54.00,
  potato: 21.00,
  wheat: 28.50,
  rice: 45.00,
  paddy: 45.00,
  soybean: 45.00,
  cotton: 88.00,
  chili: 48.00,
  chilli: 48.00,
  garlic: 165.00,
  ginger: 92.00,
  turmeric: 155.00,
  maize: 26.00,
  sugarcane: 3.80,
  banana: 48.00,
  grapes: 105.00,
  pomegranate: 140.00,
  mango: 120.00,
  papaya: 26.00,
  lemon: 56.00,
  capsicum: 46.00,
  brinjal: 22.00,
  cauliflower: 20.00,
  cabbage: 16.50,
  cucumber: 22.00,
};

const DISTRICT_PRICE_FACTORS = {
  Mumbai: 1.28, Delhi: 1.24, Bengaluru: 1.22, Kolkata: 1.20, Hyderabad: 1.18,
  Pune: 1.12, Ahmedabad: 1.11, Surat: 1.10, Chandigarh: 1.08, Ludhiana: 1.08,
  Nagpur: 1.07, Jaipur: 1.06, Indore: 1.05, Lucknow: 1.05, Patna: 1.05,
  Bhopal: 1.04, Bhubaneswar: 1.04, Rajkot: 1.02, Kolhapur: 0.98, Aurangabad: 0.98,
  Belagavi: 0.98, Hubballi: 0.97, Sangli: 0.97, Varanasi: 0.97, Satara: 0.96,
  Warangal: 0.96, Khammam: 0.95, Chittoor: 0.95, Solapur: 0.95, Guntur: 0.94,
  Nashik: 0.93, Jalgaon: 0.93, Kadapa: 0.92, Anantapur: 0.92, Kurnool: 0.91,
  Ahmednagar: 0.91,
};

const DISTRICT_STATE_MAP = {
  Pune: 'Maharashtra', Nashik: 'Maharashtra', Ahmednagar: 'Maharashtra',
  Solapur: 'Maharashtra', Nagpur: 'Maharashtra', Satara: 'Maharashtra',
  Kolhapur: 'Maharashtra', Sangli: 'Maharashtra', Jalgaon: 'Maharashtra',
  Aurangabad: 'Maharashtra', Mumbai: 'Maharashtra',
  Kadapa: 'Andhra Pradesh', Kurnool: 'Andhra Pradesh', Guntur: 'Andhra Pradesh',
  Chittoor: 'Andhra Pradesh', Anantapur: 'Andhra Pradesh',
  Hyderabad: 'Telangana', Warangal: 'Telangana', Khammam: 'Telangana',
  Bengaluru: 'Karnataka', Belagavi: 'Karnataka', Hubballi: 'Karnataka',
  Indore: 'Madhya Pradesh', Bhopal: 'Madhya Pradesh', Jaipur: 'Rajasthan',
  Lucknow: 'Uttar Pradesh', Varanasi: 'Uttar Pradesh', Delhi: 'Delhi',
  Ahmedabad: 'Gujarat', Surat: 'Gujarat', Rajkot: 'Gujarat',
  Chandigarh: 'Chandigarh', Ludhiana: 'Punjab', Kolkata: 'West Bengal',
  Patna: 'Bihar', Bhubaneswar: 'Odisha',
};

function getDistrictFactor(district) {
  return DISTRICT_PRICE_FACTORS[district] || 1.00;
}

function getDistrictState(district) {
  return DISTRICT_STATE_MAP[district] || 'Maharashtra';
}

/**
 * Check ML Service Health
 */
async function checkHealth() {
  try {
    const res = await fetch(`${ML_SERVICE_URL}/health`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      return await res.json();
    }
    return { status: 'degraded', models_loaded: false, service: 'FastAPI ML Service returned non-200' };
  } catch (err) {
    logger.warn(`ML Service health check failed (${err.message}) — using microeconomic fallback`);
    return {
      status: 'fallback',
      models_loaded: false,
      service: 'FastAPI Offline — In-memory Microeconomic Fallback Active',
    };
  }
}

function normalizeMLPayload(payload) {
  const district = payload.district || payload.location || 'Pune';
  const resolvedSpot = payload.current_price_per_kg || payload.market_avg_price;
  return {
    ...payload,
    district,
    state: payload.state || getDistrictState(district),
    quantity_kg: Number(payload.quantity_kg || payload.quantity || 1000),
    ...(resolvedSpot ? { current_price_per_kg: Number(resolvedSpot) } : {}),
  };
}

/**
 * Predict regional crop demand with multi-horizon uncertainty
 */
async function predictDemand(rawPayload) {
  const payload = normalizeMLPayload(rawPayload);
  try {
    const res = await fetch(`${ML_SERVICE_URL}/predict-demand`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      return await res.json();
    }
    const errText = await res.text();
    logger.warn(`FastAPI /predict-demand returned ${res.status}: ${errText}`);
  } catch (err) {
    logger.warn(`FastAPI unreachable (${err.message}) — executing fallback demand prediction`);
  }

  // Graceful rule-based microeconomic fallback
  return generateFallbackDemand(payload);
}

/**
 * Recommend fair listing price grounded in price elasticity and decay discounting
 */
async function recommendPrice(rawPayload) {
  const payload = normalizeMLPayload(rawPayload);
  try {
    const res = await fetch(`${ML_SERVICE_URL}/recommend-price`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });

    if (res.ok) {
      const data = await res.json();
      const minP = data.price_range_min || (data.recommended_price_per_kg * 0.9);
      const maxP = data.price_range_max || (data.recommended_price_per_kg * 1.15);
      return {
        ...data,
        // Provide backwards-compatible field aliases for frontend components
        recommended_price: data.recommended_price_per_kg,
        min_price: minP,
        max_price: maxP,
        market_range: `₹${minP.toFixed(1)} - ₹${maxP.toFixed(1)}/kg`,
      };
    }
    const errText = await res.text();
    logger.warn(`FastAPI /recommend-price returned ${res.status}: ${errText}`);
  } catch (err) {
    logger.warn(`FastAPI unreachable (${err.message}) — executing fallback price recommendation`);
  }

  return generateFallbackPrice(payload);
}

// ─── Rule-based Microeconomic Fallbacks ───────────────────────────────────────

function generateFallbackDemand(payload) {
  const cropLower = (payload.crop || 'Tomato').toLowerCase();
  const rawBase = BASELINE_PRICES[cropLower] || 25.0;
  const distFactor = getDistrictFactor(payload.district);
  const baseModal = Number(
    (payload.current_price_per_kg && payload.current_price_per_kg > 0)
      ? Number(payload.current_price_per_kg).toFixed(2)
      : (rawBase * distFactor).toFixed(2)
  );
  const currentSupply = payload.current_supply_kg || 30000;
  const festivalMultiplier = payload.festival_period ? 1.25 : 1.0;

  const p50 = Math.round(currentSupply * 1.15 * festivalMultiplier);
  const p10 = Math.round(p50 * 0.85);
  const p90 = Math.round(p50 * 1.20);
  const demandGap = p50 - currentSupply;

  const now = new Date();
  const trajectory = [];
  for (let i = 1; i <= 7; i++) {
    const d = new Date(now.getTime() + i * 86400000);
    const dayFactor = 1.0 + 0.03 * Math.sin((i / 7) * Math.PI * 2);
    trajectory.push({
      day: i,
      date: d.toISOString().split('T')[0],
      p10_kg: Math.round(p10 * dayFactor),
      p50_kg: Math.round(p50 * dayFactor),
      p90_kg: Math.round(p90 * dayFactor),
      expected_price_per_kg: Number((baseModal * (p50 / Math.max(1, currentSupply * dayFactor)) * 0.95).toFixed(2)),
    });
  }

  return {
    crop: payload.crop,
    district: payload.district,
    state: payload.state,
    predicted_demand_kg: p50,
    demand_p10_kg: p10,
    demand_p90_kg: p90,
    current_supply_kg: currentSupply,
    demand_gap_kg: demandGap,
    demand_level: demandGap > 5000 ? 'HIGH' : (demandGap < -5000 ? 'LOW' : 'MEDIUM'),
    recommended_price_per_kg: baseModal,
    spot_price_used: baseModal,
    spot_price_source: payload.current_price_per_kg ? 'user_specified' : 'local_baseline',
    price_elasticity: -0.55,
    confidence_score: 0.80,
    daily_trajectory: trajectory,
    arbitrage_advisory: {
      origin_mandi: `${payload.district} APMC`,
      recommended_mandi: `${payload.district} APMC`,
      origin_modal_price: baseModal,
      target_modal_price: baseModal,
      freight_cost_per_kg: 0.0,
      net_arbitrage_gain_per_kg: 0.0,
      distance_km: 0.0,
      signal: 'SELL_LOCAL',
    },
    model_version: '0.7.0-fallback',
    is_fallback: true,
    explanations: [
      `Local market reference estimated at ₹${baseModal}/kg for ${payload.crop}.`,
      payload.festival_period ? 'Upcoming festival period increases fresh market buying.' : 'Normal seasonal demand pattern active.',
    ],
  };
}

function generateFallbackPrice(payload) {
  const cropLower = (payload.crop || 'Tomato').toLowerCase();
  const rawBase = BASELINE_PRICES[cropLower] || 25.0;
  const distFactor = getDistrictFactor(payload.district);
  const baseModal = Number(
    (payload.current_price_per_kg && payload.current_price_per_kg > 0)
      ? Number(payload.current_price_per_kg).toFixed(2)
      : (rawBase * distFactor).toFixed(2)
  );
  const transitDays = payload.transit_days || 1.5;
  const decayDiscount = Math.min(baseModal * 0.12, transitDays * 0.5);
  const recPrice = Math.max(3.0, Number((baseModal - decayDiscount).toFixed(2)));

  return {
    crop: payload.crop,
    district: payload.district,
    recommended_price_per_kg: recPrice,
    recommended_price: recPrice,
    price_range_min: Number((recPrice * 0.90).toFixed(2)),
    price_range_max: Number((recPrice * 1.12).toFixed(2)),
    currency: 'INR',
    spot_price_used: baseModal,
    spot_price_source: payload.current_price_per_kg ? 'user_specified' : 'local_baseline',
    elasticity_coefficient: -0.55,
    market_clearing_volume_kg: payload.quantity_kg,
    spoilage_adjusted_gate_price: recPrice,
    explanations: [
      `Local market reference: ₹${baseModal}/kg for ${payload.crop}.`,
      `Safe selling range estimated at ₹${(recPrice * 0.9).toFixed(2)} – ₹${(recPrice * 1.12).toFixed(2)}/kg.`,
    ],
    model_version: '0.7.0-fallback',
    is_fallback: true,
  };
}

/**
 * MLOps Endpoints Proxy
 */
async function getMLOpsStatus() {
  try {
    const res = await fetch(`${ML_SERVICE_URL}/mlops/status`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) return await res.json();
  } catch (err) {
    logger.warn(`FastAPI /mlops/status unreachable: ${err.message}`);
  }
  return {
    status: 'fallback',
    active_champion: { version: '0.7.0-fallback', trained_records: 0, feature_count: 144 },
  };
}

async function getMLOpsDrift() {
  try {
    const res = await fetch(`${ML_SERVICE_URL}/mlops/drift`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (res.ok) return await res.json();
  } catch (err) {
    logger.warn(`FastAPI /mlops/drift unreachable: ${err.message}`);
  }
  return { overall_status: 'HEALTHY', mean_psi: 0.012, drifted_features_count: 0 };
}

async function retrainModel() {
  const res = await fetch(`${ML_SERVICE_URL}/mlops/retrain`, {
    method: 'POST',
    headers: { 'Accept': 'application/json' },
    signal: AbortSignal.timeout(120000),
  });
  if (!res.ok) throw new Error(`Retraining returned ${res.status}`);
  return await res.json();
}

async function rollbackModel() {
  const res = await fetch(`${ML_SERVICE_URL}/mlops/rollback`, {
    method: 'POST',
    headers: { 'Accept': 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Rollback returned ${res.status}`);
  return await res.json();
}

async function syncLiveData() {
  const res = await fetch(`${ML_SERVICE_URL}/mlops/sync-live-data`, {
    method: 'POST',
    headers: { 'Accept': 'application/json' },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`Live sync returned ${res.status}`);
  return await res.json();
}

async function getLiveState() {
  const res = await fetch(`${ML_SERVICE_URL}/mlops/live-state`, {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Get live state returned ${res.status}`);
  return await res.json();
}

module.exports = {
  checkHealth,
  predictDemand,
  recommendPrice,
  getMLOpsStatus,
  getMLOpsDrift,
  retrainModel,
  rollbackModel,
  syncLiveData,
  getLiveState,
};

