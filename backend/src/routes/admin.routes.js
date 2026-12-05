/**
 * SasyaVahini — Admin & Governance Routes
 * Role-protected administrative interface endpoints backed by PostgreSQL / Prisma.
 *
 * Owner: Member 2 / Member 4 (Admin Portal & Governance)
 */

const { Router } = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const adminController = require('../controllers/admin.controller');

const router = Router();

// All admin routes strictly require valid JWT and role === 'ADMIN'
router.use(authenticate, requireRole('ADMIN'));

// Executive Platform Overview & KPIs
router.get('/overview', adminController.getOverview);

// User & Onboarding Queue Governance
router.get('/users', adminController.getUsers);
router.patch('/users/:id/status', adminController.updateUserStatus);

// Fleet & Driver Verification Queue (updates LogisticsProfile + parent User atomically)
router.get('/fleet', adminController.getFleetQueue);
router.patch('/fleet/vehicles/:id/verify', adminController.verifyFleetVehicle);
router.patch('/fleet/drivers/:id/verify', adminController.verifyFleetDriver);

// Authorized Field Quality Inspectors Console
router.get('/inspectors', adminController.getInspectors);
router.post('/inspectors', adminController.createInspector);
router.patch('/inspectors/:id/status', adminController.updateInspectorStatus);

// Farm-Gate Quality Assay Audit & Anomaly Monitor
router.get('/quality-assays', adminController.getQualityAssays);
router.patch('/quality-assays/:id/audit', adminController.auditQualityAssay);

// Dispute Arbitration & Escrow Resolution
router.get('/disputes', adminController.getDisputes);
router.post('/disputes/:id/resolve', adminController.resolveDispute);

// PlatformConfig Rate Card & Guardrails
router.get('/config', adminController.getPlatformConfig);
router.put('/config', adminController.updatePlatformConfig);
router.delete('/config', adminController.deletePlatformConfig);

// VehicleSpec Rate Card CRUD
router.get('/vehicle-specs', adminController.getVehicleSpecs);
router.post('/vehicle-specs', adminController.createVehicleSpec);
router.patch('/vehicle-specs/:id', adminController.updateVehicleSpec);
router.delete('/vehicle-specs/:id', adminController.deleteVehicleSpec);

// System Audit Logs
router.get('/audit-logs', adminController.getAuditLogs);

module.exports = router;
