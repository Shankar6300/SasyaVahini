import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import {
  X, MessageSquare, Send, CheckCircle2, ShieldCheck,
  AlertCircle, Clock, User, Building, Handshake, Check
} from 'lucide-react';

const OrderDiscussionModal = ({ isOpen, onClose, order, onAgreementUpdated }) => {
  const { t } = useTranslation();
  const messagesEndRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [discussionData, setDiscussionData] = useState(null);

  const fetchDiscussion = async () => {
    if (!order?.id) return;
    try {
      setLoading(true);
      setError('');
      const res = await api.get(`/orders/${order.id}/discussion`);
      const data = res.data?.data || res.data;
      setDiscussionData(data);
      setMessages(data.messages || []);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to load discussion room.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && order?.id) {
      fetchDiscussion();
    }
  }, [isOpen, order?.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!isOpen || !order) return null;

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
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmAgreement = async () => {
    if (!window.confirm(t('discussion.confirmPrompt', 'Are you sure you want to confirm final agreement on terms and pricing for this order?'))) {
      return;
    }

    setConfirming(true);
    setError('');
    try {
      const res = await api.post(`/orders/${order.id}/discussion/confirm`, {
        termsSummary: `Farmer confirmed agreement to supply ${order.quantityKg} kg of ${order.cropName || order.listing?.cropName || 'produce'}.`
      });
      const data = res.data?.data || res.data;
      setSuccessMsg(t('discussion.agreedSuccess', 'Your agreement confirmation has been recorded!'));
      await fetchDiscussion();
      if (onAgreementUpdated) onAgreementUpdated(data);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to confirm agreement');
    } finally {
      setConfirming(false);
    }
  };

  const isMutuallyAgreed = discussionData?.isMutuallyAgreed;
  const hasFarmerAgreed = discussionData?.hasFarmerAgreed;
  const hasBuyerAgreed = discussionData?.hasBuyerAgreed;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col h-[85vh]">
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
                  {order.directOrderNumber || `#${order.id.slice(0, 8)}`}
                </span>
              </div>
              <p className="text-white/80 text-xs mt-0.5">
                {order.cropName || order.listing?.cropName} • {order.quantityKg} kg • ₹{order.agreedPriceTotal} Total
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
                {t('discussion.mutuallyAgreed', 'Mutually Agreed')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold border border-amber-300">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                {t('discussion.negotiating', 'Negotiation In Progress')}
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
                      <span>{msg.sender?.name || (isFarmer ? 'Farmer' : 'Buyer')}</span>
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
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="text-xs text-slate-500">
              {isMutuallyAgreed ? (
                <span className="text-emerald-700 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Both parties confirmed agreement
                </span>
              ) : hasFarmerAgreed ? (
                <span className="text-slate-600">You confirmed terms. Waiting for buyer sign-off.</span>
              ) : (
                <span className="text-slate-600">Ready to proceed? Confirm terms with the buyer.</span>
              )}
            </div>

            {!hasFarmerAgreed && (
              <button
                type="button"
                onClick={handleConfirmAgreement}
                disabled={confirming}
                className="px-4 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-xl text-xs font-bold shadow-sm hover:brightness-105 transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                <Handshake className="w-3.5 h-3.5" />
                <span>{confirming ? 'Confirming...' : 'Confirm Final Agreement'}</span>
              </button>
            )}
          </div>

          {/* Message Input Form */}
          <form onSubmit={handleSendMessage} className="flex items-center gap-2">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={t('discussion.inputPlaceholder', 'Type a negotiation message or terms update...')}
              className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:border-[#07875B] outline-none transition-all"
            />
            <button
              type="submit"
              disabled={sending || !newMessage.trim()}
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
