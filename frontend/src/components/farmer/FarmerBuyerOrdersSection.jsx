import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import {
  Handshake, Search, RefreshCw, CheckCircle2, Clock,
  AlertCircle, Truck, Award, ShieldAlert, Check, X,
  MessageSquare, Key, DollarSign, Package, MapPin
} from 'lucide-react';

import OrderDiscussionModal from './OrderDiscussionModal';
import FarmerQualityAssayModal from './FarmerQualityAssayModal';
import DisputeModal from './DisputeModal';

const formatEnum = (value, fallback = 'N/A') => {
  if (!value) return fallback;
  return String(value).replace(/_/g, ' ');
};

const getStatusBadgeStyle = (status) => {
  if (['ACCEPTED', 'AGREEMENT_CONFIRMED', 'ESCROW_FUNDED', 'DELIVERED', 'COMPLETED'].includes(status)) {
    return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  }
  if (['REJECTED', 'CANCELLED', 'RESERVATION_EXPIRED', 'QUALITY_REJECTED', 'DELIVERY_FAILED'].includes(status)) {
    return 'bg-rose-100 text-rose-800 border-rose-300';
  }
  if (['DISPUTED', 'DELAYED'].includes(status)) {
    return 'bg-orange-100 text-orange-800 border-orange-300';
  }
  if (['DELIVERY_PARTNER_REQUESTED', 'DRIVER_ASSIGNED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'REACHED_DELIVERY_LOCATION'].includes(status)) {
    return 'bg-blue-100 text-blue-800 border-blue-300';
  }
  return 'bg-amber-100 text-amber-800 border-amber-300';
};

const formatReservationRemaining = (expiresAt, nowMs) => {
  if (!expiresAt) return null;
  const diffMs = new Date(expiresAt).getTime() - nowMs;
  if (diffMs <= 0) return 'Expired';
  const mins = Math.floor(diffMs / 60000);
  const secs = Math.floor((diffMs % 60000) / 1000);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
};

const FILTER_TABS = [
  { key: 'ALL', labelKey: 'common.all', fallback: 'All' },
  { key: 'NEEDS_ACTION', labelKey: 'farmer.filterNeedsAction', fallback: 'Pending Action' },
  { key: 'NEGOTIATION', labelKey: 'farmer.filterNegotiation', fallback: 'In Discussion' },
  { key: 'QUALITY_ESCROW', labelKey: 'farmer.filterQualityEscrow', fallback: 'Quality & Escrow' },
  { key: 'DISPATCH', labelKey: 'farmer.filterDispatch', fallback: 'Dispatch & Transit' },
  { key: 'CLOSED', labelKey: 'farmer.filterClosed', fallback: 'Completed / Closed' }
];

const FarmerBuyerOrdersSection = ({ onOrderUpdated }) => {
  const { t } = useTranslation();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Modal states
  const [selectedOrderForDiscussion, setSelectedOrderForDiscussion] = useState(null);
  const [discussionModalOpen, setDiscussionModalOpen] = useState(false);

  const [selectedOrderForAssay, setSelectedOrderForAssay] = useState(null);
  const [assayModalOpen, setAssayModalOpen] = useState(false);

  const [selectedOrderForDispute, setSelectedOrderForDispute] = useState(null);
  const [disputeModalOpen, setDisputeModalOpen] = useState(false);

  const [actionLoadingId, setActionLoadingId] = useState(null);

  const fetchOrders = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await api.get('/farmer/direct-orders');
      const list = res.data?.data || res.data || [];
      setOrders(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to load buyer orders');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
    const poll = setInterval(() => fetchOrders({ silent: true }), 15000);
    return () => clearInterval(poll);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleRespond = async (order, action) => {
    const orderRef = order.directOrderNumber || order.requestNumber || `#${order.id.slice(0, 8)}`;
    let rejectionReason;
    if (action === 'REJECT') {
      const reasonInput = window.prompt(
        t('farmer.rejectReasonPrompt', `Optional reason for declining ${orderRef}:`),
        'Schedule or quantity unavailable'
      );
      if (reasonInput === null) return;
      rejectionReason = reasonInput.trim() || undefined;
    } else if (!window.confirm(t('farmer.acceptOrderPrompt', `Accept buyer order ${orderRef} and open the Discussion Room?`))) {
      return;
    }

    setActionLoadingId(order.id);
    try {
      await api.patch(`/farmer/direct-orders/${order.id}/respond`, {
        action,
        ...(rejectionReason ? { rejectionReason } : {})
      });
      await fetchOrders({ silent: true });
      if (onOrderUpdated) onOrderUpdated();
    } catch (err) {
      alert(err.response?.data?.error?.message || err.response?.data?.message || err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRequestDelivery = async (order) => {
    if (!window.confirm(t('farmer.requestDeliveryConfirm', 'Request delivery driver dispatch for this order? Buyer quality sign-off and escrow hold are verified.'))) {
      return;
    }

    setActionLoadingId(order.id);
    try {
      const res = await api.post(`/farmer/direct-orders/${order.id}/request-delivery`, {
        estimatedLogisticsCharges: order.logisticsCharges ?? order.estimatedLogisticsFee ?? undefined
      });
      const payload = res.data?.data || res.data || {};
      alert(
        payload.pickupOtp
          ? `${payload.message || 'Driver search initiated!'}\nDriver Pickup OTP: ${payload.pickupOtp}`
          : (payload.message || 'Driver search initiated! Pickup OTP has been generated.')
      );
      await fetchOrders({ silent: true });
      if (onOrderUpdated) onOrderUpdated();
    } catch (err) {
      alert(err.response?.data?.error?.message || err.response?.data?.message || err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const filteredOrders = orders.filter((o) => {
    const st = o.status || '';
    if (statusFilter === 'NEEDS_ACTION' && !['PENDING', 'PENDING_FARMER_RESPONSE', 'NEGOTIATING', 'AWAITING_FARMER_CONFIRMATION', 'AGREEMENT_CONFIRMED', 'QUALITY_REJECTED', 'ESCROW_FUNDED'].includes(st)) {
      return false;
    }
    if (statusFilter === 'NEGOTIATION' && !['ACCEPTED', 'DISCUSSION_IN_PROGRESS', 'AWAITING_BUYER_CONFIRMATION', 'AWAITING_FARMER_CONFIRMATION', 'AGREEMENT_CONFIRMED'].includes(st)) {
      return false;
    }
    if (statusFilter === 'QUALITY_ESCROW' && !['AGREEMENT_CONFIRMED', 'QUALITY_REPORT_SUBMITTED', 'QUALITY_UNDER_REVIEW', 'QUALITY_REJECTED', 'ESCROW_PAYMENT_PENDING', 'ESCROW_FUNDED'].includes(st)) {
      return false;
    }
    if (statusFilter === 'DISPATCH' && !['DELIVERY_PARTNER_REQUESTED', 'DRIVER_ASSIGNED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'REACHED_DELIVERY_LOCATION'].includes(st)) {
      return false;
    }
    if (statusFilter === 'CLOSED' && !['DELIVERED', 'COMPLETED', 'REJECTED', 'CANCELLED', 'RESERVATION_EXPIRED', 'DISPUTED'].includes(st)) {
      return false;
    }

    if (search.trim()) {
      const q = search.toLowerCase();
      const numMatch = `${o.directOrderNumber || ''} ${o.requestNumber || ''}`.toLowerCase().includes(q);
      const cropMatch = (o.cropName || '').toLowerCase().includes(q);
      const buyerMatch = (o.buyer?.name || o.buyer?.organizationName || '').toLowerCase().includes(q);
      return numMatch || cropMatch || buyerMatch;
    }
    return true;
  });

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Top Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#07875B] flex items-center justify-center font-bold">
            <Handshake className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-800">
              {t('farmer.buyerOrdersTitle', 'Direct Buyer Orders & Negotiations')}
            </h2>
            <p className="text-xs text-slate-500">
              {t('farmer.buyerOrdersSubtitle', 'Manage direct wholesale purchases, negotiate terms, certify farm-gate quality, and track driver dispatches.')}
            </p>
          </div>
        </div>

        <button
          onClick={() => fetchOrders()}
          className="px-3.5 py-2 border border-slate-200 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center gap-1.5 transition-colors self-end sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{t('common.refresh', 'Refresh')}</span>
        </button>
      </div>

      {/* Filter Row */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('farmer.searchOrders', 'Search by order #, crop, or buyer...')}
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:border-[#07875B] outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto text-xs pb-1 sm:pb-0">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all ${
                statusFilter === tab.key
                  ? 'bg-[#07875B] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t(tab.labelKey, tab.fallback)}
            </button>
          ))}
        </div>
      </div>

      {/* Orders List */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="p-16 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
          <Clock className="w-6 h-6 animate-spin mx-auto mb-2 text-[#07875B]" />
          <p className="text-xs font-semibold">{t('common.loading', 'Loading buyer orders...')}</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="p-16 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
          <Handshake className="w-12 h-12 mx-auto mb-3 text-slate-300" />
          <p className="font-bold text-slate-700 text-sm">{t('farmer.noOrdersFound', 'No direct buyer orders found')}</p>
          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
            {t('farmer.noOrdersSub', 'When buyers browse your produce listings and initiate direct purchases, orders will appear here.')}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const st = order.status || 'PENDING_FARMER_RESPONSE';
            const escrowStatus = order.escrowStatus || 'UNFUNDED';
            const dispatchStatus = order.deliveryDispatchStatus || 'NOT_REQUESTED';
            const qtyKg = Number(order.quantityKg ?? order.requestedQtyKg ?? 0);
            const totalAmount = Number(order.agreedPriceTotal ?? order.lockedTotalAmount ?? order.estimatedProduceAmount ?? 0);
            const unitRate = order.lockedUnitPrice ?? order.proposedUnitPrice ?? (qtyKg > 0 ? Math.round((totalAmount / qtyKg) * 10) / 10 : 0);
            const rawFreightFee = order.logisticsCharges ?? order.effectiveLogisticsFee ?? order.estimatedLogisticsFee;
            const logisticsFee = rawFreightFee != null ? Number(rawFreightFee) : null;
            const isConfirmedFreight = order.logisticsCharges != null;
            const landedEstimate = logisticsFee != null
              ? Math.round((totalAmount + logisticsFee) * 100) / 100
              : totalAmount;
            const displayOrderRef = order.directOrderNumber || order.requestNumber || `#${(order.id || '').slice(0, 8)}`;

            const isPending = ['PENDING', 'PENDING_FARMER_RESPONSE', 'NEGOTIATING'].includes(st);
            const isTerminal = ['REJECTED', 'CANCELLED', 'RESERVATION_EXPIRED'].includes(st);
            const isDisputed = st === 'DISPUTED';
            const isEscrowHeld = ['ESCROW_HELD', 'PICKUP_RELEASED', 'COMPLETED'].includes(escrowStatus)
              || ['ESCROW_FUNDED', 'DELIVERY_PARTNER_REQUESTED', 'DRIVER_ASSIGNED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'REACHED_DELIVERY_LOCATION', 'DELIVERED', 'COMPLETED'].includes(st);
            const isAgreed = Boolean(order.isAgreedByFarmer && order.isAgreedByBuyer)
              || ['AGREEMENT_CONFIRMED', 'QUALITY_REPORT_SUBMITTED', 'QUALITY_UNDER_REVIEW', 'QUALITY_REJECTED', 'ESCROW_PAYMENT_PENDING', 'ESCROW_FUNDED', 'DELIVERY_PARTNER_REQUESTED', 'DRIVER_ASSIGNED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'REACHED_DELIVERY_LOCATION', 'DELIVERED', 'COMPLETED'].includes(st)
              || (st === 'ACCEPTED' && !order.reservationExpiresAt);
            const isBuyerV2 = Boolean(order.reservationExpiresAt || order.latestTermsJson);
            const canAssay = !isEscrowHeld && !isTerminal && !isDisputed && (
              !isBuyerV2
                ? ['ACCEPTED', 'AGREEMENT_CONFIRMED', 'QUALITY_REPORT_SUBMITTED', 'QUALITY_UNDER_REVIEW', 'QUALITY_REJECTED'].includes(st)
                : ['AGREEMENT_CONFIRMED', 'QUALITY_REPORT_SUBMITTED', 'QUALITY_UNDER_REVIEW', 'QUALITY_REJECTED'].includes(st)
            );
            const hasQualityAssay = Boolean(order.qualityReportId) && st !== 'QUALITY_REJECTED' && order.buyerQualityDecision !== 'REJECTED';
            const isDispatchStarted = dispatchStatus !== 'NOT_REQUESTED'
              || ['DELIVERY_PARTNER_REQUESTED', 'DRIVER_ASSIGNED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'REACHED_DELIVERY_LOCATION', 'DELIVERED', 'COMPLETED'].includes(st);
            const isReadyForDelivery = isAgreed && hasQualityAssay && ['ESCROW_HELD', 'PICKUP_RELEASED'].includes(escrowStatus) && !isTerminal && !isDisputed;

            const reservationCountdown = order.reservationStatus === 'ACTIVE' && !isAgreed && !isTerminal
              ? formatReservationRemaining(order.reservationExpiresAt, nowMs)
              : null;

            let nextStepHint = '';
            if (isPending) {
              nextStepHint = t('farmer.stepHintAccept', 'Next: Review buyer request and click Accept to open the Discussion Room.');
            } else if (!isAgreed && !isTerminal && !isDisputed) {
              nextStepHint = t('farmer.stepHintDiscussion', 'Next: Open Discussion Room and confirm final commercial terms with buyer.');
            } else if (st === 'QUALITY_REJECTED' || order.buyerQualityDecision === 'REJECTED') {
              nextStepHint = t('farmer.stepHintReassay', 'Buyer requested revised quality proof. Open Quality Check to submit an updated report or discuss.');
            } else if (!hasQualityAssay && !isTerminal && !isDisputed) {
              nextStepHint = t('farmer.stepHintAssay', 'Next: Submit Farm-Gate Quality Check (moisture %, defects & photos) to lock grade price.');
            } else if (!isEscrowHeld && !isTerminal && !isDisputed) {
              nextStepHint = t('farmer.stepHintWaitEscrow', 'Quality report submitted! Waiting for buyer approval & escrow funding.');
            } else if (isReadyForDelivery && !isDispatchStarted) {
              nextStepHint = t('farmer.stepHintDispatch', 'Escrow is funded! Click Request Delivery Partner to generate your 4-digit Pickup OTP.');
            } else if (st === 'COMPLETED' || order.farmerPayoutStatus === 'RELEASED' || order.settlementStatus === 'COMPLETED') {
              nextStepHint = t('farmer.stepHintSettled', 'Delivered and verified! Produce payout has been released to your earnings ledger.');
            } else if (st === 'DELIVERED') {
              nextStepHint = t('farmer.stepHintDelivered', 'Order delivered and OTP verified. Settlement release in progress.');
            }

            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:border-slate-300 transition-all space-y-4"
              >
                {/* Header Row */}
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-extrabold text-sm text-slate-900">
                        {displayOrderRef}
                      </h3>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${getStatusBadgeStyle(st)}`}>
                        {formatEnum(st)}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          isEscrowHeld
                            ? 'bg-teal-50 text-teal-800 border-teal-300'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        Escrow: {formatEnum(escrowStatus, 'UNFUNDED')}
                      </span>
                      {(order.farmerPayoutStatus === 'RELEASED' || order.settlementStatus === 'COMPLETED') && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold border bg-emerald-100 text-emerald-900 border-emerald-300">
                          Payout Released ✓
                        </span>
                      )}
                      {reservationCountdown && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Stock Lock: {reservationCountdown}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 mt-1">
                      Buyer: <span className="font-bold text-slate-700">{order.buyer?.name || 'Verified Buyer'}</span> ({order.buyer?.organizationName || 'Wholesale Buyer'})
                      {order.buyer?.phone ? ` • Ph: ${order.buyer.phone}` : ''}
                    </p>
                    {order.deliveryAddressText && (
                      <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400 flex-shrink-0" />
                        <span>Drop-off: {order.deliveryAddressText}</span>
                      </p>
                    )}
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-black text-slate-900">₹{totalAmount.toLocaleString('en-IN')}</p>
                    <p className="text-[11px] text-slate-500">
                      {qtyKg.toLocaleString('en-IN')} {order.unit || 'kg'} • ₹{unitRate}/{order.unit || 'kg'} (Produce)
                    </p>
                    {logisticsFee != null && (
                      <p className="text-[11px] text-indigo-700 font-semibold mt-0.5">
                        + ₹{logisticsFee.toLocaleString('en-IN')} {isConfirmedFreight ? 'Freight' : 'Est. Freight'}
                        {order.logisticsDistanceKm ? ` (${order.logisticsDistanceKm} km)` : ''} • Est. Total: ₹{landedEstimate.toLocaleString('en-IN')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Details Badges */}
                <div className="flex items-center gap-2 flex-wrap text-xs pt-1">
                  <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-50 rounded-xl border border-slate-200">
                    <Package className="w-3.5 h-3.5 text-slate-500" />
                    <span>Crop: <strong className="text-slate-800">{order.cropName || 'Produce'}</strong></span>
                  </div>

                  <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-50 rounded-xl border border-slate-200">
                    <Award className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      Grade: <strong className="text-slate-800">{formatEnum(order.negotiatedGrade || order.preferredGrade, 'GRADE A')}</strong>
                      {order.lockedUnitPrice
                        ? ` (Locked: ₹${order.lockedUnitPrice}/${order.unit || 'kg'})`
                        : ` (${order.hasLockedGrade ? 'Agreed' : 'Requested'})`}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-50 rounded-xl border border-slate-200">
                    <Truck className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      Dispatch: <strong className="text-slate-800">{formatEnum(dispatchStatus, 'NOT REQUESTED')}</strong>
                    </span>
                  </div>

                  {order.assignedDriverName && (
                    <div className="flex items-center gap-1.5 px-3 py-1 bg-blue-50 rounded-xl border border-blue-200 text-blue-800 font-semibold">
                      <Truck className="w-3.5 h-3.5" />
                      <span>
                        {order.assignedDriverName}
                        {order.assignedVehicleNumber ? ` (${order.assignedVehicleNumber})` : ''}
                        {order.assignedDriverPhone ? ` • ${order.assignedDriverPhone}` : ''}
                      </span>
                    </div>
                  )}

                  {order.shipment?.trackingNumber && (
                    <div className="flex items-center gap-1.5 px-3 py-1 bg-indigo-50 rounded-xl border border-indigo-200 text-indigo-800 font-semibold">
                      <span>Tracking: {order.shipment.trackingNumber}</span>
                    </div>
                  )}

                  {/* 4-digit Pickup OTP Badge */}
                  {order.pickupOtp && (
                    <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-50 rounded-xl border-2 border-emerald-500 text-emerald-900 font-bold">
                      <Key className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Driver Pickup OTP: <strong className="text-base tracking-widest text-emerald-800">{order.pickupOtp}</strong></span>
                    </div>
                  )}
                </div>

                {/* Next Step Hint */}
                {nextStepHint && (
                  <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] font-semibold text-slate-700 flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#07875B] flex-shrink-0" />
                    <span>{nextStepHint}</span>
                  </div>
                )}

                {/* Action Buttons Bar */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Discussion Room Button */}
                    <button
                      onClick={() => {
                        setSelectedOrderForDiscussion(order);
                        setDiscussionModalOpen(true);
                      }}
                      disabled={isPending && isBuyerV2}
                      title={isPending && isBuyerV2 ? 'Accept the order request first to open Discussion Room.' : 'Open Discussion Room'}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                        isPending && isBuyerV2
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-slate-600" />
                      <span>Discussion Room</span>
                    </button>

                    {/* Farm-Gate Quality Check Modal */}
                    <button
                      onClick={() => {
                        setSelectedOrderForAssay(order);
                        setAssayModalOpen(true);
                      }}
                      disabled={!canAssay}
                      title={
                        isEscrowHeld
                          ? 'Quality assay locked after escrow funding.'
                          : !isAgreed
                          ? 'Confirm mutual agreement in Discussion Room before Quality Check.'
                          : 'Record physical quality assay'
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                        hasQualityAssay
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                          : !canAssay
                          ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>{hasQualityAssay ? 'Assay Certified ✓' : 'Quality Check'}</span>
                    </button>

                    {/* Request Delivery Partner */}
                    <button
                      onClick={() => handleRequestDelivery(order)}
                      disabled={!isReadyForDelivery || isDispatchStarted || actionLoadingId === order.id}
                      title={
                        !isReadyForDelivery
                          ? 'Delivery requires: terms agreement + quality assay + buyer escrow funded.'
                          : 'Dispatch logistics driver'
                      }
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                        isDispatchStarted
                          ? 'bg-blue-50 text-blue-800 border border-blue-200'
                          : isReadyForDelivery
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-700 text-white shadow-sm hover:brightness-105'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>
                        {isDispatchStarted
                          ? `Dispatch: ${formatEnum(dispatchStatus, formatEnum(st))}`
                          : actionLoadingId === order.id
                          ? 'Dispatching...'
                          : 'Request Delivery Partner'}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Accept / Reject actions if PENDING or PENDING_FARMER_RESPONSE */}
                    {isPending && (
                      <>
                        <button
                          onClick={() => handleRespond(order, 'ACCEPT')}
                          disabled={actionLoadingId === order.id}
                          className="px-3.5 py-1.5 bg-[#07875B] text-white rounded-xl text-xs font-bold hover:bg-[#06724d] transition-colors disabled:opacity-50"
                        >
                          {actionLoadingId === order.id ? 'Processing...' : 'Accept'}
                        </button>
                        <button
                          onClick={() => handleRespond(order, 'REJECT')}
                          disabled={actionLoadingId === order.id}
                          className="px-3 py-1.5 border border-rose-300 text-rose-700 rounded-xl text-xs font-bold hover:bg-rose-50 transition-colors disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </>
                    )}

                    {/* Raise Dispute Button */}
                    <button
                      onClick={() => {
                        setSelectedOrderForDispute(order);
                        setDisputeModalOpen(true);
                      }}
                      className="px-2.5 py-1.5 border border-amber-300 text-amber-800 rounded-xl text-xs font-bold hover:bg-amber-50 flex items-center gap-1 transition-colors"
                    >
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                      <span>Dispute{order.disputeCount > 0 ? ` (${order.disputeCount})` : ''}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Discussion Room Modal */}
      <OrderDiscussionModal
        isOpen={discussionModalOpen}
        onClose={() => {
          setDiscussionModalOpen(false);
          setSelectedOrderForDiscussion(null);
        }}
        order={selectedOrderForDiscussion}
        onAgreementUpdated={() => fetchOrders({ silent: true })}
      />

      {/* Farm-Gate Quality Assay Modal */}
      <FarmerQualityAssayModal
        isOpen={assayModalOpen}
        onClose={() => {
          setAssayModalOpen(false);
          setSelectedOrderForAssay(null);
        }}
        order={selectedOrderForAssay}
        onAssayRecorded={() => fetchOrders({ silent: true })}
      />

      {/* Dispute Modal */}
      <DisputeModal
        isOpen={disputeModalOpen}
        onClose={() => {
          setDisputeModalOpen(false);
          setSelectedOrderForDispute(null);
        }}
        orderId={selectedOrderForDispute?.id}
        title={`Raise Dispute on Order ${selectedOrderForDispute?.directOrderNumber || selectedOrderForDispute?.requestNumber || ''}`}
        onDisputeCreated={() => fetchOrders({ silent: true })}
      />
    </div>
  );
};

export default FarmerBuyerOrdersSection;
