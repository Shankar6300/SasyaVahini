import React, { useState, useEffect, useCallback } from 'react';
import {
  FileCheck,
  ShieldCheck,
  Lock,
  ShieldAlert,
  Clock,
  Loader2,
  Eye,
} from 'lucide-react';
import qualityEscrowApi from '@/services/qualityEscrowApi';
import QualityReportReviewModal from './QualityReportReviewModal';

const STAGE_BADGES = {
  QUALITY_REPORT_PENDING: {
    label: 'Quality Report Pending',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  QUALITY_REPORT_AVAILABLE: {
    label: 'Quality Report Available',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  QUALITY_UNDER_REVIEW: {
    label: 'Quality Report Under Review',
    cls: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  ESCROW_PAYMENT_PENDING: {
    label: 'Escrow Payment Pending',
    cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  PAYMENT_PROCESSING: {
    label: 'Payment Processing',
    cls: 'bg-purple-50 text-purple-800 border-purple-200',
  },
  ESCROW_FUNDED: {
    label: 'Escrow Funded',
    cls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  },
  QUALITY_REJECTED: {
    label: 'Quality Rejected',
    cls: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  DISPUTE_RAISED: {
    label: 'Dispute Raised',
    cls: 'bg-rose-50 text-rose-800 border-rose-200',
  },
  DISPUTE_UNDER_REVIEW: {
    label: 'Dispute Under Review',
    cls: 'bg-orange-50 text-orange-800 border-orange-200',
  },
};

/**
 * QualityPendingReviewSection — Shared Buyer Orders Section (Version 2 Phase 4)
 * Displays "Quality Report Pending Review", escrow states, and dispute status across Buyer Orders views.
 */
export default function QualityPendingReviewSection({ onOrderUpdated }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reviewOrderId, setReviewOrderId] = useState(null);

  const loadItems = useCallback(async () => {
    try {
      const data = await qualityEscrowApi.getQualityReviewOrders();
      setItems(Array.isArray(data?.orders) ? data.orders : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  if (loading) {
    return (
      <div className="bg-white border border-[#DDE5DC] rounded-2xl p-4 flex items-center gap-2 text-xs text-[#68736B]">
        <Loader2 size={14} className="animate-spin text-[#245C43]" />
        <span>Checking quality reports & escrow tasks...</span>
      </div>
    );
  }

  if (items.length === 0) return null;

  return (
    <section
      aria-label="Quality Report Pending Review"
      className="bg-white border border-[#DDE5DC] rounded-2xl p-5 space-y-3 shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DDE5DC]">
        <div>
          <h2 className="text-base font-black text-[#202820] flex items-center gap-2">
            <FileCheck size={17} className="text-[#245C43]" />
            <span>Quality Report Pending Review & Escrow</span>
          </h2>
          <p className="text-xs text-[#68736B]">
            Review verified farm-gate quality assays, confirm verified grade pricing, fund escrow, or raise disputes.
          </p>
        </div>
        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#245C43] border border-emerald-200">
          {items.length} Active
        </span>
      </div>

      <div className="space-y-2.5">
        {items.map((ord) => {
          const badge = STAGE_BADGES[ord.phase4Stage] || STAGE_BADGES.QUALITY_REPORT_PENDING;
          return (
            <div
              key={ord.id}
              className="p-3.5 rounded-xl bg-[#FAFBF9] border border-[#DDE5DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 text-xs min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-[#68736B]">{ord.requestNumber}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                    {badge.label}
                  </span>
                  {ord.escrowStatus === 'ESCROW_HELD' && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
                      <Lock size={10} /> Payment Secured in Escrow
                    </span>
                  )}
                </div>

                <div className="font-bold text-[#202820]">
                  {ord.cropName} · {ord.agreedQuantityKg} kg · Supplier: {ord.supplierName}
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-[#68736B]">
                  {ord.latestQualityAssay ? (
                    <>
                      <span>Cert: <strong className="font-mono text-[#202820]">{ord.latestQualityAssay.certificateCode}</strong></span>
                      <span>Verified Grade: <strong className="text-[#245C43]">{String(ord.latestQualityAssay.assignedGrade).replace('GRADE_', 'Grade ')}</strong></span>
                      <span>Submitted: {new Date(ord.latestQualityAssay.createdAt).toLocaleString('en-IN')}</span>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-800">
                      <Clock size={11} /> Agreement confirmed — waiting for farmer / inspector quality submission.
                    </span>
                  )}
                  {ord.buyerQualityDecisionAt && (
                    <span>Decision: {new Date(ord.buyerQualityDecisionAt).toLocaleString('en-IN')}</span>
                  )}
                  {ord.latestTransaction?.checkoutRef && (
                    <span>Payment Ref: <strong className="font-mono">{ord.latestTransaction.gatewayPaymentId || ord.latestTransaction.checkoutRef}</strong></span>
                  )}
                  {ord.latestDispute && (
                    <span className="text-rose-700 font-semibold inline-flex items-center gap-1">
                      <ShieldAlert size={11} /> Dispute: {ord.latestDispute.ticketNumber} ({ord.latestDispute.status})
                    </span>
                  )}
                </div>
              </div>

              <div className="flex-shrink-0">
                {ord.hasQualityReport ? (
                  <button
                    type="button"
                    onClick={() => setReviewOrderId(ord.id)}
                    className="px-4 py-2 rounded-xl bg-[#245C43] hover:bg-[#173F30] text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    {ord.escrowStatus === 'ESCROW_HELD' ? (
                      <>
                        <ShieldCheck size={14} /> View Escrow & Report
                      </>
                    ) : (
                      <>
                        <Eye size={14} /> Review Quality Report
                      </>
                    )}
                  </button>
                ) : (
                  <span className="inline-block px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-bold">
                    Awaiting Quality Report
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {reviewOrderId && (
        <QualityReportReviewModal
          isOpen={Boolean(reviewOrderId)}
          onClose={() => setReviewOrderId(null)}
          orderId={reviewOrderId}
          onStatusUpdated={async () => {
            await loadItems();
            onOrderUpdated?.();
          }}
        />
      )}
    </section>
  );
}
