/**
 * Shared badge styling and human-readable status labels for Buyer Orders (Legacy & Direct V2).
 */
export function getOrderStatusBadge(status) {
  switch (status) {
    case 'CONFIRMED':
      return { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', label: 'Order Confirmed' };
    case 'ESCROW_FUNDED':
      return { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', label: 'Escrow Funded' };
    case 'PROCESSING':
      return { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', label: 'Supplier Processing' };
    case 'DELIVERY_PARTNER_REQUESTED':
      return { bg: 'bg-sky-50', text: 'text-sky-800', border: 'border-sky-200', label: 'Partner Requested' };
    case 'READY_FOR_DISPATCH':
      return { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', label: 'Ready for Dispatch' };
    case 'DRIVER_ASSIGNED':
      return { bg: 'bg-indigo-50', text: 'text-indigo-800', border: 'border-indigo-200', label: 'Driver Assigned' };
    case 'PICKUP_SCHEDULED':
      return { bg: 'bg-blue-50', text: 'text-blue-800', border: 'border-blue-200', label: 'Pickup Scheduled' };
    case 'PICKED_UP':
    case 'IN_TRANSIT':
    case 'SHIPPED':
      return { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', label: 'In Transit' };
    case 'REACHED_DELIVERY_LOCATION':
    case 'OUT_FOR_DELIVERY':
      return { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200', label: 'Out for Delivery' };
    case 'DELIVERED':
    case 'DELIVERY_VERIFIED':
      return { bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300', label: 'Delivered' };
    case 'COMPLETED':
      return { bg: 'bg-emerald-100', text: 'text-emerald-900', border: 'border-emerald-300', label: 'Completed & Settled' };
    case 'DELAYED':
      return { bg: 'bg-orange-50', text: 'text-orange-800', border: 'border-orange-200', label: 'Delivery Delayed' };
    case 'DISPUTED':
      return { bg: 'bg-rose-50', text: 'text-rose-800', border: 'border-rose-200', label: 'Disputed' };
    case 'DELIVERY_FAILED':
    case 'CANCELLED':
      return { bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200', label: 'Cancelled' };
    default:
      return { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200', label: status };
  }
}

export default getOrderStatusBadge;
