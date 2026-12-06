import React, { useState, useEffect, useCallback } from 'react';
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
  FileText,
  IndianRupee,
} from 'lucide-react';
import adminApi from '../../services/adminApi';
import Alert from '../../components/Alert';

export default function AdminDisputesPage() {
  const [disputes, setDisputes] = useState([]);
  const [summary, setSummary] = useState({
    openDisputesCount: 0,
    heldEscrowTotal: 0,
    heldEscrowCount: 0,
    releasedTotal: 0,
    releasedCount: 0,
    refundedTotal: 0,
    refundedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Filters: 'OPEN' | 'HELD_ESCROW' | 'RESOLVED' | 'ALL'
  const [statusFilter, setStatusFilter] = useState('OPEN');
  const [searchTerm, setSearchTerm] = useState('');

  // Focused Escrow & Dispute Resolution Modal
  const [selectedDispute, setSelectedDispute] = useState(null);
  const [arbitrationVerdict, setArbitrationVerdict] = useState('SPLIT_SETTLEMENT');
  const [splitBuyerPercent, setSplitBuyerPercent] = useState(25);
  const [overrideEscrowStatus, setOverrideEscrowStatus] = useState('');
  const [arbitrationRemarks, setArbitrationRemarks] = useState('');

  const fetchDisputes = useCallback(async () => {
    try {
      setLoading(true);
      const res = await adminApi.getDisputes({ status: statusFilter });
      setDisputes(res?.items || []);
      if (res?.summary) setSummary(res.summary);
    } catch (err) {
      console.error('Failed to load escrow & disputes:', err);
      setFeedback({ type: 'error', message: err.message || 'Failed to load payment escrow and dispute records.' });
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchDisputes();
  }, [fetchDisputes]);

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
          arbitrationRemarks.trim() ||
          `Escrow resolution executed by Admin (${arbitrationVerdict.replace(/_/g, ' ')}).`,
      });

      setFeedback({
        type: 'success',
        message: `Escrow updated for ${selectedDispute.ticketId || selectedDispute.orderNumber} (${arbitrationVerdict.replace(/_/g, ' ')}).`,
      });

      setSelectedDispute(null);
      setArbitrationRemarks('');
      setOverrideEscrowStatus('');
      await fetchDisputes();
    } catch (err) {
      console.error('Failed to resolve escrow dispute:', err);
      setFeedback({ type: 'error', message: err.message || 'Escrow resolution failed.' });
    } finally {
      setActionLoading(false);
    }
  };

  const formatCurrency = (val) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(
      Number(val || 0),
    );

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
            <AlertTriangle size={12} /> DISPUTED
          </span>
        );
      case 'SETTLED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
            <CheckCircle size={12} /> RELEASED / SETTLED
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800">
            <XCircle size={12} /> REFUNDED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
            <Lock size={12} /> {status || 'ESCROW HELD'}
          </span>
        );
    }
  };

  const filteredDisputes = disputes.filter((d) => {
    const q = searchTerm.toLowerCase();
    return (
      (d.orderNumber || '').toLowerCase().includes(q) ||
      (d.ticketId || '').toLowerCase().includes(q) ||
      (d.commodity || d.requirement?.cropName || '').toLowerCase().includes(q) ||
      (d.disputeReason || '').toLowerCase().includes(q) ||
      (d.supplierName || '').toLowerCase().includes(q) ||
      (d.buyerName || d.buyer?.organizationName || d.buyer?.user?.name || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* ─── Header ────────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2.5">
          <span className="p-2 rounded-xl bg-rose-100 text-rose-800">
            <Scale size={24} />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Payment &amp; Escrow Resolution</h1>
            <p className="text-xs text-slate-500">
              Hold buyer funds safely in escrow until delivery is confirmed, and resolve quality or weight mismatch disputes.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchDisputes}
          disabled={loading}
          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1.5 shadow-sm"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh Ledger
        </button>
      </div>

      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      )}

      {/* ─── 4 Escrow & Dispute KPI Cards ──────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div
          onClick={() => setStatusFilter('HELD_ESCROW')}
          className={`rounded-xl p-4 border shadow-sm cursor-pointer transition-all ${
            statusFilter === 'HELD_ESCROW' ? 'bg-amber-100/70 border-amber-400 ring-2 ring-amber-300' : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">Funds Held in Escrow</span>
            <Lock size={16} className="text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{formatCurrency(summary.heldEscrowTotal)}</div>
          <div className="text-[11px] text-amber-700 mt-0.5">{summary.heldEscrowCount || 0} orders awaiting confirmation</div>
        </div>

        <div
          onClick={() => setStatusFilter('OPEN')}
          className={`rounded-xl p-4 border shadow-sm cursor-pointer transition-all ${
            statusFilter === 'OPEN' ? 'bg-rose-100/70 border-rose-400 ring-2 ring-rose-300' : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-800">Open Quality/Weight Disputes</span>
            <AlertTriangle size={16} className="text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{summary.openDisputesCount || 0}</div>
          <div className="text-[11px] text-rose-700 mt-0.5">Quality grade or weight shortages</div>
        </div>

        <div
          onClick={() => setStatusFilter('RESOLVED')}
          className={`rounded-xl p-4 border shadow-sm cursor-pointer transition-all ${
            statusFilter === 'RESOLVED' ? 'bg-emerald-100/70 border-emerald-400 ring-2 ring-emerald-300' : 'bg-white border-slate-200 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">Released to Suppliers</span>
            <IndianRupee size={16} className="text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{formatCurrency(summary.releasedTotal)}</div>
          <div className="text-[11px] text-emerald-700 mt-0.5">{summary.releasedCount || 0} verified deliveries settled</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-800">Refunded to Buyers</span>
            <ShieldCheck size={16} className="text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">{formatCurrency(summary.refundedTotal)}</div>
          <div className="text-[11px] text-purple-700 mt-0.5">{summary.refundedCount || 0} buyer claims refunded</div>
        </div>
      </div>

      {/* ─── Filter Tabs & Search ──────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {[
            { key: 'OPEN', label: `Open Disputes (${summary.openDisputesCount || 0})`, activeCls: 'bg-rose-700 text-white' },
            { key: 'HELD_ESCROW', label: `Held Escrow Funds (${summary.heldEscrowCount || 0})`, activeCls: 'bg-amber-700 text-white' },
            { key: 'RESOLVED', label: 'Resolved Settlements', activeCls: 'bg-emerald-700 text-white' },
            { key: 'ALL', label: 'All Escrow Records', activeCls: 'bg-slate-800 text-white' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                statusFilter === tab.key ? `${tab.activeCls} shadow-sm` : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search order #, ticket #, buyer..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="form-input pl-8 py-1.5 text-xs w-full rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>
      </div>

      {/* ─── Escrow & Disputes Table ───────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-500">
            <RefreshCw size={24} className="animate-spin mx-auto mb-2 text-rose-600" />
            <p className="text-xs">Loading payment escrow ledger...</p>
          </div>
        ) : filteredDisputes.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            <CheckCircle size={32} className="mx-auto text-emerald-600 mb-2" />
            <p className="font-semibold text-sm">No records in this escrow view.</p>
            <p className="text-xs text-slate-400 mt-1">
              Buyer escrow holds and quality/weight disputes will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-4">Order / Ticket</th>
                  <th className="py-3 px-4">Commodity &amp; Parties</th>
                  <th className="py-3 px-4">Dispute Reason</th>
                  <th className="py-3 px-4">Escrow Amount &amp; State</th>
                  <th className="py-3 px-4">Order Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDisputes.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900">
                      <div>{d.orderNumber}</div>
                      <div className="text-[10px] font-mono text-slate-500 font-normal">
                        {d.ticketId || '—'} • {d.createdAt ? new Date(d.createdAt).toLocaleDateString('en-IN') : '—'}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">
                        {d.commodity || d.requirement?.cropName || '—'} ({d.totalQuantityKg != null ? `${d.totalQuantityKg} kg` : '—'})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {d.supplierName || '—'} ↔ {d.buyerName || d.buyer?.organizationName || d.buyer?.user?.name || '—'}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800">
                        {d.disputeReason || (d.escrowStatus === 'ESCROW_HELD' ? 'AWAITING DELIVERY CONFIRMATION' : '—')}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 mb-0.5">
                        {formatCurrency(d.agreedPriceTotal ?? d.payment?.totalAmount ?? 0)}
                      </div>
                      {getEscrowBadge(d.escrowStatus || d.payment?.status)}
                    </td>

                    <td className="py-3 px-4">{getStatusBadge(d.status)}</td>

                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDispute(d);
                          setArbitrationVerdict('SPLIT_SETTLEMENT');
                          setSplitBuyerPercent(25);
                          setOverrideEscrowStatus('');
                          setArbitrationRemarks('');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 ${
                          d.status === 'DISPUTED' || (d.escrowStatus || d.payment?.status) === 'ESCROW_HELD'
                            ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        <Scale size={13} />
                        {d.status === 'DISPUTED' ? 'Resolve Dispute' : 'Inspect Escrow'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ─── Focused Escrow & Quality/Weight Resolution Modal ──────────────── */}
      {selectedDispute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Scale size={20} className="text-rose-700" />
                  Escrow &amp; Dispute Dossier: {selectedDispute.orderNumber}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                  <span>
                    Escrow Value:{' '}
                    <strong className="text-amber-800">
                      {formatCurrency(selectedDispute.agreedPriceTotal ?? selectedDispute.payment?.totalAmount ?? 0)}
                    </strong>
                  </span>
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

            {/* Quality, Weight & Contract Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Building size={14} className="text-blue-700" /> Buyer &amp; Quality / Weight Claim
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                  <div className="font-bold text-slate-900">
                    {selectedDispute.buyerName || selectedDispute.buyer?.organizationName || selectedDispute.buyer?.user?.name || '—'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Reason: <strong>{selectedDispute.disputeReason || 'Escrow Held Until Delivery Confirmed'}</strong>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Contracted Weight: <strong>{selectedDispute.totalQuantityKg != null ? `${selectedDispute.totalQuantityKg} kg` : '—'}</strong>
                  </div>
                </div>
                {selectedDispute.disputeDescription && (
                  <div className="bg-white p-3 rounded-lg border border-rose-200 text-slate-700">
                    <span className="text-[10px] font-bold uppercase text-rose-700 block mb-1">
                      <FileText size={11} className="inline mr-1" /> Claim Notes
                    </span>
                    {selectedDispute.disputeDescription}
                  </div>
                )}
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Truck size={14} className="text-emerald-700" /> Supplier, Delivery &amp; Escrow Ref
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                  <div className="text-[11px] text-slate-500">Supplier: <strong>{selectedDispute.supplierName || '—'}</strong></div>
                  <div className="text-[11px] text-slate-500">
                    Carrier: <strong>{selectedDispute.delivery?.logistics?.companyName || '—'}</strong> ({selectedDispute.delivery?.vehicle?.vehicleNumber || '—'})
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    Escrow Ref: {selectedDispute.escrowDepositRef || '—'}
                  </div>
                </div>

                {selectedDispute.qualityAssaySummary && (
                  <div className="bg-white p-3 rounded-lg border border-slate-200 space-y-1 text-[11px]">
                    <div className="font-bold text-slate-800">Delivered Grade Assessment</div>
                    <div>
                      Assumed: <strong>{selectedDispute.qualityAssaySummary.assumedGrade}</strong> → Assigned:{' '}
                      <strong className="text-rose-700">{selectedDispute.qualityAssaySummary.assignedGrade}</strong>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Resolution Form if Disputed or Held in Escrow */}
            {selectedDispute.status === 'DISPUTED' ||
            ['ESCROW_HELD', 'DISPUTED'].includes(selectedDispute.escrowStatus || selectedDispute.payment?.status) ? (
              <form onSubmit={handleResolveDispute} className="p-4 rounded-xl border border-amber-300 bg-amber-50/40 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                    <Scale size={16} /> Escrow Resolution &amp; Financial Override
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">Recorded to Financial Override Log</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { value: 'SPLIT_SETTLEMENT', label: 'Pro-Rata Split', desc: 'Partial refund to Buyer & payout to Seller', icon: Sliders, cls: 'bg-amber-100/70 border-amber-500 ring-amber-300' },
                    { value: 'RESOLVED_FARMER', label: 'Release 100% to Seller', desc: 'Confirm quality/weight & release escrow', icon: CheckCircle, cls: 'bg-emerald-100/70 border-emerald-500 ring-emerald-300' },
                    { value: 'RESOLVED_BUYER', label: 'Refund 100% to Buyer', desc: 'Cancel & refund full escrow to Buyer', icon: XCircle, cls: 'bg-rose-100/70 border-rose-500 ring-rose-300' },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = arbitrationVerdict === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`p-3 rounded-xl border cursor-pointer transition-all ${
                          active ? `${opt.cls} ring-2` : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="verdict"
                          value={opt.value}
                          checked={active}
                          onChange={(e) => setArbitrationVerdict(e.target.value)}
                          className="sr-only"
                        />
                        <div className="font-bold text-slate-900 flex items-center gap-1.5">
                          <Icon size={14} /> {opt.label}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">{opt.desc}</div>
                      </label>
                    );
                  })}
                </div>

                {arbitrationVerdict === 'SPLIT_SETTLEMENT' && (
                  <div className="p-3.5 rounded-xl bg-white border border-amber-200 space-y-2">
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span>Pro-Rata Escrow Split:</span>
                      <span className="text-amber-800">
                        Buyer Refund: {splitBuyerPercent}% • Seller Payout: {100 - splitBuyerPercent}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="5"
                      max="95"
                      step="5"
                      value={splitBuyerPercent}
                      onChange={(e) => setSplitBuyerPercent(Number(e.target.value))}
                      className="w-full h-2 bg-slate-200 rounded-lg cursor-pointer accent-amber-700"
                    />
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="p-2 rounded bg-rose-50 border border-rose-200">
                        <span className="text-[10px] text-slate-500 block">Buyer Refund</span>
                        <span className="font-bold text-rose-800">
                          {formatCurrency(((selectedDispute.agreedPriceTotal ?? selectedDispute.payment?.totalAmount ?? 0) * splitBuyerPercent) / 100)}
                        </span>
                      </div>
                      <div className="p-2 rounded bg-emerald-50 border border-emerald-200 text-right">
                        <span className="text-[10px] text-slate-500 block">Seller Payout</span>
                        <span className="font-bold text-emerald-800">
                          {formatCurrency(((selectedDispute.agreedPriceTotal ?? selectedDispute.payment?.totalAmount ?? 0) * (100 - splitBuyerPercent)) / 100)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">Escrow Override (Optional)</label>
                    <select
                      value={overrideEscrowStatus}
                      onChange={(e) => setOverrideEscrowStatus(e.target.value)}
                      className="form-input text-xs w-full rounded-lg border border-slate-200 bg-white py-1.5 px-2"
                    >
                      <option value="">Auto-transition per verdict</option>
                      <option value="RELEASED">Force RELEASED (Pay Seller)</option>
                      <option value="REFUNDED">Force REFUNDED (Pay Buyer)</option>
                      <option value="ESCROW_HELD">Keep ESCROW_HELD</option>
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="text-xs font-semibold text-slate-700 block mb-1">Financial Override / Dispute Remarks</label>
                    <textarea
                      rows={2}
                      value={arbitrationRemarks}
                      onChange={(e) => setArbitrationRemarks(e.target.value)}
                      placeholder="Record quality/weight discrepancy findings or override reason..."
                      className="form-input text-xs w-full rounded-lg border border-slate-200 p-2"
                    />
                  </div>
                </div>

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
                    {actionLoading ? 'Executing...' : 'Execute Escrow Resolution'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle size={15} /> Escrow Settled
                </div>
                <p className="text-slate-700">
                  Verdict: <strong>{selectedDispute.arbitrationVerdict || selectedDispute.status}</strong> • Escrow State:{' '}
                  <strong>{selectedDispute.escrowStatus || selectedDispute.payment?.status || '—'}</strong>
                </p>
                <div className="text-[11px] text-slate-500 italic">Remarks: {selectedDispute.arbitrationRemarks || '—'}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
