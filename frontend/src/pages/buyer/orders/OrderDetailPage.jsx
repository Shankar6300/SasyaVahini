import React, { useState, useEffect } from 'react';
import {
  Package, ArrowLeft, Clock, FileText, Truck, CheckCircle2,
  AlertCircle, XCircle, ShieldCheck, MapPin, Building2,
  Calendar, KeyRound, AlertTriangle, RefreshCw
} from 'lucide-react';
import orderApi from '@/services/orderApi';
import { getOrderStatusBadge } from '@/utils/orderStatusBadge';

const OrderDetailPage = ({ orderId, onBack, onTrack }) => {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Cancellation Modal State
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('Change of delivery plans');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState(null);

  const fetchOrder = async () => {
    try {
      setLoading(true);
      setError(null);
      try {
        const data = await orderApi.getOrderDetails(orderId);
        setOrder(data);
        return;
      } catch (primaryErr) {
        // Backend getOrderById treats non-UUID identifiers as orderNumber; resolve non-UUID ids via list lookup
        const listRes = await orderApi.getOrders({ limit: 50 }).catch(() => null);
        const list = Array.isArray(listRes) ? listRes : (listRes?.orders || []);
        const matched = list.find((o) => o.id === orderId || o.orderNumber === orderId);
        if (matched?.orderNumber && matched.orderNumber !== orderId) {
          const resolved = await orderApi.getOrderDetails(matched.orderNumber);
          setOrder(resolved);
          return;
        }
        if (matched) {
          setOrder(matched);
          return;
        }
        throw primaryErr;
      }
    } catch (err) {
      console.error('Failed to load order details:', err);
      setError('Unable to load order details. Please verify your connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (orderId) fetchOrder();
  }, [orderId]);

  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    try {
      setCancelling(true);
      setCancelError(null);
      await orderApi.cancelOrder(order.id, cancelReason);
      setCancelModalOpen(false);
      await fetchOrder();
    } catch (err) {
      setCancelError(err.response?.data?.message || 'Cancellation request failed.');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="p-16 text-center space-y-3 bg-white rounded-2xl border border-slate-200 buyer-animate-in">
        <div className="w-10 h-10 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-medium">Loading authoritative order snapshots...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="p-12 text-center space-y-4 bg-white rounded-2xl border border-slate-200 buyer-animate-in">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h3 className="text-sm font-bold text-slate-800">{error || 'Order not found'}</h3>
        <button
          onClick={onBack}
          className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl"
        >
          Back to Orders
        </button>
      </div>
    );
  }

  const badge = getOrderStatusBadge(order.status);
  const isCancellable = ['CONFIRMED', 'PROCESSING'].includes(order.status);
  const breakdown = order.priceBreakdownJson || {};

  return (
    <div className="space-y-6 buyer-animate-in">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Orders</span>
        </button>

        <div className="flex items-center gap-2">
          {order.invoice && (
            <button
              onClick={() => orderApi.downloadInvoicePdf(order.invoice.id, order.invoice.invoiceNumber)}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-emerald-600" />
              <span>Download Tax Invoice</span>
            </button>
          )}

          {onTrack && order.status !== 'CANCELLED' && (
            <button
              onClick={() => onTrack(order.id)}
              className="px-4 py-2 bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Truck className="w-4 h-4" />
              <span>Track Live Shipment</span>
            </button>
          )}

          {isCancellable && (
            <button
              onClick={() => setCancelModalOpen(true)}
              className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold rounded-xl border border-rose-200 transition-all flex items-center gap-1 cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Cancel Order</span>
            </button>
          )}
        </div>
      </div>

      {/* Order Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <h1 className="text-lg font-black text-slate-900 font-mono">{order.orderNumber}</h1>
              <span className={`text-xs font-bold px-3 py-1 rounded-full border ${badge.bg} ${badge.text} ${badge.border}`}>
                {badge.label}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Placed on {new Date(order.createdAt).toLocaleString('en-IN', { dateStyle: 'long', timeStyle: 'short' })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right">
              <span className="text-[11px] text-slate-400 block font-medium">Landed Order Total</span>
              <span className="text-lg font-black text-emerald-700">
                ₹{Number(order.agreedPriceTotal).toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>

        {/* Verification & Escrow Banner */}
        <div className="bg-emerald-50/60 rounded-xl p-3.5 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-emerald-900 font-medium">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Cryptographically Verified Payment • Direct Farmer & FPO Disbursement Protected</span>
          </div>
          <span className="font-bold text-emerald-800 bg-white px-2.5 py-1 rounded-lg border border-emerald-300">
            Payment: {order.paymentMethod || 'UPI'} (SUCCESS)
          </span>
        </div>
      </div>

      {/* Main Grid: Items & Multi-Supplier Fulfilment */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Supplier-wise Fulfilment Groups */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Supplier Fulfilment Batches</h3>
                <p className="text-xs text-slate-500">
                  SasyaVahini decomposes multi-supplier checkouts into independent farm & FPO pickup groups
                </p>
              </div>
              <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                {order.supplierOrders?.length || 1} Supplier Groups
              </span>
            </div>

            <div className="space-y-4">
              {order.supplierOrders?.length > 0 ? (
                order.supplierOrders.map((so) => (
                  <div key={so.id} className="border border-slate-200 rounded-xl p-4.5 bg-slate-50/60 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-emerald-700" />
                        <span className="text-xs font-bold text-slate-800">{so.supplierName}</span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600">
                          {so.supplierType}
                        </span>
                      </div>

                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700">
                        Status: {so.status}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>Pickup Origin: {so.pickupAddress || `${so.pickupDistrict}, Maharashtra`}</span>
                    </div>

                    {/* Items in this supplier group */}
                    <div className="divide-y divide-slate-200/60 pt-1">
                      {so.items?.map((item) => (
                        <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
                              {item.imageUrl ? (
                                <img src={item.imageUrl} alt={item.productName} className="w-full h-full object-cover" />
                              ) : (
                                <Package className="w-4 h-4 text-slate-400" />
                              )}
                            </div>
                            <div>
                              <span className="font-bold text-slate-800 block truncate">{item.productName}</span>
                              <span className="text-[10px] text-slate-500">
                                {item.qualityGrade || 'Grade A'} • {item.quantityKg} kg @ ₹{item.unitPrice}/kg
                              </span>
                            </div>
                          </div>
                          <span className="font-bold text-slate-900 shrink-0">
                            ₹{Number(item.totalPrice).toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : order.items?.length > 0 ? (
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 divide-y divide-slate-200/60">
                  {order.items.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-bold text-slate-800 block">{item.productName}</span>
                        <span className="text-[10px] text-slate-500">
                          {item.qualityGrade || 'Grade A'} • {item.quantityKg} kg @ ₹{item.unitPrice}/kg
                        </span>
                      </div>
                      <span className="font-bold text-slate-900 shrink-0">
                        ₹{Number(item.totalPrice).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">
                      Consolidated Order Batch ({order.totalQuantityKg || 0} kg)
                    </span>
                    <span className="font-bold text-emerald-700">
                      ₹{Number(order.agreedPriceTotal || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  {order.shipment?.stops?.filter((s) => s.stopType === 'PICKUP').map((stop) => (
                    <p key={stop.id} className="text-[11px] text-slate-600 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{stop.stopName} ({stop.address}) · {stop.quantityKg} kg</span>
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Delivery OTP & Verification */}
          {order.shipment?.deliveryOtp && order.status !== 'CANCELLED' && (
            <div className="bg-gradient-to-r from-emerald-900 to-slate-900 text-white rounded-2xl p-5 shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-emerald-400" />
                  <span className="text-xs font-bold tracking-wide">SECURE DELIVERY VERIFICATION OTP</span>
                </div>
                <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded-full font-mono text-emerald-200">
                  Single Use
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Provide this confidential 6-digit PIN to the verified SasyaVahini logistics driver upon inspection of produce quality.
              </p>
              <div className="pt-2">
                <span className="text-2xl font-mono font-black tracking-widest text-emerald-300 bg-black/40 px-4 py-2 rounded-xl inline-block border border-white/20">
                  {order.shipment.deliveryOtp}
                </span>
              </div>
            </div>
          )}

          {/* Status Transition Audit Log */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-800">Order Audit Trail & Transition Log</h3>
            <div className="space-y-3">
              {order.statusHistory?.length > 0 ? (
                order.statusHistory.map((ev, idx) => (
                  <div key={ev.id || idx} className="flex items-start gap-3 text-xs border-l-2 border-emerald-500 pl-3 py-1">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800">{ev.toStatus}</span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(ev.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                        </span>
                      </div>
                      <p className="text-slate-500 text-[11px]">{ev.reason || 'Status milestone recorded'}</p>
                    </div>
                  </div>
                ))
              ) : order.shipment?.milestoneHistory?.length > 0 ? (
                order.shipment.milestoneHistory.map((ms, idx) => (
                  <div key={ms.id || idx} className="flex items-start gap-3 text-xs border-l-2 border-emerald-500 pl-3 py-1">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800">{ms.milestone || ms.status}</span>
                        {ms.recordedAt && (
                          <span className="text-[11px] text-slate-400">
                            {new Date(ms.recordedAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-500 text-[11px]">{ms.notes || 'Milestone recorded'}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex items-start gap-3 text-xs border-l-2 border-emerald-500 pl-3 py-1">
                  <div className="space-y-0.5">
                    <span className="font-bold text-slate-800">{order.status}</span>
                    <p className="text-slate-500 text-[11px]">Order recorded on {new Date(order.createdAt).toLocaleString('en-IN')}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Pricing Breakdown & Delivery Address */}
        <div className="space-y-6">
          {/* Landed Cost Breakdown */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-slate-800">Authoritative Cost Breakdown</h3>
            <div className="space-y-2 text-xs divide-y divide-slate-100">
              <div className="flex justify-between py-1 text-slate-600">
                <span>Produce Net Subtotal:</span>
                <span className="font-bold text-slate-800">
                  ₹{Number(order.subtotal ?? breakdown.productSubtotal ?? breakdown.subtotal ?? order.agreedPriceTotal ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between py-1 text-slate-600">
                <span>Agricultural Road Freight:</span>
                <span className="font-bold text-slate-800">
                  ₹{Number(order.deliveryFee || breakdown.freightCharge || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between py-1 text-slate-600">
                <span>FPO Aggregation & Handling:</span>
                <span className="font-bold text-slate-800">
                  ₹{Number(order.platformFee || breakdown.fpoHandlingFee || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between py-1 text-emerald-700 font-semibold">
                <span>Applicable GST:</span>
                <span>₹0.00 (0% Exempt)</span>
              </div>
              <div className="flex justify-between pt-2.5 text-sm font-black text-slate-900">
                <span>Landed Total Paid:</span>
                <span className="text-emerald-700">
                  ₹{Number(order.agreedPriceTotal).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
            <p className="text-[10px] text-slate-400 italic">
              0% GST — Raw agricultural produce is exempt under Indian GST schedules.
            </p>
          </div>

          {/* Delivery Address Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-bold text-slate-800">Delivery Destination</h3>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed font-medium">
              {order.deliveryAddress}
            </p>
            {order.scheduledDelivery && (
              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Estimated Window: {new Date(order.scheduledDelivery).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cancellation Modal */}
      {cancelModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-rose-600">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-sm font-bold text-slate-900">Request Order Cancellation</h3>
            </div>
            <p className="text-xs text-slate-500">
              Cancelling order <strong className="font-mono text-slate-800">{order.orderNumber}</strong> will immediately release the reserved produce lots back to the farmers and initiate refund reconciliation.
            </p>

            {cancelError && (
              <div className="p-3 bg-rose-50 text-rose-700 text-xs rounded-xl border border-rose-200">
                {cancelError}
              </div>
            )}

            <form onSubmit={handleCancelSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Reason for Cancellation</label>
                <select
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none"
                >
                  <option value="Change of delivery plans">Change of delivery plans</option>
                  <option value="Ordered wrong produce quantity">Ordered wrong produce quantity</option>
                  <option value="Duplicate order placed">Duplicate order placed</option>
                  <option value="Procurement delayed by management">Procurement delayed by management</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelModalOpen(false)}
                  disabled={cancelling}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Keep Order
                </button>
                <button
                  type="submit"
                  disabled={cancelling}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-sm transition-colors cursor-pointer"
                >
                  {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrderDetailPage;
