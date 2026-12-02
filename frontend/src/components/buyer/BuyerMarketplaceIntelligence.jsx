import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  TrendingDown,
  Calendar,
  DollarSign,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  Building2,
  PackageCheck,
} from 'lucide-react';
import { getDemandForecast, getPriceRecommendation } from '../../services/mlApi';
import VoiceAssistant from '../VoiceAssistant';

const COMMODITIES = [
  { id: 'Tomato', labelKey: 'crops.Tomato', defaultLabel: 'Tomato (టమాట / टमाटर)', defaultSupply: 16000, basePrice: 20 },
  { id: 'Onion', labelKey: 'crops.Onion', defaultLabel: 'Onion (ఉల్లిపాయ / प्याज़)', defaultSupply: 24000, basePrice: 24 },
  { id: 'Potato', labelKey: 'crops.Potato', defaultLabel: 'Potato (బంగాళాదుంప / आलू)', defaultSupply: 18000, basePrice: 16 },
  { id: 'Rice', labelKey: 'crops.Paddy', defaultLabel: 'Paddy / Rice (వరి / चावल)', defaultSupply: 35000, basePrice: 42 },
  { id: 'Wheat', labelKey: 'crops.Wheat', defaultLabel: 'Wheat (గోధుమ / गेहूं)', defaultSupply: 38000, basePrice: 27 },
  { id: 'Maize', labelKey: 'crops.Maize', defaultLabel: 'Maize (మొక్కజొన్న / मक्का)', defaultSupply: 20000, basePrice: 24 },
  { id: 'Chilli', labelKey: 'crops.Chilli', defaultLabel: 'Chilli (మిరప / मिर्च)', defaultSupply: 10000, basePrice: 48 },
  { id: 'Garlic', labelKey: 'crops.Garlic', defaultLabel: 'Garlic (వెల్లుల్లి / लहसुन)', defaultSupply: 8000, basePrice: 120 },
  { id: 'Ginger', labelKey: 'crops.Ginger', defaultLabel: 'Ginger (అల్లం / अदरक)', defaultSupply: 8500, basePrice: 90 },
  { id: 'Turmeric', labelKey: 'crops.Turmeric', defaultLabel: 'Turmeric (పసుపు / हल्दी)', defaultSupply: 12000, basePrice: 145 },
  { id: 'Soybean', labelKey: 'crops.Soybean', defaultLabel: 'Soybean (సోయాబీన్ / सोयाबीन)', defaultSupply: 22000, basePrice: 46 },
  { id: 'Cotton', labelKey: 'crops.Cotton', defaultLabel: 'Cotton (పత్తి / कपास)', defaultSupply: 20000, basePrice: 73 },
  { id: 'Sugarcane', labelKey: 'crops.Sugarcane', defaultLabel: 'Sugarcane (చెరకు / गन्ना)', defaultSupply: 50000, basePrice: 3.6 },
  { id: 'Banana', labelKey: 'crops.Banana', defaultLabel: 'Banana (అరటి / केला)', defaultSupply: 24000, basePrice: 38 },
  { id: 'Grapes', labelKey: 'crops.Grapes', defaultLabel: 'Grapes (ద్రాక్ష / अंगूर)', defaultSupply: 15000, basePrice: 95 },
  { id: 'Pomegranate', labelKey: 'crops.Pomegranate', defaultLabel: 'Pomegranate (దానిమ్మ / अनार)', defaultSupply: 12000, basePrice: 135 },
  { id: 'Mango', labelKey: 'crops.Mango', defaultLabel: 'Mango (మామిడి / आम)', defaultSupply: 18000, basePrice: 105 },
  { id: 'Papaya', labelKey: 'crops.Papaya', defaultLabel: 'Papaya (బొప్పాయి / पपीता)', defaultSupply: 15000, basePrice: 25 },
  { id: 'Lemon', labelKey: 'crops.Lemon', defaultLabel: 'Lemon (నిమ్మ / नींबू)', defaultSupply: 10000, basePrice: 52 },
  { id: 'Capsicum', labelKey: 'crops.Capsicum', defaultLabel: 'Capsicum (క్యాప్సికమ్ / शिमला मिर्च)', defaultSupply: 12000, basePrice: 46 },
  { id: 'Brinjal', labelKey: 'crops.Brinjal', defaultLabel: 'Brinjal (వంకాయ / बैंगन)', defaultSupply: 14000, basePrice: 22 },
  { id: 'Cauliflower', labelKey: 'crops.Cauliflower', defaultLabel: 'Cauliflower (కాలీఫ్లవర్ / फूलगोभी)', defaultSupply: 14000, basePrice: 20 },
  { id: 'Cabbage', labelKey: 'crops.Cabbage', defaultLabel: 'Cabbage (క్యాబేజీ / पत्तागोभी)', defaultSupply: 15000, basePrice: 16.5 },
  { id: 'Cucumber', labelKey: 'crops.Cucumber', defaultLabel: 'Cucumber (దోసకాయ / खीरा)', defaultSupply: 14000, basePrice: 22 },
];

const HUB_STATE_MAP = {
  Mumbai: 'Maharashtra', Pune: 'Maharashtra', Nagpur: 'Maharashtra', Nashik: 'Maharashtra',
  Bengaluru: 'Karnataka', Hubballi: 'Karnataka',
  Delhi: 'Delhi', Hyderabad: 'Telangana',
  Ahmedabad: 'Gujarat', Surat: 'Gujarat', Rajkot: 'Gujarat',
  Kolkata: 'West Bengal', Jaipur: 'Rajasthan', Indore: 'Madhya Pradesh',
  Lucknow: 'Uttar Pradesh', Patna: 'Bihar', Bhubaneswar: 'Odisha',
  Chandigarh: 'Chandigarh', Ludhiana: 'Punjab',
};

const DESTINATION_HUBS = Object.keys(HUB_STATE_MAP);

function formatDayName(isoDate, idx) {
  if (idx === 0) return 'Tomorrow';
  try {
    const dt = new Date(`${isoDate}T00:00:00`);
    return dt.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' });
  } catch {
    return `Day ${idx + 1}`;
  }
}

export default function BuyerMarketplaceIntelligence({
  initialCrop = 'Onion',
  initialDestination = 'Mumbai',
  onProcurePlan,
}) {
  const { t } = useTranslation();
  const [selectedCrop, setSelectedCrop] = useState(initialCrop);
  const [destinationHub, setDestinationHub] = useState(initialDestination || 'Mumbai');
  const [orderVolumeKg, setOrderVolumeKg] = useState(5000);
  const [loading, setLoading] = useState(false);
  const [forecastData, setForecastData] = useState(null);
  const [priceData, setPriceData] = useState(null);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);

  const fetchBuyerIntelligence = useCallback(async () => {
    setLoading(true);
    try {
      const cropConfig = COMMODITIES.find((c) => c.id === selectedCrop) || COMMODITIES[0];
      const stateName = HUB_STATE_MAP[destinationHub] || 'Maharashtra';

      const fData = await getDemandForecast({
        crop: selectedCrop,
        district: destinationHub,
        state: stateName,
        current_supply_kg: cropConfig.defaultSupply,
        festival_period: false,
      });
      setForecastData(fData);

      const pData = await getPriceRecommendation({
        crop: selectedCrop,
        district: destinationHub,
        state: stateName,
        quantity_kg: orderVolumeKg,
        current_supply_kg: cropConfig.defaultSupply,
        predicted_demand_kg: fData?.predicted_demand_kg,
        transit_days: 1.0,
      });
      setPriceData(pData);
    } catch (err) {
      console.error('[Buyer Planner] Fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedCrop, destinationHub, orderVolumeKg]);

  useEffect(() => {
    fetchBuyerIntelligence();
  }, [fetchBuyerIntelligence]);

  // Feature 1: Best Day to Buy (Next 7 Days)
  const trajectory = forecastData?.daily_trajectory || [];
  const bestBuyDay = trajectory.reduce(
    (min, day) => (!min || day.expected_price_per_kg < min.expected_price_per_kg ? day : min),
    null,
  );
  const todayRate = trajectory[0]?.expected_price_per_kg || priceData?.recommended_price_per_kg || 0;
  const bestDaySavingsPerKg = bestBuyDay && todayRate
    ? Math.max(0, Number((todayRate - bestBuyDay.expected_price_per_kg).toFixed(2)))
    : 0;
  const totalBestDaySavings = Math.round(bestDaySavingsPerKg * orderVolumeKg);

  // Feature 3: Wholesale Rate & Bulk Order Budget
  const cropFallback = COMMODITIES.find((c) => c.id === selectedCrop)?.basePrice || 25;
  const baseWholesalePrice = priceData?.recommended_price_per_kg || forecastData?.recommended_price_per_kg || cropFallback;
  let volumeDiscountPct = 0;
  if (orderVolumeKg >= 15000) volumeDiscountPct = 7.5;
  else if (orderVolumeKg >= 7500) volumeDiscountPct = 5.2;
  else if (orderVolumeKg >= 2500) volumeDiscountPct = 3.0;
  else if (orderVolumeKg >= 1000) volumeDiscountPct = 1.5;

  const effectivePricePerKg = Number((baseWholesalePrice * (1 - volumeDiscountPct / 100)).toFixed(2));
  const totalOrderBudget = Math.round(effectivePricePerKg * orderVolumeKg);
  const totalBulkSavings = Math.round((baseWholesalePrice - effectivePricePerKg) * orderVolumeKg);

  // Feature 2: Real Market Supply Signal
  const demandGap = forecastData?.demand_gap_kg || 0;
  let supplySignal = {
    title: 'Balanced Market Supply',
    tag: 'Normal Arrivals',
    dot: 'bg-teal-500',
    pill: 'bg-teal-100 text-teal-800 border-teal-300',
    desc: 'Local market arrivals match current buying pace cleanly. Normal wholesale rates apply.',
  };
  if (forecastData?.demand_level === 'HIGH' || demandGap > 3000) {
    supplySignal = {
      title: 'Tight Supply',
      tag: 'Rising Buyer Demand',
      dot: 'bg-amber-500',
      pill: 'bg-amber-100 text-amber-800 border-amber-300',
      desc: 'More buyers are competing for stock today. Locking orders early helps avoid short-term price rises.',
    };
  } else if (forecastData?.demand_level === 'LOW' || demandGap < -3000) {
    supplySignal = {
      title: 'Plenty of Supply',
      tag: 'Buyer Advantage',
      dot: 'bg-emerald-500',
      pill: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      desc: 'Fresh harvest arrivals are strong. Great window to negotiate competitive bulk rates.',
    };
  }

  const activeDay = trajectory[selectedDayIdx] || trajectory[0];
  const volumeTiers = [
    { tier: 'Small Lot', range: '500 – 2,400 kg', discount: 'Standard', rate: baseWholesalePrice, sampleKg: 1000 },
    { tier: 'Commercial Order', range: '2,500 – 7,400 kg', discount: '3.0% bulk est.', rate: Number((baseWholesalePrice * 0.97).toFixed(2)), sampleKg: 5000 },
    { tier: 'Full Truckload', range: '7,500 – 14,500 kg', discount: '5.2% bulk est.', rate: Number((baseWholesalePrice * 0.948).toFixed(2)), sampleKg: 10000 },
    { tier: 'Large Wholesale', range: '15,000 – 25,000 kg', discount: '7.5% bulk est.', rate: Number((baseWholesalePrice * 0.925).toFixed(2)), sampleKg: 15000 },
  ];

  return (
    <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden mb-8">
      {/* ─── Clean Buyer Planner Header ──────────────────────────────────── */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 text-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center backdrop-blur-md">
              <Building2 className="w-6 h-6 text-indigo-300" />
            </div>
            <div>
              <h3 className="text-lg font-black tracking-tight">
                {t('buyerMl.title', 'Wholesale Buying Planner & Budget Estimator')}
              </h3>
              <p className="text-xs text-indigo-100/85 mt-0.5">
                {t('buyerMl.subtitle', 'Find the lowest-cost day this week, check market supply availability, and estimate your order budget.')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <VoiceAssistant guideType="buyerProcurement" buttonVariant="pill" />
            <button
              type="button"
              onClick={fetchBuyerIntelligence}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold backdrop-blur-sm transition-all cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{t('common.refresh', 'Refresh')}</span>
            </button>
          </div>
        </div>

        {/* Interactive Parameter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-5 pt-4 border-t border-white/10 text-slate-800">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-200 mb-1">
              {t('buyerMl.procureCrop', 'Crop to Buy')}
            </label>
            <select
              value={selectedCrop}
              onChange={(e) => setSelectedCrop(e.target.value)}
              className="w-full px-3 py-2 bg-white rounded-xl text-xs font-bold text-slate-800 border-0 shadow-sm focus:ring-2 focus:ring-indigo-400 outline-none cursor-pointer"
            >
              {COMMODITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.labelKey, c.defaultLabel)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-indigo-200 mb-1">
              {t('buyerMl.destHub', 'Delivery City / Market')}
            </label>
            <select
              value={destinationHub}
              onChange={(e) => setDestinationHub(e.target.value)}
              className="w-full px-3 py-2 bg-white rounded-xl text-xs font-bold text-slate-800 border-0 shadow-sm focus:ring-2 focus:ring-indigo-400 outline-none cursor-pointer"
            >
              {DESTINATION_HUBS.map((hub) => (
                <option key={hub} value={hub}>
                  {hub} ({HUB_STATE_MAP[hub]})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-indigo-200 mb-1">
              <span>{t('buyerMl.orderVolume', 'Order Quantity')}</span>
              <span className="text-amber-300 font-extrabold">
                {orderVolumeKg.toLocaleString()} kg ({(orderVolumeKg / 1000).toFixed(1)} tonnes)
              </span>
            </div>
            <input
              type="range"
              min="500"
              max="25000"
              step="500"
              value={orderVolumeKg}
              onChange={(e) => setOrderVolumeKg(Number(e.target.value))}
              className="w-full accent-amber-300 mt-2 cursor-pointer"
            />
          </div>
        </div>

        {/* Clean Today's Market Reference Strip */}
        <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
            <span className="text-indigo-200 font-bold">Today’s Wholesale Spot Rate:</span>
            <span className="text-white font-black text-sm bg-black/25 px-2.5 py-0.5 rounded-lg border border-white/20">
              ₹{forecastData?.spot_price_used || priceData?.spot_price_used || baseWholesalePrice}/kg
            </span>
          </div>
          {forecastData?.msp_floor && (
            <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/30">
              Govt Minimum Support Floor: ₹{forecastData.msp_floor}/kg
            </span>
          )}
        </div>
      </div>

      {/* ─── 3 Clear Buyer Features KPI Row ──────────────────────────────── */}
      <div className="bg-slate-50 border-b border-slate-200/80 p-5 sm:p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Buyer Feature 1: Best Day to Buy */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500 font-bold">
              <span>1. Best Day to Buy (Next 7 Days)</span>
              <TrendingDown className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-xl font-black text-blue-700 mt-1.5">
              {bestBuyDay ? formatDayName(bestBuyDay.date, bestBuyDay.day - 1) : 'Checking...'}
            </div>
            <div className="text-xs text-slate-600 font-medium mt-1">
              {bestBuyDay ? (
                bestDaySavingsPerKg > 0 ? (
                  <span>Expected ₹{bestBuyDay.expected_price_per_kg}/kg — save ~<strong>₹{totalBestDaySavings.toLocaleString()}</strong> on your order</span>
                ) : (
                  <span>Today is already the lowest projected day (₹{bestBuyDay.expected_price_per_kg}/kg)</span>
                )
              ) : 'Evaluating 7-day rates'}
            </div>
          </div>

          {/* Buyer Feature 2: Market Supply Signal */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500 font-bold">
              <span>2. Market Supply Signal</span>
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span className={`w-2.5 h-2.5 rounded-full ${supplySignal.dot}`}></span>
              <span className="text-lg font-black text-slate-900">{supplySignal.title}</span>
            </div>
            <p className="text-xs text-slate-500 mt-1">{supplySignal.desc}</p>
          </div>

          {/* Buyer Feature 3: Wholesale Rate & Total Order Budget */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500 font-bold">
              <span>3. Estimated Rate & Order Budget</span>
              <PackageCheck className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="flex items-baseline gap-2 mt-1.5">
              <span className="text-2xl font-black text-slate-900">₹{totalOrderBudget.toLocaleString()}</span>
              <span className="text-xs font-bold text-indigo-700">@ ₹{effectivePricePerKg}/kg</span>
            </div>
            <div className="text-xs text-emerald-700 font-semibold mt-1">
              {volumeDiscountPct > 0
                ? `Includes ${volumeDiscountPct}% estimated bulk tier saving (~₹${totalBulkSavings.toLocaleString()} off spot)`
                : `For ${orderVolumeKg.toLocaleString()} kg order`}
            </div>
          </div>
        </div>
      </div>

      {/* ─── Interactive 7-Day Buying Calendar & Volume Planner ──────────── */}
      <div className="p-5 sm:p-6 space-y-6">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div>
              <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <Calendar className="w-4 h-4 text-indigo-600" />
                <span>Next 7 Days Buying Price Calendar ({selectedCrop} • {destinationHub})</span>
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Tap any day to see estimated cost for your {orderVolumeKg.toLocaleString()} kg order.
              </p>
            </div>
            {bestBuyDay && (
              <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-blue-100 text-blue-800 border border-blue-300 self-start sm:self-center">
                Lowest Rate: {formatDayName(bestBuyDay.date, bestBuyDay.day - 1)} • ₹{bestBuyDay.expected_price_per_kg}/kg
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5">
            {trajectory.map((day, idx) => {
              const isBest = bestBuyDay && day.day === bestBuyDay.day;
              const isSelected = idx === selectedDayIdx;
              const diff = todayRate ? Number((day.expected_price_per_kg - todayRate).toFixed(2)) : 0;
              return (
                <button
                  key={day.day}
                  type="button"
                  onClick={() => setSelectedDayIdx(idx)}
                  className={`p-3 rounded-2xl border transition-all text-center cursor-pointer ${
                    isBest
                      ? 'bg-blue-50/90 border-blue-500 ring-2 ring-blue-200 shadow-xs'
                      : isSelected
                        ? 'bg-slate-100 border-slate-400'
                        : 'bg-white border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div className="text-[10px] font-bold text-slate-500 uppercase">
                    {formatDayName(day.date, idx)}
                  </div>
                  <div className="text-lg font-black text-slate-900 mt-1.5">
                    ₹{day.expected_price_per_kg}
                  </div>
                  <div className="text-[10px] text-slate-400 mb-2">per kg</div>
                  {isBest ? (
                    <span className="inline-block text-[9px] font-black px-2 py-0.5 rounded-full bg-blue-600 text-white">
                      ★ Best Buy Day
                    </span>
                  ) : (
                    <span className={`inline-block text-[10px] font-semibold ${diff <= 0 ? 'text-emerald-600' : 'text-slate-500'}`}>
                      {diff > 0 ? `+₹${diff}/kg` : diff < 0 ? `-₹${Math.abs(diff)}/kg` : 'Spot rate'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {activeDay && (
            <div className="mt-3 p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200 text-xs text-indigo-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>
                <strong>{formatDayName(activeDay.date, activeDay.day - 1)}</strong> estimated cost for {orderVolumeKg.toLocaleString()} kg: <strong>₹{Math.round(activeDay.expected_price_per_kg * (1 - volumeDiscountPct / 100) * orderVolumeKg).toLocaleString()}</strong>
              </span>
              <span className="text-indigo-700 font-semibold">
                Regional available volume outlook: {(activeDay.p50_kg / 1000).toFixed(1)} tonnes
              </span>
            </div>
          )}
        </div>

        {/* Interactive Order Size Cost Tiers */}
        <div>
          <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-2 mb-3">
            <DollarSign className="w-4 h-4 text-emerald-600" />
            <span>Quick Order Size Estimator (Click a tier to preview budget)</span>
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {volumeTiers.map((tierObj, idx) => {
              const isCurrent =
                (idx === 0 && orderVolumeKg < 2500) ||
                (idx === 1 && orderVolumeKg >= 2500 && orderVolumeKg < 7500) ||
                (idx === 2 && orderVolumeKg >= 7500 && orderVolumeKg < 15000) ||
                (idx === 3 && orderVolumeKg >= 15000);
              return (
                <button
                  key={tierObj.tier}
                  type="button"
                  onClick={() => setOrderVolumeKg(tierObj.sampleKg)}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    isCurrent
                      ? 'bg-white border-indigo-500 ring-2 ring-indigo-200 shadow-sm'
                      : 'bg-slate-50/70 border-slate-200 hover:border-indigo-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>{tierObj.tier}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${isCurrent ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {tierObj.discount}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{tierObj.range}</div>
                  <div className="text-xl font-black text-slate-900 mt-2">
                    ₹{tierObj.rate} <span className="text-xs font-normal text-slate-500">/kg</span>
                  </div>
                  {isCurrent && (
                    <div className="mt-2 text-[10px] font-bold text-indigo-700 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Selected Budget Tier
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ─── Clean Buyer Action Bar ──────────────────────────────────────── */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white px-5 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <div className="text-xs text-indigo-200 font-semibold">
            {supplySignal.title} in {destinationHub} • {bestBuyDay ? `Best day: ${formatDayName(bestBuyDay.date, bestBuyDay.day - 1)}` : '7-day outlook active'}
          </div>
          <div className="text-sm font-black mt-0.5">
            Estimated Budget: ₹{totalOrderBudget.toLocaleString()} ({orderVolumeKg.toLocaleString()} kg @ ₹{effectivePricePerKg}/kg)
          </div>
        </div>

        {onProcurePlan && (
          <button
            type="button"
            onClick={() => onProcurePlan({
              crop: selectedCrop,
              destination: destinationHub,
              volumeKg: orderVolumeKg,
              effectivePricePerKg,
              totalCost: totalOrderBudget,
              recommendedMandi: destinationHub,
              optimalDay: bestBuyDay?.date,
            })}
            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-500 hover:bg-indigo-400 text-white rounded-xl font-black text-xs transition-all shadow-md cursor-pointer"
          >
            <span>Use Order Plan</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
