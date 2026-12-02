import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  TrendingUp,
  Calendar,
  Sparkles,
  RefreshCw,
  DollarSign,
  Layers,
  ArrowRight,
  HelpCircle,
  CheckCircle2,
  Sun,
} from 'lucide-react';
import { getDemandForecast, getPriceRecommendation, syncLiveMandiData } from '../../services/mlApi';
import VoiceAssistant from '../VoiceAssistant';

const COMMODITIES = [
  { id: 'Tomato', labelKey: 'crops.Tomato', defaultLabel: 'Tomato (టమాట / टमाटर)', defaultSupply: 16000, temp: 30 },
  { id: 'Onion', labelKey: 'crops.Onion', defaultLabel: 'Onion (ఉల్లిపాయ / प्याज़)', defaultSupply: 24000, temp: 28 },
  { id: 'Potato', labelKey: 'crops.Potato', defaultLabel: 'Potato (బంగాళాదుంప / आलू)', defaultSupply: 18000, temp: 26 },
  { id: 'Rice', labelKey: 'crops.Paddy', defaultLabel: 'Paddy / Rice (వరి / चावल)', defaultSupply: 35000, temp: 28 },
  { id: 'Wheat', labelKey: 'crops.Wheat', defaultLabel: 'Wheat (గోధుమ / गेहूं)', defaultSupply: 38000, temp: 24 },
  { id: 'Maize', labelKey: 'crops.Maize', defaultLabel: 'Maize / Corn (మొక్కజొన్న / मक्का)', defaultSupply: 20000, temp: 27 },
  { id: 'Chilli', labelKey: 'crops.Chilli', defaultLabel: 'Chilli (మిరప / मिर्च)', defaultSupply: 10000, temp: 31 },
  { id: 'Garlic', labelKey: 'crops.Garlic', defaultLabel: 'Garlic (వెల్లుల్లి / लहसुन)', defaultSupply: 8000, temp: 26 },
  { id: 'Ginger', labelKey: 'crops.Ginger', defaultLabel: 'Ginger (అల్లం / अदरक)', defaultSupply: 8500, temp: 27 },
  { id: 'Turmeric', labelKey: 'crops.Turmeric', defaultLabel: 'Turmeric (పసుపు / हल्दी)', defaultSupply: 12000, temp: 28 },
  { id: 'Soybean', labelKey: 'crops.Soybean', defaultLabel: 'Soybean (సోయాబీన్ / सोयाबीन)', defaultSupply: 22000, temp: 28 },
  { id: 'Cotton', labelKey: 'crops.Cotton', defaultLabel: 'Cotton (పత్తి / कपास)', defaultSupply: 20000, temp: 30 },
  { id: 'Sugarcane', labelKey: 'crops.Sugarcane', defaultLabel: 'Sugarcane (చెరకు / गन्ना)', defaultSupply: 50000, temp: 30 },
  { id: 'Banana', labelKey: 'crops.Banana', defaultLabel: 'Banana (అరటి / केला)', defaultSupply: 24000, temp: 29 },
  { id: 'Grapes', labelKey: 'crops.Grapes', defaultLabel: 'Grapes (ద్రాక్ష / अंगूर)', defaultSupply: 15000, temp: 26 },
  { id: 'Pomegranate', labelKey: 'crops.Pomegranate', defaultLabel: 'Pomegranate (దానిమ్మ / अनार)', defaultSupply: 12000, temp: 29 },
  { id: 'Mango', labelKey: 'crops.Mango', defaultLabel: 'Mango (మామిడి / आम)', defaultSupply: 18000, temp: 32 },
  { id: 'Papaya', labelKey: 'crops.Papaya', defaultLabel: 'Papaya (బొప్పాయి / पपीता)', defaultSupply: 15000, temp: 29 },
  { id: 'Lemon', labelKey: 'crops.Lemon', defaultLabel: 'Lemon (నిమ్మ / नींबू)', defaultSupply: 10000, temp: 30 },
  { id: 'Capsicum', labelKey: 'crops.Capsicum', defaultLabel: 'Capsicum (క్యాప్సికమ్ / शिमला मिर्च)', defaultSupply: 12000, temp: 26 },
  { id: 'Brinjal', labelKey: 'crops.Brinjal', defaultLabel: 'Brinjal (వంకాయ / बैंगन)', defaultSupply: 14000, temp: 28 },
  { id: 'Cauliflower', labelKey: 'crops.Cauliflower', defaultLabel: 'Cauliflower (కాలీఫ్లవర్ / फूलगोभी)', defaultSupply: 14000, temp: 25 },
  { id: 'Cabbage', labelKey: 'crops.Cabbage', defaultLabel: 'Cabbage (క్యాబేజీ / पत्तागोभी)', defaultSupply: 15000, temp: 25 },
  { id: 'Cucumber', labelKey: 'crops.Cucumber', defaultLabel: 'Cucumber (దోసకాయ / खीरा)', defaultSupply: 14000, temp: 27 },
];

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

const MANDI_DISTRICTS = Object.keys(DISTRICT_STATE_MAP);

function formatDayLabel(isoDate, idx) {
  if (idx === 0) return 'Tomorrow';
  try {
    const dt = new Date(`${isoDate}T00:00:00`);
    return dt.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' });
  } catch {
    return `Day ${idx + 1}`;
  }
}

function formatDemandTag(row, medianAvg) {
  if (!row) return { label: 'Normal', cls: 'bg-slate-100 text-slate-700' };
  const ratio = row.p50_kg / Math.max(1, medianAvg || row.p50_kg);
  if (ratio >= 1.12) return { label: 'Busy Market', cls: 'bg-emerald-100 text-emerald-800' };
  if (ratio <= 0.85) return { label: 'Quiet Day', cls: 'bg-amber-100 text-amber-800' };
  return { label: 'Steady Demand', cls: 'bg-teal-50 text-teal-800' };
}

export default function MarketIntelligenceWidget({ initialCrop = 'Tomato', initialDistrict = 'Pune', onPriceSelect }) {
  const { t } = useTranslation();
  const [selectedCrop, setSelectedCrop] = useState(initialCrop);
  const [selectedDistrict, setSelectedDistrict] = useState(initialDistrict || 'Pune');
  const [quantityKg, setQuantityKg] = useState(1500);
  const [isFestival, setIsFestival] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demandData, setDemandData] = useState(null);
  const [priceData, setPriceData] = useState(null);
  const [showDemandDetails, setShowDemandDetails] = useState(false);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState(null);
  const [customSpotPrice, setCustomSpotPrice] = useState('');
  const [showCustomQuote, setShowCustomQuote] = useState(false);

  useEffect(() => {
    if (initialDistrict && initialDistrict !== selectedDistrict) {
      setSelectedDistrict(initialDistrict);
    }
  }, [initialDistrict]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const cropConfig = COMMODITIES.find((c) => c.id === selectedCrop) || COMMODITIES[0];
      const spotNum = customSpotPrice && Number(customSpotPrice) > 0 ? Number(customSpotPrice) : undefined;
      const stateName = DISTRICT_STATE_MAP[selectedDistrict] || 'Maharashtra';

      const demandRes = await getDemandForecast({
        crop: selectedCrop,
        district: selectedDistrict,
        state: stateName,
        festival_period: isFestival,
        current_supply_kg: cropConfig.defaultSupply,
        temperature_celsius: cropConfig.temp,
        current_price_per_kg: spotNum,
      });
      setDemandData(demandRes);

      const priceRes = await getPriceRecommendation({
        crop: selectedCrop,
        district: selectedDistrict,
        state: stateName,
        quantity_kg: quantityKg,
        current_supply_kg: cropConfig.defaultSupply,
        predicted_demand_kg: demandRes?.predicted_demand_kg,
        current_price_per_kg: spotNum,
        transit_days: 1.5,
      });
      setPriceData(priceRes);
    } catch (err) {
      console.error('Failed to load market outlook:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedCrop, selectedDistrict, quantityKg, isFestival, customSpotPrice]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleRefreshLive = async () => {
    setSyncing(true);
    setSyncMessage('Checking latest local market rates...');
    try {
      await syncLiveMandiData();
      setSyncMessage('Local market rates refreshed.');
      setTimeout(() => setSyncMessage(null), 3500);
      await fetchData();
    } catch {
      setSyncMessage('Using current verified local rates.');
      setTimeout(() => setSyncMessage(null), 3000);
    } finally {
      setSyncing(false);
    }
  };

  const trajectory = demandData?.daily_trajectory || [];
  const bestTrajectoryDay = trajectory.reduce(
    (max, item) => (item.expected_price_per_kg > (max?.expected_price_per_kg || 0) ? item : max),
    null,
  );
  const todayTrajectoryPrice = trajectory[0]?.expected_price_per_kg || priceData?.recommended_price_per_kg || 0;
  const bestDayPriceDiff = bestTrajectoryDay && todayTrajectoryPrice
    ? Math.max(0, Number((bestTrajectoryDay.expected_price_per_kg - todayTrajectoryPrice).toFixed(2)))
    : 0;
  const totalPotentialLotGain = Math.round(bestDayPriceDiff * quantityKg);
  const avgExpectedVolume = trajectory.length
    ? trajectory.reduce((s, r) => s + (r.p50_kg || 0), 0) / trajectory.length
    : (demandData?.predicted_demand_kg || 15000);

  const demandOutlookLabel =
    demandData?.demand_level === 'HIGH'
      ? { title: 'Strong Buyer Demand', hint: 'More buyers looking than available stock — good seller pricing.', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' }
      : demandData?.demand_level === 'LOW'
        ? { title: 'Plenty of Supply', hint: 'Heavy arrivals nearby — competitive pricing helps move stock faster.', cls: 'bg-amber-100 text-amber-800 border-amber-300' }
        : { title: 'Steady Balanced Market', hint: 'Normal buyer interest matching local supply.', cls: 'bg-teal-100 text-teal-800 border-teal-300' };

  const activeDay = trajectory[selectedDayIdx] || trajectory[0];

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden mb-8">
      {/* ─── Header & Controls ───────────────────────────────────────────── */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-800 to-[#07875B] text-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center backdrop-blur-sm">
              <Sparkles className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h3 className="text-lg font-black tracking-tight">
                {t('ml.title', 'Crop Price & Best Day to Sell')}
              </h3>
              <p className="text-xs text-emerald-100/90 mt-0.5">
                {t('ml.subtitle', 'Check today’s fair selling rate, compare your local mandi quote, and see the best day to sell this week.')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <VoiceAssistant guideType="marketIntelligence" buttonVariant="pill" />
            <button
              type="button"
              onClick={handleRefreshLive}
              disabled={syncing || loading}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white/15 hover:bg-white/25 rounded-xl text-xs font-bold backdrop-blur-sm transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing || loading ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Refreshing...' : t('common.refresh', 'Refresh')}</span>
            </button>
          </div>
        </div>

        {/* Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/15 text-slate-800">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-100 mb-1">
              {t('ml.selectCommodity', 'Your Crop')}
            </label>
            <select
              value={selectedCrop}
              onChange={(e) => setSelectedCrop(e.target.value)}
              className="w-full px-3 py-2 bg-white rounded-xl text-xs font-bold text-slate-800 border-0 shadow-sm focus:ring-2 focus:ring-amber-400 outline-none cursor-pointer"
            >
              {COMMODITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.labelKey, c.defaultLabel)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-100 mb-1">
              {t('ml.mandiZone', 'Nearby Market Hub')}
            </label>
            <select
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              className="w-full px-3 py-2 bg-white rounded-xl text-xs font-bold text-slate-800 border-0 shadow-sm focus:ring-2 focus:ring-amber-400 outline-none cursor-pointer"
            >
              {MANDI_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d} ({DISTRICT_STATE_MAP[d]})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-100 mb-1">
              {t('ml.lotSizeLabel', 'Harvest Quantity')}: {quantityKg.toLocaleString()} kg
            </label>
            <input
              type="range"
              min="200"
              max="10000"
              step="100"
              value={quantityKg}
              onChange={(e) => setQuantityKg(Number(e.target.value))}
              className="w-full accent-amber-300 mt-2 cursor-pointer"
            />
          </div>

          <div className="flex items-center sm:justify-center pt-2 sm:pt-4">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-white select-none">
              <input
                type="checkbox"
                checked={isFestival}
                onChange={(e) => setIsFestival(e.target.checked)}
                className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400"
              />
              <span>🎉 {t('ml.festivalActive', 'Festival Week Nearby')}</span>
            </label>
          </div>
        </div>

        {/* Custom Local Quote Strip (Feature 2 Interactive Control) */}
        <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span>
            </span>
            <span className="text-emerald-100 font-bold">Today’s Local Market Rate:</span>
            <span className="text-white font-black text-sm bg-black/20 px-2.5 py-0.5 rounded-lg border border-white/20">
              ₹{demandData?.spot_price_used || priceData?.spot_price_used || '—'}/kg
            </span>
            {demandData?.spot_price_source === 'user_specified' && (
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-400/25 text-amber-100 border border-amber-300/40">
                Using Your Local Rate
              </span>
            )}
            {demandData?.msp_floor && (
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/30">
                Govt Minimum Floor (MSP): ₹{demandData.msp_floor}/kg
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {showCustomQuote ? (
              <div className="flex items-center gap-1.5 bg-white rounded-xl px-2.5 py-1 text-slate-800 shadow-sm">
                <span className="text-[11px] font-bold text-slate-500">My Local Rate ₹/kg:</span>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="500"
                  placeholder="e.g. 22"
                  value={customSpotPrice}
                  onChange={(e) => setCustomSpotPrice(e.target.value)}
                  className="w-16 text-xs font-black text-emerald-800 outline-none"
                />
                <button
                  type="button"
                  onClick={() => { setCustomSpotPrice(''); setShowCustomQuote(false); }}
                  className="text-[11px] text-slate-400 hover:text-red-600 font-bold ml-1 cursor-pointer"
                >
                  ✕ Clear
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowCustomQuote(true)}
                className="px-3 py-1 bg-white/15 hover:bg-white/25 rounded-xl text-[11px] font-bold text-emerald-50 transition-all cursor-pointer"
              >
                ✏️ Enter My Local Rate
              </button>
            )}
          </div>
        </div>

        {syncMessage && (
          <div className="mt-2 text-[11px] text-emerald-100 bg-black/25 px-3 py-1 rounded-lg">
            {syncMessage}
          </div>
        )}
      </div>

      {/* ─── 4 Clear Farmer Intelligence Cards ───────────────────────────── */}
      <div className="p-5 sm:p-6 bg-slate-50 border-b border-slate-200">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Farmer Feature 1: Suggested Fair Selling Price & Safe Range */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-300 transition-all">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">1. Suggested Selling Price</span>
              <DollarSign className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-slate-900">
                ₹{priceData?.recommended_price_per_kg || '—'}
              </span>
              <span className="text-xs font-semibold text-slate-500">/ kg</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Typical range: ₹{priceData?.price_range_min || '—'} – ₹{priceData?.price_range_max || '—'} / kg
            </p>
            {onPriceSelect && priceData?.recommended_price_per_kg && (
              <button
                type="button"
                onClick={() => onPriceSelect(priceData.recommended_price_per_kg)}
                className="mt-2 text-xs font-bold text-[#07875B] hover:underline flex items-center gap-1 cursor-pointer"
              >
                Apply to my listing <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Farmer Feature 2: Local Market Check & Floor */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-300 transition-all">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">2. Local Market Check</span>
              <Sun className="w-4 h-4 text-amber-500" />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-black text-slate-900">
                ₹{demandData?.spot_price_used || priceData?.spot_price_used || '—'}
              </span>
              <span className="text-xs font-semibold text-slate-500">/ kg</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {demandData?.msp_floor
                ? `Govt Minimum Support: ₹${demandData.msp_floor}/kg`
                : `${selectedDistrict} local reference rate`}
            </p>
          </div>

          {/* Farmer Feature 3: Best Day to Sell (Next 7 Days) */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-300 transition-all">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">3. Best Day to Sell</span>
              <Calendar className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-lg font-black text-emerald-800">
              {bestTrajectoryDay ? formatDayLabel(bestTrajectoryDay.date, bestTrajectoryDay.day - 1) : 'Checking...'}
            </div>
            <p className="text-[11px] text-slate-600 mt-1">
              {bestTrajectoryDay ? (
                bestDayPriceDiff > 0 ? (
                  <>Up to <strong>₹{bestTrajectoryDay.expected_price_per_kg}/kg</strong> (+₹{totalPotentialLotGain.toLocaleString()} on lot)</>
                ) : (
                  <>Today is near the weekly high (₹{bestTrajectoryDay.expected_price_per_kg}/kg)</>
                )
              ) : 'Calculating next 7 days'}
            </p>
          </div>

          {/* Farmer Feature 4: Buyer Demand Outlook */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-300 transition-all">
            <div className="flex items-center justify-between text-slate-500 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1">
                4. Buyer Interest
                <button
                  type="button"
                  onClick={() => setShowDemandDetails(!showDemandDetails)}
                  className="text-slate-400 hover:text-emerald-700 cursor-pointer"
                  title="Show low/high market volume range"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                </button>
              </span>
              <Layers className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="mt-1">
              <span className={`inline-block text-xs font-black px-2.5 py-1 rounded-lg border ${demandOutlookLabel.cls}`}>
                {demandOutlookLabel.title}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              Expected local buying: <strong>{demandData?.predicted_demand_kg ? `${(demandData.predicted_demand_kg / 1000).toFixed(1)} tonnes` : '—'}</strong>
            </p>
          </div>
        </div>

        {/* Plain-Language Volume Range Toggle */}
        {showDemandDetails && demandData && (
          <div className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs">
            <div className="flex items-center justify-between font-bold text-emerald-950 mb-2">
              <span>What Buyer Interest Volume Means in {selectedDistrict}</span>
              <button
                type="button"
                onClick={() => setShowDemandDetails(false)}
                className="text-emerald-700 hover:underline cursor-pointer"
              >
                Hide
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3 bg-white rounded-xl border border-emerald-200">
                <div className="font-bold text-slate-700">Quiet Market Day</div>
                <div className="text-base font-black text-slate-900 mt-0.5">{demandData.demand_p10_kg?.toLocaleString()} kg</div>
                <p className="text-[11px] text-slate-500 mt-0.5">Minimum expected even if arrivals are high.</p>
              </div>
              <div className="p-3 bg-white rounded-xl border border-emerald-300">
                <div className="font-bold text-emerald-800">Most Likely Buying</div>
                <div className="text-base font-black text-emerald-900 mt-0.5">{demandData.predicted_demand_kg?.toLocaleString()} kg</div>
                <p className="text-[11px] text-slate-500 mt-0.5">Typical local buyer requirement for planning sales.</p>
              </div>
              <div className="p-3 bg-white rounded-xl border border-emerald-200">
                <div className="font-bold text-amber-800">Busy Market Peak</div>
                <div className="text-base font-black text-slate-900 mt-0.5">{demandData.demand_p90_kg?.toLocaleString()} kg</div>
                <p className="text-[11px] text-slate-500 mt-0.5">Possible demand when regional buyers stock up.</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ─── Interactive 7-Day Selling Calendar & Market Summary ─────────── */}
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#07875B]" />
              <span>Next 7 Days Price & Demand Outlook ({selectedCrop} in {selectedDistrict})</span>
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any day below to check expected rates and estimated buyer activity.
            </p>
          </div>
          {bestTrajectoryDay && (
            <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 self-start sm:self-center">
              Best Rate: {formatDayLabel(bestTrajectoryDay.date, bestTrajectoryDay.day - 1)} • ₹{bestTrajectoryDay.expected_price_per_kg}/kg
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5">
          {trajectory.map((row, idx) => {
            const isBest = bestTrajectoryDay && row.day === bestTrajectoryDay.day;
            const isSelected = idx === selectedDayIdx;
            const badge = formatDemandTag(row, avgExpectedVolume);
            return (
              <button
                key={row.day}
                type="button"
                onClick={() => setSelectedDayIdx(idx)}
                className={`p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                  isBest
                    ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-200 shadow-xs'
                    : isSelected
                      ? 'bg-slate-100 border-slate-400'
                      : 'bg-white border-slate-200 hover:border-emerald-300'
                }`}
              >
                <div className="text-[10px] font-bold uppercase text-slate-500">
                  {formatDayLabel(row.date, idx)}
                </div>
                <div className="text-lg font-black text-slate-900 mt-1.5">
                  ₹{row.expected_price_per_kg}
                </div>
                <div className="text-[10px] text-slate-400 mb-2">per kg</div>
                <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full ${badge.cls}`}>
                  {isBest ? '★ Best Price' : badge.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Day Details Strip */}
        {activeDay && (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-black text-slate-800">
                Selected Day: {formatDayLabel(activeDay.date, activeDay.day - 1)} ({activeDay.date})
              </div>
              <p className="text-slate-600 mt-0.5">
                Estimated lot value for {quantityKg.toLocaleString()} kg: <strong>₹{Math.round(activeDay.expected_price_per_kg * quantityKg).toLocaleString()}</strong> • Expected local demand: {(activeDay.p50_kg / 1000).toFixed(1)} tonnes
              </p>
            </div>
            <div className="text-[11px] text-slate-500">
              Quiet-to-busy day demand range: {(activeDay.p10_kg / 1000).toFixed(1)}t – {(activeDay.p90_kg / 1000).toFixed(1)}t
            </div>
          </div>
        )}

        {/* Plain Market Drivers */}
        {(demandData?.explanations?.length > 0 || demandOutlookLabel.hint) && (
          <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 text-xs space-y-1.5">
            <div className="font-bold text-emerald-950 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>What’s Shaping This Week’s Market</span>
            </div>
            <p className="text-slate-700">{demandOutlookLabel.hint}</p>
            {(demandData?.explanations || []).slice(0, 3).map((line, i) => (
              <p key={i} className="text-slate-600">• {line}</p>
            ))}
          </div>
        )}

        {/* One-Click Direct Listing Action */}
        {onPriceSelect && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-700 to-[#07875B] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div>
              <div className="text-sm font-extrabold">
                Ready to list {quantityKg.toLocaleString()} kg of {selectedCrop} at ₹{priceData?.recommended_price_per_kg || '—'}/kg?
              </div>
              <p className="text-xs text-emerald-100 mt-0.5">
                {bestDayPriceDiff > 0 && bestTrajectoryDay
                  ? `You can also plan to sell around ${formatDayLabel(bestTrajectoryDay.date, bestTrajectoryDay.day - 1)} (est. ₹${bestTrajectoryDay.expected_price_per_kg}/kg).`
                  : 'Selling directly connects you straight with verified buyers without extra middlemen fees.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onPriceSelect(priceData?.recommended_price_per_kg)}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-900 text-xs font-black rounded-xl shadow-md transition-all shrink-0 cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span>Use Fair Price</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
