import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import {
  TrendingUp,
  Calendar,
  BarChart3,
  RefreshCw,
  DollarSign,
  Layers,
  ArrowRight,
  HelpCircle,
  CheckCircle2,
  Sun,
} from 'lucide-react';
import { getDemandForecast, getPriceRecommendation, syncLiveMandiData } from '../../services/mlApi';
import { useAuth } from '../../context/AuthContext';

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
  const { user } = useAuth();
  const isBuyer = user?.role === 'BUYER';
  const [selectedCrop, setSelectedCrop] = useState(initialCrop);
  const [selectedDistrict, setSelectedDistrict] = useState(initialDistrict || 'Pune');
  const [quantityKg, setQuantityKg] = useState(1500);
  const [loading, setLoading] = useState(false);
  const [demandData, setDemandData] = useState(null);
  const [priceData, setPriceData] = useState(null);
  const [timelineTab, setTimelineTab] = useState('forecast'); // 'forecast' | 'past'
  const [metricTab, setMetricTab] = useState('both'); // 'both' | 'price' | 'demand'
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState(null);

  useEffect(() => {
    if (initialDistrict && initialDistrict !== selectedDistrict) {
      setSelectedDistrict(initialDistrict);
    }
  }, [initialDistrict]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const cropConfig = COMMODITIES.find((c) => c.id === selectedCrop) || COMMODITIES[0];
      const stateName = DISTRICT_STATE_MAP[selectedDistrict] || 'Maharashtra';

      const demandRes = await getDemandForecast({
        crop: selectedCrop,
        district: selectedDistrict,
        state: stateName,
        current_supply_kg: cropConfig.defaultSupply,
        temperature_celsius: cropConfig.temp,
      });
      setDemandData(demandRes);

      const priceRes = await getPriceRecommendation({
        crop: selectedCrop,
        district: selectedDistrict,
        state: stateName,
        quantity_kg: quantityKg,
        current_supply_kg: cropConfig.defaultSupply,
        predicted_demand_kg: demandRes?.predicted_demand_kg,
        transit_days: 1.5,
      });
      setPriceData(priceRes);
    } catch (err) {
      console.error('Failed to load market outlook:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedCrop, selectedDistrict, quantityKg]);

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
  const bestTrajectoryDay = trajectory.reduce((best, item) => {
    if (!best) return item;
    return isBuyer
      ? (item.expected_price_per_kg < best.expected_price_per_kg ? item : best)
      : (item.expected_price_per_kg > best.expected_price_per_kg ? item : best);
  }, null);
  const todayTrajectoryPrice = trajectory[0]?.expected_price_per_kg || priceData?.recommended_price_per_kg || 0;
  const bestDayPriceDiff = bestTrajectoryDay && todayTrajectoryPrice
    ? Math.max(
        0,
        Number(
          (isBuyer
            ? todayTrajectoryPrice - bestTrajectoryDay.expected_price_per_kg
            : bestTrajectoryDay.expected_price_per_kg - todayTrajectoryPrice
          ).toFixed(2)
        )
      )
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

  return (
    <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden mb-8">
      {/* ─── Header & Controls ───────────────────────────────────────────── */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-800 to-[#07875B] text-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center backdrop-blur-sm">
              <BarChart3 className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h3 className="text-lg font-black tracking-tight">
                Demand &amp; Price Forecasting
              </h3>
              <p className="text-xs text-emerald-100/90 mt-0.5">
                {isBuyer
                  ? 'Live mandi prices, expected market demand, and the best day to buy this week.'
                  : 'Live mandi prices, expected buyer demand, and the best day to sell this week.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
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
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5 pt-4 border-t border-white/15 text-slate-800">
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
        </div>

        {/* Live Mandi Rate Status Strip */}
        <div className="mt-4 pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400"></span>
            </span>
            <span className="text-emerald-100 font-bold">Live {selectedDistrict} Mandi Price:</span>
            <span className="text-slate-950 font-black text-base bg-amber-400 px-3 py-1 rounded-lg shadow-sm">
              ₹{demandData?.spot_price_used || priceData?.spot_price_used || '—'}/kg
            </span>
            {demandData?.msp_floor && (
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 border border-amber-300/30">
                Govt Minimum Floor (MSP): ₹{demandData.msp_floor}/kg
              </span>
            )}
          </div>
          <span className="text-[11px] text-emerald-100/80 font-medium">
            Festivals &amp; seasonal shifts included automatically
          </span>
        </div>

        {syncMessage && (
          <div className="mt-2 text-[11px] text-emerald-100 bg-black/25 px-3 py-1 rounded-lg">
            {syncMessage}
          </div>
        )}
      </div>

      {/* ─── Equal-Priority Price & Demand Forecasting Panels ───────────── */}
      <div className="p-5 sm:p-6 bg-slate-50 border-b border-slate-200 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Panel 1: Price Forecasting (Worst / Average / Best) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-extrabold uppercase tracking-wider">
                  <DollarSign className="w-4 h-4" />
                  <span>Price Forecasting</span>
                </div>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-3xl font-black text-slate-900">
                    ₹{priceData?.price_p50_per_kg ?? priceData?.recommended_price_per_kg ?? '—'}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">/ kg suggested</span>
                </div>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <Calendar className="w-3.5 h-3.5" />
                  {isBuyer ? 'Best Day to Buy:' : 'Best Day to Sell:'}{' '}
                  {bestTrajectoryDay ? formatDayLabel(bestTrajectoryDay.date, bestTrajectoryDay.day - 1) : '—'}
                </span>
                <div className="text-[11px] text-slate-500 mt-1">
                  {bestTrajectoryDay && bestDayPriceDiff > 0
                    ? isBuyer
                      ? `As low as ₹${bestTrajectoryDay.expected_price_per_kg}/kg (save ₹${totalPotentialLotGain.toLocaleString()} on order)`
                      : `Up to ₹${bestTrajectoryDay.expected_price_per_kg}/kg (+₹${totalPotentialLotGain.toLocaleString()} on lot)`
                    : `Mandi rate: ₹${demandData?.spot_price_used || priceData?.spot_price_used || '—'}/kg`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Worst Case</div>
                <div className="text-lg font-black text-slate-900 mt-0.5">
                  ₹{isBuyer
                    ? (priceData?.price_p90_per_kg ?? priceData?.price_range_max ?? '—')
                    : (priceData?.price_p10_per_kg ?? priceData?.price_range_min ?? '—')}
                </div>
                <div className="text-[10px] text-slate-500">{isBuyer ? 'highest cost' : 'per kg floor'}</div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">Average Case</div>
                <div className="text-lg font-black text-emerald-950 mt-0.5">
                  ₹{priceData?.price_p50_per_kg ?? priceData?.recommended_price_per_kg ?? '—'}
                </div>
                <div className="text-[10px] text-emerald-700">most likely</div>
              </div>
              <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200">
                <div className="text-[10px] font-bold uppercase tracking-wider text-teal-800">Best Case</div>
                <div className="text-lg font-black text-slate-900 mt-0.5">
                  ₹{isBuyer
                    ? (priceData?.price_p10_per_kg ?? priceData?.price_range_min ?? '—')
                    : (priceData?.price_p90_per_kg ?? priceData?.price_range_max ?? '—')}
                </div>
                <div className="text-[10px] text-slate-500">{isBuyer ? 'lowest cost' : 'per kg peak'}</div>
              </div>
            </div>

            {onPriceSelect && priceData?.recommended_price_per_kg && (
              <button
                type="button"
                onClick={() => onPriceSelect(priceData.recommended_price_per_kg)}
                className="text-xs font-bold text-[#07875B] hover:underline flex items-center gap-1 cursor-pointer"
              >
                Apply ₹{priceData.recommended_price_per_kg}/kg to my listing <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Panel 2: Demand Forecasting (Worst / Average / Best) */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-indigo-700 text-xs font-extrabold uppercase tracking-wider">
                  <Layers className="w-4 h-4" />
                  <span>Demand Forecasting</span>
                </div>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-3xl font-black text-slate-900">
                    {demandData?.predicted_demand_kg ? `${(demandData.predicted_demand_kg / 1000).toFixed(1)}t` : '—'}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    expected local buying ({demandData?.predicted_demand_kg?.toLocaleString() || '—'} kg)
                  </span>
                </div>
              </div>
              <div className="text-right">
                <span className={`inline-block text-xs font-black px-2.5 py-1 rounded-lg border ${demandOutlookLabel.cls}`}>
                  {demandOutlookLabel.title}
                </span>
                <div className="text-[11px] text-slate-500 mt-1">
                  {selectedDistrict} buyer demand
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Worst Case</div>
                <div className="text-lg font-black text-slate-900 mt-0.5">
                  {demandData?.demand_p10_kg ? `${(demandData.demand_p10_kg / 1000).toFixed(1)}t` : '—'}
                </div>
                <div className="text-[10px] text-slate-500">
                  {demandData?.demand_p10_kg ? `${demandData.demand_p10_kg.toLocaleString()} kg` : 'quiet day'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-300">
                <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-800">Average Case</div>
                <div className="text-lg font-black text-indigo-950 mt-0.5">
                  {demandData?.predicted_demand_kg ? `${(demandData.predicted_demand_kg / 1000).toFixed(1)}t` : '—'}
                </div>
                <div className="text-[10px] text-indigo-700">
                  {demandData?.predicted_demand_kg ? `${demandData.predicted_demand_kg.toLocaleString()} kg` : 'most likely'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">Best Case</div>
                <div className="text-lg font-black text-slate-900 mt-0.5">
                  {demandData?.demand_p90_kg ? `${(demandData.demand_p90_kg / 1000).toFixed(1)}t` : '—'}
                </div>
                <div className="text-[10px] text-slate-500">
                  {demandData?.demand_p90_kg ? `${demandData.demand_p90_kg.toLocaleString()} kg` : 'busy peak'}
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              {demandOutlookLabel.hint}
            </p>
          </div>
        </div>
      </div>

      {/* ─── Interactive Timeline Switcher & Chart ───────────────────────── */}
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Segmented Tab Switcher: Next 7 Days vs Past 7 Days */}
          <div className="inline-flex p-1 rounded-2xl bg-slate-100 border border-slate-200 self-start">
            <button
              type="button"
              onClick={() => { setTimelineTab('forecast'); setHoveredIdx(null); }}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                timelineTab === 'forecast'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Next 7 Days (Forecast)
            </button>
            <button
              type="button"
              onClick={() => { setTimelineTab('past'); setHoveredIdx(null); }}
              className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                timelineTab === 'past'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Past 7 Days (Mandi Actuals)
            </button>
          </div>

          {/* Metric Filter Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200">
              {[
                { id: 'both', label: 'Price + Demand' },
                { id: 'price', label: 'Price Only' },
                { id: 'demand', label: timelineTab === 'past' ? 'Arrivals Only' : 'Demand Only' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMetricTab(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    metricTab === m.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {timelineTab === 'forecast' && bestTrajectoryDay && (
              <span className="text-[11px] font-bold px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900 border border-emerald-300">
                {isBuyer ? 'Best Buy:' : 'Best:'} {formatDayLabel(bestTrajectoryDay.date, bestTrajectoryDay.day - 1)} • ₹{bestTrajectoryDay.expected_price_per_kg}/kg
              </span>
            )}
          </div>
        </div>

        {/* Interactive Visual Bar Chart + Day Cards */}
        {(() => {
          const pastRows = [
            ...(demandData?.recent_history?.slice(-6) || []).map((item) => ({
              label: item.date,
              price: Number(item.price_per_kg || 0),
              volumeT: Number(item.arrivals_tonnes ?? demandData?.arrivals_tonnes ?? 0),
              tag: 'Mandi',
              isHighlight: false,
            })),
            {
              label: 'Today Live',
              price: Number(demandData?.spot_price_used || priceData?.spot_price_used || 0),
              volumeT: Number(demandData?.arrivals_tonnes ?? (demandData?.current_supply_kg ? demandData.current_supply_kg / 1000 : 0)),
              tag: 'Live Rate',
              isHighlight: true,
            },
          ];

          const forecastRows = trajectory.map((row, idx) => {
            const isBest = bestTrajectoryDay && row.day === bestTrajectoryDay.day;
            const badge = formatDemandTag(row, avgExpectedVolume);
            return {
              label: formatDayLabel(row.date, idx),
              price: Number(row.expected_price_per_kg || 0),
              volumeT: Number((row.p50_kg / 1000).toFixed(1)),
              tag: isBest ? (isBuyer ? '★ Best Buy' : '★ Best Price') : badge.label,
              tagCls: badge.cls,
              isHighlight: isBest,
            };
          });

          const activeRows = timelineTab === 'past' ? pastRows : forecastRows;
          const maxPrice = Math.max(1, ...activeRows.map((r) => r.price));
          const maxVol = Math.max(1, ...activeRows.map((r) => r.volumeT));

          return (
            <div className="space-y-4">
              {/* Interactive Dual-Bar Visual */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-3">
                  <span>
                    {timelineTab === 'past'
                      ? `Past 7 Days Actuals (${selectedCrop} in ${selectedDistrict})`
                      : `Next 7 Days Forecast (${selectedCrop} in ${selectedDistrict})`}
                  </span>
                  <div className="flex items-center gap-3">
                    {metricTab !== 'demand' && (
                      <span className="flex items-center gap-1 text-emerald-700">
                        <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block"></span> Price (₹/kg)
                      </span>
                    )}
                    {metricTab !== 'price' && (
                      <span className="flex items-center gap-1 text-indigo-700">
                        <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block"></span> {timelineTab === 'past' ? 'Arrivals (t)' : 'Demand (t)'}
                      </span>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
                  {activeRows.map((r, i) => {
                    const pPct = Math.max(16, Math.round((r.price / maxPrice) * 100));
                    const vPct = Math.max(16, Math.round((r.volumeT / maxVol) * 100));
                    const isHover = hoveredIdx === i;
                    return (
                      <button
                        key={i}
                        type="button"
                        onMouseEnter={() => setHoveredIdx(i)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        onClick={() => setHoveredIdx(isHover ? null : i)}
                        className={`flex flex-col items-center justify-end h-full rounded-xl p-1.5 transition-all cursor-pointer ${
                          isHover ? 'bg-white shadow-xs ring-1 ring-slate-300' : ''
                        }`}
                      >
                        <div className="flex items-end justify-center gap-1 w-full h-20">
                          {metricTab !== 'demand' && (
                            <div
                              style={{ height: `${pPct}%` }}
                              className={`w-3 sm:w-4 rounded-t-md transition-all ${
                                r.isHighlight ? 'bg-amber-400' : 'bg-emerald-500'
                              }`}
                              title={`₹${r.price}/kg`}
                            />
                          )}
                          {metricTab !== 'price' && (
                            <div
                              style={{ height: `${vPct}%` }}
                              className="w-3 sm:w-4 rounded-t-md bg-indigo-500 transition-all"
                              title={`${r.volumeT}t`}
                            />
                          )}
                        </div>
                        <span className="text-[9px] font-bold text-slate-500 mt-1 truncate max-w-full">
                          {r.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Day Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-7 gap-2.5">
                {activeRows.map((r, idx) => (
                  <div
                    key={idx}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className={`p-3 rounded-2xl border text-center transition-all ${
                      r.isHighlight
                        ? timelineTab === 'past'
                          ? 'bg-amber-50 border-2 border-amber-400 shadow-xs'
                          : 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-200 shadow-xs'
                        : hoveredIdx === idx
                          ? 'bg-slate-50 border-slate-400'
                          : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase text-slate-500">{r.label}</div>
                    {metricTab !== 'demand' && (
                      <>
                        <div className="text-lg font-black text-slate-900 mt-1">₹{r.price}</div>
                        <div className="text-[10px] text-slate-400">per kg</div>
                      </>
                    )}
                    {metricTab !== 'price' && (
                      <div className="text-[11px] font-bold text-indigo-700 mt-1">
                        {r.volumeT}t {timelineTab === 'past' ? 'arrived' : 'demand'}
                      </div>
                    )}
                    <span
                      className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full mt-1.5 ${
                        r.tagCls || (r.isHighlight ? 'bg-amber-200 text-amber-950' : 'bg-slate-100 text-slate-700')
                      }`}
                    >
                      {r.tag}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}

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
