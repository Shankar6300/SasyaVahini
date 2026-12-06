/**
 * SasyaVahini — Order Management & Logistics Service (Phase 7)
 *
 * Implements authoritative order creation from verified Phase 6 payments,
 * multi-supplier fulfillment grouping, immutable historical snapshots,
 * atomic stock inventory deduction, and logistics milestone tracking.
 *
 * Owner: Member 3 (Ganga Satish — Buyer & Marketplace Module)
 */

const crypto = require('crypto');
const prisma = require('../lib/prisma');
const logger = require('../utils/logger');
const directDeliveryService = require('./directDelivery.service');

const DIRECT_ELIGIBLE_STATUSES = [
  'ESCROW_FUNDED',
  'DELIVERY_PARTNER_REQUESTED',
  'DRIVER_ASSIGNED',
  'PICKUP_SCHEDULED',
  'PICKED_UP',
  'IN_TRANSIT',
  'REACHED_DELIVERY_LOCATION',
  'DELIVERED',
  'COMPLETED',
  'DELAYED',
  'DELIVERY_FAILED',
  'DISPUTED',
];

const DIRECT_ESCROW_STATUSES = [
  'ESCROW_HELD',
  'PICKUP_RELEASED',
  'COMPLETED',
  'DISPUTE_FROZEN',
  'REFUNDED',
];

const ORDER_STATUS_FILTER_MAP = {
  CONFIRMED: { order: ['CONFIRMED'], direct: ['ESCROW_FUNDED'] },
  PROCESSING: { order: ['PROCESSING'], direct: ['DELIVERY_PARTNER_REQUESTED'] },
  READY_FOR_DISPATCH: { order: ['READY_FOR_DISPATCH'], direct: ['DRIVER_ASSIGNED', 'PICKUP_SCHEDULED'] },
  SHIPPED: { order: ['SHIPPED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'], direct: ['PICKED_UP', 'IN_TRANSIT', 'REACHED_DELIVERY_LOCATION', 'DELAYED'] },
  DELIVERED: { order: ['DELIVERED', 'DELIVERY_VERIFIED'], direct: ['DELIVERED', 'COMPLETED'] },
  CANCELLED: { order: ['CANCELLED'], direct: ['CANCELLED', 'DELIVERY_FAILED'] },
};

function mapDirectOrderToOrderDto(d, includeDetail = false, deliveryOtp = null) {
  const view = directDeliveryService.formatOrderDeliveryView(d);
  const ordInfo = view.orderInfo || {};
  const delInfo = view.deliveryInfo || {};
  const latestTx = d.paymentTransactions?.[0] || null;
  const gradeLabel = String(ordInfo.verifiedGrade || 'GRADE_A').replace('GRADE_', 'Grade ');
  const supplierName = delInfo.pickupLocation?.hubName || 'Verified Producer';
  const itemDto = {
    id: `${d.id}-item`,
    productName: `${ordInfo.cropName || 'Farm Produce'} (${gradeLabel})`,
    cropCategory: ordInfo.category || 'Agricultural Produce',
    qualityGrade: ordInfo.verifiedGrade || 'GRADE_A',
    unitPrice: ordInfo.lockedUnitPrice || 0,
    quantityKg: ordInfo.confirmedQuantity || 0,
    totalPrice: ordInfo.totalProduceAmount || 0,
    supplierName,
    pickupDistrict: delInfo.pickupLocation?.district || null,
    imageUrl: null,
  };

  const base = {
    id: d.id,
    orderNumber: d.requestNumber,
    orderType: 'DIRECT',
    directOrderId: d.id,
    buyerId: d.buyerId,
    status: d.status,
    paymentStatus: d.escrowStatus === 'REFUNDED' ? 'REFUNDED' : 'PAID',
    paymentMethod: latestTx?.paymentMethod || 'ESCROW_UPI',
    totalQuantityKg: ordInfo.confirmedQuantity || 0,
    subtotal: ordInfo.totalProduceAmount || 0,
    deliveryFee: ordInfo.logisticsCharges ?? 0,
    platformFee: ordInfo.platformFee ?? 0,
    discountAmount: 0,
    taxAmount: 0,
    agreedPriceTotal: ordInfo.totalPaidEscrow || 0,
    deliveryAddress: delInfo.buyerDeliveryAddress || 'Saved Buyer Delivery Address',
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    items: [itemDto],
    shipment: d.shipment
      ? {
          id: d.shipment.id,
          trackingNumber: d.shipment.trackingNumber,
          status: d.shipment.status,
          ...(includeDetail
            ? {
                stops: d.shipment.stops || [],
                milestoneHistory: d.shipment.milestoneHistory || [],
                deliveryOtp: deliveryOtp || null,
              }
            : {}),
        }
      : null,
    invoice: view.receipt || null,
    cancellation: null,
  };

  if (!includeDetail) return base;

  return {
    ...base,
    priceBreakdownJson: {
      productSubtotal: ordInfo.totalProduceAmount || 0,
      deliveryCost: ordInfo.logisticsCharges ?? 0,
      handlingFee: 0,
      platformFee: ordInfo.platformFee ?? 0,
      taxes: 0,
      estimatedTotal: ordInfo.totalPaidEscrow || 0,
    },
    supplierOrders: [
      {
        id: `${d.id}-supplier`,
        supplierType: d.fpo ? 'FPO' : 'FARMER',
        supplierName,
        status: d.status,
        pickupAddress: [delInfo.pickupLocation?.district, delInfo.pickupLocation?.state].filter(Boolean).join(', ') || supplierName,
        pickupDistrict: delInfo.pickupLocation?.district || null,
        items: [itemDto],
      },
    ],
    statusHistory: (view.milestones || [])
      .filter((m) => m.state === 'COMPLETED' || m.state === 'IN_PROGRESS')
      .map((m, idx) => ({
        id: `${d.id}-ms-${idx}`,
        toStatus: m.key,
        reason: m.message || m.title,
        createdAt: m.timestamp || m.lastUpdatedAt || d.updatedAt || d.createdAt,
      })),
    paymentTransaction: latestTx || null,
  };
}

class OrderService {
  /**
   * Generate an atomic, human-readable unique order number
   * Format: SV-ORD-YYYY-XXXXXX
   */
  async generateUniqueOrderNumber() {
    const year = new Date().getFullYear();
    for (let attempts = 0; attempts < 10; attempts++) {
      const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
      const orderNumber = `SV-ORD-${year}-${randomSuffix}`;
      const existing = await prisma.order.findUnique({
        where: { orderNumber },
      });
      if (!existing) return orderNumber;
    }
    return `SV-ORD-${year}-${Date.now().toString().slice(-6)}`;
  }

  /**
   * Generate an atomic, human-readable tracking number
   * Format: SV-TRK-YYYY-XXXXXX
   */
  async generateUniqueTrackingNumber() {
    const year = new Date().getFullYear();
    for (let attempts = 0; attempts < 10; attempts++) {
      const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
      const trackingNumber = `SV-TRK-${year}-${randomSuffix}`;
      const existing = await prisma.shipment.findUnique({
        where: { trackingNumber },
      });
      if (!existing) return trackingNumber;
    }
    return `SV-TRK-${year}-${Date.now().toString().slice(-6)}`;
  }

  /**
   * ── Critical Phase 7 Integration ──────────────────────────────────────────
   * Creates an order strictly from a verified Phase 6 PaymentTransaction.
   * Completely idempotent: calling multiple times for the same transaction
   * returns the existing order without duplicate records or double stock deduction.
   */
  async createOrderFromVerifiedPayment(transactionId, actorId = null) {
    if (!transactionId) {
      throw new Error('transactionId is required for order creation.');
    }

    // 1. Fetch transaction with buyer & relations
    const transaction = await prisma.paymentTransaction.findUnique({
      where: { id: transactionId },
      include: {
        buyer: { include: { user: true } },
        invoice: true,
        order: {
          include: {
            items: true,
            supplierOrders: { include: { items: true } },
            shipment: true,
            statusHistory: true,
            invoice: true,
          },
        },
      },
    });

    if (!transaction) {
      throw new Error(`Payment transaction not found: ${transactionId}`);
    }

    // Idempotent guard: if an order is already associated with this transaction, return it directly
    if (transaction.order) {
      logger.info(`[Phase 7 Order] Order already exists for transaction ${transactionId}: ${transaction.order.orderNumber}`);
      return transaction.order;
    }

    // Also check if an order references this transaction ID directly
    const existingOrderByTx = await prisma.order.findUnique({
      where: { paymentTransactionId: transaction.id },
      include: {
        items: true,
        supplierOrders: { include: { items: true } },
        shipment: true,
        statusHistory: true,
        invoice: true,
      },
    });
    if (existingOrderByTx) {
      logger.info(`[Phase 7 Order] Order already exists by paymentTransactionId ${transaction.id}: ${existingOrderByTx.orderNumber}`);
      return existingOrderByTx;
    }

    // Strict validation: Only SUCCESS (verified payment) can trigger order creation
    if (transaction.status !== 'SUCCESS') {
      throw new Error(`Cannot create confirmed order: payment transaction status is '${transaction.status}' (must be 'SUCCESS').`);
    }

    // 2. Parse items and breakdown snapshots
    const itemsRaw = Array.isArray(transaction.itemsSnapshotJson)
      ? transaction.itemsSnapshotJson
      : (typeof transaction.itemsSnapshotJson === 'string' ? JSON.parse(transaction.itemsSnapshotJson) : []);

    if (!itemsRaw || itemsRaw.length === 0) {
      throw new Error('Transaction does not contain valid items snapshot.');
    }

    const breakdownRaw = transaction.breakdownJson && typeof transaction.breakdownJson === 'object'
      ? transaction.breakdownJson
      : (typeof transaction.breakdownJson === 'string' ? JSON.parse(transaction.breakdownJson) : {});

    const deliveryAddressRaw = transaction.deliveryAddressJson && typeof transaction.deliveryAddressJson === 'object'
      ? transaction.deliveryAddressJson
      : (typeof transaction.deliveryAddressJson === 'string' ? JSON.parse(transaction.deliveryAddressJson) : {});

    // Normalize items snapshot: itemsRaw may be an array of supplier groups (each having an .items array)
    // or a direct flat array of item objects.
    const flattenedItems = [];
    for (const entry of itemsRaw) {
      if (entry && Array.isArray(entry.items) && entry.items.length > 0) {
        for (const subItem of entry.items) {
          flattenedItems.push({
            ...subItem,
            produceListingId: subItem.listingId || subItem.produceListingId || subItem.id || null,
            fpoId: subItem.fpoId || entry.repListing?.fpoId || (entry.supplierType === 'FPO_PRODUCER_CO' ? entry.supplierId : null) || null,
            farmerId: subItem.farmerId || entry.repListing?.farmerId || (entry.supplierType === 'DIRECT_FARMER' ? entry.supplierId : null) || null,
            fpoName: subItem.fpoName || entry.repListing?.fpo?.fpoName || (entry.supplierType === 'FPO_PRODUCER_CO' ? entry.supplierName : null) || null,
            farmerName: subItem.farmerName || entry.repListing?.farmer?.user?.name || (entry.supplierType === 'DIRECT_FARMER' ? entry.supplierName : null) || null,
            supplierName: entry.supplierName || subItem.supplierName || entry.repListing?.fpo?.fpoName || entry.repListing?.farmer?.user?.name || 'Verified Agricultural Producer',
            pickupAddress: subItem.pickupAddress || entry.repListing?.pickupAddress || entry.location || 'Farm Gate / Mandi Hub',
            pickupDistrict: subItem.pickupDistrict || entry.repListing?.district || deliveryAddressRaw.district || 'Pune',
            pickupLatitude: subItem.pickupLatitude || entry.repListing?.latitude || null,
            pickupLongitude: subItem.pickupLongitude || entry.repListing?.longitude || null,
            cropCategory: subItem.cropCategory || entry.repListing?.category || 'Agricultural Produce',
            imageUrl: subItem.imageUrl || entry.repListing?.imageUrl || null,
          });
        }
      } else {
        flattenedItems.push(entry);
      }
    }

    // Compute totals and snapshots
    const totalQuantityKg = flattenedItems.reduce((sum, it) => sum + (Number(it.quantityKg) || Number(it.quantity) || 0), 0);
    const subtotal = Number(breakdownRaw.productSubtotal || breakdownRaw.subtotal || breakdownRaw.produceSubtotal || 0);
    const deliveryFee = Number(breakdownRaw.deliveryCost || breakdownRaw.freightCharge || breakdownRaw.deliveryFee || 0);
    const platformFee = Number(breakdownRaw.platformFee || breakdownRaw.handlingFee || breakdownRaw.fpoHandlingFee || 0);
    const discountAmount = Number(breakdownRaw.bulkDiscount || breakdownRaw.discount || 0);
    const taxAmount = Number(breakdownRaw.taxes || breakdownRaw.gst || breakdownRaw.taxAmount || 0);
    const finalAmount = Number(transaction.amount || breakdownRaw.estimatedTotal || breakdownRaw.landedTotal || breakdownRaw.totalAmount || 0);

    const orderNumber = await this.generateUniqueOrderNumber();
    const trackingNumber = await this.generateUniqueTrackingNumber();

    // Format formatted delivery address string
    const deliveryAddressStr = [
      deliveryAddressRaw.recipientName,
      deliveryAddressRaw.addressLine1,
      deliveryAddressRaw.city,
      deliveryAddressRaw.district,
      deliveryAddressRaw.state,
      deliveryAddressRaw.postalCode,
      deliveryAddressRaw.contactNumber ? `Phone: ${deliveryAddressRaw.contactNumber}` : null,
    ].filter(Boolean).join(', ') || 'Standard Buyer Delivery Location';

    const buyerType = transaction.buyer?.buyerType || 'INDIVIDUAL';
    const effectiveActorId = actorId || transaction.buyer?.userId || 'SYSTEM';

    // 3. Partition items by supplier (Farmer or FPO)
    // Multi-supplier support: a buyer can purchase from multiple farmers/FPOs in a single checkout
    const supplierGroupsMap = new Map();

    for (const item of flattenedItems) {
      const fpoId = item.fpoId || item.listing?.fpoId || null;
      const farmerId = item.farmerId || item.listing?.farmerId || null;
      const supplierType = fpoId ? 'FPO' : 'FARMER';
      const supplierKey = fpoId ? `FPO_${fpoId}` : (farmerId ? `FARMER_${farmerId}` : (item.supplierName || 'DIRECT_PLATFORM'));

      let supplierName = item.fpoName || item.listing?.fpo?.fpoName || item.farmerName || item.listing?.farmer?.user?.name || item.supplierName || 'Verified Agricultural Producer';

      if (!supplierGroupsMap.has(supplierKey)) {
        supplierGroupsMap.set(supplierKey, {
          supplierType,
          farmerId,
          fpoId,
          supplierName,
          pickupAddress: item.pickupAddress || item.listing?.pickupAddress || 'Farm Gate / Mandi Hub',
          pickupDistrict: item.pickupDistrict || item.listing?.district || deliveryAddressRaw.district || 'Pune',
          pickupLatitude: item.pickupLatitude || item.listing?.latitude || null,
          pickupLongitude: item.pickupLongitude || item.listing?.longitude || null,
          items: [],
          totalQuantityKg: 0,
          subtotal: 0,
        });
      }

      const grp = supplierGroupsMap.get(supplierKey);
      const itemQty = Number(item.quantityKg || item.quantity || 1);
      const unitPrice = Number(item.unitPrice || item.pricePerKg || item.askingPricePerKg || 0);
      const itemTotal = Number(item.totalPrice || item.itemTotal || item.subtotal || (itemQty * unitPrice));

      grp.items.push({
        produceListingId: item.produceListingId || item.listingId || item.id || null,
        productName: item.cropName || item.productName || item.name || 'Fresh Produce Lot',
        cropCategory: item.cropCategory || item.category || 'Agricultural Produce',
        qualityGrade: item.qualityGrade || 'GRADE_A',
        unitPrice,
        quantityKg: itemQty,
        totalPrice: itemTotal,
        imageUrl: item.imageUrl || item.image || null,
        farmerId,
        fpoId,
        supplierName,
        pickupAddress: grp.pickupAddress,
        pickupDistrict: grp.pickupDistrict,
        pickupLatitude: grp.pickupLatitude,
        pickupLongitude: grp.pickupLongitude,
      });

      grp.totalQuantityKg += itemQty;
      grp.subtotal += itemTotal;
    }

    // 4. Atomic Database Transaction: Order, SupplierOrders, OrderItems, Shipment, Inventory deduction
    const createdOrder = await prisma.$transaction(async (tx) => {
      // Create primary Order
      const newOrder = await tx.order.create({
        data: {
          orderNumber,
          buyerId: transaction.buyerId,
          paymentTransactionId: transaction.id,
          invoiceId: transaction.invoice?.id || null,
          status: 'CONFIRMED',
          paymentStatus: 'PAID',
          paymentMethod: transaction.paymentMethod || 'UPI',
          totalQuantityKg,
          agreedPriceTotal: finalAmount,
          subtotal,
          deliveryFee,
          platformFee,
          discountAmount,
          taxAmount,
          priceBreakdownJson: breakdownRaw,
          buyerType,
          billingAddress: transaction.buyer?.billingAddress || deliveryAddressStr,
          deliveryAddress: deliveryAddressStr,
          deliveryAddressJson: deliveryAddressRaw,
          deliveryLatitude: deliveryAddressRaw.latitude ? Number(deliveryAddressRaw.latitude) : null,
          deliveryLongitude: deliveryAddressRaw.longitude ? Number(deliveryAddressRaw.longitude) : null,
          scheduledDelivery: new Date(Date.now() + 48 * 3600 * 1000), // Standard 48h delivery window
        },
      });

      // Create Supplier Orders and Order Items
      for (const [, group] of supplierGroupsMap) {
        const supplierOrder = await tx.supplierOrder.create({
          data: {
            orderId: newOrder.id,
            supplierType: group.supplierType,
            farmerId: group.farmerId,
            fpoId: group.fpoId,
            supplierName: group.supplierName,
            status: 'ACCEPTED', // Confirmed orders are automatically accepted by platform for fulfillment
            totalQuantityKg: group.totalQuantityKg,
            subtotal: group.subtotal,
            pickupAddress: group.pickupAddress,
            pickupDistrict: group.pickupDistrict,
            pickupLatitude: group.pickupLatitude,
            pickupLongitude: group.pickupLongitude,
            acceptedAt: new Date(),
          },
        });

        for (const it of group.items) {
          await tx.orderItem.create({
            data: {
              orderId: newOrder.id,
              supplierOrderId: supplierOrder.id,
              produceListingId: it.produceListingId,
              productName: it.productName,
              cropCategory: it.cropCategory,
              qualityGrade: it.qualityGrade,
              unitPrice: it.unitPrice,
              quantityKg: it.quantityKg,
              totalPrice: it.totalPrice,
              imageUrl: it.imageUrl,
              farmerId: it.farmerId,
              fpoId: it.fpoId,
              supplierName: it.supplierName,
              pickupAddress: it.pickupAddress,
              pickupDistrict: it.pickupDistrict,
              pickupLatitude: it.pickupLatitude,
              pickupLongitude: it.pickupLongitude,
            },
          });

          // Atomic inventory deduction
          if (it.produceListingId) {
            const listing = await tx.produceListing.findUnique({
              where: { id: it.produceListingId },
            });
            if (listing) {
              const newSoldQty = (listing.soldQty || 0) + it.quantityKg;
              const remainingQty = listing.totalQuantityKg - (listing.reservedQty || 0) - newSoldQty;
              await tx.produceListing.update({
                where: { id: it.produceListingId },
                data: {
                  soldQty: newSoldQty,
                  status: remainingQty <= 0 ? 'SOLD' : listing.status,
                },
              });
              logger.info(`[Phase 7 Order] Added ${it.quantityKg}kg to soldQty for listing ${it.produceListingId}. Remaining: ${remainingQty}kg`);
            }
          }
        }
      }

      // Create Logistics Shipment
      const shipment = await tx.shipment.create({
        data: {
          trackingNumber,
          orderId: newOrder.id,
          status: 'UNASSIGNED',
          totalWeightKg: totalQuantityKg,
          deliveryOtp: Math.floor(100000 + Math.random() * 900000).toString(),
        },
      });

      // Create Initial Shipment Milestone
      await tx.shipmentMilestoneEvent.create({
        data: {
          shipmentId: shipment.id,
          status: 'UNASSIGNED',
          milestone: 'ORDER_CONFIRMED',
          notes: 'Order confirmed upon verified payment. Staged for logistics dispatch.',
          recordedBy: effectiveActorId,
        },
      });

      // Record Order Status Transition Event
      await tx.orderStatusEvent.create({
        data: {
          orderId: newOrder.id,
          fromStatus: null,
          toStatus: 'CONFIRMED',
          changedBy: effectiveActorId,
          reason: 'Cryptographic payment verification successful. Order placed.',
          metadata: {
            transactionId: transaction.id,
            gatewayOrderId: transaction.gatewayOrderId,
            amount: finalAmount,
          },
        },
      });

      return newOrder;
    });

    // 5. Return complete order with all related records
    const finalOrder = await prisma.order.findUnique({
      where: { id: createdOrder.id },
      include: {
        items: true,
        supplierOrders: { include: { items: true } },
        shipment: { include: { milestoneHistory: true } },
        statusHistory: true,
        invoice: true,
        paymentTransaction: true,
      },
    });

    logger.info(`[Phase 7 Order] Order created successfully: ${finalOrder.orderNumber} for buyer ${finalOrder.buyerId}`);
    return finalOrder;
  }

  /**
   * Fetch order by ID or orderNumber with permission validation
   */
  async getOrderById(orderIdentifier, user) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderIdentifier);

    const whereClause = isUuid
      ? { id: orderIdentifier }
      : { OR: [{ id: orderIdentifier }, { orderNumber: orderIdentifier }] };

    const order = await prisma.order.findFirst({
      where: whereClause,
      include: {
        buyer: { include: { user: true } },
        items: true,
        supplierOrders: {
          include: {
            items: true,
            farmer: { include: { user: true } },
            fpo: { include: { user: true } },
          },
        },
        shipment: {
          include: {
            milestoneHistory: { orderBy: { recordedAt: 'asc' } },
            stops: true,
          },
        },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        cancellation: true,
        invoice: true,
        paymentTransaction: true,
      },
    });

    if (!order) {
      const directOrder = await prisma.directOrder
        .findFirst({
          where: isUuid
            ? { id: orderIdentifier }
            : { OR: [{ id: orderIdentifier }, { requestNumber: orderIdentifier }] },
          include: {
            buyer: { include: { user: true } },
            farmer: { select: { id: true, userId: true, village: true, district: true, state: true, user: { select: { name: true } } } },
            fpo: { select: { id: true, fpoName: true, district: true, state: true } },
            listing: { select: { id: true, cropName: true, category: true, unit: true, district: true, state: true, village: true } },
            qualityAssays: { orderBy: { createdAt: 'desc' }, take: 1 },
            paymentTransactions: { orderBy: { createdAt: 'desc' }, take: 1, include: { invoice: true } },
            shipment: { include: { stops: { orderBy: { sequence: 'asc' } }, milestoneHistory: { orderBy: { recordedAt: 'asc' } } } },
          },
        })
        .catch(() => null);

      if (!directOrder) return null;

      let buyerProfile = null;
      if (user.role === 'BUYER') {
        buyerProfile = await prisma.buyerProfile.findUnique({ where: { userId: user.id } });
        if (!buyerProfile || directOrder.buyerId !== buyerProfile.id) {
          const error = new Error('Unauthorized: You can only view your own orders.');
          error.statusCode = 403;
          throw error;
        }
      }

      let activeOtp = null;
      if (user.role === 'BUYER') {
        const otpRes = await directDeliveryService.getBuyerDeliveryOtp(user.id, directOrder.id).catch(() => null);
        if (otpRes?.available) activeOtp = otpRes.deliveryOtp;
      }

      return mapDirectOrderToOrderDto(directOrder, true, activeOtp);
    }

    // Authorization checks:
    // If BUYER, must be owner
    if (user.role === 'BUYER') {
      const buyerProfile = await prisma.buyerProfile.findUnique({ where: { userId: user.id } });
      if (!buyerProfile || order.buyerId !== buyerProfile.id) {
        const error = new Error('Unauthorized: You can only view your own orders.');
        error.statusCode = 403;
        throw error;
      }
    }

    // If FARMER or FPO, filter supplierOrders or ensure they participate in the order
    if (user.role === 'FPO') {
      const fpo = await prisma.fPOProfile.findUnique({ where: { userId: user.id } });
      if (fpo) {
        order.supplierOrders = order.supplierOrders.filter((so) => so.fpoId === fpo.id);
        order.items = order.items.filter((it) => it.fpoId === fpo.id);
      }
    } else if (user.role === 'FARMER') {
      const farmer = await prisma.farmerProfile.findUnique({ where: { userId: user.id } });
      if (farmer) {
        order.supplierOrders = order.supplierOrders.filter((so) => so.farmerId === farmer.id);
        order.items = order.items.filter((it) => it.farmerId === farmer.id);
      }
    }

    return order;
  }

  /**
   * List orders for a buyer with pagination, status filters, and search
   */
  async listBuyerOrders(buyerProfileId, options = {}) {
    const { status, search, limit = 20, offset = 0 } = options;

    const where = { buyerId: buyerProfileId };
    const statusFilterGroup = status && status !== 'ALL' ? ORDER_STATUS_FILTER_MAP[status] : null;

    if (status && status !== 'ALL') {
      where.status = statusFilterGroup ? { in: statusFilterGroup.order } : status;
    }

    if (search) {
      where.OR = [
        { orderNumber: { contains: search, mode: 'insensitive' } },
        { items: { some: { productName: { contains: search, mode: 'insensitive' } } } },
        { shipment: { trackingNumber: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const directStatuses =
      status && status !== 'ALL'
        ? statusFilterGroup
          ? statusFilterGroup.direct
          : DIRECT_ELIGIBLE_STATUSES.includes(status)
            ? [status]
            : []
        : DIRECT_ELIGIBLE_STATUSES;

    const directWhere = {
      buyerId: buyerProfileId,
      agreementConfirmedAt: { not: null },
      buyerQualityDecision: 'APPROVED',
      escrowStatus: { in: DIRECT_ESCROW_STATUSES },
      status: { in: directStatuses },
    };
    if (search) {
      directWhere.OR = [
        { requestNumber: { contains: search, mode: 'insensitive' } },
        { cropName: { contains: search, mode: 'insensitive' } },
        { shipment: { trackingNumber: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [orders, directOrders] = await Promise.all([
      prisma.order.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          items: true,
          supplierOrders: true,
          shipment: {
            select: {
              id: true,
              trackingNumber: true,
              status: true,
              deliveryOtp: true,
              stops: { orderBy: { sequence: 'asc' }, take: 2 },
            },
          },
          cancellation: true,
          invoice: { select: { id: true, invoiceNumber: true, pdfPath: true } },
        },
      }),
      directStatuses.length > 0 && prisma.directOrder?.findMany
        ? prisma.directOrder
            .findMany({
              where: directWhere,
              orderBy: { createdAt: 'desc' },
              include: {
                farmer: { select: { id: true, village: true, district: true, state: true, user: { select: { name: true } } } },
                fpo: { select: { id: true, fpoName: true, district: true, state: true } },
                listing: { select: { id: true, cropName: true, category: true, unit: true, district: true, state: true, village: true } },
                qualityAssays: { orderBy: { createdAt: 'desc' }, take: 1 },
                paymentTransactions: { orderBy: { createdAt: 'desc' }, take: 1, include: { invoice: { select: { id: true, invoiceNumber: true, pdfPath: true } } } },
                shipment: { select: { id: true, trackingNumber: true, status: true } },
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const merged = [
      ...orders,
      ...directOrders.map((d) => mapDirectOrderToOrderDto(d, false)),
    ].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    const total = merged.length;
    const start = Number(offset) || 0;
    const end = start + (Number(limit) || 20);
    const pagedOrders = merged.slice(start, end);

    return { total, orders: pagedOrders, limit: Number(limit), offset: Number(offset) };
  }

  /**
   * List supplier orders for a Farmer or FPO
   */
  async listSupplierOrders(supplierIdentifier, options = {}) {
    const { supplierType, status, limit = 20, offset = 0 } = options;

    const where = {};
    if (supplierType === 'FPO') {
      where.fpoId = supplierIdentifier;
    } else if (supplierType === 'FARMER') {
      where.farmerId = supplierIdentifier;
    }

    if (status && status !== 'ALL') {
      where.status = status;
    }

    const [total, supplierOrders] = await Promise.all([
      prisma.supplierOrder.count({ where }),
      prisma.supplierOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: Number(offset),
        take: Number(limit),
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              deliveryAddress: true,
              createdAt: true,
              buyer: { select: { organizationName: true, buyerType: true } },
            },
          },
          items: true,
        },
      }),
    ]);

    return { total, supplierOrders, limit: Number(limit), offset: Number(offset) };
  }

  /**
   * Update supplier fulfillment stage (e.g. PACKED, READY_FOR_PICKUP)
   */
  async updateSupplierFulfillmentStatus(supplierOrderId, nextStatus, actorId, notes = '') {
    const validStatuses = ['PENDING', 'ACCEPTED', 'PROCESSING', 'PACKED', 'READY_FOR_PICKUP', 'DISPATCHED', 'COMPLETED', 'CANCELLED'];
    if (!validStatuses.includes(nextStatus)) {
      throw new Error(`Invalid supplier fulfillment status: ${nextStatus}`);
    }

    const supplierOrder = await prisma.supplierOrder.findUnique({
      where: { id: supplierOrderId },
      include: { order: { include: { supplierOrders: true } } },
    });

    if (!supplierOrder) {
      throw new Error('Supplier order not found.');
    }

    const updated = await prisma.supplierOrder.update({
      where: { id: supplierOrderId },
      data: {
        status: nextStatus,
        notes: notes || supplierOrder.notes,
        dispatchedAt: nextStatus === 'DISPATCHED' ? new Date() : supplierOrder.dispatchedAt,
        completedAt: nextStatus === 'COMPLETED' ? new Date() : supplierOrder.completedAt,
      },
    });

    // Check if all supplier orders for this parent order are packed or dispatched
    const allSiblingOrders = await prisma.supplierOrder.findMany({
      where: { orderId: supplierOrder.orderId },
    });

    const allReady = allSiblingOrders.every((so) => ['PACKED', 'READY_FOR_PICKUP', 'DISPATCHED', 'COMPLETED'].includes(so.status));
    const allDispatched = allSiblingOrders.every((so) => ['DISPATCHED', 'COMPLETED'].includes(so.status));

    let orderNextStatus = null;
    if (allDispatched && supplierOrder.order.status !== 'SHIPPED') {
      orderNextStatus = 'SHIPPED';
    } else if (allReady && supplierOrder.order.status === 'CONFIRMED') {
      orderNextStatus = 'READY_FOR_DISPATCH';
    }

    if (orderNextStatus) {
      await this.updateOrderStatus(supplierOrder.orderId, orderNextStatus, actorId, `Supplier updated stage to ${nextStatus}`);
    }

    return updated;
  }

  /**
   * Order Status Lifecycle State Machine with audit history logging
   */
  async updateOrderStatus(orderId, nextStatus, actorId, reason = '', metadata = null) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { shipment: true, items: true },
    });

    if (!order) {
      throw new Error('Order not found.');
    }

    const prevStatus = order.status;

    // Prevent transitions on terminated orders
    if (['DELIVERED', 'CANCELLED', 'DELIVERY_VERIFIED'].includes(prevStatus) && prevStatus === nextStatus) {
      return order;
    }

    // Update Order & Record Event atomically
    const updatedOrder = await prisma.$transaction(async (tx) => {
      const ord = await tx.order.update({
        where: { id: orderId },
        data: {
          status: nextStatus,
          actualDelivery: nextStatus === 'DELIVERED' || nextStatus === 'DELIVERY_VERIFIED' ? new Date() : order.actualDelivery,
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId,
          fromStatus: prevStatus,
          toStatus: nextStatus,
          changedBy: actorId || 'SYSTEM',
          reason: reason || `Status changed from ${prevStatus} to ${nextStatus}`,
          metadata: metadata || {},
        },
      });

      // Synchronize shipment status if applicable
      if (order.shipment) {
        let shipmentStatus = null;
        if (nextStatus === 'READY_FOR_DISPATCH') shipmentStatus = 'ASSIGNED';
        else if (nextStatus === 'PICKED_UP') shipmentStatus = 'PICKUP';
        else if (nextStatus === 'SHIPPED' || nextStatus === 'IN_TRANSIT') shipmentStatus = 'TRANSIT';
        else if (nextStatus === 'OUT_FOR_DELIVERY') shipmentStatus = 'OUT_FOR_DELIVERY';
        else if (nextStatus === 'DELIVERED' || nextStatus === 'DELIVERY_VERIFIED') shipmentStatus = 'DELIVERED';
        else if (nextStatus === 'CANCELLED') shipmentStatus = 'CANCELLED';

        if (shipmentStatus && shipmentStatus !== order.shipment.status) {
          await tx.shipment.update({
            where: { id: order.shipment.id },
            data: {
              status: shipmentStatus,
              deliveredAt: shipmentStatus === 'DELIVERED' ? new Date() : order.shipment.deliveredAt,
            },
          });

          await tx.shipmentMilestoneEvent.create({
            data: {
              shipmentId: order.shipment.id,
              status: shipmentStatus,
              milestone: shipmentStatus,
              notes: reason || `Logistics status advanced to ${shipmentStatus}`,
              recordedBy: actorId || 'SYSTEM',
            },
          });
        }
      }

      return ord;
    });

    return updatedOrder;
  }

  /**
   * Request Order Cancellation (Buyer workflow)
   * Allowed only before order enters transit/dispatch (CONFIRMED or PROCESSING)
   */
  async requestOrderCancellation(orderId, buyerProfileId, reason, actorId) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, cancellation: true },
    });

    if (!order) {
      throw new Error('Order not found.');
    }

    if (order.buyerId !== buyerProfileId) {
      const err = new Error('Unauthorized: You can only cancel your own orders.');
      err.statusCode = 403;
      throw err;
    }

    if (['SHIPPED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_VERIFIED'].includes(order.status)) {
      const err = new Error(`Order cannot be cancelled in '${order.status}' status. Shipment is already dispatched.`);
      err.statusCode = 400;
      throw err;
    }

    if (order.status === 'CANCELLED') {
      const err = new Error('Order is already cancelled.');
      err.statusCode = 400;
      throw err;
    }

    // Cancel order and restore stock immediately for CONFIRMED orders
    const result = await prisma.$transaction(async (tx) => {
      // Create/update cancellation record
      const cancellation = await tx.cancellationRequest.upsert({
        where: { orderId },
        create: {
          orderId,
          buyerId: buyerProfileId,
          reason,
          status: 'APPROVED',
          refundStatus: 'PENDING',
          refundAmount: order.agreedPriceTotal,
          resolvedAt: new Date(),
        },
        update: {
          reason,
          status: 'APPROVED',
          resolvedAt: new Date(),
        },
      });

      // Update Order status to CANCELLED
      await tx.order.update({
        where: { id: orderId },
        data: {
          status: 'CANCELLED',
          paymentStatus: 'REFUNDED',
        },
      });

      // Record audit event
      await tx.orderStatusEvent.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: 'CANCELLED',
          changedBy: actorId || buyerProfileId,
          reason: `Buyer requested cancellation: ${reason}`,
        },
      });

      // Update supplier orders to CANCELLED
      await tx.supplierOrder.updateMany({
        where: { orderId },
        data: { status: 'CANCELLED' },
      });

      // Restore inventory to listings
      for (const item of order.items) {
        if (item.produceListingId) {
          const listing = await tx.produceListing.findUnique({
            where: { id: item.produceListingId },
          });
          if (listing) {
            const restoredSoldQty = Math.max(0, (listing.soldQty || 0) - item.quantityKg);
            await tx.produceListing.update({
              where: { id: item.produceListingId },
              data: {
                soldQty: restoredSoldQty,
                status: 'AVAILABLE',
              },
            });
            logger.info(`[Phase 7 Order] Restored ${item.quantityKg}kg from soldQty for listing ${item.produceListingId}. New sold: ${restoredSoldQty}kg`);
          }
        }
      }

      return cancellation;
    });

    return result;
  }

  /**
   * Get Shipment Tracking with full milestone history
   */
  async getShipmentTracking(identifier) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);

    const shipment = await prisma.shipment.findFirst({
      where: isUuid
        ? { OR: [{ id: identifier }, { orderId: identifier }, { directOrderId: identifier }] }
        : { OR: [{ trackingNumber: identifier }, { order: { orderNumber: identifier } }, { directOrder: { requestNumber: identifier } }] },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            deliveryAddress: true,
            scheduledDelivery: true,
            actualDelivery: true,
            buyer: { select: { organizationName: true, buyerType: true } },
          },
        },
        milestoneHistory: { orderBy: { recordedAt: 'asc' } },
        stops: { orderBy: { sequence: 'asc' } },
      },
    });

    return shipment;
  }

  /**
   * Add a logistics milestone event (Admin / Logistics role)
   */
  async addShipmentMilestone(shipmentId, status, description, locationName, recordedBy) {
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { order: true },
    });

    if (!shipment) {
      throw new Error('Shipment not found.');
    }

    const milestone = await prisma.$transaction(async (tx) => {
      const ms = await tx.shipmentMilestoneEvent.create({
        data: {
          shipmentId,
          status,
          milestone: status,
          notes: description,
          recordedBy: recordedBy || 'LOGISTICS_DISPATCH',
        },
      });

      await tx.shipment.update({
        where: { id: shipmentId },
        data: {
          status,
          deliveredAt: status === 'DELIVERED' ? new Date() : shipment.deliveredAt,
        },
      });

      // Synchronize parent order status
      let mappedOrderStatus = null;
      if (status === 'ASSIGNED') mappedOrderStatus = 'READY_FOR_DISPATCH';
      else if (status === 'PICKUP') mappedOrderStatus = 'PICKED_UP';
      else if (status === 'TRANSIT') mappedOrderStatus = 'IN_TRANSIT';
      else if (status === 'OUT_FOR_DELIVERY') mappedOrderStatus = 'OUT_FOR_DELIVERY';
      else if (status === 'DELIVERED') mappedOrderStatus = 'DELIVERED';
      else if (status === 'CANCELLED') mappedOrderStatus = 'CANCELLED';

      if (mappedOrderStatus && mappedOrderStatus !== shipment.order?.status) {
        await tx.order.update({
          where: { id: shipment.orderId },
          data: {
            status: mappedOrderStatus,
            actualDelivery: mappedOrderStatus === 'DELIVERED' ? new Date() : shipment.order?.actualDelivery,
          },
        });

        await tx.orderStatusEvent.create({
          data: {
            orderId: shipment.orderId,
            fromStatus: shipment.order?.status,
            toStatus: mappedOrderStatus,
            changedBy: recordedBy || 'LOGISTICS',
            reason: `Logistics milestone logged: ${description}`,
          },
        });
      }

      return ms;
    });

    return milestone;
  }
}

module.exports = new OrderService();
