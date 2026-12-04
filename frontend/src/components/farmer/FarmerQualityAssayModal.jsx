import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import {
  X, Award, ShieldCheck, CheckCircle2, AlertCircle, DollarSign,
  Camera, Sliders, Info, AlertTriangle, Sparkles
} from 'lucide-react';

const FarmerQualityAssayModal = ({ isOpen, onClose, order, onAssayRecorded }) => {
  const { t } = useTranslation();

  const [moisturePercent, setMoisturePercent] = useState('11.5');
  const [foreignMatterPercent, setForeignMatterPercent] = useState('0.8');
  const [defectRatePercent, setDefectRatePercent] = useState('1.5');
  const [sizeUniformityScore, setSizeUniformityScore] = useState('85');
  const [colorMaturityScore, setColorMaturityScore] = useState('88');
  const [assayerRole, setAssayerRole] = useState('SELF_FPO');
  const [photoUrls, setPhotoUrls] = useState([]);
  const [photoInput, setPhotoInput] = useState('');
  const [inspectorNotes, setInspectorNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  if (!isOpen || !order) return null;

  // Real-time scientific calculation
  const m = parseFloat(moisturePercent) || 0;
  const fm = parseFloat(foreignMatterPercent) || 0;
  const dr = parseFloat(defectRatePercent) || 0;
  const su = parseInt(sizeUniformityScore, 10) || 0;
  const cm = parseInt(colorMaturityScore, 10) || 0;

  const isGradeA = m <= 12.0 && fm <= 1.0 && dr <= 2.0 && su >= 80 && cm >= 80;
  const isGradeB = m <= 15.0 && fm <= 3.0 && dr <= 5.0 && su >= 65 && cm >= 65;

  let assignedGrade = 'GRADE_C';
  let gradeBadgeColor = 'bg-amber-100 text-amber-900 border-amber-300';
  let gradeTitle = 'Grade C (Standard / Processing)';

  if (isGradeA) {
    assignedGrade = 'GRADE_A';
    gradeBadgeColor = 'bg-emerald-100 text-emerald-900 border-emerald-300';
    gradeTitle = 'Grade A (Premium Export / Retail Quality)';
  } else if (isGradeB) {
    assignedGrade = 'GRADE_B';
    gradeBadgeColor = 'bg-blue-100 text-blue-900 border-blue-300';
    gradeTitle = 'Grade B (Fair Commercial Quality)';
  }

  // Calculate matching locked price from listing
  const listing = order.listing || {};
  const basePrice = Number(listing.askingPricePerKg) || 25;
  let lockedPrice = basePrice;
  if (assignedGrade === 'GRADE_A') {
    lockedPrice = listing.gradeAPrice ? Number(listing.gradeAPrice) : basePrice;
  } else if (assignedGrade === 'GRADE_B') {
    lockedPrice = listing.gradeBPrice ? Number(listing.gradeBPrice) : Math.round(basePrice * 0.9 * 100) / 100;
  } else {
    lockedPrice = listing.gradeCPrice ? Number(listing.gradeCPrice) : Math.round(basePrice * 0.78 * 100) / 100;
  }

  const isEscrowLocked = ['ESCROW_HELD', 'PICKUP_RELEASED', 'COMPLETED'].includes(order.escrowStatus)
    || ['ESCROW_FUNDED', 'DELIVERY_PARTNER_REQUESTED', 'DRIVER_ASSIGNED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'REACHED_DELIVERY_LOCATION', 'DELIVERED', 'COMPLETED'].includes(order.status);
  const orderQtyKg = Number(order.quantityKg ?? order.requestedQtyKg ?? order.agreedQuantityKg ?? 0);
  const displayOrderRef = order.directOrderNumber || order.requestNumber || `#${(order.id || '').slice(0, 8)}`;

  const handleAddPhoto = () => {
    if (photoInput.trim() && photoUrls.length < 4) {
      setPhotoUrls([...photoUrls, photoInput.trim()]);
      setPhotoInput('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isEscrowLocked) {
      setError(t('assay.escrowLockedMsg', 'Quality assay cannot be changed once buyer escrow is funded or produce is released.'));
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const res = await api.post(`/farmer/direct-orders/${order.id}/assay`, {
        moisturePercent: parseFloat(moisturePercent),
        foreignMatterPercent: parseFloat(foreignMatterPercent),
        defectRatePercent: parseFloat(defectRatePercent),
        sizeUniformityScore: parseInt(sizeUniformityScore, 10),
        colorMaturityScore: parseInt(colorMaturityScore, 10),
        assayerRole,
        photoUrls,
        inspectorNotes: inspectorNotes.trim() || undefined
      });

      const data = res.data?.data || res.data;
      setSuccess(t('assay.recordedSuccess', 'Farm-gate quality assay certificate generated and unit price locked!'));
      if (onAssayRecorded) onAssayRecorded(data);
      setTimeout(() => {
        onClose();
        setSuccess('');
      }, 1600);
    } catch (err) {
      const rawMsg = err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to record quality assay';
      if (err.status === 403 || /requires role:\s*FARMER/i.test(rawMsg)) {
        setError('Session role changed to another portal (Buyer/Logistics/FPO) from another tab in this browser. Open Buyer/Logistics in an Incognito window or separate Chrome profile, and log back in as Farmer.');
      } else {
        setError(rawMsg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-700 to-teal-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <Award className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">
                {t('assay.farmGateTitle', 'Farm-Gate Quality Check & Certification')}
              </h3>
              <p className="text-white/80 text-xs">
                {displayOrderRef} • {order.cropName || listing.cropName || 'Produce'} ({orderQtyKg} {order.unit || 'kg'})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {isEscrowLocked && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-amber-900 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
              <span>
                {t(
                  'assay.lockedNotice',
                  'Escrow for this order is held. Quality assay is locked and cannot be re-evaluated (HTTP 409 Invariant Guard).'
                )}
              </span>
            </div>
          )}

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start justify-between gap-2 text-rose-800 text-xs">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {error.includes('Session role changed') && (
                <a
                  href="/login"
                  className="px-2.5 py-1 bg-rose-700 text-white rounded-lg font-bold whitespace-nowrap hover:bg-rose-800"
                >
                  Login as Farmer
                </a>
              )}
            </div>
          )}

          {success && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2 text-emerald-800 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          {/* Assayer Role Badge Toggle */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              {t('assay.assayerRole', 'Inspector Role')}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAssayerRole('SELF_FPO')}
                className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all ${
                  assayerRole === 'SELF_FPO'
                    ? 'border-[#07875B] bg-emerald-50/60 ring-2 ring-[#07875B]/20'
                    : 'border-slate-200 bg-slate-50 hover:bg-white'
                }`}
              >
                <ShieldCheck className={`w-4 h-4 mt-0.5 ${assayerRole === 'SELF_FPO' ? 'text-[#07875B]' : 'text-slate-400'}`} />
                <div>
                  <p className="text-xs font-bold text-slate-800">Farm / FPO Center</p>
                  <p className="text-[11px] text-slate-500">Standard self-assay at farm gate</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAssayerRole('CERTIFIED_INSPECTOR')}
                className={`p-3 rounded-xl border text-left flex items-start gap-2.5 transition-all ${
                  assayerRole === 'CERTIFIED_INSPECTOR'
                    ? 'border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-600/20'
                    : 'border-slate-200 bg-slate-50 hover:bg-white'
                }`}
              >
                <Award className={`w-4 h-4 mt-0.5 ${assayerRole === 'CERTIFIED_INSPECTOR' ? 'text-indigo-600' : 'text-slate-400'}`} />
                <div>
                  <p className="text-xs font-bold text-slate-800">Certified Field Inspector</p>
                  <p className="text-[11px] text-slate-500">Accredited third-party certificate</p>
                </div>
              </button>
            </div>
          </div>

          {/* Physical Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Moisture Meter (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={moisturePercent}
                onChange={(e) => setMoisturePercent(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:border-[#07875B] outline-none"
              />
              <span className="text-[10px] text-slate-400">Target: ≤ 12.0%</span>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Foreign Matter (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={foreignMatterPercent}
                onChange={(e) => setForeignMatterPercent(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:border-[#07875B] outline-none"
              />
              <span className="text-[10px] text-slate-400">Target: ≤ 1.0%</span>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Defect Rate (%)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={defectRatePercent}
                onChange={(e) => setDefectRatePercent(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:border-[#07875B] outline-none"
              />
              <span className="text-[10px] text-slate-400">Target: ≤ 2.0%</span>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Size Uniformity (1-100)
              </label>
              <input
                type="number"
                min="1"
                max="100"
                value={sizeUniformityScore}
                onChange={(e) => setSizeUniformityScore(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:border-[#07875B] outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Color & Maturity Score (1-100)
              </label>
              <input
                type="number"
                min="1"
                max="100"
                value={colorMaturityScore}
                onChange={(e) => setColorMaturityScore(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:border-[#07875B] outline-none"
              />
            </div>
          </div>

          {/* Real-Time Grade & Price Lock Preview Card */}
          <div className="p-4 bg-gradient-to-r from-slate-50 to-emerald-50/40 rounded-xl border border-emerald-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                Scientific Grade Determined:
              </span>
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${gradeBadgeColor}`}>
                {assignedGrade.replace('_', ' ')}
              </span>
            </div>

            <p className="text-xs text-slate-600">{gradeTitle}</p>

            <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-500 font-semibold">Locked Unit Price for Order</p>
                <p className="text-lg font-black text-emerald-700">₹{lockedPrice} / kg</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-500 font-semibold">Updated Total Value</p>
                <p className="text-base font-black text-slate-800">
                  ₹{Math.round(lockedPrice * orderQtyKg).toLocaleString('en-IN')}
                </p>
              </div>
            </div>
          </div>

          {/* Photo URL Input */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Produce Inspection Photos
            </label>
            <div className="flex items-center gap-2 mb-2">
              <input
                type="text"
                value={photoInput}
                onChange={(e) => setPhotoInput(e.target.value)}
                placeholder="https://... photo URL of produce batch"
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white outline-none"
              />
              <button
                type="button"
                onClick={handleAddPhoto}
                className="px-3 py-2 bg-slate-800 text-white rounded-xl text-xs font-bold hover:bg-slate-700"
              >
                + Add
              </button>
            </div>
            {photoUrls.length > 0 && (
              <div className="flex gap-2 flex-wrap">
                {photoUrls.map((url, i) => (
                  <span key={i} className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border flex items-center gap-1">
                    Photo {i + 1}
                    <button type="button" onClick={() => setPhotoUrls(photoUrls.filter((_, idx) => idx !== i))} className="text-rose-500 font-bold ml-1">×</button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Inspector Notes */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Field Inspector Observations
            </label>
            <textarea
              rows={2}
              value={inspectorNotes}
              onChange={(e) => setInspectorNotes(e.target.value)}
              placeholder="Visual inspection remarks (e.g. good firmness, clean crates, calibrated moisture meter test)..."
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs resize-none outline-none focus:bg-white"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || isEscrowLocked}
              className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-xl text-sm font-bold shadow-md hover:brightness-105 disabled:opacity-50"
            >
              {submitting ? 'Generating Certificate...' : 'Lock Grade & Price'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default FarmerQualityAssayModal;
