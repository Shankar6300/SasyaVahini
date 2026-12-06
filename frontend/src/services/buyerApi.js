/**
 * SasyaVahini — Buyer Profile & Address API Client (Phase 2)
 *
 * Owner: Member 3 (Ganga Satish — Buyer & Marketplace Module)
 */

import api from './api';

export const buyerApi = {
  // ── Profile ────────────────────────────────────────────────────────────────
  async getProfile() {
    const res = await api.get('/buyer/profile');
    return res.data.data;
  },

  async updateProfile(payload) {
    const res = await api.patch('/buyer/profile', payload);
    return res.data.data;
  },

  // ── Addresses ──────────────────────────────────────────────────────────────
  async getAddresses() {
    const res = await api.get('/buyer/addresses');
    return res.data.data;
  },

  async createAddress(addressData) {
    const res = await api.post('/buyer/addresses', addressData);
    return res.data.data;
  },

  async updateAddress(addressId, addressData) {
    const res = await api.patch(`/buyer/addresses/${addressId}`, addressData);
    return res.data.data;
  },

  async deleteAddress(addressId) {
    const res = await api.delete(`/buyer/addresses/${addressId}`);
    return res.data.data;
  },

  async setDefaultAddress(addressId) {
    const res = await api.patch(`/buyer/addresses/${addressId}/default`);
    return res.data.data;
  },

  // ── Account Settings & Preferences ─────────────────────────────────────────
  async getSettings() {
    const res = await api.get('/buyer/settings');
    return res.data.data;
  },

  async updateSettings(settingsData) {
    const res = await api.patch('/buyer/settings', settingsData);
    return res.data.data;
  },

  // ── Password Change ────────────────────────────────────────────────────────
  async changePassword(passwordData) {
    const res = await api.post('/buyer/change-password', passwordData);
    return res.data.data;
  },

  // ── Orders, Escrow & Disputes ──────────────────────────────────────────────
  async getOrders() {
    const res = await api.get('/buyer/orders');
    return res.data.data || [];
  },

  async checkoutOrder(payload) {
    const res = await api.post('/buyer/orders', payload);
    return res.data.data;
  },

  async confirmDelivery(orderId) {
    const res = await api.post(`/buyer/orders/${orderId}/confirm-delivery`);
    return res.data.data;
  },

  async raiseDispute(orderId, payload) {
    const res = await api.post(`/buyer/orders/${orderId}/dispute`, payload);
    return res.data.data;
  },
};

const CART_KEY = 'sv_buyer_cart_v1';

export function getBuyerCart() {
  try {
    const raw = sessionStorage.getItem(CART_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveBuyerCart(items) {
  sessionStorage.setItem(CART_KEY, JSON.stringify(items));
  window.dispatchEvent(new CustomEvent('sv:cart-updated'));
}

export function addLotToBuyerCart(product, quantityKg) {
  const current = getBuyerCart();
  const qty = Math.max(1, Number(quantityKg || product.minOrderQtyKg || 100));
  const maxAvail = Number(product.availableQtyKg ?? product.totalQuantityKg ?? qty);
  const existing = current.find((i) => i.id === product.id);
  const updated = existing
    ? current.map((i) =>
        i.id === product.id ? { ...i, orderQtyKg: Math.min(maxAvail, Number(i.orderQtyKg || 0) + qty) } : i,
      )
    : [...current, { ...product, orderQtyKg: Math.min(maxAvail, qty) }];
  saveBuyerCart(updated);
  return updated;
}

export default buyerApi;
