import React, { useState, useEffect, useCallback } from 'react';
import {
  Truck,
  PackageCheck,
  Clock,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Loader2,
  CheckCircle2,
  Package,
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

const SHIPMENT_STATUS_TABS = [
  { id: 'ALL', label: 'All Shipments', match: () => true },
  {
    id: 'ASSIGNED_READY',
    label: 'Driver Assigned / Ready',
    match: (d) => ['ESCROW_FUNDED', 'DELIVERY_PARTNER_REQUESTED', 'DRIVER_ASSIGNED', 'PICKUP_SCHEDULED'].includes(d.status),
  },
  {
    id: 'IN_TRANSIT',
    label: 'In Transit',
    match: (d) => ['PICKED_UP', 'IN_TRANSIT', 'REACHED_DELIVERY_LOCATION', 'DELAYED'].includes(d.status),
  },
  {
    id: 'DELIVERED',
    label: 'Delivered',
    match: (d) => ['DELIVERED', 'COMPLETED'].includes(d.status),
  },
  {
    id: 'ISSUES',
    label: 'Issues / Disputed',
    match: (d) => ['DISPUTED', 'DELIVERY_FAILED'].includes(d.status),
  },
];

/**
 * TwoTierLogisticsPage — Dedicated Buyer Shipment & Milestone Tracking View
 * Shows only real escrow-cleared shipments filtered by order status, opening DirectOrderDeliveryView per order.
 */
export default function TwoTierLogisticsPage({ onTrackShipment, onBrowseMarketplace }) {
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const loadDeliveries = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      const res = await directDeliveryApi.getDeliveries();
      setDeliveries(Array.isArray(res?.deliveries) ? res.deliveries : []);
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'Failed to load shipments.');
      setDeliveries([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDeliveries(false);
  }, [loadDeliveries]);

  const activeTabConfig = SHIPMENT_STATUS_TABS.find((t) => t.id === statusFilter) || SHIPMENT_STATUS_TABS[0];
  const filteredDeliveries = deliveries.filter(activeTabConfig.match);

  return (
    <div className="space-y-5 buyer-animate-in">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-[#DDE5DC] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Truck size={20} className="text-[#245C43]" />
            <h1 className="text-xl font-black text-[#202820]">Two-Tier Agricultural Logistics & Shipments</h1>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#245C43] border border-emerald-200">
              {deliveries.length} Active
            </span>
          </div>
          <p className="text-xs text-[#68736B] mt-1">
            Monitor live two-tier shipments by order status, inspect 12-step delivery milestones, and view your Delivery Confirmation OTP.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadDeliveries(true)}
          disabled={refreshing}
          className="px-3.5 py-2 rounded-xl border border-[#DDE5DC] bg-white hover:bg-slate-50 text-xs font-bold text-[#202820] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw size={13} className={refreshing ? 'animate-spin text-[#245C43]' : ''} />
          <span>Refresh Shipments</span>
        </button>
      </div>

      {/* Order-Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {SHIPMENT_STATUS_TABS.map((tab) => {
          const count = deliveries.filter(tab.match).length;
          const isActive = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                isActive
                  ? 'bg-[#245C43] text-white border-[#245C43]'
                  : 'bg-white text-[#68736B] border-[#DDE5DC] hover:text-[#202820]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-[#F0F4F0] text-[#245C43]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-[#DDE5DC]">
          <Loader2 size={28} className="animate-spin mx-auto text-[#245C43] mb-2" />
          <p className="text-xs font-semibold text-[#68736B]">Loading two-tier shipment records...</p>
        </div>
      ) : error ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-rose-200 space-y-3">
          <AlertTriangle size={28} className="mx-auto text-rose-600" />
          <h3 className="text-sm font-black text-[#202820]">{error}</h3>
          <button
            type="button"
            onClick={() => loadDeliveries(false)}
            className="px-4 py-2 rounded-xl bg-[#245C43] text-white text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : filteredDeliveries.length === 0 ? (
        <div className="p-10 text-center bg-white rounded-2xl border border-[#DDE5DC] space-y-3">
          <Package size={36} className="mx-auto text-[#245C43]/60" />
          <h3 className="text-sm font-black text-[#202820]">
            {statusFilter === 'ALL'
              ? 'No Two-Tier Shipments Found'
              : `No Shipments in "${activeTabConfig.label}"`}
          </h3>
          <p className="text-xs text-[#68736B] max-w-md mx-auto">
            {statusFilter === 'ALL'
              ? 'Shipments appear here once an order request has passed farm-gate quality approval and escrow funding.'
              : `There are currently no shipments with status "${activeTabConfig.label}".`}
          </p>
          {statusFilter === 'ALL' ? (
            onBrowseMarketplace && (
              <button
                type="button"
                onClick={onBrowseMarketplace}
                className="px-4 py-2 rounded-xl bg-[#245C43] text-white text-xs font-bold cursor-pointer"
              >
                Browse Marketplace
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className="px-4 py-2 rounded-xl border border-[#245C43] text-[#245C43] hover:bg-[#E8F0E8] text-xs font-bold cursor-pointer"
            >
              View All Shipments ({deliveries.length})
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredDeliveries.map((del) => {
            const pill = STATUS_PILLS[del.status] || {
              label: del.status,
              cls: 'bg-slate-100 text-slate-700 border-slate-200',
            };
            const ord = del.orderInfo || {};
            const info = del.deliveryInfo || {};
            const partner = del.deliveryPartner || {};
            const gradeLabel = String(ord.verifiedGrade || 'GRADE_A').replace('GRADE_', 'Grade ');
            const milestones = Array.isArray(del.milestones) ? del.milestones : [];
            const completedCount = milestones.filter((m) => m.state === 'COMPLETED').length;
            const currentMilestone = milestones.find((m) => m.state === 'IN_PROGRESS') || milestones[completedCount - 1];

            return (
              <article
                key={del.id}
                className="bg-white border border-[#DDE5DC] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold text-[#68736B]">{del.requestNumber}</span>
                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${pill.cls}`}>
                      {pill.label}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FAFBF9] border border-[#DDE5DC] text-[#202820]">
                      Escrow: {ord.escrowStatus}
                    </span>
                    {del.otpEligibility?.eligibleForOtpDisplay && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-700 text-white">
                        <ShieldCheck size={12} /> Delivery OTP Ready
                      </span>
                    )}
                  </div>

                  <h3 className="text-base font-black text-[#202820]">
                    {ord.cropName} ({gradeLabel}) · {ord.confirmedQuantity} {ord.unit} @ ₹{ord.lockedUnitPrice}/{ord.unit}
                    {' · '}
                    <span className="text-[#245C43]">
                      Escrow: ₹{Number(ord.totalPaidEscrow || 0).toLocaleString('en-IN')}
                    </span>
                  </h3>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#68736B]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={13} className="text-[#245C43]" />
                      From: <strong className="text-[#202820]">{info.pickupLocation?.hubName || info.pickupLocation?.district || 'Origin Hub'}</strong>
                      {' → '}
                      <strong className="text-[#202820] truncate max-w-[260px]">{info.buyerDeliveryAddress}</strong>
                    </span>
                    {partner.assigned && (
                      <span className="inline-flex items-center gap-1">
                        <PackageCheck size={13} className="text-sky-700" />
                        Driver: <strong className="text-[#202820]">{partner.driverName}</strong>
                        {partner.vehicleNumber ? ` (${partner.vehicleType || 'Vehicle'} · ${partner.vehicleNumber})` : ''}
                      </span>
                    )}
                    {info.estimatedDeliveryAt && !del.deliveryCompleted && (
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} /> ETA: {new Date(info.estimatedDeliveryAt).toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>

                  {milestones.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#68736B] pt-0.5">
                      <span className="font-bold text-[#245C43]">
                        Milestones: {completedCount}/{milestones.length} completed
                      </span>
                      {currentMilestone && (
                        <span>
                          • Current stage: <strong className="text-[#202820]">{currentMilestone.title}</strong>
                        </span>
                      )}
                    </div>
                  )}

                  {del.deliveryCompleted && info.deliveredAt && (
                    <p className="text-[11px] font-bold text-emerald-800 inline-flex items-center gap-1">
                      <CheckCircle2 size={12} /> Delivered on {new Date(info.deliveredAt).toLocaleString('en-IN')}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => onTrackShipment?.(del.id)}
                    className="px-4 py-2.5 rounded-xl bg-[#245C43] hover:bg-[#173F30] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                  >
                    <Truck size={14} />
                    <span>Track Shipment</span>
                    <ArrowRight size={13} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
