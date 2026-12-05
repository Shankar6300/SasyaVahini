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
  Edit3,
  AlertTriangle,
  X,
} from 'lucide-react';
import adminApi from '../../services/adminApi';
import Alert from '../../components/Alert';
import { PageSpinner } from '../../components/Spinner';

const EMPTY_CONFIG_DRAFT = {
  baseFreightRatePerKm: '',
  platformFeePct: '',
  maxFpoCommissionPercent: '',
  perTonKmRate: '',
  reeferSurchargePercent: '',
  detentionRatePerHour: '',
  spoilageTempThresholdC: '',
  maxMoistureTolerancePercent: '',
  maxForeignMatterPercent: '',
  gradeDowngradeAnomalyAlert: true,
  cropTempThresholds: [],
  mspOverrides: [],
  history: [],
  version: null,
};

const EMPTY_VEHICLE_SPEC = {
  vehicleClass: '',
  capacityKg: '',
  minRoadClass: 'VILLAGE',
  baseFare: '',
  perKmRate: '',
  avgSpeedKmh: '40',
  serviceRadiusKm: '100',
  heavyVehicle: false,
};

const ROAD_CLASSES = ['LANE', 'VILLAGE', 'MDR', 'STATE_HWY', 'HIGHWAY'];

function toDraftConfig(dbConfig) {
  if (!dbConfig) return { ...EMPTY_CONFIG_DRAFT };
  return {
    baseFreightRatePerKm: dbConfig.baseFreightRatePerKm ?? '',
    platformFeePct: dbConfig.platformFeePct ?? '',
    maxFpoCommissionPercent: dbConfig.maxFpoCommissionPercent ?? '',
    perTonKmRate: dbConfig.perTonKmRate ?? '',
    reeferSurchargePercent: dbConfig.reeferSurchargePercent ?? '',
    detentionRatePerHour: dbConfig.detentionRatePerHour ?? '',
    spoilageTempThresholdC: dbConfig.spoilageTempThresholdC ?? '',
    maxMoistureTolerancePercent: dbConfig.maxMoistureTolerancePercent ?? '',
    maxForeignMatterPercent: dbConfig.maxForeignMatterPercent ?? '',
    gradeDowngradeAnomalyAlert: Boolean(dbConfig.gradeDowngradeAnomalyAlert),
    cropTempThresholds: Array.isArray(dbConfig.cropTempThresholds) ? dbConfig.cropTempThresholds : [],
    mspOverrides: Array.isArray(dbConfig.mspOverrides) ? dbConfig.mspOverrides : [],
    history: Array.isArray(dbConfig.history) ? dbConfig.history : [],
    version: dbConfig.version ?? null,
    updatedBy: dbConfig.updatedBy ?? null,
  };
}

function validateNumberField(raw, label, { min, max, allowZero = false, required = false }) {
  const isEmpty = raw === '' || raw === null || raw === undefined;
  if (isEmpty) {
    return required ? `${label} is required.` : null;
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return `${label} must be a valid number.`;
  }
  if (allowZero ? num < min : num <= min) {
    return `${label} must be ${allowZero ? `>= ${min}` : `> ${min}`}.`;
  }
  if (num > max) {
    return `${label} must be <= ${max}.`;
  }
  return null;
}

export default function AdminConfigPage() {
  const [isConfigured, setIsConfigured] = useState(false);
  const [config, setConfig] = useState({ ...EMPTY_CONFIG_DRAFT });
  const [vehicleSpecs, setVehicleSpecs] = useState([]);
  const [selectedSpecId, setSelectedSpecId] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [configErrors, setConfigErrors] = useState([]);
  const [changeSummary, setChangeSummary] = useState('');
  const [confirmDeleteConfig, setConfirmDeleteConfig] = useState(false);

  // Inline MSP & Crop Temp add controls
  const [newMsp, setNewMsp] = useState({
    cropName: '',
    category: 'Vegetables',
    govMspPerKg: '',
    overrideFloorPerKg: '',
  });
  const [newCropTemp, setNewCropTemp] = useState({
    crop: '',
    minTempC: '',
    maxTempC: '',
    maxTransitHours: '',
  });

  // VehicleSpec CRUD Modal state
  const [specModal, setSpecModal] = useState({ isOpen: false, mode: 'create', editId: null });
  const [specForm, setSpecForm] = useState({ ...EMPTY_VEHICLE_SPEC });
  const [specFormError, setSpecFormError] = useState('');
  const [specSaving, setSpecSaving] = useState(false);
  const [deleteSpecTarget, setDeleteSpecTarget] = useState(null);

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [configRes, specsRes] = await Promise.all([
        adminApi.getPlatformConfig(),
        adminApi.getVehicleSpecs(),
      ]);

      const configuredFlag = Boolean(configRes?.configured && configRes?.config);
      setIsConfigured(configuredFlag);
      setConfig(toDraftConfig(configRes?.config || null));

      const specsList = Array.isArray(specsRes) ? specsRes : [];
      setVehicleSpecs(specsList);
      setSelectedSpecId((prev) => (specsList.some((s) => s.id === prev) ? prev : specsList[0]?.id || ''));
    } catch (err) {
      console.error('Failed to load governance config:', err);
      setFeedback({ type: 'error', message: err.message || 'Unable to load governance configuration from PostgreSQL.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const validatePlatformConfigForm = () => {
    const errs = [
      validateNumberField(config.baseFreightRatePerKm, 'Base Freight Rate (₹/km)', {
        min: 0,
        max: 1000,
        allowZero: false,
        required: true,
      }),
      validateNumberField(config.platformFeePct, 'Platform Fee Fraction (0 to 0.25)', {
        min: 0,
        max: 0.25,
        allowZero: true,
        required: true,
      }),
      validateNumberField(config.maxFpoCommissionPercent, 'Max FPO Commission Cap (%)', {
        min: 0,
        max: 25,
        allowZero: true,
      }),
      validateNumberField(config.perTonKmRate, 'Payload Factor (₹/ton-km)', {
        min: 0,
        max: 200,
        allowZero: true,
      }),
      validateNumberField(config.reeferSurchargePercent, 'Reefer Surcharge (%)', {
        min: 0,
        max: 100,
        allowZero: true,
      }),
      validateNumberField(config.detentionRatePerHour, 'Farm-Gate Detention Rate (₹/hr)', {
        min: 0,
        max: 10000,
        allowZero: true,
      }),
      validateNumberField(config.spoilageTempThresholdC, 'Global Spoilage Temp Alert (°C)', {
        min: -30,
        max: 50,
        allowZero: true,
      }),
      validateNumberField(config.maxMoistureTolerancePercent, 'Max Assay Moisture (%)', {
        min: 1,
        max: 95,
        allowZero: true,
      }),
      validateNumberField(config.maxForeignMatterPercent, 'Max Foreign Matter (%)', {
        min: 0,
        max: 50,
        allowZero: true,
      }),
    ].filter(Boolean);

    return errs;
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    const errs = validatePlatformConfigForm();
    if (errs.length > 0) {
      setConfigErrors(errs);
      setFeedback({ type: 'error', message: errs[0] });
      return;
    }

    setConfigErrors([]);
    const payload = {
      baseFreightRatePerKm: Number(config.baseFreightRatePerKm),
      platformFeePct: Number(config.platformFeePct),
      gradeDowngradeAnomalyAlert: Boolean(config.gradeDowngradeAnomalyAlert),
      cropTempThresholds: config.cropTempThresholds || [],
      mspOverrides: config.mspOverrides || [],
      changeSummary: changeSummary.trim() || undefined,
    };

    const optionalNumericKeys = [
      'maxFpoCommissionPercent',
      'perTonKmRate',
      'reeferSurchargePercent',
      'detentionRatePerHour',
      'spoilageTempThresholdC',
      'maxMoistureTolerancePercent',
      'maxForeignMatterPercent',
    ];
    optionalNumericKeys.forEach((key) => {
      if (config[key] !== '' && config[key] !== null && config[key] !== undefined) {
        payload[key] = Number(config[key]);
      }
    });

    try {
      setSaving(true);
      const res = await adminApi.updatePlatformConfig(payload);
      if (res?.config) {
        setIsConfigured(true);
        setConfig(toDraftConfig(res.config));
      }
      setChangeSummary('');
      setFeedback({
        type: 'success',
        message: res?.message || 'PlatformConfig rate card & statutory guardrails saved to PostgreSQL.',
      });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to save PlatformConfig.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfig = async () => {
    try {
      setSaving(true);
      await adminApi.deletePlatformConfig();
      setIsConfigured(false);
      setConfig({ ...EMPTY_CONFIG_DRAFT });
      setConfirmDeleteConfig(false);
      setFeedback({
        type: 'success',
        message: 'PlatformConfig row deleted from PostgreSQL.',
      });
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete PlatformConfig.' });
    } finally {
      setSaving(false);
    }
  };

  // MSP Overrides handlers
  const handleMspChange = (id, field, val) => {
    setConfig((prev) => ({
      ...prev,
      mspOverrides: (prev.mspOverrides || []).map((row) =>
        row.id === id ? { ...row, [field]: val, updatedAt: new Date().toISOString() } : row,
      ),
    }));
  };

  const handleAddMspCrop = () => {
    const floorNum = Number(newMsp.overrideFloorPerKg);
    if (!newMsp.cropName.trim() || !Number.isFinite(floorNum) || floorNum <= 0) {
      setFeedback({ type: 'error', message: 'Crop name and positive Admin Override Floor (₹/kg) are required.' });
      return;
    }
    const govNum = newMsp.govMspPerKg !== '' ? Number(newMsp.govMspPerKg) : floorNum;
    if (!Number.isFinite(govNum) || govNum < 0) {
      setFeedback({ type: 'error', message: 'Gov MSP must be a valid non-negative number.' });
      return;
    }
    const item = {
      id: `msp_${Date.now().toString(36)}`,
      cropName: newMsp.cropName.trim(),
      category: newMsp.category,
      govMspPerKg: govNum,
      overrideFloorPerKg: floorNum,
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

  // Crop Temperature Threshold handlers
  const handleCropTempChange = (idx, field, val) => {
    setConfig((prev) => ({
      ...prev,
      cropTempThresholds: (prev.cropTempThresholds || []).map((c, i) =>
        i === idx ? { ...c, [field]: Number(val) } : c,
      ),
    }));
  };

  const handleAddCropTemp = () => {
    const minT = Number(newCropTemp.minTempC);
    const maxT = Number(newCropTemp.maxTempC);
    const maxH = Number(newCropTemp.maxTransitHours);
    if (!newCropTemp.crop.trim() || !Number.isFinite(minT) || !Number.isFinite(maxT) || minT >= maxT) {
      setFeedback({ type: 'error', message: 'Enter valid crop name with Min °C < Max °C.' });
      return;
    }
    if (!Number.isFinite(maxH) || maxH <= 0) {
      setFeedback({ type: 'error', message: 'Max Transit Hours must be > 0.' });
      return;
    }
    setConfig((prev) => ({
      ...prev,
      cropTempThresholds: [
        ...(prev.cropTempThresholds || []),
        { crop: newCropTemp.crop.trim(), minTempC: minT, maxTempC: maxT, maxTransitHours: maxH },
      ],
    }));
    setNewCropTemp({ crop: '', minTempC: '', maxTempC: '', maxTransitHours: '' });
  };

  const handleRemoveCropTemp = (idx) => {
    setConfig((prev) => ({
      ...prev,
      cropTempThresholds: (prev.cropTempThresholds || []).filter((_, i) => i !== idx),
    }));
  };

  // VehicleSpec CRUD handlers
  const openCreateSpecModal = () => {
    setSpecForm({ ...EMPTY_VEHICLE_SPEC });
    setSpecFormError('');
    setSpecModal({ isOpen: true, mode: 'create', editId: null });
  };

  const openEditSpecModal = (spec) => {
    setSpecForm({
      vehicleClass: spec.vehicleClass || '',
      capacityKg: spec.capacityKg ?? '',
      minRoadClass: spec.minRoadClass || 'VILLAGE',
      baseFare: spec.baseFare ?? '',
      perKmRate: spec.perKmRate ?? '',
      avgSpeedKmh: spec.avgSpeedKmh ?? '40',
      serviceRadiusKm: spec.serviceRadiusKm ?? '100',
      heavyVehicle: Boolean(spec.heavyVehicle),
    });
    setSpecFormError('');
    setSpecModal({ isOpen: true, mode: 'edit', editId: spec.id });
  };

  const validateVehicleSpecForm = () => {
    if (!specForm.vehicleClass.trim()) return 'Vehicle Class is required (e.g. TEMPO, MINI_TRUCK, MEDIUM_TRUCK).';
    if (!specForm.minRoadClass.trim()) return 'Minimum Road Class is required.';
    const errs = [
      validateNumberField(specForm.capacityKg, 'Capacity (kg)', { min: 0, max: 100000, required: true }),
      validateNumberField(specForm.baseFare, 'Base Fare (₹)', { min: 0, max: 100000, allowZero: true, required: true }),
      validateNumberField(specForm.perKmRate, 'Per-Km Rate (₹/km)', { min: 0, max: 1000, required: true }),
      validateNumberField(specForm.avgSpeedKmh, 'Avg Speed (km/h)', { min: 0, max: 150, required: true }),
      validateNumberField(specForm.serviceRadiusKm, 'Service Radius (km)', { min: 0, max: 5000, required: true }),
    ].filter(Boolean);
    return errs[0] || null;
  };

  const handleSaveVehicleSpec = async (e) => {
    e.preventDefault();
    const errMsg = validateVehicleSpecForm();
    if (errMsg) {
      setSpecFormError(errMsg);
      return;
    }

    const payload = {
      vehicleClass: specForm.vehicleClass.trim().toUpperCase().replace(/\s+/g, '_'),
      capacityKg: Number(specForm.capacityKg),
      minRoadClass: specForm.minRoadClass.trim().toUpperCase(),
      baseFare: Number(specForm.baseFare),
      perKmRate: Number(specForm.perKmRate),
      avgSpeedKmh: Number(specForm.avgSpeedKmh),
      serviceRadiusKm: Number(specForm.serviceRadiusKm),
      heavyVehicle: Boolean(specForm.heavyVehicle),
    };

    try {
      setSpecSaving(true);
      setSpecFormError('');
      if (specModal.mode === 'create') {
        const res = await adminApi.createVehicleSpec(payload);
        setFeedback({ type: 'success', message: res?.message || `VehicleSpec ${payload.vehicleClass} created.` });
      } else {
        const res = await adminApi.updateVehicleSpec(specModal.editId, payload);
        setFeedback({ type: 'success', message: res?.message || `VehicleSpec ${payload.vehicleClass} updated.` });
      }
      setSpecModal({ isOpen: false, mode: 'create', editId: null });
      await fetchAll();
    } catch (err) {
      setSpecFormError(err.message || 'Failed to save VehicleSpec.');
    } finally {
      setSpecSaving(false);
    }
  };

  const handleDeleteVehicleSpec = async () => {
    if (!deleteSpecTarget) return;
    try {
      setSpecSaving(true);
      const res = await adminApi.deleteVehicleSpec(deleteSpecTarget.id);
      setFeedback({ type: 'success', message: res?.message || `VehicleSpec ${deleteSpecTarget.vehicleClass} deleted.` });
      setDeleteSpecTarget(null);
      await fetchAll();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete VehicleSpec.' });
    } finally {
      setSpecSaving(false);
    }
  };

  if (loading && !isConfigured && vehicleSpecs.length === 0) {
    return <PageSpinner message="Loading PlatformConfig & VehicleSpec Rate Cards..." />;
  }

  // Live Landed Cost Preview computed strictly from active form/DB values
  const feeDecimal = config.platformFeePct !== '' && Number.isFinite(Number(config.platformFeePct)) ? Number(config.platformFeePct) : null;
  const freightRateNum = config.baseFreightRatePerKm !== '' && Number.isFinite(Number(config.baseFreightRatePerKm)) ? Number(config.baseFreightRatePerKm) : null;
  const tonKmNum = config.perTonKmRate !== '' && Number.isFinite(Number(config.perTonKmRate)) ? Number(config.perTonKmRate) : 0;
  const selectedSpec = vehicleSpecs.find((s) => s.id === selectedSpecId) || null;

  const simProduceTotal = 1000 * 30; // Sample: 1,000 kg @ ₹30/kg
  const simFreight = selectedSpec
    ? Math.round(Number(selectedSpec.baseFare) + 120 * Number(selectedSpec.perKmRate))
    : freightRateNum !== null
    ? Math.round(120 * freightRateNum + 1 * 120 * tonKmNum)
    : null;
  const simPlatformFee = feeDecimal !== null ? Math.round(simProduceTotal * feeDecimal) : null;
  const simLandedTotal = simFreight !== null && simPlatformFee !== null ? simProduceTotal + simFreight + simPlatformFee : null;

  return (
    <div className="space-y-6">
      {/* ─── Header ────────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2">
          <span className="p-2 rounded-xl bg-emerald-100 text-emerald-800 font-bold">
            <Sliders size={24} />
          </span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-slate-900">Platform Rate Card & Statutory Guardrail Manager</h1>
              {isConfigured ? (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                  PostgreSQL Active (v{config.version})
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                  Not Configured in DB
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Live database rate cards (`PlatformConfig` &amp; `VehicleSpec`) consumed by Farmer/Buyer fair freight and costing engines.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchAll}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Reload
          </button>
          {isConfigured && (
            <button
              type="button"
              onClick={() => setConfirmDeleteConfig(true)}
              disabled={saving}
              className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-semibold flex items-center gap-1.5"
            >
              <Trash2 size={14} /> Reset Config
            </button>
          )}
        </div>
      </div>

      {!isConfigured && (
        <Alert variant="warning">
          No `PlatformConfig` row saved in PostgreSQL yet. Enter required rate card parameters below (`baseFreightRatePerKm` &gt; 0 and `platformFeePct` between 0 and 0.25) and save to persist.
        </Alert>
      )}

      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      )}

      {configErrors.length > 1 && (
        <Alert variant="error">
          <ul className="list-disc pl-4 space-y-0.5">
            {configErrors.map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        </Alert>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* SECTION 1: PLATFORM CONFIG FORM                                      */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      <form onSubmit={handleSaveConfig} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Card 1: Commission & Platform Fee Caps */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <IndianRupee size={16} className="text-emerald-700" />
              Platform Fee &amp; Commission Caps
            </h2>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1">
                  <label>Platform Fee Fraction (`platformFeePct`) *</label>
                  <span className="font-bold text-emerald-800">
                    {feeDecimal !== null ? `${(feeDecimal * 100).toFixed(2)}%` : 'Not Set'}
                  </span>
                </div>
                <input
                  type="number"
                  min="0"
                  max="0.25"
                  step="0.005"
                  required
                  placeholder="e.g. 0.02 (= 2.00%)"
                  value={config.platformFeePct}
                  onChange={(e) => setConfig({ ...config, platformFeePct: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Stored as decimal fraction (`0.00` to `0.25`, e.g. `0.02` = 2%). Directly applied in Buyer fair sourcing quotes.
                </p>
              </div>

              <div>
                <div className="flex justify-between font-semibold text-slate-700 mb-1">
                  <label>Max FPO Commission Cap (%)</label>
                  <span className="font-bold text-slate-700">
                    {config.maxFpoCommissionPercent !== '' ? `${config.maxFpoCommissionPercent}%` : 'Default (5%)'}
                  </span>
                </div>
                <input
                  type="number"
                  min="0"
                  max="25"
                  step="0.5"
                  placeholder="e.g. 5"
                  value={config.maxFpoCommissionPercent}
                  onChange={(e) => setConfig({ ...config, maxFpoCommissionPercent: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-900">Landed Cost Simulator</span>
                  {vehicleSpecs.length > 0 && (
                    <select
                      value={selectedSpecId}
                      onChange={(e) => setSelectedSpecId(e.target.value)}
                      className="text-[10px] rounded border border-emerald-300 bg-white px-1.5 py-0.5 font-semibold"
                    >
                      {vehicleSpecs.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.vehicleClass} (₹{s.baseFare}+₹{s.perKmRate}/km)
                        </option>
                      ))}
                      <option value="">Platform Base Rate</option>
                    </select>
                  )}
                </div>
                <div className="text-slate-600">Sample: 1,000 kg @ ₹30/kg • 120 km</div>
                <div className="flex justify-between pt-1">
                  <span>Produce Value:</span>
                  <strong>₹{simProduceTotal.toLocaleString('en-IN')}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Est. Freight ({selectedSpec ? selectedSpec.vehicleClass : 'Base Rate'}):</span>
                  <strong>{simFreight !== null ? `₹${simFreight.toLocaleString('en-IN')}` : 'Enter freight rate'}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Platform Fee ({feeDecimal !== null ? `${(feeDecimal * 100).toFixed(2)}%` : '—'}):</span>
                  <strong>{simPlatformFee !== null ? `₹${simPlatformFee.toLocaleString('en-IN')}` : 'Enter fee %'}</strong>
                </div>
                <div className="flex justify-between border-t border-emerald-200 pt-1 text-emerald-900 font-bold">
                  <span>Buyer Landed Cost:</span>
                  <span>{simLandedTotal !== null ? `₹${simLandedTotal.toLocaleString('en-IN')}` : '—'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Logistics Freight Rate Card */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Truck size={16} className="text-sky-700" />
              Freight &amp; Dispatch Rate Card
            </h2>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Base Freight Rate (`baseFreightRatePerKm`, ₹ / km) *</label>
                <input
                  type="number"
                  min="0.01"
                  max="1000"
                  step="0.5"
                  required
                  placeholder="e.g. 28"
                  value={config.baseFreightRatePerKm}
                  onChange={(e) => setConfig({ ...config, baseFreightRatePerKm: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
                <p className="text-[10px] text-slate-500 mt-0.5">Fallback rate per km when no class-specific VehicleSpec matches.</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Payload Factor (₹/ton-km)</label>
                  <input
                    type="number"
                    min="0"
                    max="200"
                    step="0.5"
                    placeholder="e.g. 2.5"
                    value={config.perTonKmRate}
                    onChange={(e) => setConfig({ ...config, perTonKmRate: e.target.value })}
                    className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Reefer Surcharge (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="1"
                    placeholder="e.g. 18"
                    value={config.reeferSurchargePercent}
                    onChange={(e) => setConfig({ ...config, reeferSurchargePercent: e.target.value })}
                    className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Farm-Gate Detention Rate (₹ / hour)</label>
                <input
                  type="number"
                  min="0"
                  max="10000"
                  step="50"
                  placeholder="e.g. 250"
                  value={config.detentionRatePerHour}
                  onChange={(e) => setConfig({ ...config, detentionRatePerHour: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
              </div>
            </div>
          </div>

          {/* Card 3: Cold-Chain Spoilage & Assay Anomaly Guardrails */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ThermometerSnowflake size={16} className="text-cyan-700" />
              Cold-Chain &amp; Assay Thresholds
            </h2>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Global Spoilage Temp Alert (°C Max)</label>
                <input
                  type="number"
                  min="-30"
                  max="50"
                  step="0.5"
                  placeholder="e.g. 10"
                  value={config.spoilageTempThresholdC}
                  onChange={(e) => setConfig({ ...config, spoilageTempThresholdC: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold text-cyan-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Max Assay Moisture (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="95"
                    step="0.5"
                    placeholder="e.g. 14"
                    value={config.maxMoistureTolerancePercent}
                    onChange={(e) => setConfig({ ...config, maxMoistureTolerancePercent: e.target.value })}
                    className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Max Foreign Matter (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    placeholder="e.g. 2.5"
                    value={config.maxForeignMatterPercent}
                    onChange={(e) => setConfig({ ...config, maxForeignMatterPercent: e.target.value })}
                    className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!config.gradeDowngradeAnomalyAlert}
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

        {/* ─── Per-Crop Cold-Chain Temperature Matrix ──────────────────────── */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ThermometerSnowflake size={16} className="text-cyan-700" />
            Crop-Specific Cold-Chain IoT Spoilage Alert Thresholds
          </h2>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <input
              placeholder="Crop Name (e.g. Tomato)"
              value={newCropTemp.crop}
              onChange={(e) => setNewCropTemp({ ...newCropTemp, crop: e.target.value })}
              className="p-2 rounded-lg border border-slate-200 bg-white text-xs"
            />
            <input
              type="number"
              step="0.5"
              placeholder="Min °C"
              value={newCropTemp.minTempC}
              onChange={(e) => setNewCropTemp({ ...newCropTemp, minTempC: e.target.value })}
              className="p-2 rounded-lg border border-slate-200 bg-white text-xs"
            />
            <input
              type="number"
              step="0.5"
              placeholder="Max °C"
              value={newCropTemp.maxTempC}
              onChange={(e) => setNewCropTemp({ ...newCropTemp, maxTempC: e.target.value })}
              className="p-2 rounded-lg border border-slate-200 bg-white text-xs"
            />
            <input
              type="number"
              min="1"
              placeholder="Max Transit (hrs)"
              value={newCropTemp.maxTransitHours}
              onChange={(e) => setNewCropTemp({ ...newCropTemp, maxTransitHours: e.target.value })}
              className="p-2 rounded-lg border border-slate-200 bg-white text-xs"
            />
            <button
              type="button"
              onClick={handleAddCropTemp}
              className="px-3 py-2 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white font-bold text-xs flex items-center justify-center gap-1"
            >
              <Plus size={14} /> Add Crop Rule
            </button>
          </div>

          {(config.cropTempThresholds || []).length === 0 ? (
            <p className="text-xs text-slate-400 italic">No crop-specific temperature overrides configured yet.</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
              {(config.cropTempThresholds || []).map((item, idx) => (
                <div key={`${item.crop}-${idx}`} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{item.crop}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveCropTemp(idx)}
                      className="text-slate-400 hover:text-rose-700"
                      title="Remove rule"
                    >
                      <X size={13} />
                    </button>
                  </div>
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
          )}
        </div>

        {/* ─── Statutory MSP Hard-Floor Overrides ──────────────────────────── */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck size={16} className="text-emerald-700" />
              Statutory MSP Hard-Floor Overrides
            </h2>
            <p className="text-xs text-slate-500">
              AI price guidance and buyer matching floors enforce Admin-configured commodity price floors.
            </p>
          </div>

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

          {(config.mspOverrides || []).length === 0 ? (
            <p className="text-xs text-slate-400 italic">No MSP hard-floor overrides configured yet.</p>
          ) : (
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
                  {(config.mspOverrides || []).map((row) => (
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
          )}
        </div>

        {/* ─── Publish Note & Change History ───────────────────────────────── */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-end">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">Audit Log Change Summary Note (Optional)</label>
              <input
                type="text"
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                placeholder="e.g. Initialized fair freight rate card and 2% platform fee"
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
                {saving
                  ? 'Saving PlatformConfig...'
                  : isConfigured
                  ? `Publish PlatformConfig v${(config.version || 0) + 1} to PostgreSQL`
                  : 'Create & Save PlatformConfig in PostgreSQL'}
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
              <History size={14} /> Guardrail Revision History
            </div>
            {(config.history || []).length === 0 ? (
              <p className="text-xs text-slate-400 italic">No saved configuration revisions in PostgreSQL yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {(config.history || []).map((h) => (
                  <div key={`${h.version}-${h.changedAt}`} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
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
            )}
          </div>
        </div>
      </form>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* SECTION 2: VEHICLESPEC RATE CARDS CRUD (LIVE POSTGRESQL)             */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Truck size={16} className="text-sky-700" />
              Vehicle Class Rate Cards (`VehicleSpec` — PostgreSQL)
            </h2>
            <p className="text-xs text-slate-500">
              Define per-class `baseFare`, `perKmRate`, capacity, speed, and road clearance rules used by fair freight estimation.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateSpecModal}
            className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm whitespace-nowrap"
          >
            <Plus size={14} /> Add Vehicle Rate Card
          </button>
        </div>

        {vehicleSpecs.length === 0 ? (
          <div className="p-8 text-center text-slate-500 space-y-1">
            <Truck size={28} className="mx-auto text-slate-300 mb-1" />
            <p className="text-sm font-semibold">No VehicleSpec rate cards stored in PostgreSQL yet.</p>
            <p className="text-xs text-slate-400">
              Click &quot;Add Vehicle Rate Card&quot; to publish class-specific `baseFare` and `perKmRate` rows.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-2.5 px-4">Vehicle Class</th>
                  <th className="py-2.5 px-4">Capacity</th>
                  <th className="py-2.5 px-4">Min Road Class</th>
                  <th className="py-2.5 px-4">Base Fare (₹)</th>
                  <th className="py-2.5 px-4">Per-Km Rate (₹/km)</th>
                  <th className="py-2.5 px-4">Speed &amp; Radius</th>
                  <th className="py-2.5 px-4">Heavy Vehicle</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehicleSpecs.map((spec) => (
                  <tr key={spec.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-bold font-mono text-slate-900">{spec.vehicleClass}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-700">{spec.capacityKg} kg</td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
                        {spec.minRoadClass}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">₹{Number(spec.baseFare).toLocaleString('en-IN')}</td>
                    <td className="py-2.5 px-4 font-bold text-emerald-800">₹{spec.perKmRate}/km</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {spec.avgSpeedKmh} km/h • {spec.serviceRadiusKm} km
                    </td>
                    <td className="py-2.5 px-4">
                      {spec.heavyVehicle ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">Heavy</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">Light / Med</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditSpecModal(spec)}
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Edit3 size={12} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteSpecTarget(spec)}
                          className="p-1.5 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-700"
                          title="Delete rate card"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─── Create / Edit VehicleSpec Modal ───────────────────────────────── */}
      {specModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <form
            onSubmit={handleSaveVehicleSpec}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Truck size={18} className="text-sky-700" />
                {specModal.mode === 'create' ? 'Create VehicleSpec Rate Card' : `Edit VehicleSpec: ${specForm.vehicleClass}`}
              </h3>
              <button
                type="button"
                onClick={() => setSpecModal({ isOpen: false, mode: 'create', editId: null })}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X size={16} />
              </button>
            </div>

            {specFormError && <Alert variant="error">{specFormError}</Alert>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 block mb-1">Vehicle Class *</label>
                <input
                  list="vehicle-class-suggestions"
                  required
                  placeholder="e.g. TEMPO, MINI_TRUCK, MEDIUM_TRUCK, REFRIGERATED"
                  value={specForm.vehicleClass}
                  onChange={(e) => setSpecForm({ ...specForm, vehicleClass: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-mono uppercase"
                />
                <datalist id="vehicle-class-suggestions">
                  <option value="TEMPO" />
                  <option value="MINI_TRUCK" />
                  <option value="MEDIUM_TRUCK" />
                  <option value="REFRIGERATED" />
                  <option value="SCV" />
                  <option value="LCV" />
                  <option value="MCV" />
                  <option value="HCV" />
                </datalist>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Payload Capacity (kg) *</label>
                <input
                  type="number"
                  min="1"
                  max="100000"
                  step="50"
                  required
                  placeholder="e.g. 1500"
                  value={specForm.capacityKg}
                  onChange={(e) => setSpecForm({ ...specForm, capacityKg: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Min Road Class *</label>
                <select
                  value={specForm.minRoadClass}
                  onChange={(e) => setSpecForm({ ...specForm, minRoadClass: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs bg-white font-semibold"
                >
                  {ROAD_CLASSES.map((rc) => (
                    <option key={rc} value={rc}>
                      {rc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Base Fare (₹) *</label>
                <input
                  type="number"
                  min="0"
                  max="100000"
                  step="10"
                  required
                  placeholder="e.g. 500"
                  value={specForm.baseFare}
                  onChange={(e) => setSpecForm({ ...specForm, baseFare: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Per-Km Rate (₹/km) *</label>
                <input
                  type="number"
                  min="0.5"
                  max="1000"
                  step="0.5"
                  required
                  placeholder="e.g. 18"
                  value={specForm.perKmRate}
                  onChange={(e) => setSpecForm({ ...specForm, perKmRate: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Avg Speed (km/h) *</label>
                <input
                  type="number"
                  min="1"
                  max="150"
                  step="1"
                  required
                  value={specForm.avgSpeedKmh}
                  onChange={(e) => setSpecForm({ ...specForm, avgSpeedKmh: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Service Radius (km) *</label>
                <input
                  type="number"
                  min="1"
                  max="5000"
                  step="5"
                  required
                  value={specForm.serviceRadiusKm}
                  onChange={(e) => setSpecForm({ ...specForm, serviceRadiusKm: e.target.value })}
                  className="form-input w-full rounded-lg border border-slate-200 p-2 text-xs font-bold"
                />
              </div>

              <label className="sm:col-span-2 flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={specForm.heavyVehicle}
                  onChange={(e) => setSpecForm({ ...specForm, heavyVehicle: e.target.checked })}
                  className="rounded text-sky-700"
                />
                <span className="font-semibold text-slate-700">Heavy Commercial Vehicle (restricted on narrow rural lanes)</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setSpecModal({ isOpen: false, mode: 'create', editId: null })}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={specSaving}
                className="px-4 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Save size={13} /> {specSaving ? 'Saving...' : specModal.mode === 'create' ? 'Create Rate Card' : 'Update Rate Card'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ─── Delete VehicleSpec Confirmation Modal ─────────────────────────── */}
      {deleteSpecTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle size={18} className="text-rose-600" /> Delete VehicleSpec Rate Card?
            </h3>
            <p className="text-xs text-slate-600">
              Remove <strong>{deleteSpecTarget.vehicleClass}</strong> (₹{deleteSpecTarget.baseFare} base + ₹{deleteSpecTarget.perKmRate}/km) from PostgreSQL? This action will be recorded in AuditLog.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteSpecTarget(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={specSaving}
                onClick={handleDeleteVehicleSpec}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                {specSaving ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Delete PlatformConfig Confirmation Modal ──────────────────────── */}
      {confirmDeleteConfig && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle size={18} className="text-rose-600" /> Reset &amp; Delete PlatformConfig?
            </h3>
            <p className="text-xs text-slate-600">
              Delete the active PostgreSQL `PlatformConfig` record (`v{config.version}`)? Until recreated, quotes fall back cleanly or prompt configuration.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteConfig(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleDeleteConfig}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                {saving ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
