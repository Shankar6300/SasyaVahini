import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Clock,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Scale,
  Ban,
  ArrowRight,
} from 'lucide-react';
import directOrderApi from '@/services/directOrderApi';
import OrderDiscussionRoom, { DIRECT_ORDER_STATUS_META } from '@/components/buyer/orders/OrderDiscussionRoom';
import QualityReportReviewModal from '@/components/buyer/orders/QualityReportReviewModal';
import { useToast } from '@/components/Toast';

const QUALITY_READY_STATUSES = [
  'QUALITY_REPORT_SUBMITTED',
  'QUALITY_UNDER_REVIEW',
  'ESCROW_PAYMENT_PENDING',
];

const ELIGIBLE_QUALITY_REVIEW_STATUSES = [
  'AGREEMENT_CONFIRMED',
  ...QUALITY_READY_STATUSES,
  'ESCROW_FUNDED',
  'QUALITY_REJECTED',
  'DISPUTED',
];

const STATUS_TABS = [
  { id: 'ALL', label: 'All Requests', match: () => true },
  { id: 'PENDING_FARMER_RESPONSE', label: 'Pending Farmer', match: (o) => o.status === 'PENDING_FARMER_RESPONSE' },
  { id: 'AWAITING_BUYER_CONFIRMATION', label: 'Awaiting Buyer', match: (o) => o.status === 'AWAITING_BUYER_CONFIRMATION' },
  { id: 'QUALITY_READY', label: 'Quality Ready', match: (o) => QUALITY_READY_STATUSES.includes(o.status) },
];

function formatShortCountdown(expiresAt, serverOffsetMs, isActive) {
  if (!isActive || !expiresAt) return null;
  const remaining = Math.max(0, Math.floor((new Date(expiresAt).getTime() - (Date.now() + serverOffsetMs)) / 1000));
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  return {
    remaining,
    label: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
  };
}

/**
 * OrderRequestsPage — Version 2 Phase 3 Buyer Order Requests & Tracking Workspace
 */
export default function OrderRequestsPage({
  selectedOrderId,
  onSelectOrder,
  onBackToList,
  onOpenDirectDelivery,
  onBrowseMarketplace,
}) {
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [, setTickCounter] = useState(0);
  const [cancellingId, setCancellingId] = useState(null);
  const [reviewOrderId, setReviewOrderId] = useState(null);

  const loadOrders = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        else setRefreshing(true);

        const res = await directOrderApi.getOrderRequests({});
        if (res?.serverTime) {
          setServerOffsetMs(new Date(res.serverTime).getTime() - Date.now());
        }
        setOrders(Array.isArray(res?.orders) ? res.orders : []);
      } catch (err) {
        toastRef.current?.error?.(err?.response?.data?.error?.message || 'Failed to load direct order requests.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!selectedOrderId) {
      loadOrders(false);
    }
  }, [selectedOrderId, loadOrders]);

  // 1-second timer tick for live countdown badges + 10s backend refresh while viewing list
  useEffect(() => {
    if (selectedOrderId) return undefined;
    const t = setInterval(() => setTickCounter((n) => n + 1), 1000);
    const p = setInterval(() => loadOrders(true), 10000);

    return () => {
      clearInterval(t);
      clearInterval(p);
    };
  }, [selectedOrderId, loadOrders]);

  if (selectedOrderId) {
    return (
      <OrderDiscussionRoom
        orderId={selectedOrderId}
        onBack={() => {
          onBackToList?.();
          loadOrders(true);
        }}
        onReturnMarketplace={onBrowseMarketplace}
        onOpenDirectDelivery={onOpenDirectDelivery}
      />
    );
  }

  const handleCancel = async (orderId) => {
    setCancellingId(orderId);
    try {
      await directOrderApi.cancelOrderRequest(orderId, 'Cancelled from buyer order requests page');
      toast?.info?.('Order request cancelled and reserved stock released.');
      await loadOrders(true);
    } catch (err) {
      toast?.error?.(err?.response?.data?.error?.message || 'Could not cancel request.');
    } finally {
      setCancellingId(null);
    }
  };

  const activeTabConfig = STATUS_TABS.find((t) => t.id === statusFilter) || STATUS_TABS[0];
  const filteredOrders = orders.filter(activeTabConfig.match);

  return (
    <div className="space-y-5 buyer-animate-in">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-[#DDE5DC] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-black text-[#202820]">Direct Order Requests</h1>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#245C43] border border-emerald-200">
              Phase 3 · 15-Min Soft Lock
            </span>
          </div>
          <p className="text-xs text-[#68736B] mt-1">
            Track farmer responses, monitor 15-minute soft reservations, negotiate terms in the Discussion Room, and confirm final agreements.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadOrders(true)}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-xl border border-[#DDE5DC] bg-white text-xs font-bold text-[#202820] flex items-center gap-1.5 hover:bg-slate-50"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
          <button
            type="button"
            onClick={onBrowseMarketplace}
            className="px-4 py-2 rounded-xl bg-[#245C43] hover:bg-[#173F30] text-white text-xs font-bold flex items-center gap-1.5"
          >
            <span>Browse Marketplace</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap items-center gap-2 pb-1">
        {STATUS_TABS.map((tab) => {
          const count = orders.filter(tab.match).length;
          const isActive = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                isActive
                  ? 'bg-[#245C43] text-white border-[#245C43]'
                  : 'bg-white text-[#68736B] border-[#DDE5DC] hover:text-[#202820]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-[#F0F4F0] text-[#245C43]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Requests List */}
      {loading ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-[#DDE5DC]">
          <Loader2 size={28} className="animate-spin mx-auto text-[#245C43] mb-2" />
          <p className="text-xs font-semibold text-[#68736B]">Loading your order requests...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-[#DDE5DC] space-y-3">
          <Scale size={36} className="mx-auto text-[#245C43]/60" />
          <h3 className="text-sm font-black text-[#202820]">
            {statusFilter === 'ALL'
              ? 'No Direct Order Requests Found'
              : `No Orders in "${activeTabConfig.label}"`}
          </h3>
          <p className="text-xs text-[#68736B] max-w-md mx-auto">
            {statusFilter === 'ALL' ? (
              <>
                Select a verified crop listing in the marketplace or comparison view and click <strong>Request Order</strong> to start negotiating directly with a farmer.
              </>
            ) : (
              <>
                There are currently no real order requests in <strong>{activeTabConfig.label}</strong>. Switch to <strong>All Requests</strong> or explore the marketplace to create a new request.
              </>
            )}
          </p>
          {statusFilter === 'ALL' ? (
            <button
              type="button"
              onClick={onBrowseMarketplace}
              className="px-4 py-2 rounded-xl bg-[#245C43] text-white text-xs font-bold"
            >
              Explore Location-First Marketplace
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className="px-4 py-2 rounded-xl border border-[#245C43] text-[#245C43] hover:bg-[#E8F0E8] text-xs font-bold"
            >
              View All Requests ({orders.length})
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((ord) => {
            const meta = DIRECT_ORDER_STATUS_META[ord.status] || {
              label: ord.status,
              badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
            };
            const isActiveLock =
              ord.reservation?.status === 'ACTIVE' &&
              !['AGREEMENT_CONFIRMED', 'REJECTED', 'CANCELLED', 'RESERVATION_EXPIRED'].includes(ord.status);
            const countdown = formatShortCountdown(ord.reservation?.expiresAt, serverOffsetMs, isActiveLock);
            const canOpenDiscussion =
              [
                'ACCEPTED',
                'DISCUSSION_IN_PROGRESS',
                'AWAITING_BUYER_CONFIRMATION',
                'AWAITING_FARMER_CONFIRMATION',
                'AGREEMENT_CONFIRMED',
                'QUALITY_REPORT_SUBMITTED',
                'QUALITY_UNDER_REVIEW',
                'ESCROW_PAYMENT_PENDING',
                'ESCROW_FUNDED',
                'QUALITY_REJECTED',
                'DISPUTED',
              ].includes(ord.status);

            return (
              <article
                key={ord.id}
                className="bg-white border border-[#DDE5DC] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#68736B]">{ord.requestNumber}</span>
                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    {countdown && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        <Clock size={11} /> Lock: {countdown.label}
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-black text-[#202820]">
                    {ord.cropName} · {ord.requestedQty} {ord.unit}
                  </h3>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#68736B]">
                    <span>
                      Supplier: <strong className="text-[#202820]">{ord.supplierName}</strong>
                    </span>
                    <span>
                      Grade: <strong className="text-[#202820]">{String(ord.negotiation?.negotiatedGrade || ord.preferredGrade).replace('GRADE_', 'Grade ')}</strong>
                    </span>
                    <span>
                      Rate:{' '}
                      <strong className="text-[#245C43]">
                        ₹{ord.negotiation?.lockedUnitPrice ?? ord.negotiation?.latestTerms?.unitPrice ?? ord.proposedUnitPrice}/{ord.unit}
                      </strong>
                    </span>
                    <span>
                      Created: {new Date(ord.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>

                  {ord.rejectionReason && (
                    <p className="text-xs text-rose-700 font-semibold flex items-center gap-1.5 pt-1">
                      <AlertCircle size={13} /> Rejection reason: {ord.rejectionReason}
                    </p>
                  )}

                  {ord.status === 'AGREEMENT_CONFIRMED' && (
                    <p className="text-xs text-emerald-800 font-bold flex items-center gap-1.5 pt-1">
                      <ShieldCheck size={14} /> Confirmed Total: ₹{Number(ord.negotiation?.lockedTotalAmount || 0).toLocaleString('en-IN')}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                  {onOpenDirectDelivery && ['ESCROW_HELD', 'PICKUP_RELEASED', 'COMPLETED', 'DISPUTE_FROZEN'].includes(ord.escrowStatus || '') && (
                    <button
                      type="button"
                      onClick={() => onOpenDirectDelivery(ord.id)}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                    >
                      Open Delivery & Tracking
                    </button>
                  )}
                  {ord.qualityReportId && ELIGIBLE_QUALITY_REVIEW_STATUSES.includes(ord.status) && (
                    <button
                      type="button"
                      onClick={() => setReviewOrderId(ord.id)}
                      className="px-3.5 py-2 rounded-xl border border-[#245C43] bg-emerald-50 hover:bg-emerald-100 text-[#245C43] text-xs font-bold"
                    >
                      Review Quality Report
                    </button>
                  )}
                  {canOpenDiscussion ? (
                    <button
                      type="button"
                      onClick={() => onSelectOrder?.(ord.id)}
                      className="px-4 py-2 rounded-xl bg-[#245C43] hover:bg-[#173F30] text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <MessageSquare size={14} />
                      <span>Open Discussion Room</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectOrder?.(ord.id)}
                      className="px-3.5 py-2 rounded-xl border border-[#DDE5DC] bg-[#F8FAF8] hover:bg-slate-100 text-[#202820] text-xs font-bold"
                    >
                      View Details
                    </button>
                  )}

                  {isActiveLock && (
                    <button
                      type="button"
                      onClick={() => handleCancel(ord.id)}
                      disabled={cancellingId === ord.id}
                      className="px-3 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold flex items-center gap-1"
                    >
                      <Ban size={12} /> {cancellingId === ord.id ? 'Cancelling...' : 'Cancel'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {reviewOrderId && (
        <QualityReportReviewModal
          isOpen={Boolean(reviewOrderId)}
          onClose={() => setReviewOrderId(null)}
          orderId={reviewOrderId}
          onStatusUpdated={() => loadOrders(true)}
        />
      )}
    </div>
  );
}
