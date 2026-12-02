import React, { useState, useEffect, useCallback } from 'react';
import {
  Truck,
  PackageCheck,
  Clock,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import directDeliveryApi from '@/services/directDeliveryApi';

const STATUS_PILLS = {
  ESCROW_FUNDED: { label: 'Escrow Funded · Ready for Dispatch', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  DELIVERY_PARTNER_REQUESTED: { label: 'Delivery Partner Requested', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  DRIVER_ASSIGNED: { label: 'Driver Assigned', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  PICKUP_SCHEDULED: { label: 'Pickup Scheduled', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  PICKED_UP: { label: 'Pickup Completed', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  IN_TRANSIT: { label: 'In Transit', cls: 'bg-amber-100 text-amber-900 border-amber-300' },
  REACHED_DELIVERY_LOCATION: { label: 'Reached Delivery Location', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
  DELIVERED: { label: 'Delivered & OTP Verified', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  COMPLETED: { label: 'Completed & Settled', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
  DELAYED: { label: 'Delivery Delayed', cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  DELIVERY_FAILED: { label: 'Delivery Attempt Failed', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
  DISPUTED: { label: 'Disputed', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
};

/**
 * DeliveryReadyOrdersSection — Version 2 Phase 5 Buyer Order Delivery Dashboard
 * Shows Phase 4-completed DirectOrders eligible for dispatch tracking, Delivery OTP, and completion.
 */
export default function DeliveryReadyOrdersSection({ onOpenDelivery }) {
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadDeliveries = useCallback(async () => {
    try {
      const res = await directDeliveryApi.getDeliveries();
      setDeliveries(Array.isArray(res?.deliveries) ? res.deliveries : []);
    } catch {
      setDeliveries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDeliveries();
  }, [loadDeliveries]);

  if (loading) {
    return (
      <div className="bg-white border border-[#DDE5DC] rounded-2xl p-4 flex items-center gap-2 text-xs text-[#68736B]">
        <Loader2 size={14} className="animate-spin text-[#245C43]" />
        <span>Loading escrow-verified delivery shipments...</span>
      </div>
    );
  }

  if (deliveries.length === 0) return null;

  return (
    <section
      aria-label="Active & Completed Deliveries"
      className="bg-white border border-[#DDE5DC] rounded-2xl p-5 space-y-3 shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DDE5DC]">
        <div>
          <h2 className="text-base font-black text-[#202820] flex items-center gap-2">
            <Truck size={18} className="text-[#245C43]" />
            <span>Pickup, Transit Tracking & Delivery Confirmation</span>
          </h2>
          <p className="text-xs text-[#68736B]">
            Phase 5 · Track assigned carriers, view protected 4-digit Delivery OTP when eligible, and confirm completed deliveries.
          </p>
        </div>
        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#245C43] border border-emerald-200">
          {deliveries.length} Eligible
        </span>
      </div>

      <div className="space-y-2.5">
        {deliveries.map((del) => {
          const pill = STATUS_PILLS[del.status] || {
            label: del.status,
            cls: 'bg-slate-100 text-slate-700 border-slate-200',
          };
          const ord = del.orderInfo || {};
          const info = del.deliveryInfo || {};
          const partner = del.deliveryPartner || {};
          const gradeLabel = String(ord.verifiedGrade || 'GRADE_A').replace('GRADE_', 'Grade ');

          return (
            <div
              key={del.id}
              className="p-4 rounded-xl border border-[#DDE5DC] bg-[#FAFBF9] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono font-bold text-[#68736B]">{del.requestNumber}</span>
                  <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${pill.cls}`}>
                    {pill.label}
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white border border-[#DDE5DC] text-[#202820]">
                    Escrow: {ord.escrowStatus}
                  </span>
                  {del.otpEligibility?.eligibleForOtpDisplay && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-700 text-white">
                      <ShieldCheck size={12} /> Delivery OTP Ready
                    </span>
                  )}
                </div>

                <p className="text-sm font-black text-[#202820]">
                  {ord.cropName} ({gradeLabel}) · {ord.confirmedQuantity} {ord.unit} @ ₹{ord.lockedUnitPrice}/{ord.unit}
                  {' · '}
                  <span className="text-[#245C43]">
                    Escrow: ₹{Number(ord.totalPaidEscrow || 0).toLocaleString('en-IN')}
                  </span>
                </p>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#68736B]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} className="text-[#245C43]" />
                    From: <strong className="text-[#202820]">{info.pickupLocation?.hubName || info.pickupLocation?.district || 'Origin Hub'}</strong>
                    {' → '}
                    <strong className="text-[#202820] truncate max-w-[220px]">{info.buyerDeliveryAddress}</strong>
                  </span>
                  {partner.assigned && (
                    <span className="inline-flex items-center gap-1">
                      <PackageCheck size={12} className="text-sky-700" />
                      Partner: <strong className="text-[#202820]">{partner.driverName}</strong>
                      {partner.vehicleNumber ? ` (${partner.vehicleType || 'Vehicle'} · ${partner.vehicleNumber})` : ''}
                    </span>
                  )}
                  {info.estimatedDeliveryAt && !del.deliveryCompleted && (
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> ETA: {new Date(info.estimatedDeliveryAt).toLocaleString('en-IN')}
                    </span>
                  )}
                  {info.lastUpdatedAt && (
                    <span>Updated: {new Date(info.lastUpdatedAt).toLocaleString('en-IN')}</span>
                  )}
                </div>

                {del.status === 'DELAYED' && info.statusNote && (
                  <p className="text-[11px] font-semibold text-orange-800 inline-flex items-center gap-1">
                    <AlertTriangle size={12} /> {info.statusNote}
                  </p>
                )}
                {del.deliveryCompleted && (
                  <p className="text-[11px] font-bold text-emerald-800 inline-flex items-center gap-1">
                    <CheckCircle2 size={12} /> Delivered on {new Date(info.deliveredAt).toLocaleString('en-IN')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenDelivery?.(del.id)}
                  className="px-4 py-2.5 rounded-xl bg-[#245C43] hover:bg-[#173F30] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Truck size={14} />
                  <span>{del.deliveryCompleted ? 'View Delivery Receipt & Summary' : 'Open Delivery & Tracking'}</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
