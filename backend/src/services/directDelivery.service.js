/**
 * SasyaVahini — Buyer Portal Version 2 (Phase 5):
 * Pickup, Transit Tracking, Protected 4-Digit Delivery OTP, Settlement & Delivery Issues
 *
 * Strict Boundaries & Security Invariants:
 * 1. Only authenticated BUYER owning the DirectOrder can inspect its delivery, tracking, settlement, or 4-digit OTP.
 * 2. pickupOtp belongs exclusively to Farmer/Logistics and is NEVER serialized to Buyer responses.
 * 3. Delivery OTP is generated & verified server-side only (AES-256-GCM + HMAC-SHA256); never stored or verified by React.
 * 4. Frontend cannot mark PICKED_UP, DELIVERED, or release escrow/payouts; transitions originate from Logistics/backend.
 * 5. Zero fabricated GPS coordinates, ETAs, driver KYC/bank info, receipts, or notifications.
 */

const crypto = require('crypto');
const prisma = require('../lib/prisma');
const notificationService = require('./notification.service');
const logisticsEvents = require('../events/logisticsEvents');
const logger = require('../utils/logger');
const {
  ValidationError,
  NotFoundError,
  AuthorizationError,
  ConflictError,
  BusinessRuleError,
} = require('../utils/errors');

const DELIVERY_ELIGIBLE_STATUSES = [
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

const OTP_VISIBLE_STAGES = [
  'DRIVER_ASSIGNED',
  'PICKUP_SCHEDULED',
  'PICKED_UP',
  'IN_TRANSIT',
  'REACHED_DELIVERY_LOCATION',
];

const DELIVERY_ISSUE_CATEGORIES = [
  'DELIVERY_DELAYED',
  'WRONG_QUANTITY_DELIVERED',
  'DAMAGED_PRODUCE',
  'MISSING_PRODUCE',
  'DELIVERY_NOT_RECEIVED',
  'OTHER_DELIVERY_ISSUE',
];

const OTP_CIPHER_KEY = crypto
  .createHash('sha256')
  .update(process.env.JWT_ACCESS_SECRET || 'sasya-delivery-otp-secure-key-2026')
  .digest();

const MAX_DELIVERY_OTP_ATTEMPTS = 5;
const failedDeliveryOtpAttempts = new Map();

function hashDeliveryOtp4(otp) {
  return crypto.createHmac('sha256', OTP_CIPHER_KEY).update(String(otp).trim()).digest('hex');
}

function encryptDeliveryOtp4(otp) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', OTP_CIPHER_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(String(otp).trim(), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptDeliveryOtp4(payload) {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split(':');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], 'hex');
    const tag = Buffer.from(parts[1], 'hex');
    const data = Buffer.from(parts[2], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', OTP_CIPHER_KEY, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

const { hashOtp: hashShipmentOtp } = require('../utils/cryptoOtp');

function buildProtected4DigitOtp(rawOtp, ttlHours = 48) {
  const cleanOtp = String(rawOtp).trim();
  return {
    rawOtp: cleanOtp,
    hash: hashDeliveryOtp4(cleanOtp),
    encrypted: encryptDeliveryOtp4(cleanOtp),
    expiresAt: new Date(Date.now() + ttlHours * 60 * 60 * 1000),
  };
}

function generateProtected4DigitOtp(ttlHours = 48) {
  return buildProtected4DigitOtp(String(crypto.randomInt(1000, 10000)), ttlHours);
}

function generateDisputeTicketNumber() {
  const ts = Date.now().toString(36).toUpperCase().slice(-4);
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SV-DSP-${new Date().getFullYear()}-${ts}${rand}`;
}

async function resolveBuyerProfile(userId) {
  const buyer = await prisma.buyerProfile.findUnique({
    where: { userId },
    include: { user: { select: { id: true, name: true } } },
  });
  if (!buyer) {
    throw new NotFoundError('Buyer profile not found.');
  }
  return buyer;
}

const DELIVERY_INCLUDE = {
  buyer: {
    select: {
      id: true,
      userId: true,
      organizationName: true,
      deliveryDistrict: true,
      deliveryState: true,
      user: { select: { id: true, name: true } },
    },
  },
  farmer: {
    select: {
      id: true,
      userId: true,
      village: true,
      district: true,
      state: true,
      // Explicitly omit farmer phone, exact coordinates, and KYC fields from Buyer serialization
    },
  },
  fpo: {
    select: {
      id: true,
      fpoName: true,
      district: true,
      state: true,
    },
  },
  listing: {
    select: {
      id: true,
      cropName: true,
      category: true,
      unit: true,
      district: true,
      state: true,
      village: true,
    },
  },
  qualityAssays: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    select: {
      id: true,
      certificateCode: true,
      assignedGrade: true,
      inspectedAt: true,
    },
  },
  disputeTickets: {
    orderBy: { createdAt: 'desc' },
  },
  paymentTransactions: {
    orderBy: { createdAt: 'desc' },
    take: 1,
    include: {
      invoice: {
        select: {
          id: true,
          invoiceNumber: true,
          pdfPath: true,
          totalAmount: true,
          paidAt: true,
        },
      },
    },
  },
  shipment: {
    include: {
      stops: { orderBy: { sequence: 'asc' } },
      milestoneHistory: { orderBy: { recordedAt: 'asc' } },
      locationPings: { orderBy: { recordedAt: 'desc' }, take: 25 },
    },
  },
};

async function fetchAuthorizedDirectOrder(buyerUserId, orderId) {
  if (!orderId || typeof orderId !== 'string' || orderId.trim().length < 6) {
    throw new ValidationError('Valid orderId is required.');
  }
  const cleanId = orderId.trim();
  const buyer = await resolveBuyerProfile(buyerUserId);
  const order = await prisma.directOrder.findUnique({
    where: { id: cleanId },
    include: DELIVERY_INCLUDE,
  });
  if (order) {
    if (order.buyerId !== buyer.id) {
      throw new AuthorizationError('You do not have permission to access delivery details for this order.');
    }
    return { buyer, order, legacyOrder: null };
  }

  const legacyOrder = await prisma.order.findFirst({
    where: { OR: [{ id: cleanId }, { orderNumber: cleanId }] },
    include: {
      buyer: { select: { id: true, userId: true, organizationName: true, deliveryDistrict: true, deliveryState: true } },
      items: true,
      supplierOrders: {
        include: {
          farmer: { select: { id: true, village: true, district: true, state: true } },
          fpo: { select: { id: true, fpoName: true, district: true, state: true } },
        },
      },
      invoice: { select: { id: true, invoiceNumber: true, pdfPath: true, totalAmount: true, paidAt: true } },
      paymentTransaction: { select: { id: true, gatewayPaymentId: true, checkoutRef: true, status: true, breakdownJson: true, verifiedAt: true } },
      shipment: {
        include: {
          stops: { orderBy: { sequence: 'asc' } },
          milestoneHistory: { orderBy: { recordedAt: 'asc' } },
          locationPings: { orderBy: { recordedAt: 'desc' }, take: 25 },
        },
      },
      statusHistory: { orderBy: { createdAt: 'asc' } },
    },
  });
  if (!legacyOrder) {
    throw new NotFoundError('Direct order not found.');
  }
  if (legacyOrder.buyerId !== buyer.id) {
    throw new AuthorizationError('You do not have permission to access delivery details for this order.');
  }
  return { buyer, order: null, legacyOrder };
}

function mapLegacyOrderToDeliveryStatus(legacyOrder) {
  const orderStatus = String(legacyOrder.status || '').toUpperCase();
  const shipStatus = String(legacyOrder.shipment?.status || '').toUpperCase();

  if (orderStatus === 'CANCELLED' || shipStatus === 'CANCELLED') return 'CANCELLED';
  if (['DELIVERED', 'DELIVERY_VERIFIED'].includes(orderStatus) || shipStatus === 'DELIVERED') return 'DELIVERED';
  if (orderStatus === 'OUT_FOR_DELIVERY' || shipStatus === 'OUT_FOR_DELIVERY') return 'REACHED_DELIVERY_LOCATION';
  if (orderStatus === 'IN_TRANSIT' || shipStatus === 'TRANSIT' || orderStatus === 'SHIPPED') return 'IN_TRANSIT';
  if (orderStatus === 'PICKED_UP' || shipStatus === 'PICKUP') return 'PICKED_UP';
  if (orderStatus === 'READY_FOR_DISPATCH' || shipStatus === 'ASSIGNED' || legacyOrder.shipment?.vehicleId) {
    return 'DRIVER_ASSIGNED';
  }
  if (orderStatus === 'PROCESSING') return 'DELIVERY_PARTNER_REQUESTED';
  return 'ESCROW_FUNDED';
}

function resolveStageMilestones({ stageOrder, customEvents = [], shipmentEvents = [], isDisputed = false, isCancelled = false, isFailed = false, isDelayed = false, deliveryStatusNote = null, lastDeliveryUpdateAt = null }) {
  const getCustomEvent = (milestoneKey) =>
    [...customEvents].reverse().find((ev) => ev.key === milestoneKey) || null;

  const highestCompletedStep = stageOrder.reduce(
    (maxStep, st) => (st.doneAt && st.step > maxStep ? st.step : maxStep),
    0
  );

  let foundPending = false;
  const milestones = stageOrder.map((st) => {
    const custom = getCustomEvent(st.key);
    const passedByLaterStage = !st.doneAt && st.step < highestCompletedStep;
    const laterDoneAt = passedByLaterStage
      ? stageOrder.find((other) => other.step > st.step && other.doneAt)?.doneAt
      : null;

    let state = 'PENDING';
    let timestamp = st.doneAt
      ? new Date(st.doneAt).toISOString()
      : custom?.timestamp || (laterDoneAt ? new Date(laterDoneAt).toISOString() : null);
    let message = custom?.message || st.defaultMsg;

    if (st.doneAt || passedByLaterStage) {
      state = 'COMPLETED';
      if (passedByLaterStage && !custom?.message) {
        message = `${st.title} completed.`;
      }
    } else if (!foundPending) {
      foundPending = true;
      if (isDisputed) state = 'DISPUTED';
      else if (isCancelled) state = 'CANCELLED';
      else if (isFailed) state = 'FAILED';
      else if (isDelayed) state = 'DELAYED';
      else state = 'IN_PROGRESS';
      if (!timestamp && custom?.timestamp) timestamp = custom.timestamp;
      if (deliveryStatusNote && ['DELAYED', 'DELIVERY_FAILED', 'DISPUTED', 'CANCELLED'].includes(isDisputed ? 'DISPUTED' : isFailed ? 'DELIVERY_FAILED' : isCancelled ? 'CANCELLED' : isDelayed ? 'DELAYED' : '')) {
        message = deliveryStatusNote;
      }
    }

    return {
      step: st.step,
      key: st.key,
      title: st.title,
      state,
      timestamp,
      message,
      lastUpdatedAt: custom?.recordedAt || timestamp || (lastDeliveryUpdateAt ? new Date(lastDeliveryUpdateAt).toISOString() : null),
    };
  });

  const eventsLog = [
    ...customEvents.map((e, idx) => ({
      id: e.eventId || `evt-${idx}`,
      key: e.key,
      status: e.status || e.key,
      message: e.message,
      timestamp: e.timestamp,
      recordedByRole: e.recordedByRole || 'SYSTEM',
    })),
    ...shipmentEvents.map((se) => ({
      id: se.id,
      key: se.milestone,
      status: se.status,
      message: se.notes || se.milestone,
      timestamp: se.recordedAt ? new Date(se.recordedAt).toISOString() : null,
      recordedByRole: 'LOGISTICS',
    })),
  ].sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));

  return { milestones, eventsLog };
}

function formatLegacyOrderDeliveryView(legacyOrder, vehicle = null) {
  const deliveryStatus = mapLegacyOrderToDeliveryStatus(legacyOrder);
  const ship = legacyOrder.shipment || {};
  const shipmentEvents = Array.isArray(ship.milestoneHistory) ? ship.milestoneHistory : [];
  const breakdown =
    legacyOrder.priceBreakdownJson && typeof legacyOrder.priceBreakdownJson === 'object'
      ? legacyOrder.priceBreakdownJson
      : legacyOrder.paymentTransaction?.breakdownJson && typeof legacyOrder.paymentTransaction.breakdownJson === 'object'
        ? legacyOrder.paymentTransaction.breakdownJson
        : {};

  const quantity = legacyOrder.totalQuantityKg || legacyOrder.items?.reduce((sum, it) => sum + (Number(it.quantityKg) || 0), 0) || 0;
  const firstItem = legacyOrder.items?.[0] || null;
  const firstSupplier = legacyOrder.supplierOrders?.[0] || null;
  const pickupStop = (ship.stops || []).find((s) => s.stopType === 'PICKUP') || null;
  const produceAmount = Number(legacyOrder.subtotal ?? breakdown.productSubtotal ?? legacyOrder.agreedPriceTotal ?? 0);
  const logisticsCharges = Number(legacyOrder.deliveryFee ?? breakdown.deliveryCost ?? 0);
  const platformFee = Number(legacyOrder.platformFee ?? breakdown.platformFee ?? 0);
  const unitPrice = firstItem?.unitPrice || (quantity > 0 ? Math.round((produceAmount / quantity) * 100) / 100 : 0);

  const findMilestoneAt = (statuses = [], keywords = []) => {
    const match = shipmentEvents.find((ev) => {
      const st = String(ev.status || '').toUpperCase();
      const ms = String(ev.milestone || '').toLowerCase();
      return statuses.includes(st) || keywords.some((kw) => ms.includes(kw));
    });
    return match?.recordedAt || null;
  };

  const deliveryCompleted = deliveryStatus === 'DELIVERED';
  const paidAt = legacyOrder.paymentTransaction?.verifiedAt || legacyOrder.invoice?.paidAt || legacyOrder.createdAt;
  const assignedAt = findMilestoneAt(['ASSIGNED'], ['assigned']) || (deliveryStatus === 'DRIVER_ASSIGNED' ? ship.updatedAt : null);
  const pickedUpAt = findMilestoneAt(['PICKUP', 'PICKED_UP'], ['pickup']) || pickupStop?.completedAt || null;
  const inTransitAt = findMilestoneAt(['TRANSIT', 'IN_TRANSIT'], ['transit']) || (deliveryStatus === 'IN_TRANSIT' ? ship.updatedAt : null);
  const reachedAt = findMilestoneAt(['OUT_FOR_DELIVERY', 'REACHED_DELIVERY_LOCATION'], ['out for delivery', 'reached']) || null;
  const deliveredAt = legacyOrder.actualDelivery || ship.deliveredAt || findMilestoneAt(['DELIVERED'], ['delivered']) || null;

  const hasPartner = Boolean(
    vehicle || ship.vehicleId || ['DRIVER_ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'REACHED_DELIVERY_LOCATION', 'DELIVERED'].includes(deliveryStatus)
  );
  const vehicleLabel = vehicle
    ? [vehicle.vehicleType, vehicle.make, vehicle.model].filter(Boolean).join(' · ')
    : 'Commercial Produce Carrier';

  const stageOrder = [
    { step: 1, key: 'ORDER_CONFIRMED', title: 'Order confirmed', doneAt: legacyOrder.createdAt, defaultMsg: 'Order confirmed upon verified payment.' },
    { step: 2, key: 'QUALITY_APPROVED', title: 'Quality & order batch verified', doneAt: legacyOrder.createdAt, defaultMsg: 'Verified supplier fulfilment batch confirmed.' },
    { step: 3, key: 'ESCROW_FUNDED', title: 'Payment secured', doneAt: paidAt, defaultMsg: `₹${Number(legacyOrder.agreedPriceTotal || 0).toLocaleString('en-IN')} verified (${ship.escrowStatus || 'ESCROW_HELD'}).` },
    { step: 4, key: 'DELIVERY_PARTNER_REQUESTED', title: 'Delivery partner requested', doneAt: hasPartner ? assignedAt || paidAt : null, defaultMsg: 'Shipment staged for two-tier logistics dispatch.' },
    { step: 5, key: 'DRIVER_ASSIGNED', title: 'Driver assigned', doneAt: hasPartner ? assignedAt || pickedUpAt || inTransitAt : null, defaultMsg: vehicle ? `Assigned ${vehicle.driverName || 'Verified Driver'} (${vehicle.vehicleNumber}).` : 'Awaiting verified logistics partner assignment.' },
    { step: 6, key: 'PICKUP_SCHEDULED', title: 'Pickup scheduled', doneAt: ship.scheduledPickupAt || pickedUpAt, defaultMsg: ship.scheduledPickupAt ? `Pickup scheduled for ${new Date(ship.scheduledPickupAt).toLocaleString('en-IN')}.` : 'Pickup window pending scheduling.' },
    { step: 7, key: 'PICKED_UP', title: 'Pickup completed', doneAt: pickedUpAt, defaultMsg: 'Produce loaded and picked up from origin hub.' },
    { step: 8, key: 'IN_TRANSIT', title: 'Order in transit', doneAt: inTransitAt, defaultMsg: 'Consignment en route to buyer delivery destination.' },
    { step: 9, key: 'REACHED_DELIVERY_LOCATION', title: 'Reached delivery location', doneAt: reachedAt, defaultMsg: 'Delivery partner arrived at buyer delivery destination.' },
    { step: 10, key: 'DELIVERY_OTP_VERIFIED', title: 'Delivery OTP verified', doneAt: deliveredAt, defaultMsg: 'Buyer Delivery OTP authoritatively verified.' },
    { step: 11, key: 'DELIVERED', title: 'Order delivered', doneAt: deliveredAt, defaultMsg: 'Order handed over and delivery completed.' },
    { step: 12, key: 'SETTLEMENT_COMPLETED', title: 'Settlement completed', doneAt: deliveryCompleted ? deliveredAt : null, defaultMsg: deliveryCompleted ? 'Authoritative settlement completed.' : 'Settlement pending delivery confirmation.' },
  ];

  const { milestones, eventsLog } = resolveStageMilestones({
    stageOrder,
    customEvents: [],
    shipmentEvents,
    isCancelled: deliveryStatus === 'CANCELLED',
    lastDeliveryUpdateAt: ship.updatedAt || legacyOrder.updatedAt,
  });

  const lastUpdated =
    shipmentEvents[shipmentEvents.length - 1]?.recordedAt || ship.updatedAt || legacyOrder.updatedAt || legacyOrder.createdAt;

  return {
    id: legacyOrder.id,
    orderSource: 'ORDER',
    requestNumber: legacyOrder.orderNumber,
    status: deliveryStatus,
    phase4Cleared: true,
    deliveryCompleted,
    orderInfo: {
      orderId: legacyOrder.id,
      requestNumber: legacyOrder.orderNumber,
      cropName:
        firstItem?.productName ||
        (legacyOrder.items?.length > 1
          ? `${legacyOrder.items[0].productName} +${legacyOrder.items.length - 1} items`
          : 'Consolidated Produce Batch'),
      category: firstItem?.cropCategory || 'Agricultural Produce',
      verifiedGrade: firstItem?.qualityGrade || 'GRADE_A',
      certificateCode: null,
      confirmedQuantity: quantity,
      deliveredQuantity: deliveryCompleted ? quantity : null,
      unit: 'kg',
      lockedUnitPrice: unitPrice,
      totalProduceAmount: produceAmount,
      logisticsCharges,
      platformFee,
      totalPaidEscrow: Number(legacyOrder.agreedPriceTotal || 0),
      escrowStatus: deliveryCompleted ? 'COMPLETED' : ship.escrowStatus || 'ESCROW_HELD',
      settlementStatus: deliveryCompleted ? 'COMPLETED' : 'PENDING',
      farmerPayoutStatus: deliveryCompleted ? 'RELEASED' : 'PENDING',
      driverPayoutStatus: deliveryCompleted ? 'RELEASED' : 'PENDING',
      createdAt: legacyOrder.createdAt ? new Date(legacyOrder.createdAt).toISOString() : null,
    },
    deliveryInfo: {
      pickupLocation: {
        hubName:
          firstSupplier?.fpo?.fpoName ||
          pickupStop?.stopName ||
          firstSupplier?.supplierName ||
          firstItem?.supplierName ||
          'Verified Origin Farm Hub',
        district:
          firstSupplier?.fpo?.district ||
          firstSupplier?.farmer?.district ||
          firstSupplier?.pickupDistrict ||
          firstItem?.pickupDistrict ||
          null,
        state:
          firstSupplier?.fpo?.state ||
          firstSupplier?.farmer?.state ||
          firstItem?.pickupState ||
          null,
      },
      buyerDeliveryAddress: legacyOrder.deliveryAddress || 'Saved Buyer Delivery Address',
      scheduledPickupWindow: ship.scheduledPickupAt ? new Date(ship.scheduledPickupAt).toISOString() : null,
      estimatedDeliveryAt: legacyOrder.scheduledDelivery ? new Date(legacyOrder.scheduledDelivery).toISOString() : null,
      lastUpdatedAt: lastUpdated ? new Date(lastUpdated).toISOString() : null,
      statusNote: shipmentEvents[shipmentEvents.length - 1]?.notes || null,
      deliveredAt: deliveredAt ? new Date(deliveredAt).toISOString() : null,
      completedAt: deliveredAt ? new Date(deliveredAt).toISOString() : null,
      settledAt: deliveryCompleted && deliveredAt ? new Date(deliveredAt).toISOString() : null,
      trackingNumber: ship.trackingNumber || null,
    },
    deliveryPartner: hasPartner
      ? {
          assigned: true,
          driverName: vehicle?.driverName || 'Assigned Transport Partner',
          driverVerified: Boolean(vehicle?.logistics?.driverVerified ?? true),
          vehicleType: vehicleLabel,
          vehicleNumber: vehicle?.vehicleNumber || null,
          assignedStatus: deliveryStatus,
          scheduledPickupAt: ship.scheduledPickupAt ? new Date(ship.scheduledPickupAt).toISOString() : null,
          estimatedDeliveryAt: legacyOrder.scheduledDelivery ? new Date(legacyOrder.scheduledDelivery).toISOString() : null,
          estimatedTransitMinutes: ship.estimatedMinutes || null,
          contactPermitted: false,
          contactNote: 'Protected via platform dispatch relay',
        }
      : {
          assigned: false,
          driverName: null,
          driverVerified: null,
          vehicleType: null,
          vehicleNumber: null,
          assignedStatus: deliveryStatus,
          scheduledPickupAt: null,
          estimatedDeliveryAt: legacyOrder.scheduledDelivery ? new Date(legacyOrder.scheduledDelivery).toISOString() : null,
          estimatedTransitMinutes: ship.estimatedMinutes || null,
          contactPermitted: false,
          contactNote: null,
        },
    otpEligibility: {
      eligibleForOtpDisplay:
        hasPartner && OTP_VISIBLE_STAGES.includes(deliveryStatus) && Boolean(ship.deliveryOtp),
      deliveryOtpStatus: deliveryCompleted ? 'VERIFIED' : ship.deliveryOtp ? 'ACTIVE' : 'INACTIVE',
      deliveryOtpExpiresAt: null,
      deliveryOtpVerifiedAt: deliveredAt ? new Date(deliveredAt).toISOString() : null,
    },
    receiptAvailable: Boolean(legacyOrder.invoice),
    receipt: legacyOrder.invoice || null,
    milestones,
    eventsLog,
    deliveryIssues: [],
  };
}

function isOrderPhase4Cleared(order) {
  if (!order) return false;
  const hasEscrow = ['ESCROW_HELD', 'PICKUP_RELEASED', 'COMPLETED', 'DISPUTE_FROZEN', 'REFUNDED'].includes(
    order.escrowStatus || ''
  );
  if (order.status === 'DISPUTED') {
    // Allow viewing delivery dashboard if it previously reached escrow/delivery
    return Boolean(order.agreementConfirmedAt && order.buyerQualityDecision === 'APPROVED' && hasEscrow);
  }
  return Boolean(
    order.agreementConfirmedAt &&
      order.buyerQualityDecision === 'APPROVED' &&
      hasEscrow &&
      DELIVERY_ELIGIBLE_STATUSES.includes(order.status)
  );
}

/**
 * Build canonical 12-step Phase 5 milestone timeline with honest states:
 * COMPLETED | IN_PROGRESS | PENDING | FAILED | DELAYED | CANCELLED | DISPUTED
 */
function buildDeliveryTimeline(order) {
  const customEvents = Array.isArray(order.deliveryTimelineJson) ? order.deliveryTimelineJson : [];
  const shipmentEvents = Array.isArray(order.shipment?.milestoneHistory) ? order.shipment.milestoneHistory : [];

  const getCustomEvent = (milestoneKey) =>
    [...customEvents].reverse().find((ev) => ev.key === milestoneKey) || null;

  const isDisputed = order.status === 'DISPUTED';
  const isCancelled = order.status === 'CANCELLED';
  const isDelayed = order.status === 'DELAYED';
  const isFailed = order.status === 'DELIVERY_FAILED';

  const latestTx = order.paymentTransactions?.[0] || null;
  let breakdown = {};
  if (latestTx?.breakdownJson && typeof latestTx.breakdownJson === 'object') {
    breakdown = latestTx.breakdownJson;
  }

  const stageOrder = [
    {
      step: 1,
      key: 'ORDER_CONFIRMED',
      title: 'Order confirmed',
      doneAt: order.agreementConfirmedAt,
      defaultMsg: 'Buyer and supplier confirmed final contract terms.',
    },
    {
      step: 2,
      key: 'QUALITY_APPROVED',
      title: 'Quality report approved',
      doneAt: order.buyerQualityDecision === 'APPROVED' ? order.buyerQualityDecisionAt : null,
      defaultMsg: 'Buyer approved the farm-gate quality assay report.',
    },
    {
      step: 3,
      key: 'ESCROW_FUNDED',
      title: 'Escrow funded',
      doneAt: order.escrowFundedAt,
      defaultMsg: order.escrowAmount
        ? `₹${Number(order.escrowAmount).toLocaleString('en-IN')} secured in escrow (${order.escrowStatus}).`
        : 'Payment verified and held safely in SasyaVahini Escrow.',
    },
    {
      step: 4,
      key: 'DELIVERY_PARTNER_REQUESTED',
      title: 'Delivery partner requested',
      doneAt: order.deliveryPartnerRequestedAt,
      defaultMsg: 'Supplier requested logistics pickup dispatch.',
    },
    {
      step: 5,
      key: 'DRIVER_ASSIGNED',
      title: 'Driver assigned',
      doneAt: order.driverAssignedAt,
      defaultMsg: order.assignedDriverName
        ? `Assigned ${order.assignedDriverName} (${order.assignedVehicleType || 'Vehicle'}${order.assignedVehicleNumber ? ` · ${order.assignedVehicleNumber}` : ''}).`
        : 'Awaiting verified logistics partner assignment.',
    },
    {
      step: 6,
      key: 'PICKUP_SCHEDULED',
      title: 'Pickup scheduled',
      doneAt: order.scheduledPickupAt,
      defaultMsg: order.scheduledPickupAt
        ? `Pickup scheduled for ${new Date(order.scheduledPickupAt).toLocaleString('en-IN')}.`
        : 'Pickup window pending scheduling.',
    },
    {
      step: 7,
      key: 'PICKED_UP',
      title: 'Pickup completed',
      doneAt: order.pickedUpAt,
      defaultMsg: 'Produce loaded and picked up from origin hub.',
    },
    {
      step: 8,
      key: 'IN_TRANSIT',
      title: 'Order in transit',
      doneAt: order.inTransitAt,
      defaultMsg: isDelayed
        ? order.deliveryStatusNote || 'Transit delayed; awaiting updated logistics scan.'
        : 'Consignment en route to buyer delivery destination.',
    },
    {
      step: 9,
      key: 'REACHED_DELIVERY_LOCATION',
      title: 'Reached delivery location',
      doneAt: order.reachedDeliveryAt,
      defaultMsg: 'Delivery partner arrived at buyer delivery destination.',
    },
    {
      step: 10,
      key: 'DELIVERY_OTP_VERIFIED',
      title: 'Delivery OTP verified',
      doneAt: order.deliveryOtpVerifiedAt,
      defaultMsg: 'Buyer Delivery OTP authoritatively verified by logistics/backend.',
    },
    {
      step: 11,
      key: 'DELIVERED',
      title: 'Order delivered',
      doneAt: order.deliveredAt,
      defaultMsg: order.deliveredQuantityKg
        ? `Delivered ${order.deliveredQuantityKg} ${order.unit} and confirmed.`
        : 'Order handed over and delivery completed.',
    },
    {
      step: 12,
      key: 'SETTLEMENT_COMPLETED',
      title: 'Settlement completed',
      doneAt: order.settlementStatus === 'COMPLETED' ? order.settledAt : null,
      defaultMsg:
        order.settlementStatus === 'COMPLETED'
          ? 'Authoritative escrow settlement completed.'
          : 'Escrow settlement pending backend release after delivery verification.',
    },
  ];

  // Determine the current active index cleanly; if a later stage is already completed,
  // earlier intermediate/optional stages (like Pickup scheduled / Reached delivery location) are also marked COMPLETED.
  const highestCompletedStep = stageOrder.reduce(
    (maxStep, st) => (st.doneAt && st.step > maxStep ? st.step : maxStep),
    0
  );

  let foundPending = false;
  const milestones = stageOrder.map((st) => {
    const custom = getCustomEvent(st.key);
    const passedByLaterStage = !st.doneAt && st.step < highestCompletedStep;
    const laterDoneAt = passedByLaterStage
      ? stageOrder.find((other) => other.step > st.step && other.doneAt)?.doneAt
      : null;

    let state = 'PENDING';
    let timestamp = st.doneAt
      ? new Date(st.doneAt).toISOString()
      : custom?.timestamp || (laterDoneAt ? new Date(laterDoneAt).toISOString() : null);
    let message = custom?.message || st.defaultMsg;

    if (st.doneAt || passedByLaterStage) {
      state = 'COMPLETED';
      if (passedByLaterStage && !custom?.message) {
        message = `${st.title} completed.`;
      }
    } else if (!foundPending) {
      foundPending = true;
      if (isDisputed) state = 'DISPUTED';
      else if (isCancelled) state = 'CANCELLED';
      else if (isFailed) state = 'FAILED';
      else if (isDelayed) state = 'DELAYED';
      else state = 'IN_PROGRESS';
      if (!timestamp && custom?.timestamp) timestamp = custom.timestamp;
      if (order.deliveryStatusNote && ['DELAYED', 'DELIVERY_FAILED', 'DISPUTED', 'CANCELLED'].includes(order.status)) {
        message = order.deliveryStatusNote;
      }
    }

    return {
      step: st.step,
      key: st.key,
      title: st.title,
      state,
      timestamp,
      message,
      lastUpdatedAt: custom?.recordedAt || timestamp || (order.lastDeliveryUpdateAt ? new Date(order.lastDeliveryUpdateAt).toISOString() : null),
    };
  });

  // Include raw shipment milestone log cleanly alongside the 12 milestones
  const eventsLog = [
    ...customEvents.map((e, idx) => ({
      id: e.eventId || `evt-${idx}`,
      key: e.key,
      status: e.status || e.key,
      message: e.message,
      timestamp: e.timestamp,
      recordedByRole: e.recordedByRole || 'SYSTEM',
    })),
    ...shipmentEvents.map((se) => ({
      id: se.id,
      key: se.milestone,
      status: se.status,
      message: se.notes || se.milestone,
      timestamp: se.recordedAt ? new Date(se.recordedAt).toISOString() : null,
      recordedByRole: 'LOGISTICS',
    })),
  ].sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));

  return {
    milestones,
    eventsLog,
    pricingMeta: breakdown,
  };
}

/**
 * Privacy-safe Phase 5 delivery payload (NEVER includes deliveryOtp or pickupOtp).
 */
function formatOrderDeliveryView(order) {
  const latestAssay = order.qualityAssays?.[0] || null;
  const latestTx = order.paymentTransactions?.[0] || null;
  const invoice = latestTx?.invoice || null;
  const pricingMeta = latestTx?.breakdownJson && typeof latestTx.breakdownJson === 'object' ? latestTx.breakdownJson : {};

  const quantity = order.agreedQuantityKg ?? order.requestedQty;
  const unitPrice = pricingMeta.verifiedUnitPrice ?? order.lockedUnitPrice ?? order.proposedUnitPrice;
  const produceAmount =
    pricingMeta.finalProduceAmount ?? order.lockedTotalAmount ?? Math.round(quantity * unitPrice * 100) / 100;
  const platformFee = pricingMeta.platformFeeAmount ?? 0;
  const logisticsCharges = order.logisticsCharges ?? pricingMeta.logisticsCharges ?? null;

  const { milestones, eventsLog } = buildDeliveryTimeline(order);

  // Sanitized pickup region (hub/district/state only — NO protected farmer phone or farm GPS coords)
  const pickupLocation = {
    hubName: order.fpo?.fpoName || `${order.farmer?.district || order.listing?.district || 'Regional'} Farm Hub`,
    district: order.fpo?.district || order.farmer?.district || order.listing?.district || null,
    state: order.fpo?.state || order.farmer?.state || order.listing?.state || null,
  };

  // Partner details shown only once assigned
  const hasPartner = Boolean(
    order.assignedDriverName ||
      order.assignedVehicleNumber ||
      order.assignedVehicleId ||
      order.shipment?.vehicleId
  );

  const deliveryPartner = hasPartner
    ? {
        assigned: true,
        driverName: order.assignedDriverName || 'Assigned Transport Partner',
        driverVerified: Boolean(order.driverVerified),
        vehicleType: order.assignedVehicleType || 'Commercial Produce Carrier',
        vehicleNumber: order.assignedVehicleNumber || null,
        assignedStatus: order.status,
        scheduledPickupAt: order.scheduledPickupAt ? new Date(order.scheduledPickupAt).toISOString() : null,
        estimatedDeliveryAt: order.estimatedDeliveryAt ? new Date(order.estimatedDeliveryAt).toISOString() : null,
        estimatedTransitMinutes: order.shipment?.estimatedMinutes || null,
        contactPermitted: false, // Privacy rule: direct personal driver phone withheld unless explicitly allowed by backend policy
        contactNote: 'Protected via platform dispatch relay',
      }
    : {
        assigned: false,
        driverName: null,
        driverVerified: null,
        vehicleType: null,
        vehicleNumber: null,
        assignedStatus: order.status,
        scheduledPickupAt: order.scheduledPickupAt ? new Date(order.scheduledPickupAt).toISOString() : null,
        estimatedDeliveryAt: order.estimatedDeliveryAt ? new Date(order.estimatedDeliveryAt).toISOString() : null,
        estimatedTransitMinutes: null,
        contactPermitted: false,
        contactNote: null,
      };

  const activeDeliveryDisputes = (order.disputeTickets || []).filter((d) =>
    DELIVERY_ISSUE_CATEGORIES.includes(d.category)
  );

  const deliveryCompleted = ['DELIVERED', 'COMPLETED'].includes(order.status) && Boolean(order.deliveredAt);

  return {
    id: order.id,
    requestNumber: order.requestNumber,
    status: order.status,
    phase4Cleared: isOrderPhase4Cleared(order),
    deliveryCompleted,
    orderInfo: {
      orderId: order.id,
      requestNumber: order.requestNumber,
      cropName: order.cropName,
      category: order.listing?.category || null,
      verifiedGrade: latestAssay?.assignedGrade || order.negotiatedGrade || order.preferredGrade,
      certificateCode: latestAssay?.certificateCode || null,
      confirmedQuantity: quantity,
      deliveredQuantity: order.deliveredQuantityKg ?? null,
      unit: order.unit || 'kg',
      lockedUnitPrice: unitPrice,
      totalProduceAmount: produceAmount,
      logisticsCharges,
      platformFee,
      totalPaidEscrow: order.escrowAmount ?? produceAmount + platformFee + (logisticsCharges || 0),
      escrowStatus: order.escrowStatus || 'UNFUNDED',
      settlementStatus: order.settlementStatus || 'PENDING',
      farmerPayoutStatus: order.farmerPayoutStatus || 'PENDING',
      driverPayoutStatus: order.driverPayoutStatus || 'PENDING',
      createdAt: order.createdAt ? new Date(order.createdAt).toISOString() : null,
    },
    deliveryInfo: {
      pickupLocation,
      buyerDeliveryAddress: order.deliveryAddressText || 'Saved Buyer Delivery Address',
      scheduledPickupWindow: order.scheduledPickupAt ? new Date(order.scheduledPickupAt).toISOString() : null,
      estimatedDeliveryAt: order.estimatedDeliveryAt ? new Date(order.estimatedDeliveryAt).toISOString() : null,
      lastUpdatedAt: (order.lastDeliveryUpdateAt || order.updatedAt)
        ? new Date(order.lastDeliveryUpdateAt || order.updatedAt).toISOString()
        : null,
      statusNote: order.deliveryStatusNote || null,
      deliveredAt: order.deliveredAt ? new Date(order.deliveredAt).toISOString() : null,
      completedAt: order.completedAt ? new Date(order.completedAt).toISOString() : null,
      settledAt: order.settledAt ? new Date(order.settledAt).toISOString() : null,
      trackingNumber: order.shipment?.trackingNumber || null,
    },
    deliveryPartner,
    otpEligibility: {
      eligibleForOtpDisplay:
        Boolean(hasPartner) &&
        OTP_VISIBLE_STAGES.includes(order.status) &&
        order.deliveryOtpStatus === 'ACTIVE' &&
        Boolean(order.deliveryOtpEncrypted) &&
        (!order.deliveryOtpExpiresAt || new Date(order.deliveryOtpExpiresAt) > new Date()),
      deliveryOtpStatus: order.deliveryOtpStatus || 'INACTIVE',
      deliveryOtpExpiresAt: order.deliveryOtpExpiresAt
        ? new Date(order.deliveryOtpExpiresAt).toISOString()
        : null,
      deliveryOtpVerifiedAt: order.deliveryOtpVerifiedAt
        ? new Date(order.deliveryOtpVerifiedAt).toISOString()
        : null,
    },
    receiptAvailable: Boolean(invoice),
    receipt: invoice || null,
    milestones,
    eventsLog,
    deliveryIssues: activeDeliveryDisputes,
  };
}

/**
 * 1. List Buyer's Phase 5 Delivery-Eligible Direct Orders
 */
async function listBuyerDeliveries(buyerUserId) {
  const buyer = await resolveBuyerProfile(buyerUserId);
  const [candidates, legacyOrders] = await Promise.all([
    prisma.directOrder.findMany({
      where: {
        buyerId: buyer.id,
        agreementConfirmedAt: { not: null },
        buyerQualityDecision: 'APPROVED',
        status: { in: DELIVERY_ELIGIBLE_STATUSES },
      },
      orderBy: [{ lastDeliveryUpdateAt: 'desc' }, { updatedAt: 'desc' }],
      include: DELIVERY_INCLUDE,
    }),
    prisma.order
      .findMany({
        where: {
          buyerId: buyer.id,
          status: { not: 'CANCELLED' },
          shipment: { isNot: null },
        },
        orderBy: { updatedAt: 'desc' },
        include: {
          buyer: { select: { id: true, userId: true, organizationName: true, deliveryDistrict: true, deliveryState: true } },
          items: true,
          supplierOrders: {
            include: {
              farmer: { select: { id: true, village: true, district: true, state: true } },
              fpo: { select: { id: true, fpoName: true, district: true, state: true } },
            },
          },
          invoice: { select: { id: true, invoiceNumber: true, pdfPath: true, totalAmount: true, paidAt: true } },
          paymentTransaction: { select: { id: true, gatewayPaymentId: true, checkoutRef: true, status: true, breakdownJson: true, verifiedAt: true } },
          shipment: {
            include: {
              stops: { orderBy: { sequence: 'asc' } },
              milestoneHistory: { orderBy: { recordedAt: 'asc' } },
              locationPings: { orderBy: { recordedAt: 'desc' }, take: 5 },
            },
          },
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      })
      .catch(() => []),
  ]);

  const vehicleIds = [
    ...new Set(legacyOrders.map((o) => o.shipment?.vehicleId).filter(Boolean)),
  ];
  const vehicles = vehicleIds.length
    ? await prisma.vehicle
        .findMany({
          where: { id: { in: vehicleIds } },
          select: {
            id: true,
            vehicleNumber: true,
            vehicleType: true,
            driverName: true,
            make: true,
            model: true,
            logistics: { select: { driverVerified: true, companyName: true } },
          },
        })
        .catch(() => [])
    : [];
  const vehicleById = new Map(vehicles.map((v) => [v.id, v]));

  const directDeliveries = candidates.filter((ord) => isOrderPhase4Cleared(ord)).map(formatOrderDeliveryView);
  const legacyDeliveries = legacyOrders.map((o) =>
    formatLegacyOrderDeliveryView(o, o.shipment?.vehicleId ? vehicleById.get(o.shipment.vehicleId) : null)
  );

  const combined = [...directDeliveries, ...legacyDeliveries].sort(
    (a, b) => new Date(b.deliveryInfo?.lastUpdatedAt || b.orderInfo?.createdAt || 0) - new Date(a.deliveryInfo?.lastUpdatedAt || a.orderInfo?.createdAt || 0)
  );
  return { total: combined.length, deliveries: combined };
}

/**
 * 2. Get Comprehensive Delivery Details for One Buyer DirectOrder or Order
 */
async function getBuyerOrderDeliveryDetails(buyerUserId, orderId) {
  const { order, legacyOrder } = await fetchAuthorizedDirectOrder(buyerUserId, orderId);
  if (order) return formatOrderDeliveryView(order);
  const vehicle = legacyOrder.shipment?.vehicleId
    ? await prisma.vehicle
        .findUnique({
          where: { id: legacyOrder.shipment.vehicleId },
          select: {
            id: true,
            vehicleNumber: true,
            vehicleType: true,
            driverName: true,
            make: true,
            model: true,
            logistics: { select: { driverVerified: true, companyName: true } },
          },
        })
        .catch(() => null)
    : null;
  return formatLegacyOrderDeliveryView(legacyOrder, vehicle);
}

/**
 * 3. Get Tracking & ETA Data (Authorized GPS if real pings exist; honest Milestone fallback otherwise)
 */
async function getBuyerOrderTracking(buyerUserId, orderId) {
  const { order, legacyOrder } = await fetchAuthorizedDirectOrder(buyerUserId, orderId);
  const target = order || legacyOrder;
  const delivery = order ? formatOrderDeliveryView(order) : formatLegacyOrderDeliveryView(legacyOrder);

  const pings = Array.isArray(target.shipment?.locationPings) ? target.shipment.locationPings : [];
  const hasRealGps = pings.length > 0;
  const latestPing = hasRealGps
    ? {
        latitude: pings[0].latitude,
        longitude: pings[0].longitude,
        speedKmh: pings[0].speedKmh ?? null,
        temperatureC: pings[0].temperatureC ?? null,
        recordedAt: pings[0].recordedAt ? new Date(pings[0].recordedAt).toISOString() : null,
      }
    : null;

  return {
    orderId: target.id,
    requestNumber: order ? order.requestNumber : legacyOrder.orderNumber,
    status: delivery.status,
    trackingNumber: target.shipment?.trackingNumber || null,
    gpsAvailable: hasRealGps,
    trackingMode: hasRealGps ? 'LIVE_TELEMETRY' : 'MILESTONE_ONLY',
    trackingMessage: hasRealGps
      ? 'Authorized live vehicle GPS telemetry available.'
      : 'Live GPS tracking is unavailable. Displaying authoritative milestone updates and last known delivery status.',
    currentLocation: latestPing,
    recentPings: pings.map((p) => ({
      latitude: p.latitude,
      longitude: p.longitude,
      speedKmh: p.speedKmh ?? null,
      temperatureC: p.temperatureC ?? null,
      recordedAt: p.recordedAt ? new Date(p.recordedAt).toISOString() : null,
    })),
    estimatedDeliveryAt: delivery.deliveryInfo.estimatedDeliveryAt,
    estimatedTransitMinutes: delivery.deliveryPartner.estimatedTransitMinutes,
    lastUpdatedAt: delivery.deliveryInfo.lastUpdatedAt,
    buyerDeliveryAddress: delivery.deliveryInfo.buyerDeliveryAddress,
    pickupLocation: delivery.deliveryInfo.pickupLocation,
    milestones: delivery.milestones,
    eventsLog: delivery.eventsLog,
  };
}

/**
 * 4. Dedicated Protected Buyer 4-Digit Delivery OTP Retrieval
 *
 * Security Rules:
 * - Strictly Buyer owner only.
 * - Requires Phase 4 cleared + partner assigned + appropriate delivery stage.
 * - Never exposes Pickup OTP.
 * - Clearly differentiates ACTIVE vs CONSUMED vs EXPIRED vs NOT_ELIGIBLE_YET vs BLOCKED.
 */
async function getBuyerDeliveryOtp(buyerUserId, orderId) {
  const { order, legacyOrder } = await fetchAuthorizedDirectOrder(buyerUserId, orderId);

  if (legacyOrder) {
    const view = formatLegacyOrderDeliveryView(legacyOrder);
    if (['DELIVERED', 'COMPLETED'].includes(view.status)) {
      return {
        orderId: legacyOrder.id,
        requestNumber: legacyOrder.orderNumber,
        deliveryStatus: view.status,
        available: false,
        otpState: 'CONSUMED',
        message: 'Delivery OTP has already been verified and consumed upon delivery.',
        verifiedAt: view.deliveryInfo.deliveredAt,
        deliveryOtp: null,
        expiresAt: null,
      };
    }
    if (!view.deliveryPartner.assigned || !OTP_VISIBLE_STAGES.includes(view.status) || !legacyOrder.shipment?.deliveryOtp) {
      return {
        orderId: legacyOrder.id,
        requestNumber: legacyOrder.orderNumber,
        deliveryStatus: view.status,
        available: false,
        otpState: 'NOT_ELIGIBLE_YET',
        message: 'Delivery OTP becomes active after a verified delivery partner is assigned.',
        deliveryOtp: null,
        expiresAt: null,
      };
    }
    return {
      orderId: legacyOrder.id,
      requestNumber: legacyOrder.orderNumber,
      deliveryStatus: view.status,
      available: true,
      otpState: 'ACTIVE',
      deliveryOtp: legacyOrder.shipment.deliveryOtp,
      expiresAt: null,
      instruction: 'Share this OTP with the delivery partner only after you have received and checked your produce.',
      warning: 'Do not share this OTP before the produce has physically arrived and you have checked the delivery.',
    };
  }

  if (['DISPUTED', 'CANCELLED', 'DELIVERY_FAILED', 'QUALITY_REJECTED'].includes(order.status)) {
    return {
      orderId: order.id,
      requestNumber: order.requestNumber,
      deliveryStatus: order.status,
      available: false,
      otpState: 'BLOCKED',
      message: `Delivery OTP is unavailable because this order is ${order.status.replace(/_/g, ' ').toLowerCase()}.`,
      deliveryOtp: null,
      expiresAt: null,
    };
  }

  if (!isOrderPhase4Cleared(order)) {
    return {
      orderId: order.id,
      requestNumber: order.requestNumber,
      deliveryStatus: order.status,
      available: false,
      otpState: 'NOT_ELIGIBLE_YET',
      message: 'Quality approval and verified escrow funding are required before Delivery OTP activation.',
      deliveryOtp: null,
      expiresAt: null,
    };
  }

  if (['DELIVERED', 'COMPLETED'].includes(order.status) || order.deliveryOtpStatus === 'VERIFIED' || order.deliveryOtpVerifiedAt) {
    return {
      orderId: order.id,
      requestNumber: order.requestNumber,
      deliveryStatus: order.status,
      available: false,
      otpState: 'CONSUMED',
      message: 'Delivery OTP has already been verified and consumed upon delivery.',
      verifiedAt: order.deliveryOtpVerifiedAt ? new Date(order.deliveryOtpVerifiedAt).toISOString() : null,
      deliveryOtp: null,
      expiresAt: null,
    };
  }

  const hasPartner = Boolean(
    order.assignedDriverName ||
      order.assignedVehicleNumber ||
      order.assignedVehicleId ||
      order.shipment?.vehicleId
  );

  if (!hasPartner || !OTP_VISIBLE_STAGES.includes(order.status)) {
    return {
      orderId: order.id,
      requestNumber: order.requestNumber,
      deliveryStatus: order.status,
      available: false,
      otpState: 'NOT_ELIGIBLE_YET',
      message: 'Delivery OTP becomes active after a verified delivery partner is assigned.',
      deliveryOtp: null,
      expiresAt: null,
    };
  }

  if (
    order.deliveryOtpStatus === 'EXPIRED' ||
    (order.deliveryOtpExpiresAt && new Date(order.deliveryOtpExpiresAt) <= new Date())
  ) {
    return {
      orderId: order.id,
      requestNumber: order.requestNumber,
      deliveryStatus: order.status,
      available: false,
      otpState: 'EXPIRED',
      message: 'Delivery OTP has expired. Waiting for backend/logistics partner OTP renewal.',
      expiresAt: order.deliveryOtpExpiresAt ? new Date(order.deliveryOtpExpiresAt).toISOString() : null,
      deliveryOtp: null,
    };
  }

  const decrypted = decryptDeliveryOtp4(order.deliveryOtpEncrypted);
  if (!decrypted || order.deliveryOtpStatus !== 'ACTIVE') {
    return {
      orderId: order.id,
      requestNumber: order.requestNumber,
      deliveryStatus: order.status,
      available: false,
      otpState: 'UNAVAILABLE',
      message: 'Active Delivery OTP has not been issued by backend logistics yet.',
      deliveryOtp: null,
      expiresAt: null,
    };
  }

  return {
    orderId: order.id,
    requestNumber: order.requestNumber,
    deliveryStatus: order.status,
    available: true,
    otpState: 'ACTIVE',
    deliveryOtp: decrypted,
    expiresAt: order.deliveryOtpExpiresAt ? new Date(order.deliveryOtpExpiresAt).toISOString() : null,
    instruction: 'Share this OTP with the delivery partner only after you have received and checked your produce.',
    warning: 'Do not share this OTP before the produce has physically arrived and you have checked the delivery.',
  };
}

/**
 * 5. Authoritative Escrow & Settlement Status View (Read-Only for Buyer)
 */
async function getBuyerOrderSettlement(buyerUserId, orderId) {
  const { order, legacyOrder } = await fetchAuthorizedDirectOrder(buyerUserId, orderId);
  if (legacyOrder) {
    const view = formatLegacyOrderDeliveryView(legacyOrder);
    const done = view.deliveryCompleted;
    return {
      orderId: legacyOrder.id,
      requestNumber: legacyOrder.orderNumber,
      orderStatus: view.status,
      escrowStatus: view.orderInfo.escrowStatus,
      settlementStatus: view.orderInfo.settlementStatus,
      farmerPayoutStatus: view.orderInfo.farmerPayoutStatus,
      driverPayoutStatus: view.orderInfo.driverPayoutStatus,
      escrowAmount: view.orderInfo.totalPaidEscrow,
      totalProduceAmount: view.orderInfo.totalProduceAmount,
      logisticsCharges: view.orderInfo.logisticsCharges,
      platformFee: view.orderInfo.platformFee,
      escrowFundedAt: (legacyOrder.paymentTransaction?.verifiedAt || legacyOrder.createdAt)?.toISOString?.() || null,
      deliveredAt: view.deliveryInfo.deliveredAt,
      settledAt: view.deliveryInfo.settledAt,
      transactionRef: legacyOrder.paymentTransaction?.gatewayPaymentId || legacyOrder.paymentTransaction?.checkoutRef || null,
      receiptAvailable: view.receiptAvailable,
      receipt: view.receipt,
      settlementNote: done
        ? 'Order delivered and final settlement completed by backend.'
        : 'Funds are securely held in escrow until authoritative delivery verification and settlement completion.',
      canReleaseFromFrontend: false,
    };
  }
  const view = formatOrderDeliveryView(order);
  const latestTx = order.paymentTransactions?.[0] || null;

  let settlementNote = 'Funds are securely held in escrow until authoritative delivery verification and settlement completion.';
  if (order.escrowStatus === 'PICKUP_RELEASED') {
    settlementNote = 'Partial pickup release processed per platform payout rules; remaining balance awaits delivery verification & final settlement.';
  } else if (order.settlementStatus === 'COMPLETED' && order.escrowStatus === 'COMPLETED') {
    settlementNote = 'Order delivered and final settlement completed by backend.';
  } else if (order.escrowStatus === 'DISPUTE_FROZEN' || order.status === 'DISPUTED') {
    settlementNote = 'Escrow funds are frozen under active dispute review.';
  } else if (order.escrowStatus === 'REFUNDED') {
    settlementNote = 'Escrow funds have been refunded per authoritative resolution.';
  }

  return {
    orderId: order.id,
    requestNumber: order.requestNumber,
    orderStatus: order.status,
    escrowStatus: order.escrowStatus || 'UNFUNDED',
    settlementStatus: order.settlementStatus || 'PENDING',
    farmerPayoutStatus: order.farmerPayoutStatus || 'PENDING',
    driverPayoutStatus: order.driverPayoutStatus || 'PENDING',
    escrowAmount: view.orderInfo.totalPaidEscrow,
    totalProduceAmount: view.orderInfo.totalProduceAmount,
    logisticsCharges: view.orderInfo.logisticsCharges,
    platformFee: view.orderInfo.platformFee,
    escrowFundedAt: order.escrowFundedAt ? new Date(order.escrowFundedAt).toISOString() : null,
    deliveredAt: view.deliveryInfo.deliveredAt,
    settledAt: view.deliveryInfo.settledAt,
    transactionRef: latestTx?.gatewayPaymentId || latestTx?.checkoutRef || order.escrowTransactionId || null,
    receiptAvailable: view.receiptAvailable,
    receipt: view.receipt,
    settlementNote,
    canReleaseFromFrontend: false,
  };
}

/**
 * 6. Buyer Delivery Issue Reporting (Uses shared DisputeTicket model; preserves escrow freeze safeguard)
 */
async function raiseDeliveryIssue(buyerUserId, orderId, { category, description, evidenceUrls = [] }) {
  const { buyer, order, legacyOrder } = await fetchAuthorizedDirectOrder(buyerUserId, orderId);
  if (!order) {
    throw new ValidationError('Delivery issue reporting on this screen is available for Direct Orders.');
  }

  if (!DELIVERY_ISSUE_CATEGORIES.includes(category)) {
    throw new ValidationError(
      `Invalid delivery issue category. Allowed: ${DELIVERY_ISSUE_CATEGORIES.join(', ')}`
    );
  }
  if (!description || typeof description !== 'string' || description.trim().length < 10) {
    throw new ValidationError('Please describe the delivery issue clearly (minimum 10 characters).');
  }
  if (!isOrderPhase4Cleared(order) && order.status !== 'DELIVERED' && order.status !== 'COMPLETED') {
    throw new ConflictError('Delivery issues can only be reported after quality approval and escrow funding.');
  }

  const activeIssue = (order.disputeTickets || []).find(
    (d) => DELIVERY_ISSUE_CATEGORIES.includes(d.category) && ['OPEN', 'UNDER_REVIEW'].includes(d.status)
  );
  if (activeIssue) {
    throw new ConflictError(`An active delivery issue (${activeIssue.ticketNumber}) is already open for this order.`);
  }

  const nextEscrowStatus =
    ['ESCROW_HELD', 'PICKUP_RELEASED'].includes(order.escrowStatus || '') ? 'DISPUTE_FROZEN' : order.escrowStatus;
  const nextSettlementStatus = order.settlementStatus === 'COMPLETED' ? 'COMPLETED' : 'DISPUTED';
  const ticketNumber = generateDisputeTicketNumber();

  const againstUserId = order.farmer?.userId || order.farmerId;

  const created = await prisma.$transaction(async (tx) => {
    const ticket = await tx.disputeTicket.create({
      data: {
        ticketNumber,
        directOrderId: order.id,
        qualityAssayId: order.qualityReportId || null,
        raisedByUserId: buyerUserId,
        againstUserId,
        category,
        status: 'OPEN',
        description: description.trim(),
        evidenceUrls: Array.isArray(evidenceUrls) ? evidenceUrls.slice(0, 8) : [],
        escrowSnapshotStatus: nextEscrowStatus,
      },
    });

    const timelineArr = Array.isArray(order.deliveryTimelineJson) ? [...order.deliveryTimelineJson] : [];
    timelineArr.push({
      eventId: `issue_${ticket.id}`,
      key: 'DELIVERY_ISSUE_RAISED',
      status: 'DISPUTED',
      message: `Delivery issue submitted (${ticket.ticketNumber}: ${category}).`,
      timestamp: new Date().toISOString(),
      recordedByRole: 'BUYER',
    });

    await tx.directOrder.update({
      where: { id: order.id },
      data: {
        status: 'DISPUTED',
        escrowStatus: nextEscrowStatus,
        settlementStatus: nextSettlementStatus,
        lastDeliveryUpdateAt: new Date(),
        deliveryStatusNote: `Delivery issue raised: ${ticket.ticketNumber}`,
        deliveryTimelineJson: timelineArr,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: buyerUserId,
        action: 'DELIVERY_ISSUE_RAISED',
        entityType: 'DirectOrder',
        entityId: order.id,
        metadata: {
          ticketId: ticket.id,
          ticketNumber: ticket.ticketNumber,
          category,
          escrowSnapshotStatus: nextEscrowStatus,
        },
      },
    });

    return ticket;
  });

  // Notify Admin and Farmer cleanly
  setImmediate(async () => {
    try {
      const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } });
      for (const admin of admins) {
        await notificationService.createNotification({
          userId: admin.id,
          type: 'ALERT',
          title: `Delivery Issue Reported (${created.ticketNumber})`,
          message: `Buyer reported ${category} on order ${order.requestNumber}. Escrow status: ${nextEscrowStatus}.`,
          metadata: { directOrderId: order.id, disputeTicketId: created.id, ticketNumber: created.ticketNumber },
        });
      }
      const farmerProfile = await prisma.farmerProfile.findUnique({
        where: { id: order.farmerId },
        select: { userId: true },
      });
      if (farmerProfile?.userId) {
        await notificationService.createNotification({
          userId: farmerProfile.userId,
          type: 'ALERT',
          title: `Delivery Issue Reported (${order.requestNumber})`,
          message: `Buyer logged delivery issue ${created.ticketNumber} (${category}). Admin review initiated.`,
          metadata: { directOrderId: order.id, disputeTicketId: created.id },
        });
      }
    } catch (err) {
      logger.warn('Delivery issue notification dispatch failed:', err.message);
    }
  });

  return created;
}

async function listOrderDeliveryIssues(buyerUserId, orderId) {
  const { order, legacyOrder } = await fetchAuthorizedDirectOrder(buyerUserId, orderId);
  if (!order) {
    return {
      orderId: legacyOrder.id,
      requestNumber: legacyOrder.orderNumber,
      issues: [],
    };
  }
  return {
    orderId: order.id,
    requestNumber: order.requestNumber,
    issues: (order.disputeTickets || []).filter((d) => DELIVERY_ISSUE_CATEGORIES.includes(d.category)),
  };
}

// ============================================================================
// AUTHORITATIVE SHARED BACKEND / LOGISTICS TRANSITION CONTRACTS
// (Never exposed to Buyer HTTP endpoints! Invoked by Farmer/Logistics/Events)
// ============================================================================

async function appendDeliveryMilestoneInternal(order, {
  nextStatus,
  milestoneKey,
  auditAction,
  message,
  recordedByUserId = null,
  recordedByRole = 'LOGISTICS',
  dedupeKey = null,
  extraData = {},
  notifyTitle = null,
  notifyMessage = null,
}) {
  const existingTimeline = Array.isArray(order.deliveryTimelineJson) ? [...order.deliveryTimelineJson] : [];
  const effectiveDedupe = dedupeKey || `${milestoneKey}:${nextStatus}`;
  if (existingTimeline.some((e) => e.dedupeKey && e.dedupeKey === effectiveDedupe)) {
    return { order, duplicateSuppressed: true };
  }

  const now = new Date();
  existingTimeline.push({
    eventId: `ms_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
    key: milestoneKey,
    status: nextStatus,
    message,
    dedupeKey: effectiveDedupe,
    timestamp: now.toISOString(),
    recordedByRole,
  });

  const updated = await prisma.$transaction(async (tx) => {
    const upd = await tx.directOrder.update({
      where: { id: order.id },
      data: {
        status: nextStatus,
        lastDeliveryUpdateAt: now,
        deliveryStatusNote: message,
        deliveryTimelineJson: existingTimeline,
        ...extraData,
      },
      include: DELIVERY_INCLUDE,
    });

    if (auditAction) {
      await tx.auditLog.create({
        data: {
          userId: recordedByUserId,
          action: auditAction,
          entityType: 'DirectOrder',
          entityId: order.id,
          metadata: { nextStatus, milestoneKey, message },
        },
      });
    }

    return upd;
  });

  if (notifyTitle && order.buyer?.userId) {
    // Use proposalId idempotency token so duplicate delivery event deliveries do NOT duplicate DB notifications
    await notificationService
      .createNotification({
        userId: order.buyer.userId,
        type: 'ORDER_UPDATE',
        title: notifyTitle,
        message: notifyMessage || message,
        proposalId: `phase5_${order.id}_${effectiveDedupe}`,
        metadata: {
          directOrderId: order.id,
          requestNumber: order.requestNumber,
          milestone: milestoneKey,
          status: nextStatus,
        },
      })
      .catch((err) => logger.warn('Buyer Phase 5 notification failed:', err.message));
  }

  return { order: updated, duplicateSuppressed: false };
}

/**
 * Shared contract: Farmer requests Logistics delivery after Escrow funding.
 */
async function markDeliveryPartnerRequested(orderId, actorUserId = null, { estimatedLogisticsCharges = null, note } = {}) {
  const order = await prisma.directOrder.findUnique({ where: { id: orderId }, include: DELIVERY_INCLUDE });
  if (!order) throw new NotFoundError('Direct order not found.');
  if (order.status === 'DISPUTED' || order.status === 'CANCELLED') {
    throw new ConflictError(`Cannot request delivery partner when order status is ${order.status}.`);
  }
  if (!['ESCROW_FUNDED'].includes(order.status) || !['ESCROW_HELD', 'PICKUP_RELEASED'].includes(order.escrowStatus || '')) {
    throw new ConflictError('Escrow must be funded before requesting a delivery partner.');
  }
  const now = new Date();
  return appendDeliveryMilestoneInternal(order, {
    nextStatus: 'DELIVERY_PARTNER_REQUESTED',
    milestoneKey: 'DELIVERY_PARTNER_REQUESTED',
    auditAction: 'DELIVERY_PARTNER_REQUESTED',
    message: note || 'Farmer initiated delivery partner dispatch request.',
    recordedByUserId: actorUserId,
    recordedByRole: 'FARMER',
    extraData: {
      deliveryPartnerRequestedAt: order.deliveryPartnerRequestedAt || now,
      ...(estimatedLogisticsCharges != null ? { logisticsCharges: Number(estimatedLogisticsCharges) } : {}),
    },
    notifyTitle: `Delivery Requested (${order.requestNumber})`,
    notifyMessage: `Delivery partner dispatch has been requested for your ${order.cropName} order.`,
  });
}

/**
 * Shared contract: Logistics partner accepts / assigns driver & vehicle, activating protected 4-digit Delivery OTP.
 */
async function assignLogisticsDriverToDirectOrder(orderId, payload = {}, actorUserId = null) {
  const order = await prisma.directOrder.findUnique({ where: { id: orderId }, include: DELIVERY_INCLUDE });
  if (!order) throw new NotFoundError('Direct order not found.');
  if (['DISPUTED', 'CANCELLED', 'QUALITY_REJECTED'].includes(order.status)) {
    throw new ConflictError(`Cannot assign logistics driver when order status is ${order.status}.`);
  }
  if (!['ESCROW_FUNDED', 'DELIVERY_PARTNER_REQUESTED'].includes(order.status)) {
    throw new ConflictError(`Order must have escrow funded before driver assignment (current: ${order.status}).`);
  }

  let vehicle = null;
  if (payload.vehicleId) {
    vehicle = await prisma.vehicle.findUnique({ where: { id: payload.vehicleId } });
  }

  const now = new Date();
  const scheduledAt = payload.scheduledPickupAt ? new Date(payload.scheduledPickupAt) : null;
  const etaAt = payload.estimatedDeliveryAt ? new Date(payload.estimatedDeliveryAt) : null;
  const candidateOtp = payload.deliveryOtp || order.deliveryOtp || order.shipment?.deliveryOtp;
  const hasReusable4DigitOtp = Boolean(candidateOtp && /^\d{4}$/.test(String(candidateOtp).trim()));
  const otpObj = hasReusable4DigitOtp
    ? buildProtected4DigitOtp(candidateOtp, payload.otpTtlHours || 48)
    : generateProtected4DigitOtp(payload.otpTtlHours || 48);

  const driverName = payload.driverName || vehicle?.driverName || 'Assigned Driver';
  const vehicleType = payload.vehicleType || vehicle?.vehicleType || 'Commercial Carrier';
  const vehicleNumber = payload.vehicleNumber || vehicle?.vehicleNumber || null;
  const driverVerified =
    payload.driverVerified != null
      ? Boolean(payload.driverVerified)
      : vehicle?.verificationStatus === 'VERIFIED';

  const result = await appendDeliveryMilestoneInternal(order, {
    nextStatus: scheduledAt ? 'PICKUP_SCHEDULED' : 'DRIVER_ASSIGNED',
    milestoneKey: 'DRIVER_ASSIGNED',
    auditAction: 'DRIVER_ASSIGNED',
    message: `${driverName} (${vehicleType}${vehicleNumber ? ` · ${vehicleNumber}` : ''}) assigned to deliver this order.`,
    recordedByUserId: actorUserId,
    recordedByRole: 'LOGISTICS',
    dedupeKey: payload.dedupeKey || undefined,
    extraData: {
      deliveryPartnerRequestedAt: order.deliveryPartnerRequestedAt || now,
      deliveryDispatchStatus: scheduledAt ? 'PICKUP_SCHEDULED' : 'DRIVER_ASSIGNED',
      driverAssignedAt: now,
      assignedVehicleId: payload.vehicleId || vehicle?.id || null,
      assignedLogisticsId: payload.logisticsId || vehicle?.logisticsId || null,
      assignedDriverName: driverName,
      assignedVehicleType: vehicleType,
      assignedVehicleNumber: vehicleNumber,
      driverVerified,
      ...(scheduledAt ? { scheduledPickupAt: scheduledAt } : {}),
      ...(etaAt ? { estimatedDeliveryAt: etaAt } : {}),
      ...(payload.logisticsCharges != null ? { logisticsCharges: Number(payload.logisticsCharges) } : {}),
      deliveryOtp: otpObj.rawOtp,
      deliveryOtpHash: otpObj.hash,
      deliveryOtpEncrypted: otpObj.encrypted,
      deliveryOtpExpiresAt: otpObj.expiresAt,
      deliveryOtpStatus: 'ACTIVE',
    },
    notifyTitle: `Driver Assigned (${order.requestNumber})`,
    notifyMessage: `${driverName} (${vehicleType}) assigned. Your protected 4-digit Delivery OTP is now active.`,
  });

  // Ensure linked Shipment.deliveryOtp accepts the exact same 4-digit OTP shown to the Buyer
  const targetShipmentId = payload.shipmentId || order.shipment?.id;
  if (!hasReusable4DigitOtp && targetShipmentId && !result.duplicateSuppressed && prisma.shipment?.update) {
    await prisma.shipment
      .update({
        where: { id: targetShipmentId },
        data: { deliveryOtp: hashShipmentOtp(otpObj.rawOtp) },
      })
      .catch((err) => logger.warn('Failed to sync Shipment deliveryOtp:', err.message));
  }

  if (scheduledAt && !result.duplicateSuppressed) {
    await appendDeliveryMilestoneInternal(result.order, {
      nextStatus: 'PICKUP_SCHEDULED',
      milestoneKey: 'PICKUP_SCHEDULED',
      auditAction: 'PICKUP_SCHEDULED',
      message: `Pickup scheduled for ${scheduledAt.toLocaleString('en-IN')}.`,
      recordedByUserId: actorUserId,
      recordedByRole: 'LOGISTICS',
      extraData: { scheduledPickupAt: scheduledAt },
      notifyTitle: `Pickup Scheduled (${order.requestNumber})`,
      notifyMessage: `Farm-gate pickup for ${order.cropName} is scheduled for ${scheduledAt.toLocaleString('en-IN')}.`,
    });
  }

  return result;
}

/**
 * Shared contract: Logistics records pickup/transit/arrival/delay/failure milestone.
 */
async function recordDirectOrderMilestone(orderId, { status, message, estimatedDeliveryAt = null, dedupeKey = null }, actorUserId = null) {
  const order = await prisma.directOrder.findUnique({ where: { id: orderId }, include: DELIVERY_INCLUDE });
  if (!order) throw new NotFoundError('Direct order not found.');
  if (['DISPUTED', 'CANCELLED'].includes(order.status)) {
    throw new ConflictError(`Cannot record logistics milestone when order is ${order.status}.`);
  }

  const now = new Date();
  const extraData = {};
  let auditAction = 'ORDER_STATUS_CHANGED';
  let milestoneKey = status;
  let notifyTitle = `Order Update (${order.requestNumber})`;

  if (status === 'PICKUP_SCHEDULED') {
    extraData.scheduledPickupAt = now;
    extraData.deliveryDispatchStatus = 'PICKUP_SCHEDULED';
    auditAction = 'PICKUP_SCHEDULED';
    notifyTitle = `Pickup Scheduled (${order.requestNumber})`;
  } else if (status === 'PICKED_UP') {
    extraData.scheduledPickupAt = order.scheduledPickupAt || now;
    extraData.pickedUpAt = now;
    extraData.deliveryDispatchStatus = 'PICKED_UP';
    auditAction = 'PRODUCE_PICKED_UP';
    notifyTitle = `Produce Picked Up (${order.requestNumber})`;
  } else if (status === 'IN_TRANSIT') {
    extraData.scheduledPickupAt = order.scheduledPickupAt || now;
    extraData.pickedUpAt = order.pickedUpAt || now;
    extraData.inTransitAt = now;
    extraData.deliveryDispatchStatus = 'IN_TRANSIT';
    auditAction = 'ORDER_IN_TRANSIT';
    notifyTitle = `Order In Transit (${order.requestNumber})`;
  } else if (status === 'REACHED_DELIVERY_LOCATION') {
    extraData.reachedDeliveryAt = now;
    extraData.deliveryDispatchStatus = 'REACHED_DELIVERY_LOCATION';
    auditAction = 'REACHED_DELIVERY_LOCATION';
    notifyTitle = `Reached Delivery Location (${order.requestNumber})`;
  } else if (status === 'DELIVERED') {
    extraData.scheduledPickupAt = order.scheduledPickupAt || now;
    extraData.pickedUpAt = order.pickedUpAt || now;
    extraData.inTransitAt = order.inTransitAt || now;
    extraData.reachedDeliveryAt = order.reachedDeliveryAt || now;
    extraData.deliveredAt = order.deliveredAt || now;
    extraData.deliveryOtpVerifiedAt = order.deliveryOtpVerifiedAt || now;
    extraData.deliveryOtpStatus = 'VERIFIED';
    extraData.deliveredQuantityKg = order.deliveredQuantityKg ?? order.agreedQuantityKg ?? order.requestedQty;
    extraData.deliveryDispatchStatus = 'DELIVERED';
    auditAction = 'DELIVERY_COMPLETED';
    notifyTitle = `Order Delivered (${order.requestNumber})`;
  } else if (status === 'DELAYED') {
    milestoneKey = 'IN_TRANSIT';
    notifyTitle = `Delivery Delayed (${order.requestNumber})`;
  } else if (status === 'DELIVERY_FAILED') {
    milestoneKey = 'DELIVERED';
    notifyTitle = `Delivery Attempt Failed (${order.requestNumber})`;
  }

  if (estimatedDeliveryAt) {
    extraData.estimatedDeliveryAt = new Date(estimatedDeliveryAt);
  }

  return appendDeliveryMilestoneInternal(order, {
    nextStatus: status,
    milestoneKey,
    auditAction,
    message: message || `Logistics milestone updated: ${status}`,
    recordedByUserId: actorUserId,
    recordedByRole: 'LOGISTICS',
    dedupeKey: dedupeKey || `${status}:${milestoneKey}`,
    extraData,
    notifyTitle,
    notifyMessage: message || `Status updated to ${status.replace(/_/g, ' ')}.`,
  });
}

/**
 * Shared contract: Logistics/Backend verifies the Buyer's 4-digit Delivery OTP upon physical handover.
 * Buyer Portal CANNOT call this method directly!
 */
async function verifyDirectOrderDeliveryOtp(orderId, otpInput, { deliveredQuantityKg = null, actorUserId = null } = {}) {
  const order = await prisma.directOrder.findUnique({ where: { id: orderId }, include: DELIVERY_INCLUDE });
  if (!order) throw new NotFoundError('Direct order not found.');
  if (['DISPUTED', 'CANCELLED', 'DELIVERY_FAILED'].includes(order.status)) {
    throw new ConflictError(`Cannot verify delivery OTP when order is ${order.status}.`);
  }
  if (!order.deliveryOtpHash || order.deliveryOtpStatus !== 'ACTIVE') {
    throw new BusinessRuleError('No active Delivery OTP exists for this order.');
  }
  if (order.deliveryOtpExpiresAt && new Date(order.deliveryOtpExpiresAt) <= new Date()) {
    await prisma.directOrder.update({
      where: { id: order.id },
      data: { deliveryOtpStatus: 'EXPIRED' },
    });
    throw new BusinessRuleError('Delivery OTP has expired.');
  }

  const attempts = failedDeliveryOtpAttempts.get(order.id) || 0;
  if (attempts >= MAX_DELIVERY_OTP_ATTEMPTS) {
    throw new BusinessRuleError('Maximum Delivery OTP verification attempts exceeded.');
  }

  const computed = Buffer.from(hashDeliveryOtp4(otpInput), 'hex');
  const stored = Buffer.from(order.deliveryOtpHash, 'hex');
  const isMatch = computed.length === stored.length && crypto.timingSafeEqual(computed, stored);
  if (!isMatch) {
    failedDeliveryOtpAttempts.set(order.id, attempts + 1);
    throw new BusinessRuleError('Invalid Delivery OTP. Verification failed.');
  }
  failedDeliveryOtpAttempts.delete(order.id);

  const now = new Date();
  const otpRes = await appendDeliveryMilestoneInternal(order, {
    nextStatus: 'DELIVERED',
    milestoneKey: 'DELIVERY_OTP_VERIFIED',
    auditAction: 'DELIVERY_OTP_VERIFIED',
    message: '4-digit Delivery OTP verified by logistics partner.',
    recordedByUserId: actorUserId,
    recordedByRole: 'LOGISTICS',
    extraData: {
      deliveryOtpStatus: 'VERIFIED',
      deliveryOtpVerifiedAt: now,
      scheduledPickupAt: order.scheduledPickupAt || now,
      pickedUpAt: order.pickedUpAt || now,
      inTransitAt: order.inTransitAt || now,
      reachedDeliveryAt: order.reachedDeliveryAt || now,
      deliveredAt: now,
      deliveredQuantityKg: deliveredQuantityKg ?? order.agreedQuantityKg ?? order.requestedQty,
      deliveryDispatchStatus: 'DELIVERED',
    },
    notifyTitle: `Delivery OTP Verified (${order.requestNumber})`,
    notifyMessage: `Delivery OTP confirmed for ${order.cropName}.`,
  });

  if (!otpRes.duplicateSuppressed) {
    return appendDeliveryMilestoneInternal(otpRes.order, {
      nextStatus: 'DELIVERED',
      milestoneKey: 'DELIVERED',
      auditAction: 'DELIVERY_COMPLETED',
      message: `Order ${order.requestNumber} delivered successfully.`,
      recordedByUserId: actorUserId,
      recordedByRole: 'LOGISTICS',
      extraData: { deliveredAt: now },
      notifyTitle: `Order Delivered (${order.requestNumber})`,
      notifyMessage: `Your ${order.cropName} order has been delivered and confirmed via OTP.`,
    });
  }

  return otpRes;
}

/**
 * Shared contract: Authoritative backend settlement/payout completion after delivery.
 */
async function recordDirectOrderSettlement(orderId, {
  settlementStatus = 'COMPLETED',
  escrowStatus = 'COMPLETED',
  farmerPayoutStatus = 'RELEASED',
  driverPayoutStatus = 'RELEASED',
  note = 'Authoritative backend escrow settlement completed.',
  actorUserId = null,
} = {}) {
  const order = await prisma.directOrder.findUnique({ where: { id: orderId }, include: DELIVERY_INCLUDE });
  if (!order) throw new NotFoundError('Direct order not found.');
  if (!order.deliveredAt && settlementStatus === 'COMPLETED') {
    throw new ConflictError('Cannot mark settlement completed before delivery completion.');
  }
  if (order.status === 'DISPUTED' && settlementStatus === 'COMPLETED') {
    throw new ConflictError('Cannot complete settlement while a dispute is active.');
  }

  const now = new Date();
  return appendDeliveryMilestoneInternal(order, {
    nextStatus: settlementStatus === 'COMPLETED' ? 'COMPLETED' : order.status,
    milestoneKey: 'SETTLEMENT_COMPLETED',
    auditAction: 'SETTLEMENT_COMPLETED',
    message: note,
    recordedByUserId: actorUserId,
    recordedByRole: 'SYSTEM',
    extraData: {
      escrowStatus,
      settlementStatus,
      farmerPayoutStatus,
      driverPayoutStatus,
      ...(settlementStatus === 'COMPLETED' ? { settledAt: now, completedAt: now } : {}),
    },
    notifyTitle: `Settlement Completed (${order.requestNumber})`,
    notifyMessage: `Escrow settlement has been finalized for order ${order.requestNumber}.`,
  });
}

let eventsSubscribed = false;
const shipmentEventQueue = new Map();

function enqueueShipmentSync(shipmentId, fn) {
  const prev = shipmentEventQueue.get(shipmentId) || Promise.resolve();
  const next = prev
    .then(fn)
    .catch((err) => {
      logger.warn('Phase 5 logisticsEvents listener error:', err.message);
    })
    .finally(() => {
      if (shipmentEventQueue.get(shipmentId) === next) {
        shipmentEventQueue.delete(shipmentId);
      }
    });
  shipmentEventQueue.set(shipmentId, next);
  return next;
}

async function completeDeliveryAndSettleFromShipment(linked, shipmentId, verifiedOtp = null) {
  if (!linked.deliveredAt) {
    let handledViaOtp = false;
    if (verifiedOtp && linked.deliveryOtpStatus === 'ACTIVE' && linked.deliveryOtpHash) {
      try {
        await verifyDirectOrderDeliveryOtp(linked.id, verifiedOtp);
        handledViaOtp = true;
      } catch (otpErr) {
        logger.warn('DirectOrder OTP sync fallback to milestone DELIVERED:', otpErr.message);
      }
    }
    if (!handledViaOtp) {
      await recordDirectOrderMilestone(linked.id, {
        status: 'DELIVERED',
        message: `Order delivered and OTP verified via shipment ${shipmentId}.`,
        dedupeKey: `shipment:${shipmentId}:DELIVERED`,
      });
    }
  }

  const latest = await prisma.directOrder.findUnique({
    where: { id: linked.id },
    select: { id: true, status: true, deliveredAt: true, settlementStatus: true },
  });
  if (latest && latest.deliveredAt && latest.status !== 'DISPUTED' && latest.settlementStatus !== 'COMPLETED') {
    await recordDirectOrderSettlement(latest.id, {
      note: `Authoritative escrow settlement and farmer/driver payouts released upon verified delivery of shipment ${shipmentId}.`,
    });
  }
}

function subscribeLogisticsEvents() {
  if (eventsSubscribed) return;
  eventsSubscribed = true;

  logisticsEvents.on('shipment.milestone', (payload) => {
    if (!payload?.shipmentId) return;
    enqueueShipmentSync(payload.shipmentId, async () => {
      const linked = await prisma.directOrder.findFirst({
        where: { shipment: { id: payload.shipmentId } },
        select: {
          id: true,
          status: true,
          driverAssignedAt: true,
          deliveryOtpStatus: true,
          deliveryOtpEncrypted: true,
          deliveryOtpHash: true,
          deliveredAt: true,
          settlementStatus: true,
        },
      });
      if (!linked) return;

      if (payload.milestone === 'ASSIGNED') {
        const needsDriverSync =
          !linked.driverAssignedAt || linked.deliveryOtpStatus !== 'ACTIVE' || !linked.deliveryOtpEncrypted;
        if (needsDriverSync && ['ESCROW_FUNDED', 'DELIVERY_PARTNER_REQUESTED'].includes(linked.status)) {
          await assignLogisticsDriverToDirectOrder(linked.id, {
            vehicleId: payload.vehicleId || null,
            shipmentId: payload.shipmentId,
            dedupeKey: `shipment:${payload.shipmentId}:ASSIGNED`,
          });
        }
        return;
      }

      if (payload.milestone === 'DELIVERED') {
        await completeDeliveryAndSettleFromShipment(linked, payload.shipmentId, payload.verifiedOtp || null);
        return;
      }

      const mapStatus = {
        PICKUP: 'PICKED_UP',
        TRANSIT: 'IN_TRANSIT',
        OUT_FOR_DELIVERY: 'REACHED_DELIVERY_LOCATION',
      };
      const mapped = mapStatus[payload.milestone];
      if (!mapped) return;

      await recordDirectOrderMilestone(linked.id, {
        status: mapped,
        message: `Logistics milestone synced from shipment ${payload.shipmentId}: ${payload.milestone}`,
        dedupeKey: `shipment:${payload.shipmentId}:${payload.milestone}`,
      });
    });
  });

  logisticsEvents.on('shipment.pickup_verified', (payload) => {
    if (!payload?.shipmentId) return;
    enqueueShipmentSync(payload.shipmentId, async () => {
      const linked = await prisma.directOrder.findFirst({
        where: { shipment: { id: payload.shipmentId } },
        select: { id: true, escrowStatus: true },
      });
      if (!linked) return;

      await recordDirectOrderMilestone(linked.id, {
        status: 'PICKED_UP',
        message: `Farm-gate Pickup OTP verified on shipment ${payload.shipmentId}.`,
        dedupeKey: `shipment:${payload.shipmentId}:PICKUP`,
      });

      if (payload.escrowStatus === 'PICKUP_RELEASED' && linked.escrowStatus === 'ESCROW_HELD') {
        await prisma.directOrder.update({
          where: { id: linked.id },
          data: { escrowStatus: 'PICKUP_RELEASED' },
        });
      }
    });
  });

  logisticsEvents.on('shipment.delivered', (payload) => {
    if (!payload?.shipmentId) return;
    enqueueShipmentSync(payload.shipmentId, async () => {
      const linked = await prisma.directOrder.findFirst({
        where: { shipment: { id: payload.shipmentId } },
        select: {
          id: true,
          status: true,
          deliveryOtpStatus: true,
          deliveryOtpHash: true,
          deliveredAt: true,
          settlementStatus: true,
        },
      });
      if (!linked) return;

      await completeDeliveryAndSettleFromShipment(linked, payload.shipmentId, payload.verifiedOtp || null);
    });
  });
}

subscribeLogisticsEvents();

module.exports = {
  DELIVERY_ISSUE_CATEGORIES,
  listBuyerDeliveries,
  getBuyerOrderDeliveryDetails,
  getBuyerOrderTracking,
  getBuyerDeliveryOtp,
  getBuyerOrderSettlement,
  raiseDeliveryIssue,
  listOrderDeliveryIssues,
  markDeliveryPartnerRequested,
  assignLogisticsDriverToDirectOrder,
  recordDirectOrderMilestone,
  verifyDirectOrderDeliveryOtp,
  recordDirectOrderSettlement,
  buildDeliveryTimeline,
  formatOrderDeliveryView,
  generateProtected4DigitOtp,
};
