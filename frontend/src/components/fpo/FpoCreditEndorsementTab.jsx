import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import {
  Landmark, ShieldCheck, CheckCircle2, XCircle, Clock, AlertCircle,
  Search, Filter, RefreshCw, User, Sprout, DollarSign, ChevronRight,
  FileText, Award, Calendar, Check, X as CloseIcon, MessageSquare
} from 'lucide-react';

const FpoCreditEndorsementTab = () => {
  const { t } = useTranslation();

  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Endorsement Action Modal
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [actionType, setActionType] = useState('ENDORSE'); // 'ENDORSE' | 'REJECT'
  const [endorsementNotes, setEndorsementNotes] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);
  const [actionError, setActionError] = useState(null);

  const fetchApplications = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/fpo/credit-applications');
      const list = res.data?.data || res.data || [];
      setApplications(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Error fetching FPO credit applications:', err);
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchApplications();
  }, []);

  const openActionModal = (app, type) => {
    setSelectedApplication(app);
    setActionType(type);
    setEndorsementNotes(
      type === 'ENDORSE'
        ? `Verified active FPO production commitment for ${app.cropSeason}. Low default risk.`
        : ''
    );
    setActionError(null);
    setActionModalOpen(true);
  };

  const handleActionSubmit = async (e) => {
    e.preventDefault();
    if (!selectedApplication) return;
    setSubmittingAction(true);
    setActionError(null);

    try {
      await api.patch(`/fpo/credit-applications/${selectedApplication.id}/endorse`, {
        action: actionType,
        endorsementNotes: endorsementNotes.trim() || undefined
      });

      setActionModalOpen(false);
      setSelectedApplication(null);
      fetchApplications();
    } catch (err) {
      setActionError(err.response?.data?.error?.message || err.response?.data?.message || err.message);
    } finally {
      setSubmittingAction(false);
    }
  };

  // KPI Calculations
  const totalCount = applications.length;
  const pendingCount = applications.filter(a => a.status === 'DRAFT').length;
  const endorsedCount = applications.filter(a => a.status === 'FPO_ENDORSED').length;
  const totalRequestedInr = applications.reduce((sum, a) => sum + (Number(a.requestedAmountInr) || 0), 0);

  // Filtered Applications
  const filtered = applications.filter(app => {
    const matchesStatus = statusFilter === 'ALL' || app.status === statusFilter;
    const nameMatch = (app.farmer?.user?.name || '').toLowerCase().includes(searchQuery.toLowerCase());
    const purposeMatch = (app.purpose || '').toLowerCase().includes(searchQuery.toLowerCase());
    const seasonMatch = (app.cropSeason || '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && (nameMatch || purposeMatch || seasonMatch);
  });

  const getTierColor = (tier) => {
    switch (tier) {
      case 'PRIME':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'STANDARD':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      default:
        return 'bg-amber-100 text-amber-800 border-amber-300';
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'FPO_ENDORSED':
        return 'bg-indigo-100 text-indigo-800 border-indigo-300';
      case 'APPROVED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'REJECTED':
        return 'bg-rose-100 text-rose-800 border-rose-300';
      default:
        return 'bg-amber-100 text-amber-800 border-amber-300';
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER & SUMMARY KPIS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">
            {t('fpo.creditEndorsementsTitle', 'Farmer Seasonal Loan Endorsements')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('fpo.creditEndorsementsSubtitle', 'Review member input credit requests, audit their live credit scores, and attach verified FPO endorsements.')}
          </p>
        </div>
        <button
          onClick={fetchApplications}
          className="p-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-xs flex items-center gap-1.5 self-start cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{t('common.refresh', 'Refresh')}</span>
        </button>
      </div>

      {/* KPI METRIC CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-700">
            <Sprout className="w-5 h-5 text-[#07875B]" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Total Applications</p>
            <p className="text-xl font-black text-slate-900">{totalCount}</p>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-amber-200 bg-amber-50/20 p-4 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-700">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600">Pending Review</p>
            <p className="text-xl font-black text-amber-900">{pendingCount}</p>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-indigo-200 bg-indigo-50/20 p-4 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-100 flex items-center justify-center text-indigo-700">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600">FPO Endorsed</p>
            <p className="text-xl font-black text-indigo-900">{endorsedCount}</p>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-emerald-200 bg-emerald-50/20 p-4 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 flex items-center justify-center text-[#07875B]">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">Requested Volume</p>
            <p className="text-xl font-black text-slate-900">₹{totalRequestedInr.toLocaleString()}</p>
          </div>
        </div>
      </div>

      {/* SEARCH & FILTER CONTROLS */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by farmer name, purpose, season..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {['ALL', 'DRAFT', 'FPO_ENDORSED', 'REJECTED'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-[#07875B] text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              {status === 'ALL' ? 'All Applications' : status.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* APPLICATIONS LIST */}
      {loading ? (
        <div className="p-16 text-center">
          <RefreshCw className="w-8 h-8 text-[#07875B] animate-spin mx-auto mb-2" />
          <p className="text-xs font-bold text-slate-500">Loading member credit applications…</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-dashed border-slate-200">
          <Sprout className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-700">No credit applications found</p>
          <p className="text-xs text-slate-400 mt-0.5">Member farmers can apply for seasonal input loans directly from their portal.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((app) => {
            const credit = app.farmer?.creditProfile || {};
            const score = credit.creditScore || 650;
            const tier = credit.riskTier || 'STANDARD';

            return (
              <div
                key={app.id}
                className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm hover:border-slate-300 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                {/* FARMER & APPLICATION SUMMARY */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-slate-900 text-base">
                      {app.farmer?.user?.name || 'Farmer'}
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      ({app.farmer?.district}, {app.farmer?.landSizeAcres} Acres)
                    </span>
                    <span className={`px-2.5 py-0.5 text-[10px] font-black rounded-full border ${getStatusBadge(app.status)}`}>
                      {app.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <div>
                      <span className="text-slate-400">Purpose: </span>
                      <span className="font-bold text-slate-800">{app.purpose}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Season: </span>
                      <span className="font-bold font-mono text-slate-800">{app.cropSeason}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Requested: </span>
                      <span className="font-black text-slate-900 font-mono text-sm">
                        ₹{Number(app.requestedAmountInr).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {app.endorsementNotes && (
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 italic flex items-start gap-1.5 max-w-xl">
                      <MessageSquare className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5" />
                      <span>{app.endorsementNotes}</span>
                    </div>
                  )}
                </div>

                {/* CREDIT SCORECARD BADGE & ACTION BUTTONS */}
                <div className="flex flex-wrap items-center gap-4">
                  {/* LIVE SCORE BADGE */}
                  <div className="flex items-center gap-2.5 bg-slate-50 px-3.5 py-2 rounded-2xl border border-slate-200">
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">Credit Score</span>
                      <span className="text-sm font-black text-slate-900 font-mono">{score}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${getTierColor(tier)}`}>
                      {tier}
                    </span>
                  </div>

                  {/* ACTIONS */}
                  {app.status === 'DRAFT' && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openActionModal(app, 'REJECT')}
                        className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-xl text-xs border border-rose-200 cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        onClick={() => openActionModal(app, 'ENDORSE')}
                        className="px-4 py-2 bg-[#07875B] hover:bg-[#066e4a] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Endorse Loan</span>
                      </button>
                    </div>
                  )}

                  {app.status === 'FPO_ENDORSED' && (
                    <div className="flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Endorsed to Lender</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ENDORSEMENT / REJECTION MODAL */}
      {actionModalOpen && selectedApplication && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl animate-scale-up space-y-5">
            <div className="flex items-start justify-between">
              <div>
                <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                  actionType === 'ENDORSE' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {actionType === 'ENDORSE' ? 'FPO Institutional Endorsement' : 'Reject Application'}
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-1">
                  {actionType === 'ENDORSE' ? 'Endorse Seasonal Loan' : 'Reject Loan Request'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Beneficiary: <span className="font-bold text-slate-800">{selectedApplication.farmer?.user?.name}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActionModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl"
              >
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>

            {actionError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{actionError}</span>
              </div>
            )}

            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 text-xs space-y-1">
              <div className="flex justify-between"><span className="text-slate-500">Requested Amount:</span><span className="font-black text-slate-900 font-mono">₹{Number(selectedApplication.requestedAmountInr).toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Purpose & Season:</span><span className="font-bold text-slate-800">{selectedApplication.purpose} ({selectedApplication.cropSeason})</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Calculated Score:</span><span className="font-bold text-emerald-700">{selectedApplication.farmer?.creditProfile?.creditScore || 650} / 900</span></div>
            </div>

            <form onSubmit={handleActionSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {actionType === 'ENDORSE' ? 'FPO Production Verification Notes *' : 'Reason for Rejection *'}
                </label>
                <textarea
                  rows={3}
                  required
                  value={endorsementNotes}
                  onChange={(e) => setEndorsementNotes(e.target.value)}
                  placeholder={actionType === 'ENDORSE' ? 'e.g. Verified member crop sowing commitment and past track record.' : 'e.g. Incomplete crop plan or unverified acreage.'}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActionModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className={`px-5 py-2 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50 ${
                    actionType === 'ENDORSE' ? 'bg-[#07875B] hover:bg-[#066e4a]' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {submittingAction ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Processing…</span>
                    </>
                  ) : (
                    <span>{actionType === 'ENDORSE' ? 'Confirm Endorsement' : 'Confirm Rejection'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default FpoCreditEndorsementTab;
