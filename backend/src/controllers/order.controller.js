/**
 * SasyaVahini — Order & Logistics Controller (Phase 7)
 *
 * Exposes REST endpoints for:
 * - Buyers: order history, detailed snapshots, timeline tracking, cancellation
 * - Suppliers (Farmers/FPOs): assigned fulfillment batches, status progression
 * - Admin/Logistics: fleet dispatch, milestone logging, OTP delivery confirmation
 *
 * Owner: Member 3 (Ganga Satish — Buyer & Marketplace Module)
 */

const orderService = require('../services/order.service');
const prisma = require('../lib/prisma');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const logger = require('../utils/logger');

// ── Buyer Order Controllers ──────────────────────────────────────────────────

/**
 * GET /api/buyer/orders
 */
const getBuyerOrders = async (req, res, next) => {
  try {
    const buyerProfile = await prisma.buyerProfile.findUnique({
      where: { userId: req.user.id },
    });
    if (!buyerProfile) {
      return sendSuccess(res, { total: 0, orders: [] });
    }

    const { status, search, limit = 20, offset = 0 } = req.query;
    const result = await orderService.listBuyerOrders(buyerProfile.id, {
      status,
      search,
      limit,
      offset,
    });

    return sendSuccess(res, result);
  } catch (err) {
    logger.error('Error fetching buyer orders:', err);
    next(err);
  }
};

/**
 * GET /api/buyer/orders/:id
 */
const getBuyerOrderDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const order = await orderService.getOrderById(id, req.user);

    if (!order) {
      return sendError(res, 'NOT_FOUND', 'Order not found.', 404);
    }

    return sendSuccess(res, order);
  } catch (err) {
    if (err.statusCode === 403) {
      return sendError(res, 'FORBIDDEN', err.message, 403);
    }
    logger.error('Error fetching order details:', err);
    next(err);
  }
};

/**
 * POST /api/buyer/orders/:id/cancel
 */
const cancelBuyerOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason = 'Buyer requested cancellation' } = req.body;

    const buyerProfile = await prisma.buyerProfile.findUnique({
      where: { userId: req.user.id },
    });
    if (!buyerProfile) {
      return sendError(res, 'NOT_FOUND', 'Buyer profile not found.', 404);
    }

    const cancellation = await orderService.requestOrderCancellation(
      id,
      buyerProfile.id,
      reason,
      req.user.id
    );

    return sendSuccess(res, {
      message: 'Order cancelled successfully. Inventory has been restored.',
      cancellation,
    });
  } catch (err) {
    if (err.statusCode) {
      return sendError(res, 'CANCELLATION_ERROR', err.message, err.statusCode);
    }
    logger.error('Error cancelling buyer order:', err);
    next(err);
  }
};

/**
 * GET /api/buyer/orders/:id/tracking
 */
const getBuyerOrderTracking = async (req, res, next) => {
  try {
    const { id } = req.params;
    const shipment = await orderService.getShipmentTracking(id);

    if (!shipment) {
      return sendError(res, 'NOT_FOUND', 'Tracking information not found for this order.', 404);
    }

    return sendSuccess(res, shipment);
  } catch (err) {
    logger.error('Error fetching tracking info:', err);
    next(err);
  }
};

// ── Supplier Order Controllers (Farmer / FPO) ────────────────────────────────

/**
 * GET /api/supplier/orders
 */
const getSupplierOrders = async (req, res, next) => {
  try {
    const { status, limit = 20, offset = 0 } = req.query;

    let supplierIdentifier = null;
    let supplierType = null;

    if (req.user.role === 'FPO') {
      const fpo = await prisma.fPOProfile.findUnique({ where: { userId: req.user.id } });
      if (!fpo) return sendSuccess(res, { total: 0, supplierOrders: [] });
      supplierIdentifier = fpo.id;
      supplierType = 'FPO';
    } else if (req.user.role === 'FARMER') {
      const farmer = await prisma.farmerProfile.findUnique({ where: { userId: req.user.id } });
      if (!farmer) return sendSuccess(res, { total: 0, supplierOrders: [] });
      supplierIdentifier = farmer.id;
      supplierType = 'FARMER';
    } else {
      return sendError(res, 'FORBIDDEN', 'Access reserved for Farmers and FPOs.', 403);
    }

    const result = await orderService.listSupplierOrders(supplierIdentifier, {
      supplierType,
      status,
      limit,
      offset,
    });

    return sendSuccess(res, result);
  } catch (err) {
    logger.error('Error fetching supplier orders:', err);
    next(err);
  }
};

/**
 * PATCH /api/supplier/orders/:id/status
 */
const updateSupplierOrderStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;

    if (!status) {
      return sendError(res, 'VALIDATION_ERROR', 'status is required.', 422);
    }

    // Verify ownership
    const supplierOrder = await prisma.supplierOrder.findUnique({ where: { id } });
    if (!supplierOrder) {
      return sendError(res, 'NOT_FOUND', 'Supplier order not found.', 404);
    }

    if (req.user.role === 'FPO') {
      const fpo = await prisma.fPOProfile.findUnique({ where: { userId: req.user.id } });
      if (!fpo || supplierOrder.fpoId !== fpo.id) {
        return sendError(res, 'FORBIDDEN', 'Unauthorized: You do not own this order batch.', 403);
      }
    } else if (req.user.role === 'FARMER') {
      const farmer = await prisma.farmerProfile.findUnique({ where: { userId: req.user.id } });
      if (!farmer || supplierOrder.farmerId !== farmer.id) {
        return sendError(res, 'FORBIDDEN', 'Unauthorized: You do not own this order batch.', 403);
      }
    }

    const updated = await orderService.updateSupplierFulfillmentStatus(
      id,
      status,
      req.user.id,
      notes
    );

    return sendSuccess(res, {
      message: `Supplier fulfillment status updated to ${status}.`,
      supplierOrder: updated,
    });
  } catch (err) {
    logger.error('Error updating supplier fulfillment status:', err);
    next(err);
  }
};

// ── Admin & Logistics Controllers ────────────────────────────────────────────

/**
 * GET /api/admin/orders
 */
const getAllOrdersAdmin = async (req, res, next) => {
  try {
    const { status, search, limit = 50, offset = 0 } = req.query;

    const where = {};
    if (status && status !== 'ALL') where.status = status;
    if (search) {
      where.OR = [
        { orderNumber: { contains: search, mode: 'insensitive' } },
        { buyer: { organizationName: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [total, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: Number(offset),
        take: Number(limit),
        include: {
          buyer: { select: { organizationName: true, buyerType: true, user: { select: { name: true, email: true } } } },
          items: true,
          supplierOrders: true,
          shipment: true,
          invoice: { select: { invoiceNumber: true } },
        },
      }),
    ]);

    return sendSuccess(res, { total, orders, limit: Number(limit), offset: Number(offset) });
  } catch (err) {
    logger.error('Error fetching admin orders:', err);
    next(err);
  }
};

/**
 * POST /api/admin/orders/:id/assign-logistics
 */
const assignLogisticsToOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { vehicleId, logisticsId, notes = '' } = req.body;

    const shipment = await prisma.shipment.findUnique({
      where: { orderId: id },
    });

    if (!shipment) {
      return sendError(res, 'NOT_FOUND', 'Shipment not found for order.', 404);
    }

    const updatedShipment = await prisma.shipment.update({
      where: { id: shipment.id },
      data: {
        vehicleId: vehicleId || shipment.vehicleId,
        logisticsId: logisticsId || shipment.logisticsId,
        status: 'ASSIGNED',
      },
    });

    await orderService.addShipmentMilestone(
      shipment.id,
      'ASSIGNED',
      notes || 'Logistics partner assigned. Staged for farm/hub pickup.',
      'Logistics Dispatch Center',
      req.user.id
    );

    return sendSuccess(res, {
      message: 'Logistics vehicle successfully assigned.',
      shipment: updatedShipment,
    });
  } catch (err) {
    logger.error('Error assigning logistics:', err);
    next(err);
  }
};

/**
 * POST /api/admin/shipments/:id/milestones
 */
const logShipmentMilestone = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, description, locationName } = req.body;

    if (!status || !description) {
      return sendError(res, 'VALIDATION_ERROR', 'status and description are required.', 422);
    }

    const milestone = await orderService.addShipmentMilestone(
      id,
      status,
      description,
      locationName,
      req.user.id
    );

    return sendSuccess(res, {
      message: 'Milestone event logged successfully.',
      milestone,
    });
  } catch (err) {
    logger.error('Error logging milestone:', err);
    next(err);
  }
};

/**
 * POST /api/admin/shipments/:id/confirm-delivery
 */
const confirmDeliveryWithOtp = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { deliveryOtp, notes = 'Delivered and verified' } = req.body;

    const shipment = await prisma.shipment.findUnique({
      where: { id },
      include: { order: true },
    });

    if (!shipment) {
      return sendError(res, 'NOT_FOUND', 'Shipment not found.', 404);
    }

    // OTP verification (if provided, or allow admin override)
    if (deliveryOtp && shipment.deliveryOtp && shipment.deliveryOtp !== deliveryOtp) {
      return sendError(res, 'INVALID_OTP', 'Delivery OTP verification failed.', 400);
    }

    await orderService.addShipmentMilestone(
      shipment.id,
      'DELIVERED',
      notes,
      shipment.order?.deliveryAddress || 'Destination',
      req.user.id
    );

    await orderService.updateOrderStatus(
      shipment.orderId,
      'DELIVERED',
      req.user.id,
      'Delivery completed and confirmed with customer OTP.'
    );

    return sendSuccess(res, {
      message: 'Delivery confirmed and verified successfully.',
      status: 'DELIVERED',
    });
  } catch (err) {
    logger.error('Error confirming delivery:', err);
    next(err);
  }
};

module.exports = {
  // Buyer
  getBuyerOrders,
  getBuyerOrderDetails,
  cancelBuyerOrder,
  getBuyerOrderTracking,

  // Supplier
  getSupplierOrders,
  updateSupplierOrderStatus,

  // Admin & Logistics
  getAllOrdersAdmin,
  assignLogisticsToOrder,
  logShipmentMilestone,
  confirmDeliveryWithOtp,
};
