/**
 * SasyaVahini — Buyer Order Management & Logistics API (Phase 7)
 *
 * Owner: Member 3 (Ganga Satish — Buyer & Marketplace Module)
 */

import api from './api';

export const orderApi = {
  /**
   * List all buyer orders with optional status & search filter
   */
  async getOrders(params = {}) {
    const res = await api.get('/buyer/orders', { params });
    return res.data?.data || { total: 0, orders: [] };
  },

  /**
   * Fetch complete order details including snapshots and supplier groups
   */
  async getOrderDetails(orderId) {
    const res = await api.get(`/buyer/orders/${orderId}`);
    return res.data?.data;
  },

  /**
   * Request order cancellation with reason
   */
  async cancelOrder(orderId, reason) {
    const res = await api.post(`/buyer/orders/${orderId}/cancel`, { reason });
    return res.data?.data;
  },

  /**
   * Fetch live shipment tracking timeline and milestones
   */
  async getOrderTracking(orderId) {
    const res = await api.get(`/buyer/orders/${orderId}/tracking`);
    return res.data?.data;
  },

  /**
   * Download tax invoice PDF for the order
   */
  async downloadInvoicePdf(invoiceId, invoiceNumber = 'INV-Order') {
    const res = await api.get(`/buyer/invoices/${invoiceId}/download`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${invoiceNumber}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

export default orderApi;
