import api from './api';

const unwrap = (res) => res?.data?.data ?? res?.data;

const directDeliveryApi = {
  getDeliveries: async () => {
    const res = await api.get('/buyer/deliveries');
    return unwrap(res);
  },

  getOrderDelivery: async (orderId) => {
    const res = await api.get(`/buyer/order-requests/${orderId}/delivery`);
    return unwrap(res);
  },

  getOrderTracking: async (orderId) => {
    const res = await api.get(`/buyer/order-requests/${orderId}/tracking`);
    return unwrap(res);
  },

  getDeliveryOtp: async (orderId) => {
    const res = await api.get(`/buyer/order-requests/${orderId}/delivery-otp`);
    return unwrap(res);
  },

  getOrderSettlement: async (orderId) => {
    const res = await api.get(`/buyer/order-requests/${orderId}/settlement`);
    return unwrap(res);
  },

  raiseDeliveryIssue: async (orderId, payload) => {
    const res = await api.post(`/buyer/order-requests/${orderId}/delivery-issues`, payload);
    return unwrap(res);
  },

  getDeliveryIssues: async (orderId) => {
    const res = await api.get(`/buyer/order-requests/${orderId}/delivery-issues`);
    return unwrap(res);
  },
};

export default directDeliveryApi;
