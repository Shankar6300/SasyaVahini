import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Lock,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Landmark,
  CreditCard,
  QrCode,
} from 'lucide-react';
import qualityEscrowApi from '@/services/qualityEscrowApi';
import { useToast } from '@/components/Toast';

const METHODS = [
  { id: 'ESCROW', label: 'SasyaVahini Escrow Account', icon: Lock },
  { id: 'UPI', label: 'UPI Institutional Transfer', icon: QrCode },
  { id: 'NETBANKING', label: 'NEFT / NetBanking', icon: Landmark },
  { id: 'CARD', label: 'Corporate Card', icon: CreditCard },
];

/**
 * EscrowPaymentModal — Version 2 Phase 4 Escrow Checkout & Verification
 *
 * Uses authoritative backend gateway order initialization + HMAC verification.
 * Never approves escrow purely in frontend state.
 */
export default function EscrowPaymentModal({
  isOpen,
  onClose: _onClose,
  orderId,
  requestNumber,
  initData,
  onEscrowVerified,
  onPaymentCancelled,
}) {
  const toast = useToast();
  const [selectedMethod, setSelectedMethod] = useState('ESCROW');
  const [processingAction, setProcessingAction] = useState(null);
  const [error, setError] = useState('');

  if (!isOpen || !initData) return null;

  const handleSandboxOutcome = async (action) => {
    if (processingAction) return;
    setProcessingAction(action);
    setError('');
    try {
      const res = await qualityEscrowApi.sandboxAuthorizeEscrow(orderId, {
        transactionId: initData.transactionId,
        action,
      });

      if (res?.verified && res?.escrowStatus === 'ESCROW_HELD') {
        toast?.success?.('Payment Secured in Escrow!');
        onEscrowVerified?.(res);
      } else if (res?.cancelled) {
        toast?.info?.('Escrow payment cancelled.');
        onPaymentCancelled?.(res);
      }
    } catch (err) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Escrow payment verification failed.';
      setError(msg);
      toast?.error?.(msg);
    } finally {
      setProcessingAction(null);
    }
  };

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Fund SasyaVahini Escrow"
      style={{ zIndex: 1450 }}
      className="fixed inset-0 bg-slate-900/75 backdrop-blur-sm overflow-y-auto p-3 md:p-6 flex items-start justify-center"
    >
      <div className="bg-white border border-[#DDE5DC] rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden my-6">
        {/* Header */}
        <div className="bg-[#245C43] text-white p-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Lock size={18} className="text-emerald-200" />
            <div>
              <h2 className="text-base font-black">Fund SasyaVahini Escrow</h2>
              <p className="text-[11px] text-emerald-100">
                {initData.gateway || 'Razorpay_Sandbox'} · Authoritative HMAC Verification
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleSandboxOutcome('CANCEL')}
            disabled={Boolean(processingAction)}
            aria-label="Cancel and close escrow checkout"
            className="p-1.5 rounded-lg text-white/80 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Authoritative Amount Box */}
          <div className="p-4 rounded-xl bg-[#F8FAF8] border border-[#DDE5DC] space-y-2">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#68736B] block">
                  Order {requestNumber} · Ref: {initData.checkoutRef}
                </span>
                <strong className="text-sm text-[#202820]">Total Escrow Funding Amount</strong>
              </div>
              <span className="text-2xl font-black text-[#245C43]">
                ₹{Number(initData.amount || 0).toLocaleString('en-IN')}
              </span>
            </div>
            {initData.pricing && (
              <div className="pt-2 border-t border-[#DDE5DC] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#68736B]">
                <span>Produce: ₹{Number(initData.pricing.finalProduceAmount || 0).toLocaleString('en-IN')}</span>
                <span>Logistics: ₹{Number(initData.pricing.logisticsCharges ?? initData.pricing.logisticsEstimateAmount ?? 0).toLocaleString('en-IN')}</span>
                <span>Platform Fee: ₹{Number(initData.pricing.platformFeeAmount || 0).toLocaleString('en-IN')}</span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-[#68736B] block">Select Funding Channel</span>
            <div className="grid grid-cols-2 gap-2">
              {METHODS.map((m) => {
                const Icon = m.icon;
                const active = selectedMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMethod(m.id)}
                    className={`p-2.5 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                      active
                        ? 'border-[#245C43] bg-emerald-50 text-[#245C43] font-bold'
                        : 'border-[#DDE5DC] bg-white text-[#68736B]'
                    }`}
                  >
                    <Icon size={14} className="flex-shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-start gap-2">
            <ShieldCheck size={16} className="text-emerald-700 flex-shrink-0 mt-0.5" />
            <span>
              Funds remain securely locked in <strong>ESCROW_HELD</strong>. Farmer & logistics payouts are only released after verified delivery OTP confirmation in later phases.
            </span>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-start gap-2">
              <AlertTriangle size={15} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Gateway Actions */}
          <div className="space-y-2 pt-2 border-t border-[#DDE5DC]">
            <button
              type="button"
              onClick={() => handleSandboxOutcome('SUCCESS')}
              disabled={Boolean(processingAction)}
              className="w-full py-2.5 px-4 rounded-xl bg-[#245C43] hover:bg-[#173F30] disabled:opacity-60 text-white font-bold flex items-center justify-center gap-2"
            >
              {processingAction === 'SUCCESS' ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Verifying Gateway Signature...
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} /> Authorize & Secure ₹{Number(initData.amount || 0).toLocaleString('en-IN')} in Escrow
                </>
              )}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSandboxOutcome('FAIL')}
                disabled={Boolean(processingAction)}
                className="py-2 px-3 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold"
              >
                {processingAction === 'FAIL' ? 'Simulating Fail...' : 'Simulate Bank Failure'}
              </button>
              <button
                type="button"
                onClick={() => handleSandboxOutcome('CANCEL')}
                disabled={Boolean(processingAction)}
                className="py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold"
              >
                {processingAction === 'CANCEL' ? 'Cancelling...' : 'Cancel Payment'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modal, document.body);
  }
  return modal;
}
