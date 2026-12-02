/**
 * SasyaVahini — Supplier & Admin Orders / Logistics Routes (Phase 7)
 *
 * Provides endpoints for suppliers (Farmers & FPOs) to process their order batches,
 * and administrators/logistics coordinators to assign vehicles, record milestones,
 * and verify deliveries.
 *
 * Owner: Member 3 (Ganga Satish — Buyer & Marketplace Module)
 */

const { Router } = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const orderController = require('../controllers/order.controller');

const router = Router();

router.use(authenticate);

// ── Supplier Fulfillment Routes (Farmer or FPO) ──────────────────────────────
router.get('/supplier/orders', requireRole(['FPO', 'FARMER']), orderController.getSupplierOrders);
router.patch('/supplier/orders/:id/status', requireRole(['FPO', 'FARMER']), orderController.updateSupplierOrderStatus);

// ── Admin & Logistics Routes ─────────────────────────────────────────────────
router.get('/admin/orders', requireRole(['ADMIN', 'LOGISTICS']), orderController.getAllOrdersAdmin);
router.post('/admin/orders/:id/assign-logistics', requireRole(['ADMIN', 'LOGISTICS']), orderController.assignLogisticsToOrder);
router.post('/admin/shipments/:id/milestones', requireRole(['ADMIN', 'LOGISTICS']), orderController.logShipmentMilestone);
router.post('/admin/shipments/:id/confirm-delivery', requireRole(['ADMIN', 'LOGISTICS']), orderController.confirmDeliveryWithOtp);

// ── General Tracking Lookup ──────────────────────────────────────────────────
router.get('/tracking/:identifier', orderController.getBuyerOrderTracking);

module.exports = router;
