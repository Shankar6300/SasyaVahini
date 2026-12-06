import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  Truck,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  KeyRound,
  MapPin,
  Copy,
  Check,
  RefreshCw,
  FileText,
  Scale,
  Navigation,
  Loader2,
  Package,
} from 'lucide-react';
import directDeliveryApi from '@/services/directDeliveryApi';
import orderApi from '@/services/orderApi';
import DeliveryIssueModal from './DeliveryIssueModal';
import { useToast } from '@/components/Toast';

const MILESTONE_STYLES = {
  COMPLETED: {
    dot: 'bg-emerald-600 text-white',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    label: 'Completed',
  },
  IN_PROGRESS: {
    dot: 'bg-sky-600 text-white ring-4 ring-sky-100',
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    label: 'In Progress',
  },
  PENDING: {
    dot: 'bg-slate-200 text-slate-500',
    badge: 'bg-slate-50 text-slate-500 border-slate-200',
    label: 'Pending',
  },
  DELAYED: {
    dot: 'bg-orange-500 text-white',
    badge: 'bg-orange-50 text-orange-800 border-orange-200',
    label: 'Delayed',
  },
  FAILED: {
    dot: 'bg-rose-600 text-white',
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    label: 'Failed',
  },
  CANCELLED: {
    dot: 'bg-rose-500 text-white',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    label: 'Cancelled',
  },
  DISPUTED: {
    dot: 'bg-rose-600 text-white',
    badge: 'bg-rose-50 text-rose-800 border-rose-200',
    label: 'Disputed',
  },
};

/**
 * DirectOrderDeliveryView — Version 2 Phase 5 Dedicated Buyer Delivery, Tracking, OTP & Settlement Workspace
 */
export default function DirectOrderDeliveryView({ orderId, onBack, backLabel = 'Back to Orders' }) {
  const toast = useToast();
  const [delivery, setDelivery] = useState(null);
  const [tracking, setTracking] = useState(null);
  const [settlement, setSettlement] = useState(null);
  const [otpState, setOtpState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [showIssueModal, setShowIssueModal] = useState(false);

  const fetchAll = useCallback(async (silent = false) => {
    if (!orderId) return;
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const [delData, trkData, setData, otpData] = await Promise.all([
        directDeliveryApi.getOrderDelivery(orderId),
        directDeliveryApi.getOrderTracking(orderId),
        directDeliveryApi.getOrderSettlement(orderId),
        directDeliveryApi.getDeliveryOtp(orderId),
      ]);
      setDelivery(delData);
      setTracking(trkData);
      setSettlement(setData);
      setOtpState(otpData);
    } catch (err) {
      setError(
        err?.response?.data?.error?.message ||
          err?.message ||
          'Failed to load delivery tracking and settlement status.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orderId]);

  useEffect(() => {
    fetchAll(false);
  }, [fetchAll]);

  // Automatic polling for delivery updates when order is still active
  useEffect(() => {
    if (!delivery || ['COMPLETED', 'CANCELLED'].includes(delivery.status)) return undefined;
    const timer = setInterval(() => {
      fetchAll(true);
    }, 20000);
    return () => clearInterval(timer);
  }, [delivery, fetchAll]);

  const handleCopyOtp = async () => {
    if (!otpState?.deliveryOtp || !navigator?.clipboard) return;
    try {
      await navigator.clipboard.writeText(otpState.deliveryOtp);
      setCopiedOtp(true);
      toast?.success?.('Delivery OTP copied.');
      setTimeout(() => setCopiedOtp(false), 2000);
    } catch {
      // Clipboard write unavailable in browser context
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#DDE5DC] rounded-2xl p-12 text-center space-y-3">
        <Loader2 size={28} className="animate-spin text-[#245C43] mx-auto" />
        <p className="text-xs font-medium text-[#68736B]">Loading authoritative delivery milestones, OTP eligibility & escrow ledger...</p>
      </div>
    );
  }

  if (error || !delivery) {
    return (
      <div className="bg-white border border-rose-200 rounded-2xl p-10 text-center space-y-4">
        <AlertTriangle size={28} className="text-rose-600 mx-auto" />
        <h3 className="text-base font-black text-slate-900">{error || 'Delivery details unavailable'}</h3>
        <div className="flex justify-center gap-2">
          <button
            type="button"
            onClick={() => fetchAll(false)}
            className="px-4 py-2 rounded-xl bg-[#245C43] text-white text-xs font-bold"
          >
            Retry
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
          >
            {backLabel}
          </button>
        </div>
      </div>
    );
  }

  const ord = delivery.orderInfo || {};
  const info = delivery.deliveryInfo || {};
  const partner = delivery.deliveryPartner || {};
  const gradeLabel = String(ord.verifiedGrade || 'GRADE_A').replace('GRADE_', 'Grade ');
  const activeDeliveryIssue = (delivery.deliveryIssues || []).find((d) => ['OPEN', 'UNDER_REVIEW'].includes(d.status));
  const isDisputed = delivery.status === 'DISPUTED';

  return (
    <div className="space-y-5 buyer-animate-in">
      {/* Navigation & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft size={15} /> {backLabel}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchAll(true)}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-xl border border-[#DDE5DC] bg-white hover:bg-slate-50 text-xs font-bold text-[#202820] inline-flex items-center gap-1.5"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin text-[#245C43]' : ''} />
            <span>Refresh Tracking</span>
          </button>

          {!activeDeliveryIssue && !['CANCELLED'].includes(delivery.status) && delivery.orderSource !== 'ORDER' && (
            <button
              type="button"
              onClick={() => setShowIssueModal(true)}
              className="px-3.5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ShieldAlert size={14} /> Report Delivery Issue
            </button>
          )}
        </div>
      </div>

      {/* Module 6: Delivery Completion Banner */}
      {delivery.deliveryCompleted && (
        <section
          aria-label="Delivery Completed Summary"
          className="p-5 rounded-2xl bg-emerald-50 border-2 border-emerald-400 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 size={24} className="text-emerald-700 flex-shrink-0 mt-0.5" />
              <div>
                <h2 className="text-lg font-black text-emerald-950">Your Order Has Been Delivered Successfully</h2>
                <p className="text-xs text-emerald-900">
                  Delivered on <strong>{info.deliveredAt ? new Date(info.deliveredAt).toLocaleString('en-IN') : 'Confirmed'}</strong> ·
                  Verified Grade: <strong>{gradeLabel}</strong> · Delivered Quantity:{' '}
                  <strong>{ord.deliveredQuantity ?? ord.confirmedQuantity} {ord.unit}</strong> ·
                  Settlement Status: <strong>{settlement?.settlementStatus || ord.settlementStatus}</strong>
                </p>
              </div>
            </div>
            {delivery.receiptAvailable && delivery.receipt && (
              <button
                type="button"
                onClick={() => orderApi.downloadInvoicePdf(delivery.receipt.id, delivery.receipt.invoiceNumber)}
                className="px-4 py-2 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <FileText size={14} /> Download Receipt ({delivery.receipt.invoiceNumber})
              </button>
            )}
          </div>
        </section>
      )}

      {/* Active Dispute Alert */}
      {(isDisputed || activeDeliveryIssue) && (
        <div role="alert" className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-rose-950">
          <ShieldAlert size={19} className="text-rose-700 flex-shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <h3 className="font-black text-sm">
              Order Under Dispute Safeguard {activeDeliveryIssue ? `(${activeDeliveryIssue.ticketNumber})` : ''}
            </h3>
            <p>
              Escrow Status: <strong>{settlement?.escrowStatus || ord.escrowStatus}</strong>
              {activeDeliveryIssue ? ` · Issue: ${activeDeliveryIssue.category} · Status: ${activeDeliveryIssue.status}` : ''}
            </p>
            {activeDeliveryIssue?.description && <p className="text-rose-800">{activeDeliveryIssue.description}</p>}
          </div>
        </div>
      )}

      {/* Module 1 Header Order Summary */}
      <section aria-label="Order Information" className="bg-white border border-[#DDE5DC] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DDE5DC]">
          <div>
            <div className="flex items-center gap-2">
              <Package size={17} className="text-[#245C43]" />
              <h1 className="text-lg font-black text-[#202820]">{ord.cropName} · {ord.requestNumber}</h1>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#245C43] border border-emerald-200">
                {delivery.status}
              </span>
            </div>
            <p className="text-[11px] text-[#68736B]">
              Created: {ord.createdAt ? new Date(ord.createdAt).toLocaleString('en-IN') : 'N/A'} ·
              {info.trackingNumber ? ` Tracking #: ${info.trackingNumber} ·` : ''} Last updated:{' '}
              {info.lastUpdatedAt ? new Date(info.lastUpdatedAt).toLocaleString('en-IN') : 'N/A'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
          <div>
            <span className="text-[10px] text-[#68736B] block">Verified Grade</span>
            <strong className="text-[#202820]">{gradeLabel}</strong>
          </div>
          <div>
            <span className="text-[10px] text-[#68736B] block">Confirmed Qty</span>
            <strong className="text-[#202820]">{ord.confirmedQuantity} {ord.unit}</strong>
          </div>
          <div>
            <span className="text-[10px] text-[#68736B] block">Locked Unit Price</span>
            <strong className="text-[#202820]">₹{ord.lockedUnitPrice}/{ord.unit}</strong>
          </div>
          <div>
            <span className="text-[10px] text-[#68736B] block">Produce Amount</span>
            <strong className="text-[#202820]">₹{Number(ord.totalProduceAmount || 0).toLocaleString('en-IN')}</strong>
          </div>
          <div>
            <span className="text-[10px] text-[#68736B] block">Logistics Charges</span>
            <strong className="text-[#202820]">
              {ord.logisticsCharges != null ? `₹${Number(ord.logisticsCharges).toLocaleString('en-IN')}` : 'Not billed separately'}
            </strong>
          </div>
          <div>
            <span className="text-[10px] text-[#68736B] block">Platform Fee</span>
            <strong className="text-[#202820]">₹{Number(ord.platformFee || 0).toLocaleString('en-IN')}</strong>
          </div>
          <div>
            <span className="text-[10px] text-[#68736B] block">Escrow Status</span>
            <strong className="text-[#245C43]">{ord.escrowStatus}</strong>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Module 2 — 12-Milestone Delivery Timeline */}
        <section aria-label="Delivery Status Timeline" className="lg:col-span-7 bg-white border border-[#DDE5DC] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#DDE5DC]">
            <h2 className="text-sm font-black text-[#202820]">Delivery Status Timeline</h2>
            <span className="text-[11px] font-semibold text-[#68736B]">Authoritative Backend Milestones</span>
          </div>

          <ol className="space-y-3">
            {(delivery.milestones || []).map((ms) => {
              const st = MILESTONE_STYLES[ms.state] || MILESTONE_STYLES.PENDING;
              return (
                <li key={ms.key} className="flex items-start gap-3 text-xs">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-black mt-0.5 ${st.dot}`}>
                    {ms.state === 'COMPLETED' ? <CheckCircle2 size={13} /> : ms.step}
                  </div>
                  <div className="flex-1 min-w-0 pb-2 border-b border-slate-100 last:border-b-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-[#202820]">{ms.title}</strong>
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${st.badge}`}>
                          {st.label}
                        </span>
                        {ms.timestamp && (
                          <span className="text-[10px] text-[#68736B]">
                            {new Date(ms.timestamp).toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-[#68736B] mt-0.5">{ms.message}</p>
                    {ms.lastUpdatedAt && (
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        Last update: {new Date(ms.lastUpdatedAt).toLocaleString('en-IN')}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Right Column: Module 5 OTP + Module 3 Partner + Module 4 Location/Tracking + Module 7 Settlement */}
        <div className="lg:col-span-5 space-y-5">
          {/* Module 5: Protected Delivery Confirmation OTP */}
          <section aria-label="Delivery Confirmation OTP" className="bg-white border-2 border-[#245C43] rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-[#202820] flex items-center gap-2">
                <KeyRound size={17} className="text-[#245C43]" />
                <span>Delivery Confirmation OTP</span>
              </h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-[#245C43] border border-emerald-200">
                {otpState?.otpState || 'UNAVAILABLE'}
              </span>
            </div>

            {otpState?.available && otpState?.otpState === 'ACTIVE' && otpState?.deliveryOtp ? (
              <div className="space-y-3">
                <p className="text-xs text-[#202820]">
                  Share this OTP with the delivery partner only after you have received and checked your produce.
                </p>

                <div className="p-4 rounded-xl bg-[#245C43] text-white flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-emerald-100 block">
                      Order {ord.requestNumber} · Status: {otpState.deliveryStatus}
                    </span>
                    <span
                      data-testid="buyer-delivery-otp"
                      className="text-3xl font-mono font-black tracking-[0.35em]"
                    >
                      {otpState.deliveryOtp}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyOtp}
                    className="px-3 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    {copiedOtp ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedOtp ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {otpState.expiresAt && (
                  <p className="text-[11px] text-[#68736B]">
                    Valid until: <strong>{new Date(otpState.expiresAt).toLocaleString('en-IN')}</strong>
                  </p>
                )}

                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 font-semibold flex items-start gap-2">
                  <AlertTriangle size={14} className="text-amber-600 flex-shrink-0 mt-0.5" />
                  <span>
                    Do not share this OTP before the produce has physically arrived and you have checked the delivery.
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#F8FAF8] border border-[#DDE5DC] text-xs text-[#68736B] space-y-1">
                <p className="font-semibold text-[#202820]">{otpState?.message || 'Delivery OTP is not active yet.'}</p>
                {otpState?.verifiedAt && (
                  <p className="text-[11px]">Verified at: {new Date(otpState.verifiedAt).toLocaleString('en-IN')}</p>
                )}
              </div>
            )}
          </section>

          {/* Module 3: Delivery Partner & Vehicle Details */}
          <section aria-label="Delivery Partner Details" className="bg-white border border-[#DDE5DC] rounded-2xl p-5 space-y-2.5 text-xs">
            <h2 className="text-sm font-black text-[#202820] flex items-center gap-2">
              <Truck size={16} className="text-[#245C43]" />
              <span>Delivery Partner & Vehicle Details</span>
            </h2>
            {partner.assigned ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[#68736B]">Assigned Driver:</span>
                  <div className="flex items-center gap-1.5">
                    <strong className="text-[#202820]">{partner.driverName}</strong>
                    {partner.driverVerified && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[10px] font-bold">
                        <ShieldCheck size={11} /> Verified
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#68736B]">Vehicle Type:</span>
                  <strong className="text-[#202820]">{partner.vehicleType || 'Commercial Carrier'}</strong>
                </div>
                {partner.vehicleNumber && (
                  <div className="flex justify-between">
                    <span className="text-[#68736B]">Vehicle Registration:</span>
                    <strong className="font-mono text-[#202820]">{partner.vehicleNumber}</strong>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-[#68736B]">Scheduled Pickup:</span>
                  <strong className="text-[#202820]">
                    {partner.scheduledPickupAt ? new Date(partner.scheduledPickupAt).toLocaleString('en-IN') : 'Pending'}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#68736B]">Estimated Transit:</span>
                  <strong className="text-[#202820]">
                    {partner.estimatedTransitMinutes ? `~${partner.estimatedTransitMinutes} mins` : 'Based on logistics updates'}
                  </strong>
                </div>
                <p className="text-[11px] text-[#68736B] pt-1">
                  Contact policy: {partner.contactNote || 'Privacy protected'}
                </p>
              </div>
            ) : (
              <p className="text-[#68736B]">
                No delivery partner assigned yet. Driver and vehicle details appear after the farmer requests pickup and logistics assigns a verified vehicle.
              </p>
            )}
          </section>

          {/* Module 4: Delivery Location & Tracking */}
          <section aria-label="Delivery Location and Tracking" className="bg-white border border-[#DDE5DC] rounded-2xl p-5 space-y-2.5 text-xs">
            <h2 className="text-sm font-black text-[#202820] flex items-center gap-2">
              <Navigation size={16} className="text-[#245C43]" />
              <span>Delivery Location & Tracking</span>
            </h2>
            <div>
              <span className="text-[10px] text-[#68736B] block">Pickup Hub Region</span>
              <strong className="text-[#202820]">
                {info.pickupLocation?.hubName || 'Regional Hub'}
                {info.pickupLocation?.district ? ` (${info.pickupLocation.district}, ${info.pickupLocation.state || ''})` : ''}
              </strong>
            </div>
            <div>
              <span className="text-[10px] text-[#68736B] block">Confirmed Buyer Delivery Address</span>
              <strong className="text-[#202820] flex items-start gap-1">
                <MapPin size={13} className="text-[#245C43] flex-shrink-0 mt-0.5" />
                <span>{info.buyerDeliveryAddress}</span>
              </strong>
            </div>
            <div className="flex justify-between pt-1">
              <span className="text-[#68736B]">Estimated Delivery:</span>
              <strong className="text-[#202820]">
                {tracking?.estimatedDeliveryAt
                  ? new Date(tracking.estimatedDeliveryAt).toLocaleString('en-IN')
                  : 'Pending logistics ETA'}
              </strong>
            </div>
            {tracking?.gpsAvailable && tracking?.currentLocation ? (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
                <strong>Live GPS Telemetry:</strong> {tracking.currentLocation.latitude}, {tracking.currentLocation.longitude}
                {tracking.currentLocation.temperatureC != null ? ` · Temp: ${tracking.currentLocation.temperatureC}°C` : ''}
              </div>
            ) : (
              <div className="p-2.5 rounded-xl bg-[#F8FAF8] border border-[#DDE5DC] text-[#68736B]">
                <strong className="text-[#202820] block">Live GPS tracking is unavailable</strong>
                Showing authoritative milestone progress. Last known status: <strong>{delivery.status}</strong>.
              </div>
            )}
          </section>

          {/* Module 7: Escrow & Settlement Status */}
          <section aria-label="Escrow and Settlement Status" className="bg-white border border-[#DDE5DC] rounded-2xl p-5 space-y-2.5 text-xs">
            <h2 className="text-sm font-black text-[#202820] flex items-center gap-2">
              <Scale size={16} className="text-[#245C43]" />
              <span>Escrow & Settlement Status</span>
            </h2>
            <div className="flex justify-between">
              <span className="text-[#68736B]">Escrow Account Status:</span>
              <strong className="text-[#245C43]">{settlement?.escrowStatus || ord.escrowStatus}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#68736B]">Settlement Status:</span>
              <strong className="text-[#202820]">{settlement?.settlementStatus || ord.settlementStatus}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#68736B]">Farmer Payout:</span>
              <strong className="text-[#202820]">{settlement?.farmerPayoutStatus || ord.farmerPayoutStatus}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#68736B]">Driver Freight Payout:</span>
              <strong className="text-[#202820]">{settlement?.driverPayoutStatus || ord.driverPayoutStatus}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#68736B]">Escrow Amount:</span>
              <strong className="text-[#202820]">₹{Number(settlement?.escrowAmount || ord.totalPaidEscrow || 0).toLocaleString('en-IN')}</strong>
            </div>
            {settlement?.transactionRef && (
              <div className="flex justify-between">
                <span className="text-[#68736B]">Payment Reference:</span>
                <strong className="font-mono text-[#202820]">{settlement.transactionRef}</strong>
              </div>
            )}
            <p className="text-[11px] text-[#68736B] pt-1 border-t border-slate-100">
              {settlement?.settlementNote || 'Settlement transitions are strictly executed by backend events.'}
            </p>
          </section>
        </div>
      </div>

      {showIssueModal && (
        <DeliveryIssueModal
          isOpen={showIssueModal}
          onClose={() => setShowIssueModal(false)}
          orderId={delivery.id}
          requestNumber={delivery.requestNumber}
          escrowStatus={settlement?.escrowStatus || ord.escrowStatus}
          onIssueSubmitted={() => {
            setShowIssueModal(false);
            fetchAll(true);
          }}
        />
      )}
    </div>
  );
}
