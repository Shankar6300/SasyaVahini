import React, { useState, useEffect } from 'react';
import {
  Scale,
  Search,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  RefreshCw,
  Lock,
  Truck,
  Building,
  Sliders,
  MessageSquare,
  Microscope,
  ThermometerSnowflake,
  KeyRound,
  FileText,
} from 'lucide-react';
import adminApi from '../../services/adminApi';
import Alert from '../../components/Alert';

export default function AdminDisputesPage() {
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState('OPEN'); // 'OPEN' | 'RESOLVED' | 'ALL'
  const [searchTerm, setSearchTerm] = useState('');

  // 360° Arbitration Dossier Modal State
  const [selectedDispute, setSelectedDispute] = useState(null);
  const [dossierTab, setDossierTab] = useState('overview'); // 'overview' | 'discussion' | 'assay' | 'telemetry'
  const [arbitrationVerdict, setArbitrationVerdict] = useState('SPLIT_SETTLEMENT');
  const [splitBuyerPercent, setSplitBuyerPercent] = useState(25);
  const [overrideEscrowStatus, setOverrideEscrowStatus] = useState('');
  const [arbitrationRemarks, setArbitrationRemarks] = useState('');

  const fetchDisputes = async () => {
    try {
      setLoading(true);
      const res = await adminApi.getDisputes({ status: statusFilter });
      setDisputes(Array.isArray(res) ? res : res?.disputes || []);
    } catch (err) {
      console.error('Failed to load disputes:', err);
      setFeedback({ type: 'error', message: err.message || 'Failed to retrieve dispute arbitration records.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDisputes();
  }, [statusFilter]);

  const handleResolveDispute = async (e) => {
    e.preventDefault();
    if (!selectedDispute) return;

    try {
      setActionLoading(true);
      await adminApi.resolveDispute(selectedDispute.id, {
        verdict: arbitrationVerdict,
        splitBuyerPercent: arbitrationVerdict === 'SPLIT_SETTLEMENT' ? splitBuyerPercent : undefined,
        overrideEscrowStatus: overrideEscrowStatus || undefined,
        remarks:
          arbitrationRemarks ||
          `Binding statutory arbitration order issued by DoCA Governance Officer. Verdict: ${arbitrationVerdict}.`,
      });

      setFeedback({
        type: 'success',
        message: `Dispute ${selectedDispute.ticketId || selectedDispute.orderNumber} resolved (${arbitrationVerdict.replace(/_/g, ' ')}). Escrow state updated.`,
      });

      setSelectedDispute(null);
      setArbitrationRemarks('');
      setOverrideEscrowStatus('');
      await fetchDisputes();
    } catch (err) {
      console.error('Failed to arbitrate dispute:', err);
      setFeedback({ type: 'error', message: err.message || 'Arbitration settlement failed.' });
    } finally {
      setActionLoading(false);
    }
  };

  const formatCurrency = (val) => {
    if (!val && val !== 0) return '₹0';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const getTicketOriginBadge = (origin, raisedByRole) => {
    switch (origin) {
      case 'BUYER_QUALITY_REJECTION':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">BUYER QUALITY REJECTION</span>;
      case 'LOGISTICS_GATE_ISSUE':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800">LOGISTICS GATE / TRANSIT</span>;
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
            {raisedByRole || 'BUYER'} CLAIM
          </span>
        );
    }
  };

  const getDisputeCategoryBadge = (reason) => {
    switch (reason) {
      case 'WEIGHT_SHORTAGE':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">WEIGHT SHORTAGE</span>;
      case 'QUALITY_GRADE_MISMATCH':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">GRADE / QUALITY REJECTION</span>;
      case 'TRANSIT_DELAY':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">COLD-CHAIN / TRANSIT DELAY</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800">{reason || 'CONTRACT DISPUTE'}</span>;
    }
  };

  const getEscrowBadge = (escrowStatus) => {
    const map = {
      UNFUNDED: 'bg-slate-100 text-slate-700',
      ESCROW_HELD: 'bg-amber-100 text-amber-800',
      PICKUP_RELEASED: 'bg-blue-100 text-blue-800',
      DISPUTED: 'bg-rose-100 text-rose-800',
      RELEASED: 'bg-emerald-100 text-emerald-800',
      REFUNDED: 'bg-purple-100 text-purple-800',
    };
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${map[escrowStatus] || 'bg-amber-100 text-amber-800'}`}>
        <Lock size={10} /> {escrowStatus || 'ESCROW_HELD'}
      </span>
    );
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'DISPUTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
            <AlertTriangle size={12} /> UNDER ARBITRATION
          </span>
        );
      case 'SETTLED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
            <CheckCircle size={12} /> RESOLVED FARMER / SETTLED
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800">
            <XCircle size={12} /> RESOLVED BUYER (REFUNDED)
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-800">
            {status}
          </span>
        );
    }
  };

  const filteredDisputes = disputes.filter((d) => {
    const q = searchTerm.toLowerCase();
    return (
      (d.orderNumber || '').toLowerCase().includes(q) ||
      (d.ticketId || '').toLowerCase().includes(q) ||
      (d.commodity || '').toLowerCase().includes(q) ||
      (d.buyer?.organizationName || '').toLowerCase().includes(q) ||
      (d.buyer?.user?.name || '').toLowerCase().includes(q) ||
      (d.supplierName || '').toLowerCase().includes(q)
    );
  });

  const openCases = disputes.filter((d) => d.status === 'DISPUTED');
  const totalFrozenEscrow = openCases.reduce((sum, d) => sum + (d.agreedPriceTotal || d.payment?.totalAmount || 0), 0);

  return (
    <div className="space-y-6">
      {/* ─── Top Header ────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-rose-100 text-rose-800 font-bold">
              <Scale size={24} />
            </span>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Dispute Resolution & 360° Escrow Intervention Desk</h1>
              <p className="text-xs text-slate-500">
                Read-only inspection of Order Discussion logs, Quality Assay photos, GPS / Cold-Chain IoT telemetry & one-click Escrow Arbitration
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchDisputes}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh Queue
          </button>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      )}

      {/* ─── 4 Metric KPI Cards ────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div
          onClick={() => setStatusFilter('OPEN')}
          className={`rounded-xl p-4 border shadow-sm cursor-pointer transition-all ${
            statusFilter === 'OPEN'
              ? 'bg-rose-100/70 border-rose-400 ring-2 ring-rose-300'
              : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-800">Open Dispute Tickets</span>
            <AlertTriangle size={16} className="text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{openCases.length}</div>
          <div className="text-[11px] text-rose-700 mt-0.5">Quality rejections & gate issues</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">Frozen Escrow Value</span>
            <Lock size={16} className="text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{formatCurrency(totalFrozenEscrow)}</div>
          <div className="text-[11px] text-amber-700 mt-0.5">Held pending 360° arbitration</div>
        </div>

        <div
          onClick={() => setStatusFilter('RESOLVED')}
          className={`rounded-xl p-4 border shadow-sm cursor-pointer transition-all ${
            statusFilter === 'RESOLVED'
              ? 'bg-emerald-100/70 border-emerald-400 ring-2 ring-emerald-300'
              : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">Settled Rulings</span>
            <CheckCircle size={16} className="text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {disputes.filter((d) => d.status === 'SETTLED' || d.status === 'CANCELLED').length}
          </div>
          <div className="text-[11px] text-emerald-700 mt-0.5">RESOLVED_FARMER / RESOLVED_BUYER</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-800">Evidence Streams</span>
            <ShieldCheck size={16} className="text-blue-600" />
          </div>
          <div className="text-sm font-bold text-slate-900 mt-1">360° Verified Audit</div>
          <div className="text-[11px] text-blue-700 mt-0.5">Chat + Assay + IoT + Dual-OTP</div>
        </div>
      </div>

      {/* ─── Search & Tab Filters ───────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setStatusFilter('OPEN')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                statusFilter === 'OPEN'
                  ? 'bg-rose-700 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Open Arbitration ({openCases.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('RESOLVED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                statusFilter === 'RESOLVED'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Resolved History
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                statusFilter === 'ALL'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Tickets
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search ticket #, order #, commodity..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="form-input pl-8 py-1.5 text-xs w-full rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </div>
      </div>

      {/* ─── Disputes Data Table ───────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500">
            <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-rose-600" />
            <p className="text-xs">Loading 360° arbitration dossiers...</p>
          </div>
        ) : filteredDisputes.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            <CheckCircle size={32} className="mx-auto text-emerald-600 mb-2" />
            <p className="font-semibold text-sm">No contested disputes in this view!</p>
            <p className="text-xs text-slate-400 mt-1">
              All transactions have proceeded through Dual-OTP delivery or have already been arbitrated.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">Ticket / Contract No.</th>
                  <th className="py-3 px-4">Commodity & Parties</th>
                  <th className="py-3 px-4">Origin & Category</th>
                  <th className="py-3 px-4">Escrow State</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">360° Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDisputes.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      <div>{d.orderNumber}</div>
                      <div className="text-[10px] font-mono text-slate-500 font-normal">
                        {d.ticketId || '—'} • {d.createdAt ? new Date(d.createdAt).toLocaleDateString() : '—'}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{d.commodity || '—'} ({d.totalQuantityKg != null ? `${d.totalQuantityKg} kg` : '—'})</div>
                      <div className="text-[11px] text-slate-500">
                        {d.supplierName || '—'} ↔ {d.buyer?.organizationName || d.buyer?.user?.name || '—'}
                      </div>
                    </td>

                    <td className="py-3 px-4 space-y-1">
                      <div>{getTicketOriginBadge(d.ticketOrigin, d.raisedByRole)}</div>
                      <div>{getDisputeCategoryBadge(d.disputeReason)}</div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 mb-0.5">
                        {formatCurrency(d.agreedPriceTotal || d.payment?.totalAmount)}
                      </div>
                      {getEscrowBadge(d.escrowStatus || d.payment?.status)}
                    </td>

                    <td className="py-3 px-4">{getStatusBadge(d.status)}</td>

                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDispute(d);
                          setDossierTab('overview');
                          setArbitrationVerdict('SPLIT_SETTLEMENT');
                          setSplitBuyerPercent(25);
                          setOverrideEscrowStatus('');
                          setArbitrationRemarks('');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ml-auto ${
                          d.status === 'DISPUTED'
                            ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        <Scale size={13} />
                        {d.status === 'DISPUTED' ? '360° Arbitrate' : 'View 360° Dossier'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─── 360° Arbitration Dossier & Escrow Override Modal ──────────────── */}
      {selectedDispute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Scale size={20} className="text-rose-700" />
                  360° Dispute Arbitration Dossier: {selectedDispute.orderNumber} ({selectedDispute.ticketId || 'Ticket'})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                  <span>Commodity: <strong className="text-slate-800">{selectedDispute.commodity}</strong></span>
                  <span>• Escrow: <strong className="text-amber-800">{formatCurrency(selectedDispute.agreedPriceTotal)}</strong></span>
                  {getEscrowBadge(selectedDispute.escrowStatus || selectedDispute.payment?.status)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDispute(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            {/* 360° Evidence Stream Switcher Tabs */}
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl overflow-x-auto">
              {[
                { key: 'overview', label: 'Claim & Contract', icon: FileText },
                { key: 'discussion', label: `Discussion Room (${(selectedDispute.discussionLogs || []).length})`, icon: MessageSquare },
                { key: 'assay', label: 'Quality Assay & Photos', icon: Microscope },
                { key: 'telemetry', label: 'IoT Cold-Chain & Dual-OTP', icon: ThermometerSnowflake },
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setDossierTab(tab.key)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                      dossierTab === tab.key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon size={13} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: CLAIM OVERVIEW */}
            {dossierTab === 'overview' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/50 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-rose-900 flex items-center gap-1.5">
                      <Building size={14} /> Disputing Claimant ({selectedDispute.raisedByRole || 'BUYER'})
                    </span>
                    {getDisputeCategoryBadge(selectedDispute.disputeReason)}
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-rose-100 space-y-1">
                    <div className="font-bold text-slate-900">
                      {selectedDispute.buyer?.organizationName || selectedDispute.buyer?.user?.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {selectedDispute.buyer?.user?.email} • {selectedDispute.buyer?.user?.phone}
                    </div>
                  </div>

                  <div>
                    <span className="text-slate-500 block font-semibold text-[11px]">Dispute Grounds & Evidence Summary:</span>
                    <p className="text-slate-700 mt-1 leading-relaxed bg-white/80 p-2.5 rounded-lg border border-rose-100">
                      {selectedDispute.disputeDescription}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Truck size={14} className="text-emerald-700" /> Supplier & Escrow Ledger
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">{selectedDispute.escrowDepositRef || '—'}</span>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                    <div className="text-[11px] text-slate-500">Supplier Farmer / FPO:</div>
                    <div className="font-bold text-slate-900">{selectedDispute.supplierName || '—'}</div>
                    <div className="text-[11px] text-slate-500">Contracted Weight: {selectedDispute.totalQuantityKg != null ? `${selectedDispute.totalQuantityKg} kg` : '—'}</div>
                  </div>

                  <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                    <div className="text-[11px] text-slate-500">Logistics Partner:</div>
                    <div className="font-bold text-slate-900">
                      {selectedDispute.delivery?.logistics?.companyName || 'Unassigned'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Vehicle: {selectedDispute.delivery?.vehicle?.vehicleNumber || '—'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: ORDER DISCUSSION ROOM LOGS (READ-ONLY) */}
            {dossierTab === 'discussion' && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <MessageSquare size={14} className="text-emerald-700" />
                    Order Discussion Room Transcript (Immutable Read-Only)
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                    Audit Preserved
                  </span>
                </div>

                {(selectedDispute.discussionLogs || []).length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-4 text-center">
                    No discussion room messages recorded for this order.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {selectedDispute.discussionLogs.map((msg) => (
                      <div
                        key={msg.id}
                        className={`p-3 rounded-xl border text-xs ${
                          msg.senderRole === 'SYSTEM'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : msg.senderRole === 'BUYER'
                            ? 'bg-blue-50/70 border-blue-200'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-slate-900">
                            {msg.senderName} <span className="text-[10px] font-mono text-slate-500">({msg.senderRole})</span>
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(msg.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-slate-700">{msg.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: QUALITY ASSAY PHOTOS & METER REPORT */}
            {dossierTab === 'assay' && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
                {selectedDispute.qualityAssaySummary ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2">
                      <div className="font-bold text-slate-900 flex items-center justify-between">
                        <span>Farm-Gate Quality Certificate</span>
                        <span className="font-mono text-emerald-800">{selectedDispute.qualityAssaySummary.certificateCode}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                        <div>
                          <span className="text-slate-400 block">Assumed Grade</span>
                          <span className="font-bold text-slate-800">{selectedDispute.qualityAssaySummary.assumedGrade}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Final Verified Grade</span>
                          <span className="font-bold text-rose-700">{selectedDispute.qualityAssaySummary.assignedGrade}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Moisture Reading</span>
                          <span className="font-bold text-slate-800">{selectedDispute.qualityAssaySummary.moisturePercent}%</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Foreign Matter</span>
                          <span className="font-bold text-slate-800">{selectedDispute.qualityAssaySummary.foreignMatterPercent}%</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Locked 3-Tier Price</span>
                          <span className="font-bold text-emerald-800">₹{selectedDispute.qualityAssaySummary.lockedUnitPrice}/kg</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Field Inspector</span>
                          <span className="font-bold text-slate-800">{selectedDispute.qualityAssaySummary.inspectorName}</span>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-100">
                        <span className="text-slate-400 block text-[10px] uppercase">Buyer Sign-Off State</span>
                        <span className="font-bold text-slate-800">{selectedDispute.qualityAssaySummary.buyerSignOff}</span>
                      </div>
                    </div>

                    <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2">
                      <div className="font-bold text-slate-900">Uploaded Produce & Meter Evidence</div>
                      {selectedDispute.evidenceUrls && selectedDispute.evidenceUrls.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2">
                          {selectedDispute.evidenceUrls.map((url, idx) => (
                            <a key={idx} href={url} target="_blank" rel="noopener noreferrer" className="block rounded-lg overflow-hidden border border-slate-200">
                              <img src={url} alt="Assay proof" className="w-full h-28 object-cover hover:opacity-90" />
                            </a>
                          ))}
                        </div>
                      ) : (
                        <p className="text-slate-400 italic py-6 text-center">No farm-gate photos uploaded</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-500 italic py-4 text-center">No farm-gate quality assay attached to this historical order.</p>
                )}
              </div>
            )}

            {/* TAB 4: GPS / COLD-CHAIN IOT & DUAL-OTP TELEMETRY */}
            {dossierTab === 'telemetry' && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
                {selectedDispute.logisticsTelemetry ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <KeyRound size={14} className="text-emerald-700" /> Dual-OTP & Weighbridge Audit
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="p-2 rounded bg-slate-50">
                          <span className="text-slate-400 block">Pickup OTP (Farm Gate)</span>
                          <span className="font-mono font-bold text-slate-900">{selectedDispute.logisticsTelemetry.pickupOtp}</span>
                        </div>
                        <div className="p-2 rounded bg-slate-50">
                          <span className="text-slate-400 block">Delivery OTP (Drop-Off)</span>
                          <span className="font-mono font-bold text-slate-900">{selectedDispute.logisticsTelemetry.deliveryOtp}</span>
                        </div>
                        <div className="p-2 rounded bg-slate-50">
                          <span className="text-slate-400 block">Contracted vs Weighbridge</span>
                          <span className="font-bold text-slate-900">
                            {selectedDispute.logisticsTelemetry.contractedWeightKg} kg → {selectedDispute.logisticsTelemetry.weighbridgeWeightKg} kg
                          </span>
                        </div>
                        <div className="p-2 rounded bg-rose-50">
                          <span className="text-rose-500 block">Shortage Variance</span>
                          <span className="font-bold text-rose-800">{selectedDispute.logisticsTelemetry.shortagePercent}%</span>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                      <div className="font-bold text-slate-900 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <ThermometerSnowflake size={14} className="text-cyan-700" /> Cold-Chain IoT Log
                        </span>
                        <span className="text-[10px] font-bold text-rose-700">
                          Peak {selectedDispute.logisticsTelemetry.coldChainMaxTempC}°C (Cap {selectedDispute.logisticsTelemetry.coldChainThresholdC}°C)
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(selectedDispute.logisticsTelemetry.tempReadings || []).map((pt, idx) => {
                          const breached = pt.tempC > selectedDispute.logisticsTelemetry.coldChainThresholdC;
                          return (
                            <div
                              key={idx}
                              className={`p-2 rounded border flex items-center justify-between ${
                                breached ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-cyan-50/50 border-cyan-100 text-slate-800'
                              }`}
                            >
                              <span className="text-[10px] font-medium">{pt.time}</span>
                              <span className="font-bold font-mono">{pt.tempC}°C {breached ? '⚠' : '✓'}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-slate-500 italic py-4 text-center">No IoT telemetry stream recorded.</p>
                )}
              </div>
            )}

            {/* Arbitration & Escrow Override Form (if OPEN) */}
            {selectedDispute.status === 'DISPUTED' ? (
              <form onSubmit={handleResolveDispute} className="p-4 rounded-xl border border-amber-300 bg-amber-50/40 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                    <Scale size={16} /> One-Click Arbitration Verdict & Escrow Override
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">Logged to Immutable AuditLedger</span>
                </div>

                {/* Verdict Radio Options */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <label
                    className={`p-3 rounded-xl border cursor-pointer flex flex-col justify-between transition-all ${
                      arbitrationVerdict === 'SPLIT_SETTLEMENT'
                        ? 'bg-amber-100/70 border-amber-500 ring-2 ring-amber-300'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="verdict"
                      value="SPLIT_SETTLEMENT"
                      checked={arbitrationVerdict === 'SPLIT_SETTLEMENT'}
                      onChange={(e) => setArbitrationVerdict(e.target.value)}
                      className="sr-only"
                    />
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Sliders size={14} className="text-amber-700" /> Pro-Rata Split
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Partial payout to Farmer/FPO & partial refund to Buyer.
                    </div>
                  </label>

                  <label
                    className={`p-3 rounded-xl border cursor-pointer flex flex-col justify-between transition-all ${
                      arbitrationVerdict === 'RESOLVED_FARMER'
                        ? 'bg-emerald-100/70 border-emerald-500 ring-2 ring-emerald-300'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="verdict"
                      value="RESOLVED_FARMER"
                      checked={arbitrationVerdict === 'RESOLVED_FARMER'}
                      onChange={(e) => setArbitrationVerdict(e.target.value)}
                      className="sr-only"
                    />
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <CheckCircle size={14} className="text-emerald-700" /> RESOLVED_FARMER
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Dismiss claim; release 100% escrow payout to Farmer/FPO.
                    </div>
                  </label>

                  <label
                    className={`p-3 rounded-xl border cursor-pointer flex flex-col justify-between transition-all ${
                      arbitrationVerdict === 'RESOLVED_BUYER'
                        ? 'bg-rose-100/70 border-rose-500 ring-2 ring-rose-300'
                        : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="verdict"
                      value="RESOLVED_BUYER"
                      checked={arbitrationVerdict === 'RESOLVED_BUYER'}
                      onChange={(e) => setArbitrationVerdict(e.target.value)}
                      className="sr-only"
                    />
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <XCircle size={14} className="text-rose-700" /> RESOLVED_BUYER
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Uphold claim; cancel order and refund 100% escrow to Buyer.
                    </div>
                  </label>
                </div>

                {/* Split Settlement Slider */}
                {arbitrationVerdict === 'SPLIT_SETTLEMENT' && (
                  <div className="p-3.5 rounded-xl bg-white border border-amber-200 space-y-3">
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span>Pro-Rata Escrow Allocation:</span>
                      <span className="text-amber-800">
                        Buyer Refund: {splitBuyerPercent}% • Farmer Payout: {100 - splitBuyerPercent}%
                      </span>
                    </div>

                    <input
                      type="range"
                      min="5"
                      max="95"
                      step="5"
                      value={splitBuyerPercent}
                      onChange={(e) => setSplitBuyerPercent(Number(e.target.value))}
                      className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-amber-700"
                    />

                    <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200">
                        <span className="text-slate-500 block text-[10px]">Buyer Refund:</span>
                        <span className="font-bold text-rose-800 text-sm">
                          {formatCurrency((selectedDispute.agreedPriceTotal * splitBuyerPercent) / 100)}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-right">
                        <span className="text-slate-500 block text-[10px]">Supplier / Farmer Payout:</span>
                        <span className="font-bold text-emerald-800 text-sm">
                          {formatCurrency((selectedDispute.agreedPriceTotal * (100 - splitBuyerPercent)) / 100)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Escrow State Override (Optional)
                    </label>
                    <select
                      value={overrideEscrowStatus}
                      onChange={(e) => setOverrideEscrowStatus(e.target.value)}
                      className="form-input text-xs w-full rounded-lg border border-slate-200 bg-white py-1.5 px-2"
                    >
                      <option value="">Auto-transition per verdict</option>
                      <option value="RELEASED">Force RELEASED (Farmer Payout)</option>
                      <option value="REFUNDED">Force REFUNDED (Buyer Refund)</option>
                      <option value="ESCROW_HELD">Hold in ESCROW_HELD</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Official DoCA Arbitration Notes & Groundings
                    </label>
                    <textarea
                      rows={2}
                      value={arbitrationRemarks}
                      onChange={(e) => setArbitrationRemarks(e.target.value)}
                      placeholder="Document findings from Discussion Logs, Quality Assay moisture/grade report, or IoT temperature readings..."
                      className="form-input text-xs w-full rounded-lg border border-slate-200 p-2"
                    />
                  </div>
                </div>

                {/* Submit Order Button */}
                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedDispute(null)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold shadow-md flex items-center gap-1.5"
                  >
                    <Scale size={14} />
                    Execute Binding Arbitration & Escrow Update
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-2">
                <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle size={15} /> Case Arbitrated & Closed
                </div>
                <p className="text-slate-700">
                  Settlement verdict: <strong>{selectedDispute.arbitrationVerdict || selectedDispute.status}</strong> • Escrow State:{' '}
                  <strong>{selectedDispute.escrowStatus || selectedDispute.payment?.status || '—'}</strong>
                </p>
                <div className="text-[11px] text-slate-500 italic">
                  Remarks: {selectedDispute.arbitrationRemarks || '—'}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
