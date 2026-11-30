import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../../services/api';
import { X, AlertTriangle, ShieldAlert, CheckCircle2, FileText, Send } from 'lucide-react';

const DisputeModal = ({ isOpen, onClose, orderId = null, lotId = null, title = 'Raise Dispute Ticket', onDisputeCreated }) => {
  const { t } = useTranslation();

  const [category, setCategory] = useState('QUALITY_MISMATCH');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  if (!isOpen) return null;

  const categories = [
    { value: 'QUALITY_MISMATCH', label: t('dispute.catQuality', 'Quality Grade or Physical Mismatch') },
    { value: 'PAYMENT_DELAY', label: t('dispute.catPayment', 'Payment Settlement / Escrow Issue') },
    { value: 'COMMISSION_EXCESS', label: t('dispute.catCommission', 'Unauthorized or Excess Commission Deduction') },
    { value: 'DELIVERY_DELAY', label: t('dispute.catDelivery', 'Logistics / Driver Pickup Delay or No-Show') },
    { value: 'OTHER', label: t('dispute.catOther', 'Other Platform Governance Issue') }
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description.trim() || description.trim().length < 5) {
      setError(t('dispute.descRequired', 'Please provide a clear description of the issue (at least 5 characters).'));
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const res = await api.post('/disputes', {
        orderId: orderId || null,
        lotId: lotId || null,
        category,
        description: description.trim()
      });

      setSuccess(t('dispute.ticketRaised', 'Dispute ticket submitted successfully. Assigned to platform governance desk for mediation.'));
      if (onDisputeCreated) {
        onDisputeCreated(res.data?.data || res.data);
      }
      setTimeout(() => {
        onClose();
        setSuccess('');
        setDescription('');
      }, 1600);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.response?.data?.message || err.message || 'Failed to submit dispute');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-amber-600 to-rose-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">{title}</h3>
              <p className="text-white/80 text-xs">
                {orderId ? `Order Ref: #${orderId.slice(0, 8)}...` : lotId ? `Lot Ref: #${lotId.slice(0, 8)}...` : 'Platform Arbitration'}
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-rose-800 text-xs">
              <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-emerald-800 text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              {t('dispute.category', 'Dispute Category')}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:border-amber-600 outline-none transition-all"
            >
              {categories.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              {t('dispute.description', 'Issue Description & Evidence Details')}
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('dispute.placeholder', 'State clearly what went wrong (e.g., delivered quality differs from assay certificate, delayed driver pickup, unfair commission)...')}
              className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm focus:bg-white focus:border-amber-600 outline-none transition-all resize-none"
            />
          </div>

          <div className="p-3.5 bg-amber-50/80 border border-amber-200/80 rounded-xl text-[11px] text-amber-900 leading-relaxed">
            <p className="font-bold flex items-center gap-1.5 mb-0.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700 flex-shrink-0" />
              {t('dispute.noticeTitle', 'Admin Arbitration Notice')}
            </p>
            {t(
              'dispute.noticeBody',
              'Submitting a dispute freezes automated payout clearing for this order until independent evidence verification is completed by the platform governance desk.'
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-gradient-to-r from-amber-600 to-rose-700 text-white rounded-xl text-sm font-bold shadow-md hover:brightness-105 transition-all disabled:opacity-50 flex items-center gap-2"
            >
              {submitting ? (
                <span>{t('common.submitting', 'Submitting...')}</span>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>{t('dispute.submitTicket', 'Submit Dispute')}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DisputeModal;
