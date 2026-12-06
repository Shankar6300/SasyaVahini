/**
 * SasyaVahini — Admin & Governance API Client (100% Live PostgreSQL / Prisma)
 *
 * Scoped strictly to the 4 Admin Portal features:
 *   1. System Security, Platform Health, Admin Roles & Financial Override Audit Logs
 *   2. Onboarding & KYC Verification (Farmers, FPOs, Buyers, Logistics)
 *   3. Basic Fleet & Driver Eligibility
 *   4. Payment & Escrow Resolution
 */

import api from './api';

const adminApi = {
  // ── 1. System Security, Health, Admin Roles & Financial Overrides ───
  getOverview: async () => {
    const res = await api.get('/admin/overview');
    return res.data?.data;
  },

  getAdmins: async () => {
    const res = await api.get('/admin/admins');
    return res.data?.data || [];
  },

  createAdmin: async (payload) => {
    const res = await api.post('/admin/admins', payload);
    return res.data?.data;
  },

  updateAdminStatus: async (adminId, payload) => {
    const res = await api.patch(`/admin/admins/${adminId}/status`, payload);
    return res.data?.data;
  },

  getAuditLogs: async (params = {}) => {
    const res = await api.get('/admin/audit-logs', { params });
    return {
      logs: res.data?.data || [],
      meta: res.data?.meta || {},
      total: res.data?.meta?.total ?? (res.data?.data || []).length,
    };
  },

  // ── 2. Onboarding & KYC Verification ────────────────────────────────
  getUsers: async (params = {}) => {
    const res = await api.get('/admin/users', { params });
    return {
      users: res.data?.data || [],
      meta: res.data?.meta || {},
      summary: res.data?.meta?.summary || {},
    };
  },

  updateUserStatus: async (userId, payload) => {
    const res = await api.patch(`/admin/users/${userId}/status`, payload);
    return res.data?.data;
  },

  // ── 3. Basic Fleet & Driver Eligibility ─────────────────────────────
  getFleetQueue: async () => {
    const res = await api.get('/admin/fleet');
    return res.data?.data;
  },

  verifyVehicle: async (vehicleId, payload) => {
    const res = await api.patch(`/admin/fleet/vehicles/${vehicleId}/verify`, payload);
    return res.data?.data;
  },

  verifyDriver: async (driverId, payload) => {
    const res = await api.patch(`/admin/fleet/drivers/${driverId}/verify`, payload);
    return res.data?.data;
  },

  // ── 4. Payment & Escrow Resolution ──────────────────────────────────
  getDisputes: async (params = {}) => {
    const res = await api.get('/admin/disputes', { params });
    const data = res.data?.data;
    if (Array.isArray(data)) {
      return { items: data, summary: {} };
    }
    return {
      items: data?.items || [],
      summary: data?.summary || {},
    };
  },

  resolveDispute: async (disputeId, payload) => {
    const res = await api.post(`/admin/disputes/${disputeId}/resolve`, payload);
    return res.data?.data;
  },
};

export default adminApi;
