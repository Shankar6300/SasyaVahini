import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ChevronLeft,
  Clock,
  MessageSquare,
  Send,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ShieldCheck,
  Edit3,
  Loader2,
  Lock,
  ArrowRight,
  Ban,
} from 'lucide-react';
import directOrderApi from '@/services/directOrderApi';
import QualityReportReviewModal from './QualityReportReviewModal';
import { useToast } from '@/components/Toast';

export const DIRECT_ORDER_STATUS_META = {
  PENDING_FARMER_RESPONSE: {
    label: 'Pending Farmer Response',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  ACCEPTED: {
    label: 'Accepted — Ready for Discussion',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  REJECTED: {
    label: 'Rejected by Farmer',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  DISCUSSION_IN_PROGRESS: {
    label: 'Discussion in Progress',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  AWAITING_BUYER_CONFIRMATION: {
    label: 'Awaiting Buyer Confirmation',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  AWAITING_FARMER_CONFIRMATION: {
    label: 'Awaiting Farmer Confirmation',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
  },
  AGREEMENT_CONFIRMED: {
    label: 'Agreement Confirmed',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  QUALITY_REPORT_SUBMITTED: {
    label: 'Quality Report Available',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  QUALITY_UNDER_REVIEW: {
    label: 'Quality Report Under Review',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  ESCROW_PAYMENT_PENDING: {
    label: 'Escrow Payment Pending',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  ESCROW_FUNDED: {
    label: 'Escrow Funded',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  DELIVERY_PARTNER_REQUESTED: {
    label: 'Delivery Partner Requested',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  DRIVER_ASSIGNED: {
    label: 'Driver Assigned',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  PICKUP_SCHEDULED: {
    label: 'Pickup Scheduled',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  PICKED_UP: {
    label: 'Pickup Completed',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  IN_TRANSIT: {
    label: 'Order In Transit',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
  },
  REACHED_DELIVERY_LOCATION: {
    label: 'Reached Delivery Location',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
  },
  DELIVERED: {
    label: 'Delivered & OTP Verified',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  COMPLETED: {
    label: 'Completed & Settled',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  DELAYED: {
    label: 'Delivery Delayed',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  DELIVERY_FAILED: {
    label: 'Delivery Attempt Failed',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  QUALITY_REJECTED: {
    label: 'Quality Rejected',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  DISPUTED: {
    label: 'Dispute Raised',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  CANCELLED: {
    label: 'Cancelled',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
  },
  RESERVATION_EXPIRED: {
    label: 'Reservation Expired',
    badgeClass: 'bg-red-50 text-red-800 border-red-200',
  },
};

function formatCountdown(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function generateClientMessageId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `msg-${crypto.randomUUID()}`;
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * OrderDiscussionRoom — Version 2 Phase 3 Buyer Discussion, Negotiation & Final Agreement UI
 */
export default function OrderDiscussionRoom({ orderId, onBack, onReturnMarketplace, onOpenDirectDelivery }) {
  const toast = useToast();

  const [order, setOrder] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Synchronized server countdown state
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  // Chat composer
  const [messageInput, setMessageInput] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const clientMsgIdRef = useRef(generateClientMessageId());

  // Revise terms composer
  const [showTermsEditor, setShowTermsEditor] = useState(false);
  const [freightEstimate, setFreightEstimate] = useState(null);
  const [termsDraft, setTermsDraft] = useState({
    grade: 'GRADE_A',
    unitPrice: '',
    quantity: '',
    logisticsCharges: '',
    packaging: '',
    loadingArrangements: '',
    pickupWindow: '',
    logisticsCoordination: '',
    notes: '',
  });
  const [submittingTerms, setSubmittingTerms] = useState(false);

  // Confirmation & Cancel state
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showQualityModal, setShowQualityModal] = useState(false);

  const syncFromPayload = useCallback((payload) => {
    const o = payload?.order || payload;
    if (!o) return;
    setOrder(o);
    if (Array.isArray(payload?.messages)) {
      setMessages(payload.messages);
    } else if (Array.isArray(o.messages)) {
      setMessages(o.messages);
    }

    const serverTimeIso = payload?.serverTime || o.reservation?.serverTime;
    if (serverTimeIso) {
      const offset = new Date(serverTimeIso).getTime() - Date.now();
      setServerOffsetMs(offset);
    }
    if (o.reservation?.remainingSeconds != null) {
      setRemainingSeconds(o.reservation.remainingSeconds);
    }

    const lt = o.negotiation?.latestTerms || {};
    const resolvedFreight = payload?.freightEstimate || o.freightEstimate || null;
    setFreightEstimate(resolvedFreight);

    const resolvedLogisticsFee =
      lt.logisticsCharges ??
      payload?.logisticsCharges ??
      o.logisticsCharges ??
      resolvedFreight?.estimatedLogisticsFee ??
      '';

    setTermsDraft((prev) => ({
      ...prev,
      grade: lt.grade || o.preferredGrade || 'GRADE_A',
      unitPrice: String(lt.unitPrice ?? o.proposedUnitPrice ?? ''),
      quantity: String(lt.quantity ?? o.requestedQty ?? ''),
      logisticsCharges: resolvedLogisticsFee !== '' && resolvedLogisticsFee != null ? String(resolvedLogisticsFee) : '',
      packaging: lt.packaging ?? o.packagingRequirements ?? '',
      loadingArrangements: lt.loadingArrangements ?? o.loadingExpectations ?? '',
      pickupWindow: lt.pickupWindow ?? o.schedulingPreference ?? '',
      logisticsCoordination: lt.logisticsCoordination ?? '',
      notes: lt.notes ?? '',
    }));
  }, []);

  const fetchDiscussion = useCallback(
    async (silent = false) => {
      if (!orderId) return;
      try {
        if (!silent) setLoading(true);
        else setRefreshing(true);
        setError('');
        const data = await directOrderApi.getOrderMessages(orderId);
        syncFromPayload(data);
      } catch (err) {
        const msg =
          err?.response?.data?.error?.message ||
          err?.message ||
          'Failed to load order discussion room.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orderId, syncFromPayload],
  );

  useEffect(() => {
    fetchDiscussion(false);
  }, [fetchDiscussion]);

  // Controlled 5-second backend polling while order is active
  useEffect(() => {
    if (!orderId || !order) return undefined;
    const isTerminal = ['REJECTED', 'CANCELLED', 'RESERVATION_EXPIRED', 'AGREEMENT_CONFIRMED'].includes(order.status);
    if (isTerminal) return undefined;

    const poll = setInterval(() => {
      fetchDiscussion(true);
    }, 5000);
    return () => clearInterval(poll);
  }, [orderId, order, fetchDiscussion]);

  // Live 1-second server-synchronized reservation countdown ticker
  useEffect(() => {
    if (!order?.reservation?.expiresAt) return undefined;
    if (order.reservation.status !== 'ACTIVE' || order.status === 'AGREEMENT_CONFIRMED') {
      setRemainingSeconds(0);
      return undefined;
    }

    const tick = () => {
      const serverNowMs = Date.now() + serverOffsetMs;
      const expMs = new Date(order.reservation.expiresAt).getTime();
      const secs = Math.max(0, Math.floor((expMs - serverNowMs) / 1000));
      setRemainingSeconds(secs);
      if (secs === 0 && order.status !== 'RESERVATION_EXPIRED') {
        fetchDiscussion(true);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [order, serverOffsetMs, fetchDiscussion]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const trimmed = messageInput.trim();
    if (!trimmed || sendingMsg) return;
    if (trimmed.length > 2000) {
      toast?.error?.('Message cannot exceed 2000 characters.');
      return;
    }

    setSendingMsg(true);
    try {
      await directOrderApi.sendOrderMessage(orderId, {
        message: trimmed,
        clientMessageId: clientMsgIdRef.current,
      });
      setMessageInput('');
      clientMsgIdRef.current = generateClientMessageId();
      await fetchDiscussion(true);
    } catch (err) {
      toast?.error?.(err?.response?.data?.error?.message || 'Could not send message.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleProposeTerms = async (e) => {
    e.preventDefault();
    if (submittingTerms || !order) return;

    const unitPriceNum = Number(termsDraft.unitPrice);
    const qtyNum = Number(termsDraft.quantity);
    if (!Number.isFinite(unitPriceNum) || unitPriceNum <= 0) {
      toast?.error?.('Enter a valid positive unit price.');
      return;
    }
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      toast?.error?.('Enter a valid positive quantity.');
      return;
    }
    let logisticsChargesNum;
    if (termsDraft.logisticsCharges !== '' && termsDraft.logisticsCharges != null) {
      logisticsChargesNum = Number(termsDraft.logisticsCharges);
      if (!Number.isFinite(logisticsChargesNum) || logisticsChargesNum < 0) {
        toast?.error?.('Enter a valid non-negative logistics fee.');
        return;
      }
    }

    setSubmittingTerms(true);
    try {
      await directOrderApi.proposeOrderTerms(orderId, {
        grade: termsDraft.grade,
        unitPrice: unitPriceNum,
        quantity: qtyNum,
        ...(logisticsChargesNum !== undefined ? { logisticsCharges: logisticsChargesNum } : {}),
        packaging: termsDraft.packaging,
        loadingArrangements: termsDraft.loadingArrangements,
        pickupWindow: termsDraft.pickupWindow,
        logisticsCoordination: termsDraft.logisticsCoordination,
        notes: termsDraft.notes,
        expectedTermsVersion: order.negotiation?.termsVersion,
      });
      setShowTermsEditor(false);
      toast?.success?.('Revised terms proposed. Previous single-party confirmations reset.');
      await fetchDiscussion(true);
    } catch (err) {
      toast?.error?.(err?.response?.data?.error?.message || 'Failed to propose revised terms.');
    } finally {
      setSubmittingTerms(false);
    }
  };

  const handleConfirmAgreement = async () => {
    if (confirming || !order) return;
    setConfirming(true);
    try {
      const updated = await directOrderApi.confirmOrderAgreement(orderId, {
        termsVersion: order.negotiation?.termsVersion,
      });
      if (updated?.status === 'AGREEMENT_CONFIRMED') {
        toast?.success?.('Agreement Confirmed by both Buyer and Farmer!');
      } else {
        toast?.info?.('Buyer confirmation recorded. Awaiting Farmer confirmation.');
      }
      await fetchDiscussion(true);
    } catch (err) {
      toast?.error?.(err?.response?.data?.error?.message || 'Could not confirm final agreement.');
    } finally {
      setConfirming(false);
    }
  };

  const handleCancelRequest = async () => {
    if (cancelling || !order) return;
    setCancelling(true);
    try {
      await directOrderApi.cancelOrderRequest(orderId, 'Cancelled by buyer from Discussion Room');
      toast?.info?.('Order request cancelled and soft inventory lock released.');
      await fetchDiscussion(true);
    } catch (err) {
      toast?.error?.(err?.response?.data?.error?.message || 'Could not cancel order request.');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="p-10 text-center bg-white rounded-2xl border border-[#DDE5DC]">
        <Loader2 size={28} className="animate-spin mx-auto text-[#245C43] mb-2" />
        <p className="text-xs font-semibold text-[#68736B]">Loading Order Discussion Room...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="p-8 bg-white rounded-2xl border border-red-200 text-center space-y-3">
        <AlertCircle size={28} className="mx-auto text-red-600" />
        <p className="text-sm font-bold text-red-900">{error || 'Order request not found.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-xl bg-[#245C43] text-white text-xs font-bold"
        >
          Back to Order Requests
        </button>
      </div>
    );
  }

  const statusMeta = DIRECT_ORDER_STATUS_META[order.status] || {
    label: order.status,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  };
  const isExpired = order.status === 'RESERVATION_EXPIRED' || remainingSeconds === 0 && order.reservation?.status === 'ACTIVE' && order.status !== 'AGREEMENT_CONFIRMED';
  const canDiscuss =
    ['ACCEPTED', 'DISCUSSION_IN_PROGRESS', 'AWAITING_BUYER_CONFIRMATION', 'AWAITING_FARMER_CONFIRMATION'].includes(order.status) &&
    !isExpired;
  const negotiation = order.negotiation || {};
  const latestTerms = negotiation.latestTerms || {};
  const previousTerms = negotiation.previousTerms || null;
  const buyerConfirmedCurrent =
    Boolean(negotiation.isAgreedByBuyer) && negotiation.buyerAgreedVersion === negotiation.termsVersion;
  const farmerConfirmedCurrent =
    Boolean(negotiation.isAgreedByFarmer) && negotiation.farmerAgreedVersion === negotiation.termsVersion;
  const effectiveFreight = freightEstimate || order.freightEstimate || null;
  const agreedLogisticsFee =
    latestTerms.logisticsCharges ?? order.logisticsCharges ?? effectiveFreight?.logisticsCharges ?? null;
  const displayLogisticsFee = agreedLogisticsFee ?? effectiveFreight?.estimatedLogisticsFee ?? null;
  const logisticsDistanceKm = effectiveFreight?.distanceKm ?? order.logisticsDistanceKm ?? null;
  const produceSubtotal =
    Math.round(
      Number(latestTerms.quantity ?? order.requestedQty) *
        Number(latestTerms.unitPrice ?? order.proposedUnitPrice) *
        100,
    ) / 100;

  return (
    <div className="space-y-5 buyer-animate-in">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#245C43] hover:underline"
        >
          <ChevronLeft size={15} /> Back to Order Requests
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchDiscussion(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DDE5DC] bg-white text-xs font-semibold text-[#202820] hover:bg-slate-50"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh State
          </button>
          {!['REJECTED', 'CANCELLED', 'RESERVATION_EXPIRED', 'AGREEMENT_CONFIRMED'].includes(order.status) && (
            <button
              type="button"
              onClick={handleCancelRequest}
              disabled={cancelling}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100"
            >
              <Ban size={13} /> {cancelling ? 'Cancelling...' : 'Cancel Request'}
            </button>
          )}
        </div>
      </div>

      {/* Authoritative 15-Min Reservation Banner */}
      {isExpired ? (
        <div role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-red-900">
            <AlertTriangle size={20} className="text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-black">15-Minute Soft Reservation Expired</h3>
              <p className="text-xs text-red-800">
                The reservation window elapsed and locked stock was released back to the marketplace. Confirmation and edits are disabled.
              </p>
            </div>
          </div>
          {onReturnMarketplace && (
            <button
              type="button"
              onClick={onReturnMarketplace}
              className="px-3.5 py-2 rounded-xl bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <span>Submit New Request from Marketplace</span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>
      ) : [
          'AGREEMENT_CONFIRMED',
          'QUALITY_REPORT_SUBMITTED',
          'QUALITY_UNDER_REVIEW',
          'ESCROW_PAYMENT_PENDING',
          'ESCROW_FUNDED',
          'DELIVERY_PARTNER_REQUESTED',
          'DRIVER_ASSIGNED',
          'PICKUP_SCHEDULED',
          'PICKED_UP',
          'IN_TRANSIT',
          'REACHED_DELIVERY_LOCATION',
          'DELIVERED',
          'COMPLETED',
          'DELAYED',
          'DELIVERY_FAILED',
          'QUALITY_REJECTED',
          'DISPUTED',
        ].includes(order.status) ? (
        <div className="p-4 rounded-2xl bg-emerald-100 border border-emerald-300 flex flex-wrap items-center justify-between gap-3 text-emerald-950">
          <div className="flex items-start gap-2.5">
            <ShieldCheck size={22} className="text-emerald-800 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-black">
                {order.status === 'ESCROW_FUNDED' || ['ESCROW_HELD', 'PICKUP_RELEASED', 'COMPLETED'].includes(order.escrowStatus || '')
                  ? 'Payment Secured in Escrow — Eligible for Next Delivery Workflow'
                  : order.status === 'DISPUTED' || order.status === 'QUALITY_REJECTED'
                  ? 'Dispute Active — Escrow Protected'
                  : 'Final Agreement Confirmed by Both Parties'}
              </h3>
              <p className="text-xs">
                Locked: <strong>{negotiation.agreedQuantityKg} kg</strong> ({negotiation.negotiatedGrade?.replace('GRADE_', 'Grade ')}) at{' '}
                <strong>₹{negotiation.lockedUnitPrice}/{order.unit}</strong> · Total Value:{' '}
                <strong>₹{Number(negotiation.lockedTotalAmount || 0).toLocaleString('en-IN')}</strong>.
                {order.qualityReportId ? ' Farm-gate quality report is ready for review.' : ' Awaiting farm-gate quality inspection submission.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {onOpenDirectDelivery && ['ESCROW_HELD', 'PICKUP_RELEASED', 'COMPLETED', 'DISPUTE_FROZEN'].includes(order.escrowStatus || '') && (
              <button
                type="button"
                onClick={() => onOpenDirectDelivery(order.id)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
              >
                Open Delivery & OTP
              </button>
            )}
            {order.qualityReportId && (
              <button
                type="button"
                onClick={() => setShowQualityModal(true)}
                className="px-4 py-2 rounded-xl bg-[#245C43] hover:bg-[#173F30] text-white text-xs font-bold"
              >
                {order.escrowStatus === 'ESCROW_HELD' ? 'View Quality & Escrow' : 'Review Quality Report'}
              </button>
            )}
            <span className="px-3 py-1 rounded-full bg-white text-emerald-900 border border-emerald-300 text-xs font-black">
              {statusMeta.label}
            </span>
          </div>
        </div>
      ) : order.status === 'REJECTED' ? (
        <div role="alert" className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-3 text-rose-900">
          <div>
            <h3 className="text-sm font-black">Farmer Declined Order Request</h3>
            <p className="text-xs mt-0.5">
              Reason: <strong>{order.rejectionReason || 'Farmer declined this request'}</strong>. Inventory reservation has been released.
            </p>
          </div>
          {onReturnMarketplace && (
            <button
              type="button"
              onClick={onReturnMarketplace}
              className="px-3.5 py-2 rounded-xl bg-[#245C43] text-white text-xs font-bold"
            >
              Browse Marketplace
            </button>
          )}
        </div>
      ) : (
        <div className="p-3.5 rounded-2xl bg-[#F8FAF8] border border-[#DDE5DC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#202820]">
            <Clock size={16} className={remainingSeconds < 180 ? 'text-amber-600' : 'text-[#245C43]'} />
            <span>
              <strong>15-Min Soft Inventory Lock Remaining:</strong>{' '}
              <span data-testid="reservation-countdown" className="font-mono font-black text-sm text-[#245C43]">
                {formatCountdown(remainingSeconds)}
              </span>{' '}
              (holding {order.reservation?.reservedQtyKg} kg)
            </span>
          </div>
          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${statusMeta.badgeClass}`}>
            {statusMeta.label}
          </span>
        </div>
      )}

      {/* A. Order Summary */}
      <section aria-label="Order Summary" className="bg-white border border-[#DDE5DC] rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DDE5DC]">
          <div>
            <span className="text-[11px] font-mono text-[#68736B]">{order.requestNumber}</span>
            <h2 className="text-base font-black text-[#202820]">
              {order.cropName} — Discussion & Agreement Room
            </h2>
          </div>
          <span className={`text-xs font-bold px-3 py-1 rounded-full border ${statusMeta.badgeClass}`}>
            {statusMeta.label}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 pt-3 text-xs">
          <div>
            <span className="text-[10px] text-[#68736B] block">Farmer / FPO</span>
            <strong className="text-[#202820]">{order.supplierName}</strong>
          </div>
          <div>
            <span className="text-[10px] text-[#68736B] block">Buyer</span>
            <strong className="text-[#202820]">{order.buyer?.name}</strong>
          </div>
          <div>
            <span className="text-[10px] text-[#68736B] block">Requested Qty</span>
            <strong className="text-[#202820]">{order.requestedQty} {order.unit}</strong>
          </div>
          <div>
            <span className="text-[10px] text-[#68736B] block">Initial Grade</span>
            <strong className="text-[#202820]">{order.preferredGrade?.replace('GRADE_', 'Grade ')}</strong>
          </div>
          <div>
            <span className="text-[10px] text-[#68736B] block">Initial Proposed Rate</span>
            <strong className="text-[#202820]">₹{order.proposedUnitPrice}/{order.unit}</strong>
          </div>
          <div>
            <span className="text-[10px] text-[#68736B] block">Delivery Location</span>
            <span className="text-[#202820] truncate block">{order.deliveryAddressText || 'Saved Address'}</span>
          </div>
        </div>
      </section>

      {/* Main 2-Column Discussion + Terms Confirmation Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* B. Discussion Messages Column */}
        <section
          aria-label="Discussion Messages"
          className="lg:col-span-7 bg-white border border-[#DDE5DC] rounded-2xl flex flex-col overflow-hidden"
        >
          <div className="p-4 border-b border-[#DDE5DC] flex items-center justify-between bg-[#F8FAF8]">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#245C43] flex items-center gap-1.5">
              <MessageSquare size={15} /> Order Discussion Thread ({messages.length})
            </h3>
            {order.status === 'PENDING_FARMER_RESPONSE' && (
              <span className="text-[11px] font-semibold text-amber-800">
                Waiting for farmer acceptance before chatting
              </span>
            )}
          </div>

          <div className="p-4 space-y-3 max-h-[460px] overflow-y-auto flex-1 bg-[#FAFBF9]">
            {messages.length === 0 ? (
              <p className="text-xs text-center text-[#68736B] py-10">
                No discussion messages yet.
              </p>
            ) : (
              messages.map((m) => {
                const isBuyer = m.senderRole === 'BUYER';
                const isSystem = m.senderRole === 'SYSTEM';
                return (
                  <div
                    key={m.id}
                    className={`p-3 rounded-xl border text-xs ${
                      isSystem
                        ? 'bg-slate-50 border-slate-200 text-slate-700'
                        : isBuyer
                        ? 'bg-emerald-50/70 border-emerald-200 ml-4'
                        : 'bg-white border-[#DDE5DC] mr-4'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1.5">
                        <strong className="text-[#202820]">{m.senderName}</strong>
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-white border border-[#DDE5DC] text-[#245C43]">
                          {m.senderRole}
                        </span>
                      </div>
                      <span className="text-[10px] text-[#68736B]">
                        {new Date(m.createdAt).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-[#202820] leading-relaxed">{m.message}</p>
                    {m.proposedTermsJson && (
                      <div className="mt-2 pt-1.5 border-t border-[#DDE5DC]/70 text-[10px] text-[#68736B]">
                        Terms snapshot v{m.termsVersion}: {m.proposedTermsJson.quantity} {m.proposedTermsJson.unit || order.unit} ·{' '}
                        {String(m.proposedTermsJson.grade || '').replace('GRADE_', 'Grade ')} @ ₹{m.proposedTermsJson.unitPrice}/{m.proposedTermsJson.unit || order.unit}
                        {m.proposedTermsJson.logisticsCharges != null && (
                          <> · Logistics ₹{Number(m.proposedTermsJson.logisticsCharges).toLocaleString('en-IN')}</>
                        )}
                      </div>
                    )}
                    {(m.isAgreedByBuyer || m.isAgreedByFarmer) && (
                      <div className="mt-1.5 flex items-center gap-2 text-[10px] font-bold">
                        {m.isAgreedByBuyer && <span className="text-emerald-700">✓ Buyer Confirmed</span>}
                        {m.isAgreedByFarmer && <span className="text-emerald-700">✓ Farmer Confirmed</span>}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <form onSubmit={handleSendMessage} className="p-3 border-t border-[#DDE5DC] bg-white flex gap-2">
            <input
              type="text"
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              disabled={!canDiscuss || sendingMsg}
              placeholder={
                canDiscuss
                  ? 'Discuss packaging, loading expectations, pickup window, or pricing...'
                  : 'Messaging is disabled until request is accepted and active'
              }
              maxLength={2000}
              className="flex-1 px-3 py-2 text-xs border border-[#DDE5DC] rounded-xl focus:outline-none focus:border-[#245C43] disabled:bg-slate-50"
            />
            <button
              type="submit"
              disabled={!canDiscuss || sendingMsg || !messageInput.trim()}
              className="px-4 py-2 rounded-xl bg-[#245C43] hover:bg-[#173F30] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Send size={13} />
              <span>{sendingMsg ? 'Sending...' : 'Send'}</span>
            </button>
          </form>
        </section>

        {/* C & D. Final Terms Negotiation & Dual Confirmation Column */}
        <section
          aria-label="Final Terms and Confirmation"
          className="lg:col-span-5 space-y-4"
        >
          {/* Current Proposed Terms Card */}
          <div className="bg-white border border-[#DDE5DC] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DDE5DC]">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-[#245C43]">
                  C. Final Negotiated Terms (v{negotiation.termsVersion})
                </h3>
                <span className="text-[10px] text-[#68736B]">
                  Latest proposal by: <strong>{negotiation.lastProposedBy || 'BUYER'}</strong>
                </span>
              </div>
              {canDiscuss && (
                <button
                  type="button"
                  onClick={() => setShowTermsEditor((v) => !v)}
                  className="text-xs font-bold text-[#245C43] hover:bg-[#F8FAF8] px-2.5 py-1 rounded-lg border border-[#DDE5DC] flex items-center gap-1"
                >
                  <Edit3 size={12} /> {showTermsEditor ? 'Cancel Edit' : 'Propose Terms'}
                </button>
              )}
            </div>

            {/* Previous vs Proposed Comparison if Farmer or Buyer Revised Terms */}
            {previousTerms && negotiation.termsVersion > 1 && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 space-y-1">
                <strong className="block">Previous Terms (v{previousTerms.version}) vs Proposed (v{negotiation.termsVersion}):</strong>
                <div>
                  Rate: <span className="line-through">₹{previousTerms.unitPrice}</span> →{' '}
                  <strong>₹{latestTerms.unitPrice}/{order.unit}</strong> · Qty:{' '}
                  <span className="line-through">{previousTerms.quantity}</span> →{' '}
                  <strong>{latestTerms.quantity} {order.unit}</strong> · Grade:{' '}
                  <strong>{String(latestTerms.grade || '').replace('GRADE_', 'Grade ')}</strong>
                </div>
              </div>
            )}

            {showTermsEditor ? (
              <form onSubmit={handleProposeTerms} className="space-y-2.5 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-[#68736B] mb-0.5">Grade</label>
                    <select
                      value={termsDraft.grade}
                      onChange={(e) => setTermsDraft((p) => ({ ...p, grade: e.target.value }))}
                      className="w-full px-2 py-1.5 border border-[#DDE5DC] rounded-lg bg-white"
                    >
                      <option value="GRADE_A">Grade A</option>
                      <option value="GRADE_B">Grade B</option>
                      <option value="GRADE_C">Grade C</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[#68736B] mb-0.5">Unit Price (₹)</label>
                    <input
                      type="number"
                      step="any"
                      min="0.1"
                      value={termsDraft.unitPrice}
                      onChange={(e) => setTermsDraft((p) => ({ ...p, unitPrice: e.target.value }))}
                      className="w-full px-2 py-1.5 border border-[#DDE5DC] rounded-lg"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-[#68736B] mb-0.5">Qty ({order.unit})</label>
                    <input
                      type="number"
                      step="any"
                      min="1"
                      value={termsDraft.quantity}
                      onChange={(e) => setTermsDraft((p) => ({ ...p, quantity: e.target.value }))}
                      className="w-full px-2 py-1.5 border border-[#DDE5DC] rounded-lg"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#68736B] mb-0.5">
                    Fair Logistics Fee (₹)
                    {effectiveFreight?.estimatedLogisticsFee != null
                      ? ` · Fair Est. ₹${Number(effectiveFreight.estimatedLogisticsFee).toLocaleString('en-IN')}${logisticsDistanceKm ? ` (${logisticsDistanceKm} km)` : ''}`
                      : ''}
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="0"
                    value={termsDraft.logisticsCharges}
                    onChange={(e) => setTermsDraft((p) => ({ ...p, logisticsCharges: e.target.value }))}
                    placeholder={
                      effectiveFreight?.estimatedLogisticsFee != null
                        ? String(effectiveFreight.estimatedLogisticsFee)
                        : 'e.g. 500'
                    }
                    className="w-full px-2.5 py-1.5 border border-[#DDE5DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#68736B] mb-0.5">Packaging</label>
                  <input
                    type="text"
                    value={termsDraft.packaging}
                    onChange={(e) => setTermsDraft((p) => ({ ...p, packaging: e.target.value }))}
                    className="w-full px-2.5 py-1.5 border border-[#DDE5DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#68736B] mb-0.5">Loading Arrangements</label>
                  <input
                    type="text"
                    value={termsDraft.loadingArrangements}
                    onChange={(e) => setTermsDraft((p) => ({ ...p, loadingArrangements: e.target.value }))}
                    className="w-full px-2.5 py-1.5 border border-[#DDE5DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#68736B] mb-0.5">Pickup Window</label>
                  <input
                    type="text"
                    value={termsDraft.pickupWindow}
                    onChange={(e) => setTermsDraft((p) => ({ ...p, pickupWindow: e.target.value }))}
                    className="w-full px-2.5 py-1.5 border border-[#DDE5DC] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-[#68736B] mb-0.5">Logistics Coordination</label>
                  <input
                    type="text"
                    value={termsDraft.logisticsCoordination}
                    onChange={(e) => setTermsDraft((p) => ({ ...p, logisticsCoordination: e.target.value }))}
                    className="w-full px-2.5 py-1.5 border border-[#DDE5DC] rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingTerms}
                  className="w-full py-2 rounded-xl bg-[#245C43] hover:bg-[#173F30] text-white font-bold"
                >
                  {submittingTerms ? 'Saving Proposal...' : 'Submit Proposed Terms Revision'}
                </button>
              </form>
            ) : (
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#68736B]">Agreed Grade:</dt>
                  <dd className="font-bold text-[#202820]">{String(latestTerms.grade || order.preferredGrade).replace('GRADE_', 'Grade ')}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#68736B]">Unit Price:</dt>
                  <dd className="font-bold text-[#202820]">₹{latestTerms.unitPrice ?? order.proposedUnitPrice}/{order.unit}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#68736B]">Quantity:</dt>
                  <dd className="font-bold text-[#202820]">{latestTerms.quantity ?? order.requestedQty} {order.unit}</dd>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-[#DDE5DC]">
                  <dt className="text-[#68736B] font-bold">Total Produce Value:</dt>
                  <dd className="font-black text-[#245C43]">
                    ₹{produceSubtotal.toLocaleString('en-IN')}
                  </dd>
                </div>
                {displayLogisticsFee != null && (
                  <div className="flex justify-between">
                    <dt className="text-[#68736B]">
                      Logistics Fee {agreedLogisticsFee != null ? '(Agreed)' : '(Fair Est.)'}
                      {logisticsDistanceKm ? ` · ${logisticsDistanceKm} km` : ''}:
                    </dt>
                    <dd className="font-bold text-indigo-800">
                      ₹{Number(displayLogisticsFee).toLocaleString('en-IN')}
                    </dd>
                  </div>
                )}
                {displayLogisticsFee != null && (
                  <div className="flex justify-between pt-1 border-t border-dashed border-[#DDE5DC]">
                    <dt className="text-[#202820] font-bold">Est. Produce + Logistics:</dt>
                    <dd className="font-black text-[#202820]">
                      ₹{Math.round((produceSubtotal + Number(displayLogisticsFee)) * 100) / 100}
                    </dd>
                  </div>
                )}
                <div className="pt-2 border-t border-[#DDE5DC] space-y-1 text-[11px]">
                  <p><strong className="text-[#68736B]">Packaging:</strong> {latestTerms.packaging || order.packagingRequirements}</p>
                  <p><strong className="text-[#68736B]">Loading:</strong> {latestTerms.loadingArrangements || order.loadingExpectations}</p>
                  <p><strong className="text-[#68736B]">Pickup Window:</strong> {latestTerms.pickupWindow || order.schedulingPreference}</p>
                  <p><strong className="text-[#68736B]">Logistics:</strong> {latestTerms.logisticsCoordination || 'Verified pickup coordination'}</p>
                </div>
              </dl>
            )}
          </div>

          {/* D. Final Agreement Confirmation Box */}
          <div className="bg-white border border-[#DDE5DC] rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#245C43] flex items-center gap-1.5">
              <Lock size={14} /> D. Final Agreement Confirmation
            </h3>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className={`p-2.5 rounded-xl border ${buyerConfirmedCurrent ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-[#FAFBF9] border-[#DDE5DC] text-[#68736B]'}`}>
                <span className="text-[10px] block uppercase font-bold">Buyer Confirmation</span>
                <strong className="flex items-center gap-1 mt-0.5">
                  {buyerConfirmedCurrent ? (
                    <>
                      <CheckCircle2 size={13} className="text-emerald-700" /> Confirmed (v{negotiation.termsVersion})
                    </>
                  ) : (
                    'Pending'
                  )}
                </strong>
              </div>
              <div className={`p-2.5 rounded-xl border ${farmerConfirmedCurrent ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-[#FAFBF9] border-[#DDE5DC] text-[#68736B]'}`}>
                <span className="text-[10px] block uppercase font-bold">Farmer Confirmation</span>
                <strong className="flex items-center gap-1 mt-0.5">
                  {farmerConfirmedCurrent ? (
                    <>
                      <CheckCircle2 size={13} className="text-emerald-700" /> Confirmed (v{negotiation.termsVersion})
                    </>
                  ) : (
                    'Pending'
                  )}
                </strong>
              </div>
            </div>

            {order.status !== 'AGREEMENT_CONFIRMED' && (
              <button
                type="button"
                onClick={handleConfirmAgreement}
                disabled={!canDiscuss || confirming || buyerConfirmedCurrent}
                className="w-full py-2.5 px-4 rounded-xl bg-[#245C43] hover:bg-[#173F30] disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm"
              >
                {confirming ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Recording Confirmation...</span>
                  </>
                ) : buyerConfirmedCurrent ? (
                  <span>Awaiting Farmer Confirmation (v{negotiation.termsVersion})</span>
                ) : (
                  <>
                    <ShieldCheck size={15} />
                    <span>Confirm Final Agreement (v{negotiation.termsVersion})</span>
                  </>
                )}
              </button>
            )}

            <p className="text-[10px] text-[#68736B]">
              Agreement is finalized only after both Buyer and Farmer confirm the same terms version. Quality assay review & escrow funding follow mutual confirmation.
            </p>
          </div>
        </section>
      </div>

      {showQualityModal && (
        <QualityReportReviewModal
          isOpen={showQualityModal}
          onClose={() => setShowQualityModal(false)}
          orderId={order.id}
          reportId={order.qualityReportId}
          onStatusUpdated={() => fetchDiscussion(true)}
        />
      )}
    </div>
  );
}
