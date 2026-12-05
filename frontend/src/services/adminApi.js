/**
 * SasyaVahini — Admin & Governance API Client (100% Live PostgreSQL / Prisma)
 *
 * Strictly delegates all reads & mutations to the authenticated Express backend.
 * Zero mock arrays or synthetic fallback records.
 *
 * Owner: Member 2 / Member 4 (Admin Portal & Governance)
 */

import api from './api';

const adminApi = {
  // ── 1. Platform Executive Overview & KPIs ───────────────────────────
  getOverview: async () => {
    const res = await api.get('/admin/overview');
    return res.data?.data;
  },

  // ── 2. User & Onboarding Queue Governance ───────────────────────────
  getUsers: async (params = {}) => {
    const res = await api.get('/admin/users', { params });
    return {
      users: res.data?.data || [],
      meta: res.data?.meta || {},
      summary: res.data?.meta?.summary || {},
      total: res.data?.meta?.total ?? (res.data?.data || []).length,
    };
  },

  updateUserStatus: async (userId, payload) => {
    const res = await api.patch(`/admin/users/${userId}/status`, payload);
    return res.data?.data;
  },

  // ── 3. Commercial Fleet & Driver Verification ───────────────────────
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

  verifyDocument: async (docId, payload) => {
    const res = await api.patch(`/logistics/admin/documents/${docId}/verify`, payload);
    return res.data?.data;
  },

  // ── 4. Authorized Field Quality Inspectors Console ──────────────────
  getInspectors: async (params = {}) => {
    const res = await api.get('/admin/inspectors', { params });
    return res.data?.data;
  },

  createInspector: async (payload) => {
    const res = await api.post('/admin/inspectors', payload);
    return res.data?.data;
  },

  updateInspectorStatus: async (inspectorId, payload) => {
    const res = await api.patch(`/admin/inspectors/${inspectorId}/status`, payload);
    return res.data?.data;
  },

  // ── 5. Quality Assay Audit & Anomaly Monitor ────────────────────────
  getQualityAssays: async (params = {}) => {
    const res = await api.get('/admin/quality-assays', { params });
    return res.data?.data;
  },

  auditQualityAssay: async (assayId, payload) => {
    const res = await api.patch(`/admin/quality-assays/${assayId}/audit`, payload);
    return res.data?.data;
  },

  // ── 6. Disputes Arbitration & Escrow Intervention ───────────────────
  getDisputes: async (params = {}) => {
    const res = await api.get('/admin/disputes', { params });
    return res.data?.data || [];
  },

  resolveDispute: async (disputeId, payload) => {
    const res = await api.post(`/admin/disputes/${disputeId}/resolve`, payload);
    return res.data?.data;
  },

  // ── 7. PlatformConfig Rate Card & Guardrails CRUD ───────────────────
  getPlatformConfig: async () => {
    const res = await api.get('/admin/config');
    return res.data?.data;
  },

  updatePlatformConfig: async (payload) => {
    const res = await api.put('/admin/config', payload);
    return res.data?.data;
  },

  deletePlatformConfig: async () => {
    const res = await api.delete('/admin/config');
    return res.data?.data;
  },

  // ── 8. VehicleSpec Rate Card CRUD ───────────────────────────────────
  getVehicleSpecs: async () => {
    const res = await api.get('/admin/vehicle-specs');
    return res.data?.data || [];
  },

  createVehicleSpec: async (payload) => {
    const res = await api.post('/admin/vehicle-specs', payload);
    return res.data?.data;
  },

  updateVehicleSpec: async (specId, payload) => {
    const res = await api.patch(`/admin/vehicle-specs/${specId}`, payload);
    return res.data?.data;
  },

  deleteVehicleSpec: async (specId) => {
    const res = await api.delete(`/admin/vehicle-specs/${specId}`);
    return res.data?.data;
  },

  // ── 9. Audit Logs ───────────────────────────────────────────────────
  getAuditLogs: async (params = {}) => {
    const res = await api.get('/admin/audit-logs', { params });
    return {
      logs: res.data?.data || [],
      meta: res.data?.meta || {},
      total: res.data?.meta?.total ?? (res.data?.data || []).length,
    };
  },
};

export default adminApi;
