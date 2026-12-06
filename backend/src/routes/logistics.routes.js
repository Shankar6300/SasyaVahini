/**
 * SasyaVahini — Logistics Express Routes
 *
 * Full implementation of contract endpoints and extended logistics operations.
 * Protected with Bearer JWT auth and RBAC roles:
 * - LOGISTICS, ADMIN, BUYER, FPO, FARMER
 *
 * Owner: Member 4
 */

const { Router } = require('express');
const rateLimit = require('express-rate-limit');
const { authenticate, requireRole } = require('../middleware/auth');
const { requireVerifiedLogistics } = require('../middleware/requireVerifiedLogistics');
const { validate } = require('../middleware/validate');
const {
  planOrderSchema,
  acceptShipmentSchema,
  updateMilestoneSchema,
  createShipmentSchema,
  updateLocationSchema,
  createVehicleSchema,
  listShipmentsQuerySchema,
  recordHandoverSchema,
  selectRouteSchema,
  verifyDeliveryOtpSchema,
  verifyPickupOtpSchema,
  toggleAvailabilitySchema,
  createDisputeSchema,
  uploadDocumentSchema,
  adminVerifySchema,
} = require('../schemas/logistics.schema');
const controller = require('../controllers/logistics.controller');

// Logistics endpoint rate limiters
const gpsTelemetryLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many GPS telemetry pings. Limit: 120 pings/min.' },
  },
});

const routeCalculationLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many route optimization requests. Limit: 60/min.' },
  },
});

const deliveryOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many OTP verification attempts. Please wait.' },
  },
});

const router = Router();

// ─── 1. Contract Endpoints ───────────────────────────────────────────────────

// GET /api/logistics/available-shipments
router.get(
  '/available-shipments',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  controller.getAvailableShipments,
);

// POST /api/logistics/shipments/:id/accept
router.post(
  '/shipments/:id/accept',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  requireVerifiedLogistics,
  validate(acceptShipmentSchema),
  controller.acceptShipment,
);

// POST /api/logistics/shipments/:id/milestones
router.post(
  '/shipments/:id/milestones',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  requireVerifiedLogistics,
  validate(updateMilestoneSchema),
  controller.updateMilestone,
);

// POST /api/logistics/shipments/:id/verify-pickup-otp (Dual-OTP Step 1: Farm gate pickup + payment clearance unlock)
router.post(
  '/shipments/:id/verify-pickup-otp',
  deliveryOtpLimiter,
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  requireVerifiedLogistics,
  validate(verifyPickupOtpSchema),
  controller.verifyPickupOtp,
);

// POST /api/logistics/shipments/:id/decline (Decline nearby trip offer)
router.post(
  '/shipments/:id/decline',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  controller.declineShipment,
);

// POST /api/logistics/shipments/:id/verify-delivery-otp
router.post(
  '/shipments/:id/verify-delivery-otp',
  deliveryOtpLimiter,
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  requireVerifiedLogistics,
  validate(verifyDeliveryOtpSchema),
  controller.verifyDeliveryOtp,
);

// GET /api/logistics/shipments/:id/tracking
router.get(
  '/shipments/:id/tracking',
  authenticate,
  controller.getShipmentTracking,
);

// GET /api/logistics/shipments/:id/stream (SSE real-time stream)
router.get(
  '/shipments/:id/stream',
  authenticate,
  controller.streamTracking,
);

// ─── 2. Extended Member 4 Endpoints ──────────────────────────────────────────

// POST & GET /api/logistics/quote (Fast Instant Freight Quote for checkout & cart)
router.post('/quote', routeCalculationLimiter, controller.getQuote);
router.get('/quote', routeCalculationLimiter, controller.getQuote);

// POST /api/logistics/plan (Sourcing & Logistics optimization)
router.post(
  '/plan',
  routeCalculationLimiter,
  authenticate,
  requireRole(['BUYER', 'FPO', 'ADMIN', 'LOGISTICS']),
  validate(planOrderSchema),
  controller.planOrder,
);

router.post(
  '/plans/:quoteId/confirm',
  authenticate,
  requireRole(['BUYER', 'FPO', 'ADMIN', 'LOGISTICS']),
  controller.confirmPlan,
);

router.post(
  '/plans/:quoteId/dispatch',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  requireVerifiedLogistics,
  controller.dispatchPlan,
);

router.post(
  '/offers/:offerId/accept',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  requireVerifiedLogistics,
  controller.acceptOffer,
);

router.post(
  '/transfers/:transferPointId/handover',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  validate(recordHandoverSchema),
  controller.recordHandover,
);

// GET /api/logistics/legs/:id/route-options
router.get(
  '/legs/:id/route-options',
  routeCalculationLimiter,
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN', 'BUYER']),
  controller.getLegRouteOptions,
);

// POST /api/logistics/legs/:id/select-route
router.post(
  '/legs/:id/select-route',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  requireVerifiedLogistics,
  validate(selectRouteSchema),
  controller.selectLegRoute,
);

// POST /api/logistics/shipments (Create shipment from confirmed order)
router.post(
  '/shipments',
  authenticate,
  requireRole(['BUYER', 'ADMIN', 'LOGISTICS']),
  validate(createShipmentSchema),
  controller.createShipment,
);

// GET /api/logistics/shipments (Paginated list)
router.get(
  '/shipments',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  validate(listShipmentsQuerySchema, 'query'),
  controller.listShipments,
);

// GET /api/logistics/shipments/:id (Detail)
router.get(
  '/shipments/:id',
  authenticate,
  controller.getShipmentById,
);

// GET /api/logistics/vehicles (Fleet list)
// POST /api/logistics/vehicles (Register new commercial vehicle & documents)
router.post(
  '/vehicles',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  validate(createVehicleSchema),
  controller.createVehicle,
);

// POST /api/logistics/vehicles/:id/documents (Upload or replace statutory vehicle document)
router.post(
  '/vehicles/:id/documents',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  validate(uploadDocumentSchema),
  controller.uploadVehicleDocument,
);

// GET /api/logistics/vehicles/:id (Vehicle specs & verification docs)
router.get(
  '/vehicles/:id',
  authenticate,
  controller.getVehicleDetail,
);

// GET /api/logistics/admin/verification-queue (DoCA Admin Verification Queue)
router.get(
  '/admin/verification-queue',
  authenticate,
  requireRole(['ADMIN']),
  controller.getAdminVerificationQueue,
);

// PATCH /api/logistics/admin/vehicles/:id/verify (Verify / Reject vehicle)
router.patch(
  '/admin/vehicles/:id/verify',
  authenticate,
  requireRole(['ADMIN', 'LOGISTICS']),
  validate(adminVerifySchema),
  controller.verifyVehicle,
);

// PATCH /api/logistics/admin/drivers/:id/verify (Verify / Reject driver profile)
router.patch(
  '/admin/drivers/:id/verify',
  authenticate,
  requireRole(['ADMIN', 'LOGISTICS']),
  validate(adminVerifySchema),
  controller.verifyDriver,
);

// PATCH /api/logistics/admin/documents/:id/verify (Verify / Reject vehicle document)
router.patch(
  '/admin/documents/:id/verify',
  authenticate,
  requireRole(['ADMIN', 'LOGISTICS']),
  validate(adminVerifySchema),
  controller.verifyDocument,
);

// Direct Logistics Portal Self-Verification endpoints
router.patch(
  '/vehicles/:id/verify',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  validate(adminVerifySchema),
  controller.verifyVehicle,
);

router.patch(
  '/documents/:id/verify',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  validate(adminVerifySchema),
  controller.verifyDocument,
);

router.patch(
  '/profile/verify',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  controller.verifyOwnProfile,
);

// GET /api/logistics/profile (Partner KYC profile, organization credentials & documents)
router.get(
  '/profile',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  controller.getProfile,
);

// PUT /api/logistics/profile (Update partner profile / credentials)
router.put(
  '/profile',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  controller.updateProfile,
);

router.patch(
  '/profile',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  controller.updateProfile,
);

// GET /api/logistics/available-vehicles (Live Online & Admin-Verified Pool for Compare & Dispatch)
router.get(
  '/available-vehicles',
  authenticate,
  requireRole(['BUYER', 'FARMER', 'FPO', 'LOGISTICS', 'ADMIN']),
  controller.listAvailableOnlineVehicles,
);

// PATCH /api/logistics/vehicles/:id/availability (Admin KYC Gated Online/Offline Toggle)
router.patch(
  '/vehicles/:id/availability',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  validate(toggleAvailabilitySchema),
  controller.toggleVehicleAvailability,
);

// GET /api/logistics/rate-card (PlatformConfig freight rates & spoilage threshold)
router.get(
  '/rate-card',
  authenticate,
  controller.getPlatformRateCard,
);

// POST & GET /api/logistics/shipments/:id/telemetry (Cold-chain IoT temperature/humidity/ethylene pings)
router.post(
  '/shipments/:id/telemetry',
  gpsTelemetryLimiter,
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  requireVerifiedLogistics,
  controller.recordColdChainTelemetry,
);

router.get(
  '/shipments/:id/telemetry',
  authenticate,
  controller.getColdChainTelemetry,
);

// POST & GET /api/logistics/disputes ("Report Gate / Delivery Issue" DisputeTicket hook)
router.post(
  '/disputes',
  authenticate,
  requireRole(['LOGISTICS', 'FARMER', 'BUYER', 'FPO', 'ADMIN']),
  validate(createDisputeSchema),
  controller.createDisputeTicket,
);

router.get(
  '/disputes',
  authenticate,
  controller.listDisputeTickets,
);

router.get(
  '/vehicles',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  controller.listVehicles,
);

// POST /api/logistics/vehicles/:id/location (GPS Telemetry ping)
router.post(
  '/vehicles/:id/location',
  gpsTelemetryLimiter,
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  requireVerifiedLogistics,
  validate(updateLocationSchema),
  controller.updateVehicleLocation,
);

// GET /api/logistics/map/:orderId (Map pins and route polyline)
router.get(
  '/map/:orderId',
  authenticate,
  controller.getOrderMap,
);

// GET /api/logistics/analytics/savings (CVRP impact metrics)
router.get(
  '/analytics/savings',
  authenticate,
  requireRole(['LOGISTICS', 'ADMIN']),
  controller.getSavingsAnalytics,
);

module.exports = router;
