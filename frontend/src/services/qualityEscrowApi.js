/**
 * SasyaVahini — Version 2 Phase 4: Quality Report Review, Escrow & Dispute API Client
 *
 * Owner: Member 3 (Buyer Portal — Version 2 Phase 4)
 */

import api from './api';

export const qualityEscrowApi = {
  async getQualityReviewOrders() {
    const res = await api.get('/buyer/quality-reviews');
    return res.data?.data || { total: 0, orders: [] };
  },

  async getOrderQualityReport(orderId, reportId = null) {
    const params = reportId ? { reportId } : {};
    const res = await api.get(`/buyer/order-requests/${orderId}/quality-report`, { params });
    return res.data?.data;
  },

  async approveQualityAndInitEscrow(orderId, payload) {
    const res = await api.post(`/buyer/order-requests/${orderId}/quality-approve`, payload);
    return res.data?.data;
  },

  async verifyEscrowPayment(orderId, payload) {
    const res = await api.post(`/buyer/order-requests/${orderId}/escrow/verify`, payload);
    return res.data?.data;
  },

  async sandboxAuthorizeEscrow(orderId, payload) {
    const res = await api.post(`/buyer/order-requests/${orderId}/escrow/sandbox-authorize`, payload);
    return res.data?.data;
  },

  async getEscrowStatus(orderId) {
    const res = await api.get(`/buyer/order-requests/${orderId}/escrow`);
    return res.data?.data;
  },

  async raiseQualityDispute(orderId, payload) {
    const res = await api.post(`/buyer/order-requests/${orderId}/disputes`, payload);
    return res.data?.data;
  },

  async getDisputeStatus(orderId) {
    const res = await api.get(`/buyer/order-requests/${orderId}/disputes`);
    return res.data?.data || { total: 0, disputes: [] };
  },
};

export default qualityEscrowApi;
