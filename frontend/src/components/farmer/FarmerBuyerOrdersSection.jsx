import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import {
  Handshake, Search, RefreshCw, CheckCircle2, Clock,
  AlertCircle, Truck, Award, ShieldAlert, Check, X,
  MessageSquare, Key, ShieldCheck, DollarSign, Package
} from 'lucide-react';

import OrderDiscussionModal from './OrderDiscussionModal';
import FarmerQualityAssayModal from './FarmerQualityAssayModal';
import DisputeModal from './DisputeModal';

const FarmerBuyerOrdersSection = ({ onOrderUpdated }) => {
  const { t } = useTranslation();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  // Modal states
  const [selectedOrderForDiscussion, setSelectedOrderForDiscussion] = useState(null);
  const [discussionModalOpen, setDiscussionModalOpen] = useState(false);

  const [selectedOrderForAssay, setSelectedOrderForAssay] = useState(null);
  const [assayModalOpen, setAssayModalOpen] = useState(false);

  const [selectedOrderForDispute, setSelectedOrderForDispute] = useState(null);
  const [disputeModalOpen, setDisputeModalOpen] = useState(false);

  const [actionLoadingId, setActionLoadingId] = useState(null);

  const fetchOrders = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/farmer/direct-orders');
      const list = res.data?.data || res.data || [];
      setOrders(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to load buyer orders');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleRespond = async (orderId, action) => {
    const verb = action === 'ACCEPT' ? 'accept' : 'decline';
    if (!window.confirm(`Are you sure you want to ${verb} this buyer order?`)) return;

    setActionLoadingId(orderId);
    try {
      await api.patch(`/farmer/direct-orders/${orderId}/respond`, { action });
      await fetchOrders();
      if (onOrderUpdated) onOrderUpdated();
    } catch (err) {
      alert(err.response?.data?.error?.message || err.response?.data?.message || err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRequestDelivery = async (order) => {
    if (!window.confirm('Request delivery driver dispatch for this order? Ensure mutual agreement and quality assay are complete.')) {
      return;
    }

    setActionLoadingId(order.id);
    try {
      const res = await api.post(`/farmer/direct-orders/${order.id}/request-delivery`);
      alert(res.data?.data?.message || 'Driver search initiated! Pickup OTP has been generated.');
      await fetchOrders();
      if (onOrderUpdated) onOrderUpdated();
    } catch (err) {
      alert(err.response?.data?.error?.message || err.response?.data?.message || err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const numMatch = (o.directOrderNumber || '').toLowerCase().includes(q);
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
          onClick={fetchOrders}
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

        <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
          {['ALL', 'PENDING', 'ACCEPTED', 'REJECTED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                statusFilter === st
                  ? 'bg-[#07875B] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {st}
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
            const isPending = order.status === 'PENDING';
            const isAccepted = order.status === 'ACCEPTED';
            const isEscrowHeld = order.escrowStatus === 'ESCROW_HELD';
            const hasQualityAssay = Boolean(order.qualityReportId);
            const isReadyForDelivery = isAccepted && isEscrowHeld && hasQualityAssay;

            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:border-slate-300 transition-all space-y-4"
              >
                {/* Header Row */}
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-extrabold text-sm text-slate-900">
                        {order.directOrderNumber || `#${order.id.slice(0, 8)}`}
                      </h3>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                          order.status === 'ACCEPTED'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : order.status === 'REJECTED'
                            ? 'bg-rose-100 text-rose-800 border-rose-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}
                      >
                        {order.status}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          order.escrowStatus === 'ESCROW_HELD'
                            ? 'bg-teal-50 text-teal-800 border-teal-300'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        Escrow: {order.escrowStatus.replace('_', ' ')}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 mt-1">
                      Buyer: <span className="font-bold text-slate-700">{order.buyer?.name}</span> ({order.buyer?.organizationName || 'Individual'})
                      {order.buyer?.phone ? ` • Ph: ${order.buyer.phone}` : ''}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-lg font-black text-slate-900">₹{order.agreedPriceTotal?.toLocaleString('en-IN')}</p>
                    <p className="text-[11px] text-slate-500">
                      {order.quantityKg} kg • ₹{order.lockedUnitPrice || (order.agreedPriceTotal / (order.quantityKg || 1)).toFixed(1)}/kg
                    </p>
                  </div>
                </div>

                {/* Details Badges */}
                <div className="flex items-center gap-2 flex-wrap text-xs pt-1">
                  <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-50 rounded-xl border border-slate-200">
                    <Package className="w-3.5 h-3.5 text-slate-500" />
                    <span>Crop: <strong className="text-slate-800">{order.cropName}</strong></span>
                  </div>

                  <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-50 rounded-xl border border-slate-200">
                    <Award className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      Grade: <strong className="text-slate-800">{order.negotiatedGrade.replace('_', ' ')}</strong>
                      {order.lockedUnitPrice ? ` (Locked: ₹${order.lockedUnitPrice}/kg)` : ' (Assumed)'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-50 rounded-xl border border-slate-200">
                    <Truck className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      Dispatch: <strong className="text-slate-800">{order.deliveryDispatchStatus.replace('_', ' ')}</strong>
                    </span>
                  </div>

                  {/* 4-digit Pickup OTP Badge */}
                  {order.pickupOtp && (
                    <div className="flex items-center gap-1.5 px-3 py-1 bg-emerald-50 rounded-xl border-2 border-emerald-500 text-emerald-900 font-bold animate-pulse">
                      <Key className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Driver Pickup OTP: <strong className="text-base tracking-widest text-emerald-800">{order.pickupOtp}</strong></span>
                    </div>
                  )}
                </div>

                {/* Action Buttons Bar */}
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 flex-wrap">
                  <div className="flex items-center gap-2">
                    {/* Discussion Room Button */}
                    <button
                      onClick={() => {
                        setSelectedOrderForDiscussion(order);
                        setDiscussionModalOpen(true);
                      }}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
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
                      disabled={isEscrowHeld}
                      title={isEscrowHeld ? 'Quality assay locked after escrow funding.' : 'Record physical quality assay'}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                        hasQualityAssay
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                          : isEscrowHeld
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
                      disabled={!isReadyForDelivery || order.deliveryDispatchStatus !== 'NOT_REQUESTED'}
                      title={
                        !isReadyForDelivery
                          ? 'Delivery requires: terms agreement + quality assay + buyer escrow held.'
                          : 'Dispatch logistics driver'
                      }
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                        order.deliveryDispatchStatus !== 'NOT_REQUESTED'
                          ? 'bg-blue-50 text-blue-800 border border-blue-200'
                          : isReadyForDelivery
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-700 text-white shadow-sm hover:brightness-105'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed border border-slate-200'
                      }`}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>
                        {order.deliveryDispatchStatus !== 'NOT_REQUESTED'
                          ? `Dispatch: ${order.deliveryDispatchStatus.replace('_', ' ')}`
                          : 'Request Delivery Partner'}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Accept / Reject actions if PENDING */}
                    {isPending && (
                      <>
                        <button
                          onClick={() => handleRespond(order.id, 'ACCEPT')}
                          disabled={actionLoadingId === order.id}
                          className="px-3.5 py-1.5 bg-[#07875B] text-white rounded-xl text-xs font-bold hover:bg-[#06724d] transition-colors"
                        >
                          Accept
                        </button>
                        <button
                          onClick={() => handleRespond(order.id, 'REJECT')}
                          disabled={actionLoadingId === order.id}
                          className="px-3 py-1.5 border border-rose-300 text-rose-700 rounded-xl text-xs font-bold hover:bg-rose-50 transition-colors"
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
                      <span>Dispute</span>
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
        onAgreementUpdated={fetchOrders}
      />

      {/* Farm-Gate Quality Assay Modal */}
      <FarmerQualityAssayModal
        isOpen={assayModalOpen}
        onClose={() => {
          setAssayModalOpen(false);
          setSelectedOrderForAssay(null);
        }}
        order={selectedOrderForAssay}
        onAssayRecorded={fetchOrders}
      />

      {/* Dispute Modal */}
      <DisputeModal
        isOpen={disputeModalOpen}
        onClose={() => {
          setDisputeModalOpen(false);
          setSelectedOrderForDispute(null);
        }}
        orderId={selectedOrderForDispute?.id}
        title={`Raise Dispute on Order #${selectedOrderForDispute?.directOrderNumber || ''}`}
        onDisputeCreated={fetchOrders}
      />
    </div>
  );
};

export default FarmerBuyerOrdersSection;
