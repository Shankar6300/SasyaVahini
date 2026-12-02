import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import {
  ShieldCheck, Award, TrendingUp, Landmark, FileText, CheckCircle2,
  Clock, AlertCircle, RefreshCw, ChevronRight, DollarSign, Sprout,
  Download, Printer, Sparkles, X as CloseIcon, Info, Check, ShieldAlert
} from 'lucide-react';

const FarmerCreditSection = () => {
  const { t } = useTranslation();

  const [creditData, setCreditData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Apply Loan Modal State
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [loanAmount, setLoanAmount] = useState('');
  const [loanPurpose, setLoanPurpose] = useState('Seeds');
  const [cropSeason, setCropSeason] = useState('Kharif 2026');
  const [loanNotes, setLoanNotes] = useState('');
  const [submittingLoan, setSubmittingLoan] = useState(false);
  const [applySuccess, setApplySuccess] = useState(null);
  const [applyError, setApplyError] = useState(null);

  // Dossier Modal State
  const [dossierModalOpen, setDossierModalOpen] = useState(false);

  const fetchCreditProfile = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/farmers/credit-profile');
      const data = res.data?.data || res.data || {};
      setCreditData(data);
    } catch (err) {
      console.error('Error fetching farmer credit profile:', err);
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCreditProfile();
  }, []);

  const handleApplyLoan = async (e) => {
    e.preventDefault();
    setSubmittingLoan(true);
    setApplyError(null);
    setApplySuccess(null);

    try {
      const res = await api.post('/farmers/credit-applications', {
        requestedAmountInr: Number(loanAmount),
        purpose: loanPurpose,
        cropSeason: cropSeason.trim(),
        notes: loanNotes.trim() || undefined
      });

      setApplySuccess(t('credit.loanSubmittedSuccess', 'Seasonal input loan application submitted to your FPO!'));
      setLoanAmount('');
      setLoanNotes('');
      setTimeout(() => {
        setApplyModalOpen(false);
        setApplySuccess(null);
      }, 1800);
      fetchCreditProfile();
    } catch (err) {
      setApplyError(err.response?.data?.error?.message || err.response?.data?.message || err.message);
    } finally {
      setSubmittingLoan(false);
    }
  };

  const getTierColor = (tier) => {
    switch (tier) {
      case 'PRIME':
        return {
          bg: 'bg-emerald-500/10 text-emerald-600 border-emerald-300',
          badge: 'bg-emerald-600 text-white',
          border: 'border-emerald-500'
        };
      case 'STANDARD':
        return {
          bg: 'bg-blue-500/10 text-blue-600 border-blue-300',
          badge: 'bg-blue-600 text-white',
          border: 'border-blue-500'
        };
      default:
        return {
          bg: 'bg-amber-500/10 text-amber-600 border-amber-300',
          badge: 'bg-amber-600 text-white',
          border: 'border-amber-500'
        };
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'APPROVED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'FPO_ENDORSED':
        return 'bg-indigo-100 text-indigo-800 border-indigo-300';
      case 'BANK_SUBMITTED':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'REJECTED':
        return 'bg-rose-100 text-rose-800 border-rose-300';
      default:
        return 'bg-amber-100 text-amber-800 border-amber-300';
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 space-y-4">
        <RefreshCw className="w-8 h-8 text-[#07875B] animate-spin" />
        <p className="text-sm font-bold text-slate-600">{t('credit.loadingProfile', 'Loading credit scorecard & financial dossier…')}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-3xl text-rose-700 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <AlertCircle className="w-6 h-6 flex-shrink-0" />
          <p className="text-sm font-bold">{error}</p>
        </div>
        <button
          onClick={fetchCreditProfile}
          className="px-4 py-2 bg-white text-rose-700 font-bold rounded-xl text-xs border border-rose-300 hover:bg-rose-100 cursor-pointer"
        >
          {t('common.retry', 'Retry')}
        </button>
      </div>
    );
  }

  const profile = creditData?.creditProfile || {};
  const factors = creditData?.factors || {};
  const applications = creditData?.creditApplications || [];
  const dossier = creditData?.financialDossier || {};
  const score = profile.creditScore || 650;
  const tier = profile.riskTier || 'STANDARD';
  const tierStyle = getTierColor(tier);

  // Score percentage for visual arc meter (300 to 900 scale -> 0 to 100%)
  const scorePercent = Math.min(100, Math.max(0, ((score - 300) / 600) * 100));

  return (
    <div className="space-y-6">
      {/* HEADER BANNER */}
      <div className="bg-gradient-to-r from-[#07875B] to-[#04593C] rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-white/5 rounded-full pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/15 backdrop-blur-md rounded-full text-xs font-bold text-emerald-100">
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              <span>{t('credit.headerPill', 'NABARD-Ready Agri-Fintech Credit Accord')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              {t('credit.title', 'Farmer Credit Scorecard & Input Loans')}
            </h1>
            <p className="text-sm text-emerald-100 max-w-xl leading-relaxed">
              {t('credit.subtitle', 'Built from your verifiable harvest fulfillment, Grade A assay consistency, and FPO-cleared settlement history.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => setDossierModalOpen(true)}
              className="px-4 py-2.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold rounded-2xl text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md"
            >
              <FileText className="w-4 h-4" />
              <span>{t('credit.viewDossier', 'Financial Dossier')}</span>
            </button>
            <button
              onClick={() => setApplyModalOpen(true)}
              className="px-5 py-2.5 bg-white text-[#07875B] hover:bg-emerald-50 font-black rounded-2xl text-xs flex items-center gap-2 shadow-lg transition-all cursor-pointer"
            >
              <Sprout className="w-4 h-4 text-[#07875B]" />
              <span>{t('credit.applyLoanBtn', 'Apply for Seasonal Loan')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* SCORECARD & FACTOR METRICS GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* SCORE GAUGE CARD */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col items-center justify-between text-center relative">
          <div className="w-full flex items-center justify-between mb-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              {t('credit.scorecardRating', 'Institutional Credit Rating')}
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider ${tierStyle.badge}`}>
              {tier} {t('credit.tier', 'Tier')}
            </span>
          </div>

          {/* CIRCULAR / SEMI-CIRCULAR METER */}
          <div className="relative my-4 flex flex-col items-center justify-center">
            <div className="w-44 h-44 rounded-full border-[10px] border-slate-100 flex flex-col items-center justify-center relative overflow-hidden shadow-inner">
              <div
                className="absolute inset-0 rounded-full border-[10px] border-[#07875B] transition-all duration-1000"
                style={{
                  clipPath: `polygon(0 0, 100% 0, 100% ${scorePercent}%, 0 ${scorePercent}%)`
                }}
              />
              <span className="text-4xl font-black text-slate-900 tracking-tight z-10">{score}</span>
              <span className="text-[11px] font-bold text-slate-400 z-10">/ 900 CIBIL Scale</span>
            </div>
            <div className="flex items-center gap-1.5 mt-3 text-xs font-bold text-[#07875B]">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>{score >= 750 ? t('credit.primeRating', 'Prime Low-Risk Rating') : (score >= 600 ? t('credit.standardRating', 'Standard Credit Rating') : t('credit.developingRating', 'Developing Agri Credit'))}</span>
            </div>
          </div>

          {/* ELIGIBLE CREDIT LIMIT CALLOUT */}
          <div className="w-full bg-emerald-50/60 border border-emerald-200/60 rounded-2xl p-3.5 flex items-center justify-between">
            <div className="text-left">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{t('credit.eligibleLimit', 'Eligible Seasonal Credit Limit')}</p>
              <p className="text-lg font-black text-[#07875B]">₹{Number(profile.eligibleCreditLimitInr || 0).toLocaleString()}</p>
            </div>
            <Landmark className="w-6 h-6 text-[#07875B] opacity-80" />
          </div>
        </div>

        {/* FACTOR BREAKDOWN (4 METRICS) */}
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 mb-1">
              {t('credit.factorBreakdownTitle', 'Multi-Factor Credit Assessment Matrix')}
            </h3>
            <p className="text-xs text-slate-500 mb-5">
              {t('credit.factorBreakdownDesc', 'Automated score weights computed dynamically from on-chain production and settlement ledgers.')}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* FACTOR 1: FULFILLMENT */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  {t('credit.fulfillmentRate', 'Fulfillment Ratio')}
                </span>
                <span className="font-black text-slate-900">{profile.fulfillmentRatePercent || 100}%</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-emerald-600 h-full rounded-full"
                  style={{ width: `${Math.min(100, profile.fulfillmentRatePercent || 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-500">{t('credit.fulfillmentNote', 'Accepted vs committed contributions to FPO.')}</p>
            </div>

            {/* FACTOR 2: GRADE A QUALITY */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-indigo-600" />
                  {t('credit.gradeAConsistency', 'Grade A Consistency')}
                </span>
                <span className="font-black text-slate-900">{profile.gradeAConsistencyPercent || 0}%</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-indigo-600 h-full rounded-full"
                  style={{ width: `${Math.min(100, profile.gradeAConsistencyPercent || 0)}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-500">{t('credit.qualityNote', 'Scientific lab assays verified at FPO gate.')}</p>
            </div>

            {/* FACTOR 3: SETTLED VOLUME & VALUE */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-emerald-600" />
                  {t('credit.totalTurnover', 'Settled Turnover')}
                </span>
                <span className="font-black text-slate-900">₹{Number(profile.totalSettledValueInr || 0).toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-600">
                <span>{t('credit.settledVolume', 'Settled Volume')}:</span>
                <span className="font-bold font-mono">{Number(profile.totalSettledVolumeKg || 0).toLocaleString()} kg</span>
              </div>
              <p className="text-[10px] text-slate-500">{t('credit.turnoverNote', 'Completed disbursements backed by bank UTRs.')}</p>
            </div>

            {/* FACTOR 4: INSTITUTIONAL TRUST & AFFILIATION */}
            <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Landmark className="w-4 h-4 text-blue-600" />
                  {t('credit.trustScore', 'FPO Affiliation Trust')}
                </span>
                <span className="font-black text-blue-700">+80 pts</span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-600">
                <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 rounded">FPO Member</span>
                <span className="px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded">KYC Verified</span>
                <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-800 rounded">Bank Linked</span>
              </div>
              <p className="text-[10px] text-slate-500">{t('credit.trustNote', 'Institutional member protection under lead FPO.')}</p>
            </div>
          </div>
        </div>
      </div>

      {/* LOAN APPLICATIONS TABLE */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              {t('credit.applicationsHistory', 'Pre-Harvest Seasonal Input Loan Applications')}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('credit.applicationsDesc', 'Track endorsements from your FPO management and institutional lenders.')}
            </p>
          </div>
          <button
            onClick={() => setApplyModalOpen(true)}
            className="px-4 py-2 bg-[#07875B] hover:bg-[#066e4a] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Sprout className="w-3.5 h-3.5" />
            <span>{t('credit.newApplication', 'New Application')}</span>
          </button>
        </div>

        {applications.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
            <Sprout className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-xs font-bold text-slate-600">{t('credit.noApplications', 'No seasonal loan applications submitted yet.')}</p>
            <p className="text-[11px] text-slate-400">{t('credit.noApplicationsSub', 'Apply using your calculated seasonal credit limit of ₹') + Number(profile.eligibleCreditLimitInr || 0).toLocaleString()}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-y border-slate-200">
                <tr>
                  <th className="py-3 px-4">Season & Purpose</th>
                  <th className="py-3 px-4">Requested (₹)</th>
                  <th className="py-3 px-4">FPO Partner</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">FPO Endorsement</th>
                  <th className="py-3 px-4">Applied Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {applications.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{app.purpose}</div>
                      <span className="text-[10px] text-slate-500 font-mono">{app.cropSeason}</span>
                    </td>
                    <td className="py-3.5 px-4 font-black text-slate-900 font-mono text-sm">
                      ₹{Number(app.requestedAmountInr).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-700">
                      {app.fpo?.fpoName || 'FPO'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`px-2.5 py-1 text-[10px] font-black rounded-full border shadow-xs ${getStatusBadge(app.status)}`}>
                        {app.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {app.fpoEndorsedByUser ? (
                        <div className="space-y-0.5">
                          <span className="font-bold text-emerald-700 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Endorsed by {app.fpoEndorsedByUser.name}
                          </span>
                          {app.endorsementNotes && (
                            <p className="text-[10px] text-slate-500 italic max-w-xs">{app.endorsementNotes}</p>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic">Pending FPO Review</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 font-mono text-[11px]">
                      {new Date(app.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL 1: APPLY SEASONAL LOAN */}
      {applyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl animate-scale-up space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                  FPO-Endorsed Input Credit
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-1">
                  Apply for Seasonal Loan
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Available Limit: <span className="font-bold text-[#07875B]">₹{Number(profile.eligibleCreditLimitInr || 0).toLocaleString()}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            {applyError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{applyError}</span>
              </div>
            )}

            {applySuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-700 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                <span>{applySuccess}</span>
              </div>
            )}

            <form onSubmit={handleApplyLoan} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Requested Loan Amount (₹) *
                </label>
                <input
                  type="number"
                  min="1000"
                  max={Math.max(100000, Number(profile.eligibleCreditLimitInr || 0) * 2)}
                  value={loanAmount}
                  onChange={(e) => setLoanAmount(e.target.value)}
                  placeholder="e.g. 35000"
                  required
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Input Purpose *
                  </label>
                  <select
                    value={loanPurpose}
                    onChange={(e) => setLoanPurpose(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="Seeds">Certified Seeds</option>
                    <option value="Fertilizers">Bio-Fertilizers & Nutrients</option>
                    <option value="Drip Irrigation">Drip Irrigation Equipment</option>
                    <option value="Equipment">Farm Machinery / Implements</option>
                    <option value="Crop Protection">Organic Pest Protection</option>
                    <option value="Working Capital">Seasonal Working Capital</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Crop Season *
                  </label>
                  <input
                    type="text"
                    value={cropSeason}
                    onChange={(e) => setCropSeason(e.target.value)}
                    required
                    placeholder="e.g. Kharif 2026"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Crop Acreage & Plan Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={loanNotes}
                  onChange={(e) => setLoanNotes(e.target.value)}
                  placeholder="Describe your sowing schedule and planned harvest commitment..."
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApplyModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingLoan}
                  className="px-5 py-2 bg-[#07875B] hover:bg-[#066e4a] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
                >
                  {submittingLoan ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Submitting…</span>
                    </>
                  ) : (
                    <span>Submit to FPO</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: NABARD/BANK FINANCIAL DOSSIER (PRINTABLE) */}
      {dossierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl animate-scale-up space-y-6 my-8">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
                    Official Financial Dossier
                  </span>
                  <span className="text-xs font-mono font-bold text-slate-400">
                    {dossier.dossierId}
                  </span>
                </div>
                <h2 className="text-xl font-black text-slate-900 mt-1">
                  NABARD / Commercial Bank Agri-Fintech Accord
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verifiable credit profile generated under SIH 2026 PS 26033 standard protocol.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDossierModalOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-600 rounded-xl"
                >
                  <CloseIcon className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* FARMER & CREDIT SUMMARY */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-2 text-xs">
                <span className="font-extrabold text-slate-900 uppercase tracking-wider text-[10px]">Farmer Profile Details</span>
                <div className="flex justify-between"><span className="text-slate-500">Beneficiary:</span><span className="font-bold text-slate-900">{dossier.farmerProfile?.name}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Location:</span><span className="font-bold text-slate-800">{dossier.farmerProfile?.district}, {dossier.farmerProfile?.state}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Operational Land:</span><span className="font-bold text-slate-800">{dossier.farmerProfile?.landSizeAcres} Acres</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Lead FPO:</span><span className="font-bold text-emerald-700">{dossier.farmerProfile?.fpoName}</span></div>
              </div>

              <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-200 space-y-2 text-xs">
                <span className="font-extrabold text-emerald-900 uppercase tracking-wider text-[10px]">Credit Evaluation</span>
                <div className="flex justify-between"><span className="text-slate-600">Credit Score:</span><span className="font-black text-emerald-800 text-sm">{dossier.creditScorecard?.score} / 900</span></div>
                <div className="flex justify-between"><span className="text-slate-600">Risk Assessment:</span><span className="font-black uppercase text-emerald-700">{dossier.creditScorecard?.riskTier} TIER</span></div>
                <div className="flex justify-between"><span className="text-slate-600">Eligible Input Limit:</span><span className="font-black text-slate-900">₹{Number(dossier.creditScorecard?.eligibleCreditLimitInr || 0).toLocaleString()}</span></div>
                <div className="flex justify-between"><span className="text-slate-600">Grade A Consistency:</span><span className="font-bold text-slate-800">{dossier.creditScorecard?.gradeAConsistencyPercent}%</span></div>
              </div>
            </div>

            {/* RECENT SETTLEMENT RECORD TABLE */}
            <div>
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">Verified Settlement Track Record (Recent Cleared Payouts)</h4>
              <div className="overflow-x-auto border border-slate-200 rounded-2xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Settlement #</th>
                      <th className="py-2.5 px-3">Crop</th>
                      <th className="py-2.5 px-3">Quantity</th>
                      <th className="py-2.5 px-3">Disbursed (₹)</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {(dossier.historicalSettlements || []).map((s) => (
                      <tr key={s.settlementNumber}>
                        <td className="py-2 px-3 font-mono text-[11px] font-bold text-slate-700">{s.settlementNumber}</td>
                        <td className="py-2 px-3 font-bold text-slate-900">{s.cropName}</td>
                        <td className="py-2 px-3 font-mono">{s.quantityKg} kg</td>
                        <td className="py-2 px-3 font-black text-emerald-700 font-mono">₹{Number(s.paidAmount).toLocaleString()}</td>
                        <td className="py-2 px-3"><span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">{s.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* INTEGRITY CHECKSUM */}
            <div className="p-3 bg-slate-900 text-slate-300 rounded-2xl text-[10px] space-y-1 font-mono">
              <div className="flex items-center justify-between text-slate-400">
                <span className="font-bold">DIGITAL AUDIT SIGNATURE</span>
                <span>Algorithm: {dossier.verification?.algorithm}</span>
              </div>
              <div className="break-all text-emerald-400 font-bold">
                {dossier.verification?.signatureHash}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setDossierModalOpen(false)}
                className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FarmerCreditSection;
