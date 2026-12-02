/**
 * SasyaVahini — Admin & Governance Routes
 * Role-protected administrative interface endpoints.
 *
 * Owner: Member 4 (Admin & Governance Portal)
 */

const { Router } = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const adminController = require('../controllers/admin.controller');

const router = Router();

// All admin routes strictly require valid JWT and role === 'ADMIN'
router.use(authenticate, requireRole('ADMIN'));

// Executive Platform Overview & KPIs
router.get('/overview', adminController.getOverview);

// User & KYC Governance
router.get('/users', adminController.getUsers);
router.patch('/users/:id/status', adminController.updateUserStatus);

// Authorized Field Quality Inspectors Console
router.get('/inspectors', adminController.getInspectors);
router.post('/inspectors', adminController.createInspector);
router.patch('/inspectors/:id/status', adminController.updateInspectorStatus);

// Farm-Gate Quality Assay Audit & Anomaly Monitor
router.get('/quality-assays', adminController.getQualityAssays);
router.patch('/quality-assays/:id/audit', adminController.auditQualityAssay);

// Dispute Arbitration & 360° Escrow Resolution
router.get('/disputes', adminController.getDisputes);
router.post('/disputes/:id/resolve', adminController.resolveDispute);

// Platform Rate Card, Guardrails & MSP Floor Overrides
router.get('/config', adminController.getPlatformConfig);
router.put('/config', adminController.updatePlatformConfig);

// System Audit Logs & Financial Governance
router.get('/audit-logs', adminController.getAuditLogs);

module.exports = router;
