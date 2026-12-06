/**
 * SasyaVahini — Admin & Governance Routes
 * Role-protected administrative interface strictly covering the 4 core features:
 *   1. System Security & Access Management (Health, Admin Roles, Financial Override Logs)
 *   2. Onboarding & KYC Verification (Farmers, FPOs, Buyers, Logistics)
 *   3. Basic Fleet & Driver Eligibility (Commercial Permits & Active Driver Licences)
 *   4. Payment & Escrow Resolution (Held Escrow & Quality/Weight Dispute Arbitration)
 */

const { Router } = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const adminController = require('../controllers/admin.controller');

const router = Router();

// All admin routes strictly require valid JWT and role === 'ADMIN'
router.use(authenticate, requireRole('ADMIN'));

// 1. System Security, Platform Health, Admin Roles & Financial Override Audit Record
router.get('/overview', adminController.getOverview);
router.get('/admins', adminController.getAdmins);
router.post('/admins', adminController.createAdmin);
router.patch('/admins/:id/status', adminController.updateAdminStatus);
router.get('/audit-logs', adminController.getAuditLogs);

// 2. Onboarding & KYC Verification
router.get('/users', adminController.getUsers);
router.patch('/users/:id/status', adminController.updateUserStatus);

// 3. Basic Fleet & Driver Eligibility
router.get('/fleet', adminController.getFleetQueue);
router.patch('/fleet/vehicles/:id/verify', adminController.verifyFleetVehicle);
router.patch('/fleet/drivers/:id/verify', adminController.verifyFleetDriver);

// 4. Payment & Escrow Resolution
router.get('/disputes', adminController.getDisputes);
router.post('/disputes/:id/resolve', adminController.resolveDispute);

module.exports = router;
