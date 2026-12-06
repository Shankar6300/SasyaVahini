/**
 * SasyaVahini — Version 2 Phase 3: Direct Order Request & Discussion Room API Client
 *
 * Owner: Member 3 (Buyer Portal — Version 2 Phase 3)
 */

import api from './api';

export const directOrderApi = {
  async createOrderRequest(payload) {
    const res = await api.post('/buyer/order-requests', payload);
    return res.data?.data;
  },

  async getOrderRequests(params = {}) {
    const res = await api.get('/buyer/order-requests', { params });
    return res.data?.data || { total: 0, orders: [] };
  },

  async getOrderRequestById(orderId) {
    const res = await api.get(`/buyer/order-requests/${orderId}`);
    return res.data?.data;
  },

  async cancelOrderRequest(orderId, reason) {
    const res = await api.post(`/buyer/order-requests/${orderId}/cancel`, { reason });
    return res.data?.data;
  },

  async getOrderMessages(orderId) {
    const res = await api.get(`/buyer/order-requests/${orderId}/messages`);
    return res.data?.data;
  },

  async sendOrderMessage(orderId, payload) {
    const res = await api.post(`/buyer/order-requests/${orderId}/messages`, payload);
    return res.data?.data;
  },

  async getOrderTerms(orderId) {
    const res = await api.get(`/buyer/order-requests/${orderId}/terms`);
    return res.data?.data;
  },

  async proposeOrderTerms(orderId, payload) {
    const res = await api.post(`/buyer/order-requests/${orderId}/terms`, payload);
    return res.data?.data;
  },

  async confirmOrderAgreement(orderId, payload = {}) {
    const res = await api.post(`/buyer/order-requests/${orderId}/confirm`, payload);
    return res.data?.data;
  },
};

export default directOrderApi;
