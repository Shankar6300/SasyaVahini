import React, { useState, useEffect } from 'react';
import {
  Package, Search, Filter, Clock, ChevronRight, FileText, Truck,
  CheckCircle2, AlertCircle, XCircle, ArrowUpRight, RefreshCw,
  ShoppingBag, ShieldCheck, MapPin, Store
} from 'lucide-react';
import orderApi from '@/services/orderApi';
import QualityPendingReviewSection from '@/components/buyer/orders/QualityPendingReviewSection';
import DeliveryReadyOrdersSection from '@/components/buyer/orders/DeliveryReadyOrdersSection';

const STATUS_FILTERS = [
  { id: 'ALL', label: 'All Orders' },
  { id: 'CONFIRMED', label: 'Confirmed' },
  { id: 'PROCESSING', label: 'Processing' },
  { id: 'READY_FOR_DISPATCH', label: 'Ready for Dispatch' },
  { id: 'SHIPPED', label: 'Shipped / In Transit' },
  { id: 'DELIVERED', label: 'Delivered' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

const getStatusBadge = (status) => {
  switch (status) {
    case 'CONFIRMED':
      return { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', label: 'Order Confirmed' };
    case 'PROCESSING':
      return { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', label: 'Supplier Processing' };
    case 'READY_FOR_DISPATCH':
      return { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', label: 'Ready for Dispatch' };
    case 'PICKED_UP':
    case 'IN_TRANSIT':
    case 'SHIPPED':
      return { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', label: 'In Transit' };
    case 'OUT_FOR_DELIVERY':
      return { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200', label: 'Out for Delivery' };
    case 'DELIVERED':
    case 'DELIVERY_VERIFIED':
      return { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300', label: 'Delivered' };
    case 'CANCELLED':
      return { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', label: 'Cancelled' };
    default:
      return { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200', label: status };
  }
};

const OrdersPage = ({ onSelectOrder, onTrackOrder, onOpenDirectDelivery, onBrowseMarketplace }) => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeStatus, setActiveStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [totalCount, setTotalCount] = useState(0);

  const fetchOrders = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const params = {};
      if (activeStatus !== 'ALL') params.status = activeStatus;
      if (searchQuery.trim()) params.search = searchQuery.trim();

      const data = await orderApi.getOrders(params);
      const orderList = Array.isArray(data) ? data : (data?.orders || []);
      setOrders(orderList);
      setTotalCount(data?.total ?? (Array.isArray(data) ? data.length : orderList.length));
    } catch (err) {
      console.error('Failed to load orders:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [activeStatus]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchOrders();
  };

  return (
    <div className="space-y-6 buyer-animate-in">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-800">My Agricultural Orders</h1>
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              {totalCount} Total
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Authoritative order tracking, immutable purchase snapshots, and verified supplier deliveries
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto">
          <button
            onClick={() => fetchOrders(true)}
            disabled={refreshing}
            className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition-all flex items-center justify-center cursor-pointer"
            title="Refresh Orders"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
          </button>

          {onBrowseMarketplace && (
            <button
              onClick={onBrowseMarketplace}
              className="px-4 py-2.5 bg-[#07875B] hover:bg-[#066e4a] text-white text-xs font-bold rounded-xl shadow-sm hover:shadow transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Store className="w-4 h-4" />
              <span>Browse Produce</span>
            </button>
          )}
        </div>
      </div>

      {/* Phase 4: Quality Report Pending Review & Escrow */}
      <QualityPendingReviewSection onOrderUpdated={() => fetchOrders(true)} />

      {/* Phase 5: Pickup, Transit Tracking & Protected Delivery OTP */}
      <DeliveryReadyOrdersSection onOpenDelivery={onOpenDirectDelivery} />

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 text-xs">
          {STATUS_FILTERS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveStatus(tab.id)}
              className={`px-3 py-2 rounded-xl font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeStatus === tab.id
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="relative min-w-[240px]">
          <input
            type="text"
            placeholder="Search by Order # or Produce..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:border-emerald-600 font-medium transition-all"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        </form>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="p-16 text-center space-y-3 bg-white rounded-2xl border border-slate-200">
          <div className="w-10 h-10 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-500 font-medium">Loading verified orders...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="p-16 text-center space-y-4 bg-white rounded-2xl border border-dashed border-slate-300">
          <div className="w-14 h-14 rounded-2xl bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mx-auto">
            <ShoppingBag className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-800">No orders found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {searchQuery || activeStatus !== 'ALL'
                ? 'No orders match your filter criteria. Try selecting another status.'
                : 'You have not placed any orders yet. Explore fresh produce directly from farmers & FPOs.'}
            </p>
          </div>
          {onBrowseMarketplace && (
            <button
              onClick={onBrowseMarketplace}
              className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl shadow-sm transition-all inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Explore Marketplace</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const badge = getStatusBadge(order.status);
            const dateStr = new Date(order.createdAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });

            return (
              <div
                key={order.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:border-emerald-300 transition-all space-y-4"
              >
                {/* Top Row: Order ID, Date, Status */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-black text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg">
                      {order.orderNumber}
                    </span>
                    <span className="text-xs text-slate-400">•</span>
                    <span className="text-xs text-slate-500 font-medium">Placed on {dateStr}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className={`text-[11px] font-bold px-3 py-1 rounded-full border ${badge.bg} ${badge.text} ${badge.border}`}>
                      {badge.label}
                    </span>
                    {order.paymentStatus === 'PAID' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <ShieldCheck className="w-3 h-3 text-emerald-600" />
                        Verified Paid
                      </span>
                    )}
                  </div>
                </div>

                {/* Middle: Items summary */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
                  <div className="md:col-span-2 space-y-2">
                    {order.items?.slice(0, 3).map((item) => (
                      <div key={item.id} className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                          {item.imageUrl ? (
                            <img src={item.imageUrl} alt={item.productName} className="w-full h-full object-cover" />
                          ) : (
                            <Package className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-800 truncate">{item.productName}</p>
                          <p className="text-[11px] text-slate-500">
                            {item.quantityKg} kg @ ₹{item.unitPrice}/kg • {item.supplierName || 'Farm Producer'}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-slate-800 shrink-0">
                          ₹{Number(item.totalPrice).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ))}

                    {order.items?.length > 3 && (
                      <p className="text-[11px] text-slate-500 font-semibold pl-13">
                        + {order.items.length - 3} more items in this order
                      </p>
                    )}
                  </div>

                  {/* Right side: Landed Amount & Delivery */}
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-500">Total Produce:</span>
                      <span className="font-bold text-slate-800">
                        {order.totalQuantityKg || order.items?.reduce((s, it) => s + (Number(it.quantityKg) || 0), 0) || 0} kg
                      </span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-500">Landed Amount:</span>
                      <span className="text-sm font-extrabold text-emerald-700">
                        ₹{Number(order.agreedPriceTotal).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="pt-1 border-t border-slate-200/80 flex items-start gap-1 text-[11px] text-slate-500">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span className="truncate">{order.deliveryAddress || 'Standard Delivery'}</span>
                    </div>
                  </div>
                </div>

                {/* Bottom Actions Row */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2 text-xs">
                    {order.shipment?.trackingNumber && (
                      <span className="text-slate-500 font-mono text-[11px]">
                        Tracking: <strong className="text-slate-700">{order.shipment.trackingNumber}</strong>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {order.invoice && (
                      <button
                        onClick={() => orderApi.downloadInvoicePdf(order.invoice.id, order.invoice.invoiceNumber)}
                        className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        <span>Tax Invoice</span>
                      </button>
                    )}

                    {onTrackOrder && order.status !== 'CANCELLED' && (
                      <button
                        onClick={() => onTrackOrder(order.id)}
                        className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold rounded-xl border border-sky-200 transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5 text-sky-700" />
                        <span>Track Shipment</span>
                      </button>
                    )}

                    {onSelectOrder && (
                      <button
                        onClick={() => onSelectOrder(order.id)}
                        className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <span>View Details</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default OrdersPage;
