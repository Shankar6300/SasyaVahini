import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import {
  X, AlertCircle, CheckCircle2, ShieldCheck, DollarSign,
  Sliders, Award, FileText, Camera, Info, TrendingDown,
  TrendingUp, Check, AlertTriangle, Sparkles
} from 'lucide-react';

const FpoQualityAssayModal = ({ isOpen, onClose, lot, onAssayRecorded }) => {
  const { t } = useTranslation();

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Physical parameter metrics
  const [assayerRole, setAssayerRole] = useState('SELF_FPO');
  const [moisturePercent, setMoisturePercent] = useState('11.5');
  const [foreignMatterPercent, setForeignMatterPercent] = useState('0.8');
  const [defectRatePercent, setDefectRatePercent] = useState('1.5');
  const [sizeUniformityScore, setSizeUniformityScore] = useState(85);
  const [colorMaturityScore, setColorMaturityScore] = useState(88);
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [photoUrls, setPhotoUrls] = useState([]);
  const [inspectorNotes, setInspectorNotes] = useState('');

  // Reset state on open
  useEffect(() => {
    if (isOpen) {
      setError('');
      setSuccessMsg('');
      setAssayerRole('SELF_FPO');
      setMoisturePercent('11.5');
      setForeignMatterPercent('0.8');
      setDefectRatePercent('1.5');
      setSizeUniformityScore(85);
      setColorMaturityScore(88);
      setPhotoUrls([]);
      setPhotoUrlInput('');
      setInspectorNotes('');
    }
  }, [isOpen, lot]);

  if (!isOpen || !lot) return null;

  // Real-time preview calculation
  const m = parseFloat(moisturePercent) || 0;
  const fm = parseFloat(foreignMatterPercent) || 0;
  const dr = parseFloat(defectRatePercent) || 0;
  const su = parseInt(sizeUniformityScore, 10) || 0;
  const cm = parseInt(colorMaturityScore, 10) || 0;

  const isGradeA = m <= 12.0 && fm <= 1.0 && dr <= 2.0 && su >= 80 && cm >= 80;
  const isGradeB = m <= 15.0 && fm <= 3.0 && dr <= 5.0 && su >= 65 && cm >= 65;

  let previewGrade = 'GRADE_C';
  let previewFactor = 0.78;
  let gradeBadgeColor = 'bg-amber-100 text-amber-900 border-amber-300';
  let gradeLabel = 'Grade C (Standard/Processing)';

  if (isGradeA) {
    previewGrade = 'GRADE_A';
    previewFactor = 1.00;
    gradeBadgeColor = 'bg-emerald-100 text-emerald-900 border-emerald-300';
    gradeLabel = 'Grade A (Premium Export Quality)';
  } else if (isGradeB) {
    previewGrade = 'GRADE_B';
    previewFactor = 0.90;
    gradeBadgeColor = 'bg-blue-100 text-blue-900 border-blue-300';
    gradeLabel = 'Grade B (Fair Commercial Quality)';
  }

  const basePrice = lot.weightedAvgPricePerKg || 0;
  const projectedPrice = Math.round(basePrice * previewFactor * 100) / 100;
  const priceDiff = Math.round((projectedPrice - basePrice) * 100) / 100;

  const isAllocatedOrFulfilled = ['ALLOCATED', 'FULFILLED', 'SHIPPED'].includes(lot.status);

  const handleAddPhoto = () => {
    if (photoUrlInput.trim() && photoUrls.length < 5) {
      setPhotoUrls([...photoUrls, photoUrlInput.trim()]);
      setPhotoUrlInput('');
    }
  };

  const handleRemovePhoto = (idx) => {
    setPhotoUrls(photoUrls.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isAllocatedOrFulfilled) {
      setError(t('fpo.cannotAssayAllocated', 'Cannot record assay on an already allocated or fulfilled lot.'));
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccessMsg('');

    try {
      const payload = {
        moisturePercent: parseFloat(moisturePercent),
        foreignMatterPercent: parseFloat(foreignMatterPercent),
        defectRatePercent: parseFloat(defectRatePercent),
        assayerRole,
        sizeUniformityScore: parseInt(sizeUniformityScore, 10),
        colorMaturityScore: parseInt(colorMaturityScore, 10),
        photoUrls,
        inspectorNotes: inspectorNotes.trim() || null
      };

      const res = await api.post(`/fpo/lots/${lot.id}/assay`, payload);
      const data = res.data?.data || res.data;
      setSuccessMsg(res.data?.message || t('fpo.assaySuccess', 'Quality assay recorded successfully!'));

      setTimeout(() => {
        if (onAssayRecorded) onAssayRecorded(data);
        onClose();
      }, 1200);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-2xl w-full p-6 md:p-8 shadow-2xl border border-slate-200 my-8 space-y-6 animate-scale-up">
        {/* Header */}
        <div className="flex justify-between items-start border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-2 bg-emerald-50 text-emerald-700 rounded-xl">
                <ShieldCheck className="w-6 h-6" />
              </span>
              <h2 className="text-xl font-extrabold text-slate-900">
                {t('fpo.qualityAssayTitle', 'Scientific Quality Assaying & Inspection')}
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              {t('fpo.assaySubtitle', 'Enter lab and visual physical measurements to generate verifiable quality grade and adjust lot pricing.')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Lot Reference Banner */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-wrap justify-between items-center gap-4 text-xs">
          <div>
            <span className="text-slate-400 font-bold block">{t('fpo.lotNumber', 'Lot Number')}</span>
            <span className="font-extrabold text-slate-900 text-sm">{lot.lotNumber}</span>
          </div>
          <div>
            <span className="text-slate-400 font-bold block">{t('fpo.cropDetails', 'Crop & Variety')}</span>
            <span className="font-bold text-slate-800">{lot.cropName} {lot.variety ? `(${lot.variety})` : ''}</span>
          </div>
          <div>
            <span className="text-slate-400 font-bold block">{t('fpo.totalQuantity', 'Total Quantity')}</span>
            <span className="font-bold text-slate-800">{lot.totalQuantityKg?.toLocaleString()} kg</span>
          </div>
          <div>
            <span className="text-slate-400 font-bold block">{t('fpo.currentPrice', 'Current Price')}</span>
            <span className="font-bold text-emerald-700 text-sm">₹{basePrice}/kg</span>
          </div>
        </div>

        {/* Error / Warning Alert */}
        {isAllocatedOrFulfilled && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-3 text-xs text-rose-800">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
            <span>
              {t('fpo.allocatedWarning', `This lot is currently ${lot.status}. Re-assaying is locked to protect committed buyer contracts.`)}
            </span>
          </div>
        )}

        {error && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-3 text-xs text-rose-800">
            <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-center gap-3 text-xs text-emerald-800">
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Live Calculation Preview Banner */}
        <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white rounded-2xl p-5 space-y-4 shadow-md">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" />
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {t('fpo.liveGradePreview', 'Live Grade & Price Preview')}
              </span>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-extrabold border ${gradeBadgeColor}`}>
              {gradeLabel}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-700/60 text-xs">
            <div>
              <span className="text-slate-400 block">{t('fpo.priceFactor', 'Price Adjustment Factor')}</span>
              <span className="text-lg font-bold text-white">
                {(previewFactor * 100).toFixed(0)}% <span className="text-xs text-slate-400">({previewFactor}x)</span>
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">{t('fpo.projectedPrice', 'Projected Lot Price')}</span>
              <span className="text-lg font-bold text-emerald-400">
                ₹{projectedPrice}/kg
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">{t('fpo.variance', 'Price Impact')}</span>
              <span className={`text-sm font-bold flex items-center gap-1 ${priceDiff < 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                {priceDiff < 0 ? <TrendingDown className="w-4 h-4" /> : <TrendingUp className="w-4 h-4" />}
                {priceDiff === 0 ? '₹0.00 (No change)' : `${priceDiff > 0 ? '+' : ''}₹${priceDiff}/kg`}
              </span>
            </div>
          </div>

          {priceDiff < 0 && (
            <div className="bg-amber-950/40 border border-amber-600/30 rounded-xl p-3 flex items-start gap-2 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                {t('fpo.downgradeWarning', `Assigning ${previewGrade} applies a standard ${(100 - previewFactor * 100).toFixed(0)}% price adjustment, updating lot base price to ₹${projectedPrice}/kg.`)}
              </span>
            </div>
          )}
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Moisture % */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {t('fpo.moisturePercent', 'Moisture Content (%)')} *
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                required
                disabled={isAllocatedOrFulfilled || submitting}
                value={moisturePercent}
                onChange={(e) => setMoisturePercent(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
              <span className="text-[10px] text-slate-400 block mt-1">Grade A &le; 12.0%, Grade B &le; 15.0%</span>
            </div>

            {/* Foreign Matter % */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {t('fpo.foreignMatter', 'Foreign Matter (%)')} *
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                required
                disabled={isAllocatedOrFulfilled || submitting}
                value={foreignMatterPercent}
                onChange={(e) => setForeignMatterPercent(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
              <span className="text-[10px] text-slate-400 block mt-1">Grade A &le; 1.0%, Grade B &le; 3.0%</span>
            </div>

            {/* Defect Rate % */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {t('fpo.defectRate', 'Defect Rate (%)')} *
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                required
                disabled={isAllocatedOrFulfilled || submitting}
                value={defectRatePercent}
                onChange={(e) => setDefectRatePercent(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
              <span className="text-[10px] text-slate-400 block mt-1">Grade A &le; 2.0%, Grade B &le; 5.0%</span>
            </div>
          </div>

          {/* Scores (Sliders) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            {/* Size Uniformity */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-slate-700">{t('fpo.sizeUniformity', 'Size Uniformity Score (1-100)')}</span>
                <span className="font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  {sizeUniformityScore} / 100
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="100"
                disabled={isAllocatedOrFulfilled || submitting}
                value={sizeUniformityScore}
                onChange={(e) => setSizeUniformityScore(parseInt(e.target.value, 10))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Poor (1)</span>
                <span>Fair (65)</span>
                <span>Excellent (80+)</span>
              </div>
            </div>

            {/* Color Maturity */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-slate-700">{t('fpo.colorMaturity', 'Color & Maturity Score (1-100)')}</span>
                <span className="font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                  {colorMaturityScore} / 100
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="100"
                disabled={isAllocatedOrFulfilled || submitting}
                value={colorMaturityScore}
                onChange={(e) => setColorMaturityScore(parseInt(e.target.value, 10))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Immature/Uneven</span>
                <span>Commercial (65)</span>
                <span>Optimal (80+)</span>
              </div>
            </div>
          </div>

          {/* Photo URLs */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              {t('fpo.visualInspectionPhotos', 'Inspection Photos / Evidence (Optional)')}
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                placeholder="https://example.com/photos/inspection-1.jpg"
                disabled={isAllocatedOrFulfilled || submitting}
                value={photoUrlInput}
                onChange={(e) => setPhotoUrlInput(e.target.value)}
                className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
              <button
                type="button"
                onClick={handleAddPhoto}
                disabled={!photoUrlInput.trim() || isAllocatedOrFulfilled}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold disabled:opacity-50"
              >
                {t('common.add', 'Add')}
              </button>
            </div>
            {photoUrls.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {photoUrls.map((url, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-xs border border-slate-200">
                    <Camera className="w-3.5 h-3.5 text-slate-400" />
                    <span className="truncate max-w-[180px]">{url}</span>
                    <button type="button" onClick={() => handleRemovePhoto(i)} className="text-slate-400 hover:text-rose-600">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Inspector Notes */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {t('fpo.inspectorNotes', 'Inspector Notes & Observations')}
            </label>
            <textarea
              rows="3"
              maxLength="1000"
              placeholder={t('fpo.notesPlaceholder', 'E.g., Visual inspection conducted at central collection yard. Moisture verified with calibrated hygrometer.')}
              disabled={isAllocatedOrFulfilled || submitting}
              value={inspectorNotes}
              onChange={(e) => setInspectorNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>

          {/* Modal Actions */}
          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting || isAllocatedOrFulfilled}
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md hover:shadow-lg disabled:opacity-50 transition-all flex items-center gap-2"
            >
              {submitting ? (
                <>
                  <span className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent" />
                  <span>{t('fpo.savingAssay', 'Recording Assay & Certificate...')}</span>
                </>
              ) : (
                <>
                  <Award className="w-4 h-4" />
                  <span>{t('fpo.finalizeAssay', 'Finalize & Issue Certificate')}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default FpoQualityAssayModal;
