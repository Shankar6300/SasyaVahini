import React, { useState, useEffect } from 'react';
import {
  Truck, ArrowLeft, CheckCircle2, Clock, MapPin, Package,
  AlertCircle, ShieldCheck, KeyRound, Building2, Navigation,
  Calendar, RefreshCw
} from 'lucide-react';
import orderApi from '@/services/orderApi';

const MILESTONES = [
  { key: 'CONFIRMED', title: 'Order Confirmed', desc: 'Verified payment received; lots reserved at farm' },
  { key: 'ASSIGNED', title: 'Logistics Assigned', desc: 'Vehicle and carrier dispatched for aggregation' },
  { key: 'PICKUP', title: 'Produce Collected', desc: 'Logistics completed pickup stops at FPO hub' },
  { key: 'TRANSIT', title: 'In Transit', desc: 'Produce moving through agricultural corridor' },
  { key: 'OUT_FOR_DELIVERY', title: 'Out for Delivery', desc: 'En route to your specified destination' },
  { key: 'DELIVERED', title: 'Delivered & Verified', desc: 'Verified delivery handover with OTP' },
];

const getMilestoneIndex = (status) => {
  switch (status) {
    case 'UNASSIGNED':
    case 'CONFIRMED':
      return 0;
    case 'ASSIGNED':
    case 'READY_FOR_DISPATCH':
      return 1;
    case 'PICKUP':
    case 'PICKED_UP':
      return 2;
    case 'TRANSIT':
    case 'IN_TRANSIT':
    case 'SHIPPED':
      return 3;
    case 'OUT_FOR_DELIVERY':
      return 4;
    case 'DELIVERED':
    case 'DELIVERY_VERIFIED':
      return 5;
    default:
      return 0;
  }
};

const OrderTrackingPage = ({ orderId, onBack }) => {
  const [shipment, setShipment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchTracking = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      const data = await orderApi.getOrderTracking(orderId);
      setShipment(data);
    } catch (err) {
      console.error('Failed to load tracking:', err);
      setError('Unable to load shipment tracking information.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (orderId) fetchTracking();
  }, [orderId]);

  if (loading) {
    return (
      <div className="p-16 text-center space-y-3 bg-white rounded-2xl border border-slate-200 buyer-animate-in">
        <div className="w-10 h-10 border-3 border-sky-600 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-medium">Connecting to SasyaVahini logistics milestone engine...</p>
      </div>
    );
  }

  if (error || !shipment) {
    return (
      <div className="p-12 text-center space-y-4 bg-white rounded-2xl border border-slate-200 buyer-animate-in">
        <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
        <h3 className="text-sm font-bold text-slate-800">{error || 'No shipment record found.'}</h3>
        <p className="text-xs text-slate-500">
          Tracking milestones become visible as soon as the logistics team processes your order batch.
        </p>
        <button
          onClick={onBack}
          className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl"
        >
          Back to Order
        </button>
      </div>
    );
  }

  const currentStep = getMilestoneIndex(shipment.status);

  return (
    <div className="space-y-6 buyer-animate-in">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Order</span>
        </button>

        <button
          onClick={() => fetchTracking(true)}
          disabled={refreshing}
          className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-sky-600' : ''}`} />
          <span>Refresh Tracking</span>
        </button>
      </div>

      {/* Shipment Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 text-white rounded-3xl p-6 sm:p-7 shadow-lg border border-sky-900/50 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                Logistics Consignment
              </span>
              <span className="text-xs text-slate-400 font-mono">
                Order: {shipment.order?.orderNumber}
              </span>
            </div>
            <h1 className="text-2xl font-black font-mono tracking-wide text-sky-300">
              {shipment.trackingNumber}
            </h1>
          </div>

          <div className="text-right">
            <span className="text-[11px] text-slate-400 block font-medium">Consignment Status</span>
            <span className="text-sm font-black text-white px-3 py-1 rounded-xl bg-sky-600/30 border border-sky-400/30 inline-block mt-0.5">
              {shipment.status}
            </span>
          </div>
        </div>

        {/* Milestone Sub-banner */}
        <div className="bg-white/10 rounded-2xl p-4 border border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-200">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Authoritative Milestone Tracking (Zero Simulated Coordinates)</span>
          </div>
          {shipment.deliveryOtp && (
            <div className="flex items-center gap-1.5 bg-black/40 px-3 py-1 rounded-lg border border-white/20">
              <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-mono font-bold text-emerald-300">OTP: {shipment.deliveryOtp}</span>
            </div>
          )}
        </div>
      </div>

      {/* Visual Milestone Stepper */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
        <h3 className="text-sm font-bold text-slate-800">Delivery Progress Milestones</h3>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {MILESTONES.map((m, idx) => {
            const isCompleted = idx < currentStep;
            const isCurrent = idx === currentStep;

            return (
              <div
                key={m.key}
                className={`p-3.5 rounded-xl border transition-all text-center space-y-2 ${
                  isCurrent
                    ? 'bg-sky-50 border-sky-300 ring-2 ring-sky-200'
                    : isCompleted
                    ? 'bg-emerald-50/60 border-emerald-200 text-slate-800'
                    : 'bg-slate-50 border-slate-200 text-slate-400'
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center mx-auto text-xs font-black ${
                    isCurrent
                      ? 'bg-sky-600 text-white'
                      : isCompleted
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-200 text-slate-500'
                  }`}
                >
                  {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                </div>
                <div>
                  <h4 className={`text-xs font-bold ${isCurrent ? 'text-sky-900' : isCompleted ? 'text-emerald-950' : 'text-slate-500'}`}>
                    {m.title}
                  </h4>
                  <p className="text-[10px] text-slate-500 mt-1 line-clamp-2 leading-tight">
                    {m.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recorded Events Log */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-800">Recorded Milestone Events</h3>
          <span className="text-xs text-slate-500 font-medium">
            {shipment.milestoneHistory?.length || 0} Events Logged
          </span>
        </div>

        {shipment.milestoneHistory && shipment.milestoneHistory.length > 0 ? (
          <div className="space-y-4">
            {shipment.milestoneHistory.map((ev, idx) => (
              <div key={ev.id || idx} className="flex items-start gap-4 text-xs border-l-2 border-sky-500 pl-4 py-1">
                <div className="w-2.5 h-2.5 rounded-full bg-sky-600 -ml-[21px] mt-1 ring-4 ring-white" />
                <div className="flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 text-xs">{ev.milestone || ev.status}</span>
                    <span className="text-[11px] text-slate-400 font-medium">
                      {new Date(ev.recordedAt || ev.createdAt).toLocaleString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-slate-700 text-xs font-medium">{ev.notes || ev.description || 'Milestone verified'}</p>
                  {ev.locationName && (
                    <div className="flex items-center gap-1 text-[11px] text-slate-500 pt-0.5">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      <span>{ev.locationName}</span>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 italic py-2">
            Order confirmed. Awaiting initial dispatch scan from the central aggregation hub.
          </p>
        )}
      </div>

      {/* Destination Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-emerald-600" />
          <h3 className="text-xs font-bold text-slate-800">Delivery Destination</h3>
        </div>
        <p className="text-xs text-slate-700 font-medium pl-6">
          {shipment.order?.deliveryAddress || 'Standard Buyer Delivery Address'}
        </p>
      </div>
    </div>
  );
};

export default OrderTrackingPage;
