import React, { useState, useEffect } from 'react';
import {
  Sliders,
  Save,
  RefreshCw,
  ShieldCheck,
  IndianRupee,
  Truck,
  ThermometerSnowflake,
  Plus,
  Trash2,
  History,
  CheckCircle,
  Lock,
} from 'lucide-react';
import adminApi from '../../services/adminApi';
import Alert from '../../components/Alert';
import { PageSpinner } from '../../components/Spinner';

export default function AdminConfigPage() {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [changeSummary, setChangeSummary] = useState('');
  const [newMsp, setNewMsp] = useState({
    cropName: '',
    category: 'Vegetables',
    govMspPerKg: '',
    overrideFloorPerKg: '',
  });

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const data = await adminApi.getPlatformConfig();
      setConfig(data);
    } catch (err) {
      console.error('Failed to load platform config:', err);
      setFeedback({ type: 'error', message: 'Unable to load PlatformConfig parameters.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!config) return;
    try {
      setSaving(true);
      const res = await adminApi.updatePlatformConfig({
        ...config,
        changeSummary: changeSummary.trim() || undefined,
      });
      if (res?.config) setConfig(res.config);
      setChangeSummary('');
      setFeedback({
        type: 'success',
        message: res?.message || 'Platform Rate Card, Guardrails & MSP Floor Overrides saved to audit log.',
      });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to save configuration.' });
    } finally {
      setSaving(false);
    }
  };

  const handleMspChange = (id, field, val) => {
    setConfig((prev) => ({
      ...prev,
      mspOverrides: (prev.mspOverrides || []).map((row) =>
        row.id === id ? { ...row, [field]: val, updatedAt: new Date().toISOString() } : row,
      ),
    }));
  };

  const handleAddMspCrop = () => {
    if (!newMsp.cropName.trim() || !newMsp.overrideFloorPerKg) return;
    const item = {
      id: `msp_${Date.now().toString(36)}`,
      cropName: newMsp.cropName.trim(),
      category: newMsp.category,
      govMspPerKg: Number(newMsp.govMspPerKg || newMsp.overrideFloorPerKg),
      overrideFloorPerKg: Number(newMsp.overrideFloorPerKg),
      enforced: true,
      updatedAt: new Date().toISOString(),
    };
    setConfig((prev) => ({
      ...prev,
      mspOverrides: [item, ...(prev.mspOverrides || [])],
    }));
    setNewMsp({ cropName: '', category: 'Vegetables', govMspPerKg: '', overrideFloorPerKg: '' });
  };

  const handleRemoveMsp = (id) => {
    setConfig((prev) => ({
      ...prev,
      mspOverrides: (prev.mspOverrides || []).filter((m) => m.id !== id),
    }));
  };

  const handleCropTempChange = (idx, field, val) => {
    setConfig((prev) => ({
      ...prev,
      cropTempThresholds: (prev.cropTempThresholds || []).map((c, i) =>
        i === idx ? { ...c, [field]: Number(val) } : c,
      ),
    }));
  };

  if (loading && !config) {
    return <PageSpinner message="Loading Platform Rate Card & Guardrails..." />;
  }

  // Live Landed Cost Simulator (1,000 kg Grade A over 120 km)
  const simProduceTotal = 1000 * 30;
  const simFreight = Math.round(120 * Number(config?.baseFreightRatePerKm || 28) + 1 * 120 * Number(config?.perTonKmRate || 2.5));
  const simFpoFee = Math.round((simProduceTotal * Number(config?.maxFpoCommissionPercent || 5)) / 100);
  const simPlatformFee = Math.round((simProduceTotal * Number(config?.platformFeePercent || 2)) / 100);
  const simLandedTotal = simProduceTotal + simFreight + simPlatformFee;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* ─── Header ────────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800 font-bold">
            <Sliders size={24} />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Platform Rate Card & Statutory Guardrail Manager</h1>
            <p className="text-xs text-slate-500">
              Manage FPO commission caps, base freight rate cards, cold-chain spoilage thresholds & MSP hard-floor overrides (Config v{config?.version || 1})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchConfig}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Reload
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
          >
            <Save size={14} /> {saving ? 'Publishing...' : 'Publish Guardrails'}
          </button>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      )}

      {/* ─── Economic Parameters & Logistics Rate Card ──────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Card 1: Commission & Platform Fee Caps */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <IndianRupee size={16} className="text-emerald-700" />
            Commission & Fee Caps
          </h2>

          <div className="space-y-3 text-xs">
            <div>
              <div className="flex justify-between font-semibold text-slate-700 mb-1">
                <label>Max FPO Commission Cap (%)</label>
                <span className="font-bold text-emerald-800">{config?.maxFpoCommissionPercent}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="12"
                step="0.5"
                value={config?.maxFpoCommissionPercent ?? 5}
                onChange={(e) => setConfig({ ...config, maxFpoCommissionPercent: Number(e.target.value) })}
                className="w-full h-2 bg-slate-200 rounded-lg accent-emerald-700 cursor-pointer"
              />
              <p className="text-[10px] text-slate-500 mt-1">
                Enforced directly across FPO settlements so member farmers retain maximum crop value.
              </p>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Platform Escrow & Tech Fee (%)</label>
              <input
                type="number"
                min="0"
                max="10"
                step="0.25"
                value={config?.platformFeePercent ?? 2}
                onChange={(e) => setConfig({ ...config, platformFeePercent: Number(e.target.value) })}
                className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
              />
            </div>

            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1 text-[11px]">
              <div className="font-bold text-emerald-900">Live Compare Landed Cost Preview</div>
              <div className="text-slate-600">Sample: 1,000 kg Tomato @ ₹30/kg • 120 km</div>
              <div className="flex justify-between pt-1">
                <span>Produce Value:</span>
                <strong>₹{simProduceTotal.toLocaleString('en-IN')}</strong>
              </div>
              <div className="flex justify-between">
                <span>Est. Freight ({120} km):</span>
                <strong>₹{simFreight.toLocaleString('en-IN')}</strong>
              </div>
              <div className="flex justify-between">
                <span>Max FPO Share ({config?.maxFpoCommissionPercent}%):</span>
                <span>₹{simFpoFee.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between border-t border-emerald-200 pt-1 text-emerald-900 font-bold">
                <span>Buyer Landed Cost:</span>
                <span>₹{simLandedTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Logistics Freight Rate Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Truck size={16} className="text-sky-700" />
            Freight & Dispatch Rate Card
          </h2>

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Base Freight Rate (₹ / km)</label>
              <input
                type="number"
                min="5"
                max="200"
                step="1"
                value={config?.baseFreightRatePerKm ?? 28}
                onChange={(e) => setConfig({ ...config, baseFreightRatePerKm: Number(e.target.value) })}
                className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
              />
              <p className="text-[10px] text-slate-500 mt-0.5">Consumed by Buyer Compare Engine & Driver Trip Offer calculator.</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Payload Factor (₹/ton-km)</label>
                <input
                  type="number"
                  min="0.5"
                  max="25"
                  step="0.5"
                  value={config?.perTonKmRate ?? 2.5}
                  onChange={(e) => setConfig({ ...config, perTonKmRate: Number(e.target.value) })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Reefer Surcharge (%)</label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  step="1"
                  value={config?.reeferSurchargePercent ?? 18}
                  onChange={(e) => setConfig({ ...config, reeferSurchargePercent: Number(e.target.value) })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Farm-Gate Detention Rate (₹ / hour)</label>
              <input
                type="number"
                min="0"
                max="2000"
                step="50"
                value={config?.detentionRatePerHour ?? 250}
                onChange={(e) => setConfig({ ...config, detentionRatePerHour: Number(e.target.value) })}
                className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
              />
            </div>
          </div>
        </div>

        {/* Card 3: Cold-Chain Spoilage & Assay Anomaly Guardrails */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ThermometerSnowflake size={16} className="text-cyan-700" />
            Cold-Chain & Assay Thresholds
          </h2>

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Global Spoilage Temp Alert (°C Max)</label>
              <input
                type="number"
                min="-10"
                max="35"
                step="0.5"
                value={config?.spoilageTempThresholdC ?? 10}
                onChange={(e) => setConfig({ ...config, spoilageTempThresholdC: Number(e.target.value) })}
                className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold text-cyan-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Max Assay Moisture (%)</label>
                <input
                  type="number"
                  min="5"
                  max="50"
                  step="0.5"
                  value={config?.maxMoistureTolerancePercent ?? 14}
                  onChange={(e) => setConfig({ ...config, maxMoistureTolerancePercent: Number(e.target.value) })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Max Foreign Matter (%)</label>
                <input
                  type="number"
                  min="0.5"
                  max="15"
                  step="0.5"
                  value={config?.maxForeignMatterPercent ?? 2.5}
                  onChange={(e) => setConfig({ ...config, maxForeignMatterPercent: Number(e.target.value) })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={!!config?.gradeDowngradeAnomalyAlert}
                onChange={(e) => setConfig({ ...config, gradeDowngradeAnomalyAlert: e.target.checked })}
                className="rounded text-emerald-700"
              />
              <span className="text-[11px] font-semibold text-slate-700">
                Auto-flag 2-tier grade drops (Grade A → Grade C) in Assay Console
              </span>
            </label>
          </div>
        </div>
      </div>

      {/* ─── Per-Crop Cold-Chain Temperature Matrix ─────────────────────────── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <ThermometerSnowflake size={16} className="text-cyan-700" />
          Crop-Specific Cold-Chain IoT Spoilage Alert Thresholds
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          {(config?.cropTempThresholds || []).map((item, idx) => (
            <div key={item.crop} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-900">{item.crop}</div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <span className="text-[10px] text-slate-400 block">Min °C</span>
                  <input
                    type="number"
                    value={item.minTempC}
                    onChange={(e) => handleCropTempChange(idx, 'minTempC', e.target.value)}
                    className="w-full p-1 rounded border border-slate-200 bg-white text-xs font-bold"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Max °C</span>
                  <input
                    type="number"
                    value={item.maxTempC}
                    onChange={(e) => handleCropTempChange(idx, 'maxTempC', e.target.value)}
                    className="w-full p-1 rounded border border-slate-200 bg-white text-xs font-bold text-rose-700"
                  />
                </div>
              </div>
              <div className="text-[10px] text-slate-500">Max Transit: {item.maxTransitHours}h</div>
            </div>
          ))}
        </div>
      </div>

      {/* ─── Statutory MSP Hard-Floor Overrides ─────────────────────────────── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck size={16} className="text-emerald-700" />
              Statutory MSP Hard-Floor Overrides
            </h2>
            <p className="text-xs text-slate-500">
              AI price guidance and 3-tier buyer matching floors will never recommend or execute below these Admin hard floors.
            </p>
          </div>
        </div>

        {/* Add New Crop MSP Floor */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <input
            placeholder="Crop / Variety Name"
            value={newMsp.cropName}
            onChange={(e) => setNewMsp({ ...newMsp, cropName: e.target.value })}
            className="p-2 rounded-lg border border-slate-200 bg-white text-xs"
          />
          <select
            value={newMsp.category}
            onChange={(e) => setNewMsp({ ...newMsp, category: e.target.value })}
            className="p-2 rounded-lg border border-slate-200 bg-white text-xs"
          >
            <option value="Vegetables">Vegetables</option>
            <option value="Fruits">Fruits</option>
            <option value="Grains">Grains</option>
            <option value="Pulses">Pulses</option>
            <option value="Spices">Spices</option>
          </select>
          <input
            type="number"
            placeholder="Gov MSP (₹/kg)"
            value={newMsp.govMspPerKg}
            onChange={(e) => setNewMsp({ ...newMsp, govMspPerKg: e.target.value })}
            className="p-2 rounded-lg border border-slate-200 bg-white text-xs"
          />
          <input
            type="number"
            placeholder="Admin Override Floor (₹/kg)"
            value={newMsp.overrideFloorPerKg}
            onChange={(e) => setNewMsp({ ...newMsp, overrideFloorPerKg: e.target.value })}
            className="p-2 rounded-lg border border-slate-200 bg-white text-xs"
          />
          <button
            type="button"
            onClick={handleAddMspCrop}
            className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center justify-center gap-1"
          >
            <Plus size={14} /> Add MSP Floor
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-2.5 px-4">Crop / Variety</th>
                <th className="py-2.5 px-4">Category</th>
                <th className="py-2.5 px-4">Gov MSP Baseline (₹/kg)</th>
                <th className="py-2.5 px-4">Admin Hard-Floor Override (₹/kg)</th>
                <th className="py-2.5 px-4">Enforcement</th>
                <th className="py-2.5 px-4 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(config?.mspOverrides || []).map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-bold text-slate-900">{row.cropName}</td>
                  <td className="py-2.5 px-4 text-slate-600">{row.category}</td>
                  <td className="py-2.5 px-4 font-mono text-slate-700">₹{row.govMspPerKg}</td>
                  <td className="py-2.5 px-4">
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      value={row.overrideFloorPerKg}
                      onChange={(e) => handleMspChange(row.id, 'overrideFloorPerKg', Number(e.target.value))}
                      className="w-24 p-1.5 rounded border border-emerald-300 bg-emerald-50/50 font-bold text-emerald-900 text-xs"
                    />
                  </td>
                  <td className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => handleMspChange(row.id, 'enforced', !row.enforced)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        row.enforced ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Lock size={10} /> {row.enforced ? 'HARD FLOOR LOCKED' : 'ADVISORY ONLY'}
                    </button>
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveMsp(row.id)}
                      className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-700"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ─── Publish Note & Change History ──────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-end">
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Audit Log Change Summary Note (Optional)</label>
            <input
              type="text"
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              placeholder="e.g. Rabi onion harvest adjustment: locked ₹18/kg MSP floor"
              className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-2 shadow-md"
            >
              <CheckCircle size={15} />
              {saving ? 'Saving Guardrails...' : `Commit PlatformConfig v${(config?.version || 1) + 1} to Audit Ledger`}
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
            <History size={14} /> Guardrail Revision History
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {(config?.history || []).map((h) => (
              <div key={h.version + h.changedAt} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono font-bold text-slate-800 mr-2">v{h.version}</span>
                  <span className="text-slate-700">{h.summary}</span>
                </div>
                <span className="text-[10px] text-slate-400">
                  {h.changedBy} • {new Date(h.changedAt).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </form>
  );
}
