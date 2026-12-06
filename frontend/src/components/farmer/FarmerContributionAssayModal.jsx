import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import {
  X, Award, ShieldCheck, CheckCircle2, AlertCircle, Printer,
  Building, Package, DollarSign, Calendar, QrCode, FileText
} from 'lucide-react';

const FarmerContributionAssayModal = ({ isOpen, onClose, contributionId }) => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const fetchAssay = async () => {
    if (!contributionId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/farmers/contributions/${contributionId}/assay`);
      const payload = res.data?.data || res.data;
      setData(payload);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && contributionId) {
      fetchAssay();
    }
  }, [isOpen, contributionId]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const isAssayed = data?.status === 'ASSAYED';
  const grade = data?.assay?.assignedGrade || 'GRADE_A';

  const gradeColors = {
    GRADE_A: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    GRADE_B: 'bg-blue-100 text-blue-900 border-blue-300',
    GRADE_C: 'bg-amber-100 text-amber-900 border-amber-300'
  }[grade] || 'bg-slate-100 text-slate-900 border-slate-300';

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 my-6 space-y-6 animate-scale-up">
        {/* Header */}
        <div className="flex justify-between items-start border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 bg-emerald-50 text-emerald-700 rounded-xl">
              <Award className="w-6 h-6" />
            </span>
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">
                {t('farmer.assayCertificateTitle', 'Quality Assaying Certificate')}
              </h3>
              <p className="text-xs text-slate-500">
                {t('farmer.assayCertificateSubtitle', 'Official laboratory and visual inspection results for your produce contribution.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-xl hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center space-y-3">
            <div className="animate-spin rounded-full h-8 w-8 border-3 border-emerald-600 border-t-transparent mx-auto" />
            <p className="text-xs text-slate-500 font-bold">{t('common.loading', 'Loading certificate data...')}</p>
          </div>
        ) : error ? (
          <div className="py-12 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <p className="text-xs font-bold text-slate-800">{error}</p>
          </div>
        ) : !isAssayed ? (
          <div className="py-12 text-center space-y-3 bg-amber-50 rounded-2xl p-6 border border-amber-200">
            <ShieldCheck className="w-12 h-12 text-amber-500 mx-auto" />
            <h4 className="font-bold text-amber-900 text-sm">{t('farmer.assayPending', 'Quality Assay Pending')}</h4>
            <p className="text-xs text-amber-700 max-w-sm mx-auto">
              {data?.message || t('farmer.assayPendingDesc', 'This consolidated lot is currently in queue for central laboratory quality grading at the FPO collection center.')}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Certificate Badge Banner */}
            <div className={`p-4 rounded-2xl border ${gradeColors} flex justify-between items-center`}>
              <div className="space-y-0.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                  Assigned Quality Grade
                </span>
                <span className="font-extrabold text-base block">{grade}</span>
                <span className="text-xs text-slate-600 block">
                  Certificate Code: <span className="font-mono font-bold text-slate-900">{data.certificateCode}</span>
                </span>
              </div>
              <div className="text-right text-xs">
                <span className="text-slate-500 font-bold block">Assayed Date</span>
                <span className="font-bold text-slate-800">
                  {new Date(data.issuedAt).toLocaleDateString()}
                </span>
              </div>
            </div>

            {/* Contribution & FPO Meta */}
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <div>
                <span className="text-slate-400 font-bold block">FPO Partner</span>
                <span className="font-bold text-slate-900">{data.fpo?.name}</span>
                <span className="text-[10px] text-slate-500 block font-mono">{data.fpo?.registrationNo}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block">Consolidated Lot</span>
                <span className="font-bold text-slate-900">{data.lot?.cropName} {data.lot?.variety ? `(${data.lot?.variety})` : ''}</span>
                <span className="text-[10px] text-slate-500 block font-mono">{data.lot?.lotNumber}</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block">Your Contributed Volume</span>
                <span className="font-bold text-slate-900">{data.contribution?.allocatedQtyKg} kg</span>
              </div>
              <div>
                <span className="text-slate-400 font-bold block">Agreed Base Rate</span>
                <span className="font-bold text-emerald-700">₹{data.contribution?.agreedPricePerKg}/kg</span>
              </div>
            </div>

            {/* Measured Lab Parameters */}
            <div className="space-y-2">
              <span className="font-bold text-xs text-slate-800 uppercase tracking-wider block">
                Lab Physical Readings
              </span>
              <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] block">Moisture</span>
                  <span className="font-bold text-slate-900">{data.assay?.moisturePercent}%</span>
                </div>
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] block">Foreign Matter</span>
                  <span className="font-bold text-slate-900">{data.assay?.foreignMatterPercent}%</span>
                </div>
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] block">Defect Rate</span>
                  <span className="font-bold text-slate-900">{data.assay?.defectRatePercent}%</span>
                </div>
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <span className="text-slate-400 text-[10px] block">Size Uniformity</span>
                  <span className="font-bold text-slate-900">{data.assay?.sizeUniformityScore}/100</span>
                </div>
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 col-span-2">
                  <span className="text-slate-400 text-[10px] block">Color & Maturity</span>
                  <span className="font-bold text-slate-900">{data.assay?.colorMaturityScore}/100</span>
                </div>
              </div>
            </div>

            {/* Inspector Notes */}
            {data.assay?.inspectorNotes && (
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                <span className="font-bold text-slate-600 block">Inspector Observations:</span>
                <p className="text-slate-600 italic">"{data.assay.inspectorNotes}"</p>
              </div>
            )}

            {/* Footer Actions */}
            <div className="flex justify-between items-center pt-4 border-t border-slate-100">
              <span className="text-[11px] text-slate-400">
                Verified by {data.inspector?.name || 'FPO Quality Inspector'}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('common.print', 'Print')}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {t('common.close', 'Close')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default FarmerContributionAssayModal;
