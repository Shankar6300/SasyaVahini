import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Camera,
  Lock,
  ShieldAlert,
  Scale,
  FileCheck,
  Maximize2,
} from 'lucide-react';
import qualityEscrowApi from '@/services/qualityEscrowApi';
import EscrowPaymentModal from './EscrowPaymentModal';
import QualityDisputeModal from './QualityDisputeModal';
import { useToast } from '@/components/Toast';

function formatGrade(grade) {
  return grade ? String(grade).replace('GRADE_', 'Grade ').replace('_', ' ') : 'Not Specified';
}

function generateIdempotencyKey(orderId) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `escrow-${orderId}-${crypto.randomUUID()}`;
  }
  return `escrow-${orderId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * QualityReportReviewModal — Version 2 Phase 4 Quality Assay Review, Price Verification & Escrow/Dispute Entry
 */
export default function QualityReportReviewModal({
  isOpen,
  onClose,
  orderId,
  reportId = null,
  onStatusUpdated,
}) {
  const toast = useToast();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Image lightbox state & broken-image tracking (never uses fake placeholders)
  const [lightboxUrl, setLightboxUrl] = useState(null);
  const [brokenImages, setBrokenImages] = useState({});

  // Approval confirmation & modals
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [initiatingEscrow, setInitiatingEscrow] = useState(false);
  const [escrowInitData, setEscrowInitData] = useState(null);
  const [showEscrowModal, setShowEscrowModal] = useState(false);
  const [showDisputeModal, setShowDisputeModal] = useState(false);

  const idempotencyKeyRef = useRef('');

  const fetchReport = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError('');
    setBrokenImages({});
    try {
      const data = await qualityEscrowApi.getOrderQualityReport(orderId, reportId);
      setReport(data);
    } catch (err) {
      setError(
        err?.response?.data?.error?.message ||
          err?.message ||
          'Failed to load farm-gate quality report.',
      );
    } finally {
      setLoading(false);
    }
  }, [orderId, reportId]);

  useEffect(() => {
    if (!isOpen || !orderId) return;
    setConfirmChecked(false);
    setEscrowInitData(null);
    setShowEscrowModal(false);
    setShowDisputeModal(false);
    idempotencyKeyRef.current = generateIdempotencyKey(orderId);
    fetchReport();
  }, [isOpen, orderId, fetchReport]);

  if (!isOpen) return null;

  const handleApproveAndFundEscrow = async () => {
    if (!report || initiatingEscrow || !confirmChecked) return;
    setInitiatingEscrow(true);
    try {
      const initRes = await qualityEscrowApi.approveQualityAndInitEscrow(orderId, {
        qualityReportId: report.id,
        paymentMethod: 'ESCROW',
        idempotencyKey: idempotencyKeyRef.current,
        confirmApproval: true,
      });
      setEscrowInitData(initRes);
      setShowEscrowModal(true);
    } catch (err) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Could not initiate escrow payment.';
      toast?.error?.(msg);
      await fetchReport();
    } finally {
      setInitiatingEscrow(false);
    }
  };

  const pricing = report?.pricing || {};
  const orderSummary = report?.orderSummary || {};
  const readings = report?.readings || {};
  const inspector = report?.inspector || {};
  const gradeComp = report?.gradeComparison || {};
  const evidencePhotos = report?.evidence?.photoUrls || [];

  const isEscrowHeld = orderSummary.escrowStatus === 'ESCROW_HELD' || orderSummary.status === 'ESCROW_FUNDED';
  const isDisputed = orderSummary.status === 'DISPUTED' || orderSummary.status === 'QUALITY_REJECTED' || Boolean(report?.latestDispute);
  const canTakeDecision =
    Boolean(report) &&
    !report.isSuperseded &&
    !isEscrowHeld &&
    !isDisputed &&
    pricing.canApprove &&
    !pricing.priceConflict &&
    !pricing.missingGradePrice;

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Farm-Gate Quality Report Review"
      style={{ zIndex: 1320 }}
      className="fixed inset-0 bg-slate-900/65 backdrop-blur-sm overflow-y-auto p-3 md:p-6 flex items-start justify-center"
    >
      <div className="bg-[#FAFBF9] border border-[#DDE5DC] rounded-2xl shadow-2xl w-full max-w-4xl p-5 md:p-6 my-4 space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#DDE5DC]">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 text-[#245C43] border border-emerald-200 mb-1.5">
              <FileCheck size={12} /> Version 2 · Phase 4 Quality Assay & Escrow Review
            </span>
            <h2 className="text-xl font-black text-[#202820]">
              Farm-Gate Quality Report Review
            </h2>
            {report && (
              <p className="text-xs text-[#68736B] mt-0.5">
                Order <strong className="font-mono">{orderSummary.requestNumber}</strong> · Certificate{' '}
                <strong className="font-mono text-[#245C43]">{report.certificateCode}</strong>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quality report review"
            className="p-1.5 rounded-lg border border-[#DDE5DC] bg-white text-[#68736B] hover:text-[#202820]"
          >
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div className="py-12 text-center">
            <Loader2 size={30} className="animate-spin mx-auto text-[#245C43] mb-2" />
            <p className="text-xs font-semibold text-[#68736B]">Loading verified quality report...</p>
          </div>
        ) : error ? (
          <div role="alert" className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-center space-y-3">
            <AlertCircle size={28} className="mx-auto text-rose-600" />
            <p className="text-sm font-bold text-rose-900">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-800"
            >
              Close
            </button>
          </div>
        ) : (
          <>
            {/* Status Banners */}
            {isEscrowHeld && (
              <div className="p-4 rounded-2xl bg-emerald-100 border border-emerald-300 flex flex-wrap items-center justify-between gap-3 text-emerald-950">
                <div className="flex items-start gap-2.5">
                  <Lock size={20} className="text-emerald-800 flex-shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-black">Payment Secured in Escrow</h3>
                    <p className="text-xs">
                      Funded <strong>₹{Number(orderSummary.escrowAmount || pricing.finalPayableAmount || 0).toLocaleString('en-IN')}</strong> ·
                      Ref: <strong className="font-mono">{report.latestTransaction?.gatewayPaymentId || report.latestTransaction?.checkoutRef || orderSummary.escrowTransactionId}</strong> ·{' '}
                      {orderSummary.escrowFundedAt ? new Date(orderSummary.escrowFundedAt).toLocaleString('en-IN') : ''}
                    </p>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-white border border-emerald-300 text-xs font-black text-emerald-900">
                  ESCROW_HELD
                </span>
              </div>
            )}

            {isDisputed && (
              <div role="alert" className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-3 text-rose-950">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert size={20} className="text-rose-700 flex-shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-black">
                      Quality Rejected — Dispute Raised ({report.latestDispute?.ticketNumber || 'Active Ticket'})
                    </h3>
                    <p className="text-xs mt-0.5">
                      Category: <strong>{report.latestDispute?.category}</strong> · Status: <strong>{report.latestDispute?.status}</strong> · Escrow:{' '}
                      <strong>{orderSummary.escrowStatus || 'UNFUNDED'}</strong>
                    </p>
                    {report.latestDispute?.description && (
                      <p className="text-xs text-rose-800 mt-1">{report.latestDispute.description}</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {gradeComp.gradeDiffers && !isEscrowHeld && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2.5">
                <AlertTriangle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <strong>Verified Grade Differs from Phase 3 Agreement:</strong> You negotiated{' '}
                  <strong>{formatGrade(gradeComp.negotiatedGrade)}</strong> (₹{gradeComp.negotiatedUnitPrice}/{pricing.unit}), while farm-gate inspection assigned{' '}
                  <strong>{formatGrade(gradeComp.verifiedGrade)}</strong>.
                  {pricing.verifiedUnitPrice != null && (
                    <span> Corresponding verified tier rate: <strong>₹{pricing.verifiedUnitPrice}/{pricing.unit}</strong>.</span>
                  )}
                </div>
              </div>
            )}

            {(pricing.priceConflict || pricing.missingGradePrice) && (
              <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-start gap-2.5">
                <AlertCircle size={16} className="text-rose-600 flex-shrink-0 mt-0.5" />
                <div>
                  <strong>Approval Blocked — Pricing Validation Issue:</strong>{' '}
                  {pricing.priceConflictReason || pricing.missingPriceMessage}
                </div>
              </div>
            )}

            {/* A. Order Information */}
            <section aria-label="Order Information" className="bg-white border border-[#DDE5DC] rounded-xl p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#245C43] mb-3">
                A. Order Information
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                <div>
                  <span className="text-[10px] text-[#68736B] block">Order ID</span>
                  <strong className="font-mono text-[#202820]">{orderSummary.requestNumber}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#68736B] block">Commodity</span>
                  <strong className="text-[#202820]">{orderSummary.cropName}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#68736B] block">Farmer / FPO</span>
                  <strong className="text-[#202820]">{orderSummary.supplierName}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#68736B] block">Agreed Quantity</span>
                  <strong className="text-[#202820]">
                    {orderSummary.agreedQuantityInUnit} {orderSummary.unit} ({orderSummary.agreedQuantityKg} kg)
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#68736B] block">Negotiated Terms</span>
                  <strong className="text-[#202820]">
                    {formatGrade(orderSummary.negotiatedGrade)} @ ₹{orderSummary.lockedUnitPrice}/{orderSummary.unit}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#68736B] block">Confirmed On</span>
                  <strong className="text-[#202820]">
                    {orderSummary.agreementConfirmedAt
                      ? new Date(orderSummary.agreementConfirmedAt).toLocaleDateString('en-IN')
                      : 'Confirmed'}
                  </strong>
                </div>
              </div>
            </section>

            {/* B & D. Quality Inspection Readings & Inspector Verification */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <section aria-label="Quality Inspection Readings" className="lg:col-span-7 bg-white border border-[#DDE5DC] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DDE5DC]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#245C43]">
                    B. Authoritative Quality Assay Readings
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-[#245C43] border border-emerald-200">
                    Inspected: {report.inspectedAt ? new Date(report.inspectedAt).toLocaleString('en-IN') : 'N/A'}
                  </span>
                </div>

                {/* 3-Way Grade Clarity */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2 rounded-lg bg-[#FAFBF9] border border-[#DDE5DC]">
                    <span className="text-[10px] text-[#68736B] block">Farmer Assumed Grade</span>
                    <strong className="text-[#202820]">{formatGrade(gradeComp.assumedListingGrade)}</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-[#FAFBF9] border border-[#DDE5DC]">
                    <span className="text-[10px] text-[#68736B] block">Phase 3 Negotiated</span>
                    <strong className="text-[#202820]">{formatGrade(gradeComp.negotiatedGrade)}</strong>
                  </div>
                  <div className="p-2 rounded-lg bg-emerald-50 border border-[#245C43]">
                    <span className="text-[10px] text-[#245C43] font-bold block">Final Verified Grade</span>
                    <strong className="text-[#245C43] text-sm">{formatGrade(report.assignedGrade)}</strong>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
                  <div className="p-2.5 rounded-lg bg-[#F8FAF8] border border-[#DDE5DC]">
                    <span className="text-[10px] text-[#68736B] block">Moisture %</span>
                    <strong className="text-[#202820]">
                      {readings.moisturePercent != null ? `${readings.moisturePercent}%` : 'Not recorded'}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F8FAF8] border border-[#DDE5DC]">
                    <span className="text-[10px] text-[#68736B] block">Foreign Matter %</span>
                    <strong className="text-[#202820]">
                      {readings.foreignMatterPercent != null ? `${readings.foreignMatterPercent}%` : 'Not recorded'}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F8FAF8] border border-[#DDE5DC]">
                    <span className="text-[10px] text-[#68736B] block">Size Uniformity</span>
                    <strong className="text-[#202820]">{readings.sizeUniformity || 'Not recorded'}</strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#F8FAF8] border border-[#DDE5DC]">
                    <span className="text-[10px] text-[#68736B] block">Visual Defects</span>
                    <strong className="text-[#202820]">{readings.visualDefects || 'Not recorded'}</strong>
                  </div>
                </div>

                <div className="text-[11px] text-[#68736B] pt-1 flex flex-wrap justify-between gap-2">
                  <span>Certificate Code: <strong className="font-mono text-[#202820]">{report.certificateCode}</strong></span>
                  {readings.extra && (
                    <span>Additional Readings: <strong>{JSON.stringify(readings.extra)}</strong></span>
                  )}
                </div>
              </section>

              {/* D. Inspector Verification & F. Payable Breakdown */}
              <div className="lg:col-span-5 space-y-4">
                <section aria-label="Inspector Verification" className="bg-white border border-[#DDE5DC] rounded-xl p-4 text-xs space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#245C43]">
                    D. Inspector Verification
                  </h3>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <strong className="text-[#202820] block">
                        {inspector.name || 'Field Quality Inspector (Identity Not Recorded)'}
                      </strong>
                      <span className="text-[11px] text-[#68736B]">{inspector.role || 'Inspection Agent'}</span>
                    </div>
                    {inspector.isVerified ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 text-[10px] font-bold">
                        <ShieldCheck size={12} /> Admin Certified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                        <AlertTriangle size={12} /> Verification Unavailable
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#68736B]">{inspector.verificationMessage}</p>
                </section>

                {/* Final Verified Grade & Price Breakdown */}
                <section aria-label="Final Price Breakdown" className="bg-white border border-[#DDE5DC] rounded-xl p-4 text-xs space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#245C43] flex items-center gap-1.5">
                    <Scale size={14} /> Verified Escrow Price Summary
                  </h3>
                  <div className="flex justify-between">
                    <span className="text-[#68736B]">Verified Grade Unit Price:</span>
                    <strong className="text-[#202820]">
                      {pricing.verifiedUnitPrice != null ? `₹${pricing.verifiedUnitPrice}/${pricing.unit}` : 'Missing Tier Price'}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736B]">Agreed Quantity:</span>
                    <strong className="text-[#202820]">{pricing.agreedQtyInUnit} {pricing.unit}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736B]">Final Produce Amount:</span>
                    <strong className="text-[#202820]">
                      {pricing.finalProduceAmount != null ? `₹${pricing.finalProduceAmount.toLocaleString('en-IN')}` : 'Unavailable'}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736B]">Agreed Logistics Fee:</span>
                    <strong className="text-[#202820]">
                      {pricing.logisticsCharges != null
                        ? `₹${Number(pricing.logisticsCharges).toLocaleString('en-IN')}`
                        : pricing.logisticsEstimateAmount != null
                        ? `₹${Number(pricing.logisticsEstimateAmount).toLocaleString('en-IN')}`
                        : '₹0'}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#68736B]">
                      Platform Fee {pricing.platformFeePct != null ? `(${pricing.platformFeePct}%)` : ''}:
                    </span>
                    <strong className="text-[#202820]">
                      {pricing.platformFeeAmount != null ? `₹${pricing.platformFeeAmount.toLocaleString('en-IN')}` : 'Unavailable'}
                    </strong>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#DDE5DC] items-baseline">
                    <strong className="text-[#202820]">Total Escrow Payable:</strong>
                    <span className="text-lg font-black text-[#245C43]">
                      {pricing.finalPayableAmount != null ? `₹${pricing.finalPayableAmount.toLocaleString('en-IN')}` : 'Blocked'}
                    </span>
                  </div>
                </section>
              </div>
            </div>

            {/* C. Quality Evidence & Photographs */}
            <section aria-label="Quality Evidence and Photographs" className="bg-white border border-[#DDE5DC] rounded-xl p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#245C43] flex items-center gap-1.5">
                <Camera size={14} /> C. Inspection Photographs & Evidence (Read-Only)
              </h3>
              {evidencePhotos.length === 0 ? (
                <p className="text-xs text-[#68736B] italic">
                  No inspection photographs were uploaded with this quality report.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {evidencePhotos.map((url, idx) => (
                    <div key={idx} className="relative rounded-xl border border-[#DDE5DC] overflow-hidden bg-[#FAFBF9]">
                      {brokenImages[url] ? (
                        <div className="h-28 flex flex-col items-center justify-center p-2 text-center text-[11px] text-amber-800">
                          <AlertTriangle size={16} className="mb-1" />
                          <span>Evidence photo unavailable</span>
                        </div>
                      ) : (
                        <>
                          <img
                            src={url}
                            alt={`Quality evidence ${idx + 1}`}
                            onError={() => setBrokenImages((prev) => ({ ...prev, [url]: true }))}
                            className="w-full h-28 object-cover cursor-pointer"
                            onClick={() => setLightboxUrl(url)}
                          />
                          <button
                            type="button"
                            onClick={() => setLightboxUrl(url)}
                            aria-label={`View larger evidence photo ${idx + 1}`}
                            className="absolute bottom-1.5 right-1.5 p-1 rounded bg-slate-900/70 text-white"
                          >
                            <Maximize2 size={12} />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Buyer Confirmation & Decision Actions */}
            {!isEscrowHeld && !isDisputed && (
              <section aria-label="Buyer Quality Decision" className="p-4 rounded-2xl bg-white border border-[#DDE5DC] space-y-3">
                <label className="flex items-start gap-2 text-xs text-[#202820] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmChecked}
                    onChange={(e) => setConfirmChecked(e.target.checked)}
                    disabled={!canTakeDecision}
                    className="mt-0.5 accent-[#245C43]"
                  />
                  <span>
                    I have reviewed Certificate <strong className="font-mono">{report.certificateCode}</strong>, verified grade{' '}
                    <strong>{formatGrade(report.assignedGrade)}</strong>, and authorize securing{' '}
                    <strong>
                      {pricing.finalPayableAmount != null ? `₹${pricing.finalPayableAmount.toLocaleString('en-IN')}` : 'the calculated amount'}
                    </strong>{' '}
                    into SasyaVahini Escrow.
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DDE5DC]">
                  <button
                    type="button"
                    onClick={() => setShowDisputeModal(true)}
                    className="px-4 py-2.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold flex items-center gap-1.5"
                  >
                    <ShieldAlert size={14} /> Reject Quality & Raise Dispute
                  </button>

                  <button
                    type="button"
                    onClick={handleApproveAndFundEscrow}
                    disabled={!canTakeDecision || !confirmChecked || initiatingEscrow}
                    className="px-5 py-2.5 rounded-xl bg-[#245C43] hover:bg-[#173F30] disabled:opacity-50 text-white text-xs font-black flex items-center gap-2 shadow-sm"
                  >
                    {initiatingEscrow ? (
                      <>
                        <Loader2 size={14} className="animate-spin" /> Preparing Escrow Checkout...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={15} /> Accept Quality & Fund Escrow
                      </>
                    )}
                  </button>
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Larger Image Lightbox */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Evidence Photo Preview"
          style={{ zIndex: 1500 }}
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 bg-slate-950/85 p-6 flex items-center justify-center"
        >
          <img
            src={lightboxUrl}
            alt="Inspection evidence full view"
            className="max-w-full max-h-full rounded-xl shadow-2xl border border-white/20"
          />
        </div>
      )}

      {/* Escrow Funding Checkout Modal */}
      {showEscrowModal && escrowInitData && (
        <EscrowPaymentModal
          isOpen={showEscrowModal}
          onClose={() => setShowEscrowModal(false)}
          orderId={orderId}
          requestNumber={orderSummary.requestNumber}
          initData={escrowInitData}
          onEscrowVerified={async () => {
            setShowEscrowModal(false);
            await fetchReport();
            onStatusUpdated?.();
          }}
          onPaymentCancelled={async () => {
            setShowEscrowModal(false);
            await fetchReport();
            onStatusUpdated?.();
          }}
        />
      )}

      {/* Reject & Dispute Modal */}
      {showDisputeModal && report && (
        <QualityDisputeModal
          isOpen={showDisputeModal}
          onClose={() => setShowDisputeModal(false)}
          orderId={orderId}
          requestNumber={orderSummary.requestNumber}
          qualityReportId={report.id}
          certificateCode={report.certificateCode}
          escrowStatus={orderSummary.escrowStatus}
          onDisputeRaised={async () => {
            setShowDisputeModal(false);
            await fetchReport();
            onStatusUpdated?.();
          }}
        />
      )}
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modal, document.body);
  }
  return modal;
}
