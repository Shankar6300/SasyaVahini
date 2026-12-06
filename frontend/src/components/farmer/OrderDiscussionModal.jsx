import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import {
  X, MessageSquare, Send, CheckCircle2,
  AlertCircle, Clock, Handshake, Check, SlidersHorizontal
} from 'lucide-react';

const DISCUSSION_LOCKED_STATUSES = [
  'PENDING_FARMER_RESPONSE',
  'AGREEMENT_CONFIRMED',
  'QUALITY_REPORT_SUBMITTED',
  'QUALITY_UNDER_REVIEW',
  'QUALITY_REJECTED',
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
  'REJECTED',
  'CANCELLED',
  'RESERVATION_EXPIRED',
  'DISPUTED'
];

const OrderDiscussionModal = ({ isOpen, onClose, order, onAgreementUpdated }) => {
  const { t } = useTranslation();
  const messagesEndRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [proposing, setProposing] = useState(false);
  const [showProposalForm, setShowProposalForm] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [discussionData, setDiscussionData] = useState(null);

  const [proposalForm, setProposalForm] = useState({
    grade: 'GRADE_A',
    unitPrice: '',
    quantity: '',
    logisticsCharges: '',
    packaging: '',
    pickupWindow: '',
    summaryNote: ''
  });

  const fetchDiscussion = async ({ silent = false } = {}) => {
    if (!order?.id) return;
    try {
      if (!silent) {
        setLoading(true);
        setError('');
      }
      const res = await api.get(`/orders/${order.id}/discussion`);
      const data = res.data?.data || res.data;
      setDiscussionData(data);
      setMessages(data.messages || []);

      const latestTerms = data.latestTermsJson || data.order?.latestTermsJson;
      if (!silent && latestTerms) {
        const initFreight =
          latestTerms.logisticsCharges ??
          data.logisticsCharges ??
          data.freightEstimate?.effectiveLogisticsFee ??
          order.logisticsCharges ??
          order.estimatedLogisticsFee;
        setProposalForm({
          grade: latestTerms.grade || order.negotiatedGrade || order.preferredGrade || 'GRADE_A',
          unitPrice: latestTerms.unitPrice != null ? String(latestTerms.unitPrice) : '',
          quantity: latestTerms.quantity != null ? String(latestTerms.quantity) : String(order.quantityKg || ''),
          logisticsCharges: initFreight != null ? String(initFreight) : '',
          packaging: latestTerms.packaging || order.packagingRequirements || '',
          pickupWindow: latestTerms.pickupWindow || order.schedulingPreference || '',
          summaryNote: ''
        });
      }
    } catch (err) {
      if (!silent) {
        setError(err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to load discussion room.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && order?.id) {
      setSuccessMsg('');
      setShowProposalForm(false);
      fetchDiscussion();
      const poll = setInterval(() => fetchDiscussion({ silent: true }), 5000);
      return () => clearInterval(poll);
    }
  }, [isOpen, order?.id]);

  useEffect(() => {
    if (typeof messagesEndRef.current?.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length]);

  if (!isOpen || !order) return null;

  const liveOrder = discussionData?.order || order;
  const liveStatus = discussionData?.status || liveOrder.status || '';
  const termsVersion = discussionData?.termsVersion || liveOrder.termsVersion || 1;
  const latestTerms = discussionData?.latestTermsJson || liveOrder.latestTermsJson || {};
  const isBuyerV2 = Boolean(liveOrder.reservation?.expiresAt || liveOrder.reservationExpiresAt || discussionData?.latestTermsJson || liveOrder.latestTermsJson);
  const isDiscussionLocked = isBuyerV2 && DISCUSSION_LOCKED_STATUSES.includes(liveStatus);
  const displayQty = latestTerms.quantity ?? liveOrder.quantityKg ?? liveOrder.requestedQtyKg ?? 0;
  const displayUnit = latestTerms.unit || liveOrder.unit || 'kg';
  const displayPrice = latestTerms.unitPrice ?? liveOrder.lockedUnitPrice ?? liveOrder.proposedUnitPrice;
  const displayTotal = displayPrice != null && displayQty
    ? Math.round(Number(displayPrice) * Number(displayQty) * 100) / 100
    : Number(liveOrder.agreedPriceTotal ?? liveOrder.estimatedProduceAmount ?? 0);
  const freightEst = discussionData?.freightEstimate || liveOrder.freightEstimate || {};
  const rawLogisticsFee =
    latestTerms.logisticsCharges ??
    discussionData?.logisticsCharges ??
    liveOrder.logisticsCharges ??
    freightEst.effectiveLogisticsFee ??
    order.logisticsCharges ??
    order.effectiveLogisticsFee ??
    order.estimatedLogisticsFee;
  const displayLogisticsFee = rawLogisticsFee != null ? Number(rawLogisticsFee) : null;
  const displayDistanceKm = freightEst.distanceKm ?? liveOrder.logisticsDistanceKm ?? order.logisticsDistanceKm ?? null;
  const displayLandedTotal = displayLogisticsFee != null
    ? Math.round((displayTotal + displayLogisticsFee) * 100) / 100
    : displayTotal;

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;

    setSending(true);
    setError('');
    try {
      const res = await api.post(`/orders/${order.id}/discussion`, {
        message: newMessage.trim()
      });
      const created = res.data?.data || res.data;
      setMessages((prev) => [...prev, created]);
      setNewMessage('');
      await fetchDiscussion({ silent: true });
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleProposeTerms = async (e) => {
    e.preventDefault();
    setProposing(true);
    setError('');
    setSuccessMsg('');
    try {
      await api.post(`/orders/${order.id}/discussion/propose`, {
        expectedTermsVersion: termsVersion,
        grade: proposalForm.grade || undefined,
        unitPrice: proposalForm.unitPrice ? parseFloat(proposalForm.unitPrice) : undefined,
        quantity: proposalForm.quantity ? parseFloat(proposalForm.quantity) : undefined,
        logisticsCharges: proposalForm.logisticsCharges !== '' ? parseFloat(proposalForm.logisticsCharges) : undefined,
        packaging: proposalForm.packaging?.trim() || undefined,
        pickupWindow: proposalForm.pickupWindow?.trim() || undefined,
        summaryNote: proposalForm.summaryNote?.trim() || undefined
      });
      setSuccessMsg(t('discussion.termsProposedSuccess', 'Revised commercial terms proposed. Counterparty confirmation requested.'));
      setShowProposalForm(false);
      await fetchDiscussion({ silent: true });
      if (onAgreementUpdated) onAgreementUpdated();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to propose revised terms');
    } finally {
      setProposing(false);
    }
  };

  const handleConfirmAgreement = async () => {
    if (!window.confirm(t('discussion.confirmPrompt', `Confirm final commercial terms v${termsVersion} with buyer?`))) {
      return;
    }

    setConfirming(true);
    setError('');
    try {
      const res = await api.post(`/orders/${order.id}/discussion/confirm`, {
        termsVersion,
        termsSummary: `Farmer confirmed terms v${termsVersion} to supply ${displayQty} ${displayUnit} of ${order.cropName || order.listing?.cropName || 'produce'}.`
      });
      const data = res.data?.data || res.data;
      setSuccessMsg(
        data?.isMutuallyAgreed
          ? t('discussion.mutuallyAgreedSuccess', 'Both parties confirmed! Proceed to Farm-Gate Quality Check.')
          : t('discussion.agreedSuccess', 'Your agreement confirmation has been recorded! Waiting for buyer sign-off.')
      );
      await fetchDiscussion({ silent: true });
      if (onAgreementUpdated) onAgreementUpdated(data);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to confirm agreement');
    } finally {
      setConfirming(false);
    }
  };

  const isMutuallyAgreed = Boolean(discussionData?.isMutuallyAgreed);
  const hasFarmerAgreed = Boolean(discussionData?.hasFarmerAgreed);
  const hasBuyerAgreed = Boolean(discussionData?.hasBuyerAgreed);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col h-[88vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#07875B] to-[#046344] text-white flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center">
              <MessageSquare className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base">{t('discussion.roomTitle', 'Order Discussion Room')}</h3>
                <span className="text-[11px] font-mono bg-white/20 px-2 py-0.5 rounded-full text-white/90">
                  {order.directOrderNumber || order.requestNumber || `#${order.id.slice(0, 8)}`}
                </span>
              </div>
              <p className="text-white/80 text-xs mt-0.5">
                {order.cropName || order.listing?.cropName || 'Produce'} • {displayQty} {displayUnit} • ₹{displayTotal.toLocaleString('en-IN')} Produce
                {displayLogisticsFee != null ? ` + ₹${displayLogisticsFee.toLocaleString('en-IN')} Freight (Total ₹${displayLandedTotal.toLocaleString('en-IN')})` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Agreement Status Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 flex items-center justify-between flex-wrap gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700">{t('discussion.agreementStatus', 'Agreement Status')}:</span>
            {isMutuallyAgreed ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                {t('discussion.mutuallyAgreed', 'Mutually Agreed')} (v{termsVersion})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold border border-amber-300">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                {t('discussion.negotiating', 'Negotiation In Progress')} (v{termsVersion})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span
              className={`px-2 py-0.5 rounded-md font-semibold border ${
                hasFarmerAgreed
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              {hasFarmerAgreed ? '✓ Farmer Confirmed' : '○ Farmer Pending'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md font-semibold border ${
                hasBuyerAgreed
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-500 border-slate-200'
              }`}
            >
              {hasBuyerAgreed ? '✓ Buyer Confirmed' : '○ Buyer Pending'}
            </span>
          </div>
        </div>

        {/* Current Terms Summary */}
        {(latestTerms?.grade || displayPrice != null) && (
          <div className="bg-emerald-50/40 border-b border-emerald-200/70 px-6 py-2.5 flex items-center justify-between flex-wrap gap-2 text-xs">
            <div className="flex items-center gap-3 flex-wrap text-slate-700">
              <span>Terms <strong>v{termsVersion}</strong>:</span>
              <span>Grade <strong>{String(latestTerms.grade || order.negotiatedGrade || order.preferredGrade || 'GRADE_A').replace(/_/g, ' ')}</strong></span>
              <span>Qty <strong>{displayQty} {displayUnit}</strong></span>
              {displayPrice != null && <span>Rate <strong>₹{displayPrice}/{displayUnit}</strong></span>}
              {displayLogisticsFee != null && (
                <span className="text-indigo-800">
                  Logistics: <strong>₹{displayLogisticsFee.toLocaleString('en-IN')}</strong>
                  {displayDistanceKm ? ` (${displayDistanceKm} km ${latestTerms.logisticsCharges != null || liveOrder.logisticsCharges != null ? 'Agreed' : 'Fair Est.'})` : ''}
                </span>
              )}
              {latestTerms.pickupWindow && <span>Pickup: <strong>{latestTerms.pickupWindow}</strong></span>}
            </div>
            {isBuyerV2 && !isDiscussionLocked && (
              <button
                type="button"
                onClick={() => setShowProposalForm((prev) => !prev)}
                className="px-2.5 py-1 bg-white border border-emerald-300 text-emerald-800 rounded-lg text-[11px] font-bold hover:bg-emerald-50 flex items-center gap-1"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{showProposalForm ? 'Close Revision' : 'Revise Terms'}</span>
              </button>
            )}
          </div>
        )}

        {/* Propose Revised Terms Form */}
        {showProposalForm && !isDiscussionLocked && (
          <form onSubmit={handleProposeTerms} className="bg-slate-50 border-b border-slate-200 px-6 py-3 space-y-2.5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Grade</label>
                <select
                  value={proposalForm.grade}
                  onChange={(e) => setProposalForm((p) => ({ ...p, grade: e.target.value }))}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                >
                  <option value="GRADE_A">Grade A</option>
                  <option value="GRADE_B">Grade B</option>
                  <option value="GRADE_C">Grade C</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Unit Price (₹/{displayUnit})</label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  value={proposalForm.unitPrice}
                  onChange={(e) => setProposalForm((p) => ({ ...p, unitPrice: e.target.value }))}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Quantity ({displayUnit})</label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  value={proposalForm.quantity}
                  onChange={(e) => setProposalForm((p) => ({ ...p, quantity: e.target.value }))}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                  Logistics Fee (₹){freightEst?.estimatedLogisticsFee ? ` · Est ₹${freightEst.estimatedLogisticsFee}` : ''}
                </label>
                <input
                  type="number"
                  step="10"
                  min="0"
                  value={proposalForm.logisticsCharges}
                  onChange={(e) => setProposalForm((p) => ({ ...p, logisticsCharges: e.target.value }))}
                  placeholder={freightEst?.estimatedLogisticsFee ? String(freightEst.estimatedLogisticsFee) : 'e.g. 500'}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Pickup Window</label>
                <input
                  type="text"
                  value={proposalForm.pickupWindow}
                  onChange={(e) => setProposalForm((p) => ({ ...p, pickupWindow: e.target.value }))}
                  placeholder="e.g. Tomorrow 7 AM"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={proposalForm.summaryNote}
                onChange={(e) => setProposalForm((p) => ({ ...p, summaryNote: e.target.value }))}
                placeholder="Optional note explaining revised terms..."
                className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={proposing}
                className="px-3.5 py-1.5 bg-[#07875B] text-white font-bold rounded-lg hover:bg-[#06724d] disabled:opacity-50"
              >
                {proposing ? 'Sending...' : 'Send Counter-Terms'}
              </button>
            </div>
          </form>
        )}

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-[#F8FAF9]">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-400 text-sm">
              <Clock className="w-5 h-5 animate-spin mr-2" />
              {t('common.loading', 'Loading discussion messages...')}
            </div>
          ) : messages.length === 0 ? (
            <div className="text-center py-16 text-slate-400 text-sm">
              <MessageSquare className="w-10 h-10 mx-auto text-slate-300 mb-2" />
              <p className="font-semibold text-slate-600">{t('discussion.noMessagesYet', 'No discussion messages yet.')}</p>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                {t('discussion.startPrompt', 'Discuss pickup dates, quality benchmarks, packaging, or price adjustments directly with the buyer.')}
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.senderRole === 'SYSTEM') {
                return (
                  <div key={msg.id} className="flex justify-center">
                    <div className="bg-slate-200/70 text-slate-700 text-[11px] px-3.5 py-1.5 rounded-full max-w-[90%] text-center font-medium">
                      {msg.message}
                    </div>
                  </div>
                );
              }
              const isFarmer = msg.senderRole === 'FARMER';
              const isAgreementMsg = msg.isAgreedByFarmer || msg.isAgreedByBuyer;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isFarmer ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl p-3.5 text-sm shadow-sm ${
                      isAgreementMsg
                        ? 'bg-emerald-50 border-2 border-emerald-400 text-emerald-900'
                        : isFarmer
                        ? 'bg-[#07875B] text-white rounded-tr-none'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-tl-none'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1 text-[11px] font-bold opacity-80">
                      <span>{msg.senderName || msg.sender?.name || (isFarmer ? 'Farmer' : 'Buyer')}</span>
                      <span>•</span>
                      <span>{isFarmer ? 'You (Farmer)' : 'Buyer'}</span>
                      {isAgreementMsg && (
                        <span className="ml-1 inline-flex items-center text-[10px] bg-emerald-600 text-white px-1.5 py-0.2 rounded">
                          <Check className="w-2.5 h-2.5 mr-0.5" /> Agreement
                        </span>
                      )}
                    </div>
                    <p className="leading-relaxed whitespace-pre-wrap">{msg.message}</p>
                    <div
                      className={`text-[10px] mt-1 text-right ${
                        isFarmer && !isAgreementMsg ? 'text-white/70' : 'text-slate-400'
                      }`}
                    >
                      {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Footer Actions & Input */}
        <div className="p-4 bg-white border-t border-slate-200 flex-shrink-0 space-y-3">
          {/* Agreement Button Bar */}
          <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
            <div className="text-xs text-slate-500">
              {isMutuallyAgreed ? (
                <span className="text-emerald-700 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Both parties confirmed final terms (v{termsVersion})
                </span>
              ) : isDiscussionLocked ? (
                <span className="text-slate-600 font-medium">
                  Discussion closed while order is {String(liveStatus).replace(/_/g, ' ').toLowerCase()}.
                </span>
              ) : hasFarmerAgreed ? (
                <span className="text-slate-600">You confirmed terms v{termsVersion}. Waiting for buyer sign-off.</span>
              ) : (
                <span className="text-slate-600">Ready to proceed? Confirm terms v{termsVersion} with the buyer.</span>
              )}
            </div>

            {!hasFarmerAgreed && !isDiscussionLocked && (
              <button
                type="button"
                onClick={handleConfirmAgreement}
                disabled={confirming}
                className="px-4 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-xl text-xs font-bold shadow-sm hover:brightness-105 transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                <Handshake className="w-3.5 h-3.5" />
                <span>{confirming ? 'Confirming...' : `Confirm Final Terms (v${termsVersion})`}</span>
              </button>
            )}
          </div>

          {/* Message Input Form */}
          <form onSubmit={handleSendMessage} className="flex items-center gap-2">
            <input
              type="text"
              value={newMessage}
              disabled={isDiscussionLocked}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={
                isDiscussionLocked
                  ? t('discussion.lockedPlaceholder', 'Discussion room is locked after agreement / closure.')
                  : t('discussion.inputPlaceholder', 'Type a negotiation message or terms update...')
              }
              className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:border-[#07875B] outline-none transition-all disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={sending || isDiscussionLocked || !newMessage.trim()}
              className="px-4 py-2.5 bg-[#07875B] text-white rounded-xl text-sm font-bold shadow-md hover:bg-[#06724d] transition-colors disabled:opacity-50 flex items-center gap-1.5 flex-shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{t('common.send', 'Send')}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default OrderDiscussionModal;
