/**
 * SasyaVahini — Version 2 Phase 3 Direct Order Request & Discussion Room Service
 *
 * Implements:
 * 1. Direct Order Request creation with atomic PostgreSQL inventory locking (15-min window)
 * 2. Server-authoritative 15-minute reservation countdown, lazy check, and background sweeper
 * 3. Farmer acceptance / rejection contract integration with atomic reservation release
 * 4. Order-scoped Discussion Room message persistence & polling contract
 * 5. Versioned Commercial & Logistical Terms Negotiation (resetting stale confirmations)
 * 6. Mutual Buyer + Farmer Agreement Confirmation locking negotiated grade & unit price
 *
 * Owner: Member 3 (Buyer Portal — Version 2 Phase 3)
 */

const crypto = require('crypto');
const prisma = require('../lib/prisma');
const logger = require('../utils/logger');
const notificationService = require('./notification.service');
const { loadFreightRateContext, estimateDirectOrderFreight } = require('../utils/farmerFreight');
const {
  ValidationError,
  NotFoundError,
  AuthorizationError,
  ConflictError,
} = require('../utils/errors');

const RESERVATION_DURATION_MINUTES = 15;
const RESERVATION_DURATION_MS = RESERVATION_DURATION_MINUTES * 60 * 1000;

const UNIT_TO_KG = {
  kg: 1,
  quintal: 100,
  qtl: 100,
  tonne: 1000,
  ton: 1000,
};

const ACTIVE_RESERVATION_STATUSES = [
  'PENDING_FARMER_RESPONSE',
  'ACCEPTED',
  'DISCUSSION_IN_PROGRESS',
  'AWAITING_BUYER_CONFIRMATION',
  'AWAITING_FARMER_CONFIRMATION',
];

const DISCUSSION_ENABLED_STATUSES = [
  'ACCEPTED',
  'DISCUSSION_IN_PROGRESS',
  'AWAITING_BUYER_CONFIRMATION',
  'AWAITING_FARMER_CONFIRMATION',
];

const GRADE_KEYS = ['GRADE_A', 'GRADE_B', 'GRADE_C', 'ORGANIC_PREMIUM'];

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function getUnitFactor(unit = 'kg') {
  const key = String(unit || 'kg').trim().toLowerCase();
  return UNIT_TO_KG[key] || null;
}

function resolveListingGradePrice(listing, preferredGrade) {
  const grade = GRADE_KEYS.includes(preferredGrade)
    ? preferredGrade
    : (listing.assumedGrade || listing.qualityGrade || 'GRADE_A');

  const gradeAMapPrice = listing.gradeAPrice != null ? Number(listing.gradeAPrice) : Number(listing.askingPricePerKg);

  if (grade === 'GRADE_A' || grade === 'ORGANIC_PREMIUM') {
    return { grade, unitPrice: gradeAMapPrice > 0 ? gradeAMapPrice : null };
  }
  if (grade === 'GRADE_B') {
    if (listing.gradeBPrice != null) return { grade, unitPrice: Number(listing.gradeBPrice) };
    if (listing.minPricePerKg != null && listing.gradeAPrice == null && listing.gradeCPrice == null) {
      return { grade, unitPrice: Number(listing.minPricePerKg) };
    }
    return { grade, unitPrice: null };
  }
  if (grade === 'GRADE_C') {
    if (listing.gradeCPrice != null) return { grade, unitPrice: Number(listing.gradeCPrice) };
    return { grade, unitPrice: null };
  }
  return { grade, unitPrice: null };
}

function generateRequestNumber() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SV-REQ-${year}-${suffix}`;
}

function formatReservationMeta(order, now = new Date()) {
  const expiresAt = order.reservationExpiresAt ? new Date(order.reservationExpiresAt) : null;
  const remainingMs = expiresAt ? expiresAt.getTime() - now.getTime() : 0;
  const remainingSeconds =
    order.reservationStatus === 'ACTIVE' && order.status !== 'AGREEMENT_CONFIRMED'
      ? Math.max(0, Math.floor(remainingMs / 1000))
      : 0;
  const isExpired =
    order.status === 'RESERVATION_EXPIRED' ||
    order.reservationStatus === 'EXPIRED' ||
    (order.reservationStatus === 'ACTIVE' && expiresAt && expiresAt.getTime() <= now.getTime());

  return {
    durationMinutes: RESERVATION_DURATION_MINUTES,
    status: order.reservationStatus,
    reservedQtyKg: order.reservedQtyKg,
    createdAt: order.reservationCreatedAt,
    expiresAt: order.reservationExpiresAt,
    releasedAt: order.reservationReleasedAt,
    serverTime: now.toISOString(),
    remainingSeconds,
    isExpired,
  };
}

function formatDirectOrder(order, now = new Date(), rateContext = null) {
  if (!order) return null;
  const reservation = formatReservationMeta(order, now);
  const farmerName =
    order.fpo?.fpoName ||
    order.farmer?.user?.name ||
    'Agricultural Producer';
  const buyerName =
    order.buyer?.organizationName ||
    order.buyer?.user?.name ||
    'Registered Buyer';
  const freightEstimate = rateContext ? estimateDirectOrderFreight(order, rateContext) : null;
  const resolvedLogisticsCharges =
    order.logisticsCharges != null
      ? round2(order.logisticsCharges)
      : order.latestTermsJson?.logisticsCharges != null
      ? round2(order.latestTermsJson.logisticsCharges)
      : freightEstimate?.logisticsCharges ?? null;

  return {
    id: order.id,
    requestNumber: order.requestNumber,
    listingId: order.listingId,
    cropName: order.cropName,
    unit: order.unit,
    requestedQty: order.requestedQty,
    requestedQtyKg: order.requestedQtyKg,
    preferredGrade: order.preferredGrade,
    proposedUnitPrice: order.proposedUnitPrice,
    estimatedProduceAmount: order.estimatedProduceAmount,
    logisticsCharges: resolvedLogisticsCharges,
    ...(freightEstimate
      ? {
          estimatedLogisticsFee: freightEstimate.estimatedLogisticsFee,
          logisticsDistanceKm: freightEstimate.distanceKm,
          freightEstimate,
        }
      : {}),
    deliveryAddressId: order.deliveryAddressId,
    deliveryAddressJson: order.deliveryAddressJson,
    deliveryAddressText: order.deliveryAddressText,
    schedulingPreference: order.schedulingPreference,
    packagingRequirements: order.packagingRequirements,
    loadingExpectations: order.loadingExpectations,
    additionalInstructions: order.additionalInstructions,
    status: order.status,
    qualityReportId: order.qualityReportId || null,
    buyerQualityDecision: order.buyerQualityDecision || null,
    buyerQualityDecisionAt: order.buyerQualityDecisionAt || null,
    escrowStatus: order.escrowStatus || 'UNFUNDED',
    escrowTransactionId: order.escrowTransactionId || null,
    escrowAmount: order.escrowAmount || null,
    escrowFundedAt: order.escrowFundedAt || null,
    // Phase 5 summary fields (NEVER expose deliveryOtp or pickupOtp in list/general order details)
    assignedDriverName: order.assignedDriverName || null,
    assignedVehicleType: order.assignedVehicleType || null,
    assignedVehicleNumber: order.assignedVehicleNumber || null,
    driverVerified: order.driverVerified ?? null,
    scheduledPickupAt: order.scheduledPickupAt || null,
    estimatedDeliveryAt: order.estimatedDeliveryAt || null,
    pickedUpAt: order.pickedUpAt || null,
    deliveredAt: order.deliveredAt || null,
    deliveredQuantityKg: order.deliveredQuantityKg ?? null,
    settlementStatus: order.settlementStatus || 'PENDING',
    settledAt: order.settledAt || null,
    lastDeliveryUpdateAt: order.lastDeliveryUpdateAt || null,
    reservation,
    farmer: {
      id: order.farmerId,
      userId: order.farmer?.userId || null,
      name: order.farmer?.user?.name || 'Farmer',
      district: order.farmer?.district || order.listing?.district || null,
      state: order.farmer?.state || order.listing?.state || null,
      village: order.farmer?.village || order.listing?.village || null,
    },
    fpo: order.fpo
      ? {
          id: order.fpo.id,
          name: order.fpo.fpoName,
          district: order.fpo.district,
          state: order.fpo.state,
        }
      : null,
    supplierName: farmerName,
    buyer: {
      id: order.buyerId,
      userId: order.buyer?.userId || null,
      name: buyerName,
      buyerType: order.buyer?.buyerType || null,
    },
    listing: order.listing
      ? {
          id: order.listing.id,
          cropName: order.listing.cropName,
          category: order.listing.category,
          unit: order.listing.unit || 'kg',
          assumedGrade: order.listing.assumedGrade || order.listing.qualityGrade,
          gradeAPrice: order.listing.gradeAPrice ?? order.listing.askingPricePerKg,
          gradeBPrice: order.listing.gradeBPrice,
          gradeCPrice: order.listing.gradeCPrice,
          totalQuantityKg: order.listing.totalQuantityKg,
          reservedQty: order.listing.reservedQty,
          soldQty: order.listing.soldQty,
          availableQtyKg: Math.max(
            0,
            order.listing.totalQuantityKg - order.listing.reservedQty - order.listing.soldQty,
          ),
          status: order.listing.status,
          village: order.listing.village,
          district: order.listing.district,
          state: order.listing.state,
        }
      : null,
    farmerRespondedAt: order.farmerRespondedAt,
    farmerResponseNote: order.farmerResponseNote,
    rejectionReason: order.rejectionReason,
    cancelledAt: order.cancelledAt,
    cancelReason: order.cancelReason,
    expiredAt: order.expiredAt,
    discussion: {
      enabled: DISCUSSION_ENABLED_STATUSES.includes(order.status) && !reservation.isExpired,
      readOnlyHistoryAvailable: ['AGREEMENT_CONFIRMED', 'REJECTED', 'CANCELLED', 'RESERVATION_EXPIRED'].includes(order.status),
      lastDiscussionAt: order.lastDiscussionAt,
      messageCount: Array.isArray(order.messages) ? order.messages.length : undefined,
    },
    negotiation: {
      termsVersion: order.termsVersion,
      latestTerms: order.latestTermsJson,
      previousTerms: order.previousTermsJson,
      lastProposedBy: order.lastTermsProposedBy,
      isAgreedByBuyer: order.isAgreedByBuyer,
      buyerAgreedVersion: order.buyerAgreedVersion,
      buyerAgreedAt: order.buyerAgreedAt,
      isAgreedByFarmer: order.isAgreedByFarmer,
      farmerAgreedVersion: order.farmerAgreedVersion,
      farmerAgreedAt: order.farmerAgreedAt,
      negotiatedGrade: order.negotiatedGrade,
      lockedUnitPrice: order.lockedUnitPrice,
      agreedQuantityKg: order.agreedQuantityKg,
      lockedTotalAmount: order.lockedTotalAmount,
      agreementConfirmedAt: order.agreementConfirmedAt,
    },
    messages: Array.isArray(order.messages) ? order.messages : undefined,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

const DIRECT_ORDER_INCLUDE = {
  listing: true,
  buyer: { include: { user: { select: { id: true, name: true, email: true, phone: true } } } },
  farmer: { include: { user: { select: { id: true, name: true, email: true, phone: true } } } },
  fpo: true,
};

/**
 * Recompute listing status after reservedQty changes while preserving SOLD / EXPIRED.
 */
function computeListingStatus(listing, newReservedQty) {
  if (listing.status === 'SOLD' || listing.status === 'EXPIRED') {
    return listing.status;
  }
  const freeQty = listing.totalQuantityKg - newReservedQty - listing.soldQty;
  if (freeQty <= 0) return 'RESERVED';
  if (newReservedQty > 0) return 'PARTIALLY_RESERVED';
  return 'AVAILABLE';
}

/**
 * Release any expired active DirectOrder reservations for a given listing inside a transaction.
 */
async function releaseExpiredOrdersForListingTx(tx, listingId, now = new Date()) {
  const expiredOrders = await tx.directOrder.findMany({
    where: {
      listingId,
      reservationStatus: 'ACTIVE',
      status: { in: ACTIVE_RESERVATION_STATUSES },
      reservationExpiresAt: { lte: now },
    },
    select: { id: true, reservedQtyKg: true },
  });

  if (expiredOrders.length === 0) return 0;

  let releasedTotal = 0;
  for (const exp of expiredOrders) {
    releasedTotal += Number(exp.reservedQtyKg || 0);
    await tx.directOrder.update({
      where: { id: exp.id },
      data: {
        status: 'RESERVATION_EXPIRED',
        reservationStatus: 'EXPIRED',
        reservationReleasedAt: now,
        expiredAt: now,
      },
    });
    await tx.orderDiscussionMessage.create({
      data: {
        orderId: exp.id,
        senderId: 'SYSTEM',
        senderName: 'SasyaVahini Reservation Guard',
        senderRole: 'SYSTEM',
        message: '15-minute soft inventory reservation expired. Reserved stock has been released back to the marketplace.',
        termsVersion: 1,
      },
    });
  }

  if (releasedTotal > 0) {
    const freshListing = await tx.produceListing.findUnique({ where: { id: listingId } });
    if (freshListing) {
      const nextReserved = Math.max(0, round2(freshListing.reservedQty - releasedTotal));
      await tx.produceListing.update({
        where: { id: listingId },
        data: {
          reservedQty: nextReserved,
          status: computeListingStatus(freshListing, nextReserved),
        },
      });
    }
  }

  return expiredOrders.length;
}

/**
 * Authoritatively expire a single DirectOrder if past its 15-minute server deadline.
 * Uses PostgreSQL row-level locking inside $transaction.
 */
async function expireDirectOrderIfElapsed(orderId, reason = '15-minute soft inventory lock elapsed') {
  const now = new Date();
  const expiredRecord = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw`
      SELECT id, "listingId", status, "reservationStatus", "reservationExpiresAt", "reservedQtyKg", "termsVersion"
      FROM "DirectOrder"
      WHERE id = ${orderId}
      FOR UPDATE
    `;
    const row = rows?.[0];
    if (!row) return null;
    if (
      row.reservationStatus !== 'ACTIVE' ||
      !ACTIVE_RESERVATION_STATUSES.includes(row.status) ||
      new Date(row.reservationExpiresAt).getTime() > now.getTime()
    ) {
      return null;
    }

    await tx.$queryRaw`SELECT id FROM "ProduceListing" WHERE id = ${row.listingId} FOR UPDATE`;
    const listing = await tx.produceListing.findUnique({ where: { id: row.listingId } });

    const updatedOrder = await tx.directOrder.update({
      where: { id: orderId },
      data: {
        status: 'RESERVATION_EXPIRED',
        reservationStatus: 'EXPIRED',
        reservationReleasedAt: now,
        expiredAt: now,
      },
      include: DIRECT_ORDER_INCLUDE,
    });

    if (listing) {
      const nextReserved = Math.max(0, round2(listing.reservedQty - Number(row.reservedQtyKg || 0)));
      await tx.produceListing.update({
        where: { id: listing.id },
        data: {
          reservedQty: nextReserved,
          status: computeListingStatus(listing, nextReserved),
        },
      });
    }

    await tx.orderDiscussionMessage.create({
      data: {
        orderId,
        senderId: 'SYSTEM',
        senderName: 'SasyaVahini Reservation Guard',
        senderRole: 'SYSTEM',
        message: `Reservation expired after ${RESERVATION_DURATION_MINUTES} minutes (${reason}). Reserved stock released.`,
        termsVersion: row.termsVersion || 1,
      },
    });

    await tx.auditLog.create({
      data: {
        action: 'DIRECT_ORDER_EXPIRED',
        entityType: 'DirectOrder',
        entityId: orderId,
        metadata: { reason, releasedKg: row.reservedQtyKg },
      },
    });

    return updatedOrder;
  });

  if (expiredRecord) {
    setImmediate(() => {
      const buyerUserId = expiredRecord.buyer?.userId;
      const farmerUserId = expiredRecord.farmer?.userId;
      if (buyerUserId) {
        notificationService.createNotification({
          userId: buyerUserId,
          type: 'ORDER_UPDATE',
          title: `Reservation Expired (${expiredRecord.requestNumber})`,
          message: `Your 15-minute soft lock for ${expiredRecord.requestedQty} ${expiredRecord.unit} of ${expiredRecord.cropName} has expired and stock was released.`,
          metadata: { directOrderId: expiredRecord.id, status: 'RESERVATION_EXPIRED' },
        }).catch(() => {});
      }
      if (farmerUserId) {
        notificationService.createNotification({
          userId: farmerUserId,
          type: 'ORDER_UPDATE',
          title: `Buyer Reservation Expired (${expiredRecord.requestNumber})`,
          message: `The 15-minute lock on ${expiredRecord.requestedQty} ${expiredRecord.unit} of ${expiredRecord.cropName} expired and inventory is available again.`,
          metadata: { directOrderId: expiredRecord.id, status: 'RESERVATION_EXPIRED' },
        }).catch(() => {});
      }
    });
  }

  return expiredRecord;
}

/**
 * Background sweeper for all elapsed DirectOrder 15-minute reservations.
 */
async function sweepExpiredDirectOrders() {
  const now = new Date();
  try {
    const candidates = await prisma.directOrder.findMany({
      where: {
        reservationStatus: 'ACTIVE',
        status: { in: ACTIVE_RESERVATION_STATUSES },
        reservationExpiresAt: { lte: now },
      },
      select: { id: true },
      take: 100,
    });

    let swept = 0;
    for (const c of candidates) {
      const res = await expireDirectOrderIfElapsed(c.id, 'Scheduled 15-minute reservation sweep');
      if (res) swept += 1;
    }
    return swept;
  } catch (err) {
    logger.warn('DirectOrder expiry sweep failed:', { error: err.message });
    return 0;
  }
}

async function resolveBuyerProfile(userId) {
  const buyer = await prisma.buyerProfile.findUnique({
    where: { userId },
    include: { user: { select: { id: true, name: true, email: true, phone: true } } },
  });
  if (!buyer) {
    throw new NotFoundError('Buyer profile not found for this account.');
  }
  return buyer;
}

/**
 * 1. Create Direct Order Request + Atomic 15-Minute Server Inventory Lock
 */
async function createDirectOrderRequest(buyerUserId, payload) {
  const buyer = await resolveBuyerProfile(buyerUserId);

  const {
    listingId,
    quantity,
    unit,
    preferredGrade,
    deliveryAddressId,
    schedulingPreference,
    packagingRequirements,
    loadingExpectations,
    additionalInstructions,
    idempotencyKey,
  } = payload;

  if (idempotencyKey) {
    const existingByKey = await prisma.directOrder.findUnique({
      where: { idempotencyKey },
      include: {
        ...DIRECT_ORDER_INCLUDE,
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (existingByKey) {
      if (existingByKey.buyerId !== buyer.id) {
        throw new ConflictError('Idempotency key belongs to another buyer request.');
      }
      await expireDirectOrderIfElapsed(existingByKey.id);
      const refreshed = await prisma.directOrder.findUnique({
        where: { id: existingByKey.id },
        include: {
          ...DIRECT_ORDER_INCLUDE,
          messages: { orderBy: { createdAt: 'asc' } },
        },
      });
      return { order: formatDirectOrder(refreshed), duplicateSuppressed: true };
    }
  }

  let addressRecord = null;
  if (deliveryAddressId) {
    addressRecord = await prisma.buyerAddress.findFirst({
      where: { id: deliveryAddressId, buyerId: buyer.id },
    });
    if (!addressRecord) {
      throw new ValidationError('Selected delivery address was not found in your saved addresses.');
    }
  } else {
    addressRecord = await prisma.buyerAddress.findFirst({
      where: { buyerId: buyer.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + RESERVATION_DURATION_MS);

  const createdOrder = await prisma.$transaction(async (tx) => {
    // Lock target ProduceListing row to prevent concurrent over-reservation race conditions
    const lockedRows = await tx.$queryRaw`
      SELECT id, status, "totalQuantityKg", "reservedQty", "soldQty", "farmerId"
      FROM "ProduceListing"
      WHERE id = ${listingId}
      FOR UPDATE
    `;
    if (!lockedRows || lockedRows.length === 0) {
      throw new NotFoundError('Produce listing not found.');
    }

    // Release any expired soft locks on this listing before checking availability
    await releaseExpiredOrdersForListingTx(tx, listingId, now);

    const listing = await tx.produceListing.findUnique({
      where: { id: listingId },
      include: {
        farmer: { include: { user: { select: { id: true, name: true, email: true, phone: true } } } },
        fpo: true,
      },
    });

    if (!listing) {
      throw new NotFoundError('Produce listing not found.');
    }
    if (!listing.farmerId) {
      throw new ValidationError('This listing has no associated farmer/producer record.');
    }
    if (listing.status !== 'AVAILABLE' && listing.status !== 'PARTIALLY_RESERVED') {
      throw new ConflictError(`Listing is currently ${listing.status} and cannot accept new order requests.`);
    }

    const listingUnit = listing.unit || 'kg';
    const listingUnitFactor = getUnitFactor(listingUnit) || 1;
    const requestedUnit = unit || listingUnit;
    if (String(requestedUnit).trim().toLowerCase() !== String(listingUnit).trim().toLowerCase()) {
      throw new ValidationError(`Quantity unit must match the listing unit (${listingUnit}).`);
    }

    const qtyNum = Number(quantity);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      throw new ValidationError('Requested quantity must be greater than zero.');
    }

    const requestedQtyKg = round2(qtyNum * listingUnitFactor);
    const freeQtyKg = Math.max(0, round2(listing.totalQuantityKg - listing.reservedQty - listing.soldQty));
    if (requestedQtyKg > freeQtyKg) {
      const availableInUnit = round2(freeQtyKg / listingUnitFactor);
      throw new ConflictError(
        `Requested ${qtyNum} ${listingUnit} exceeds available free stock (${availableInUnit} ${listingUnit}).`,
      );
    }

    // Prevent rapid accidental duplicate active request when client omitted idempotencyKey
    if (!idempotencyKey) {
      const recentDuplicate = await tx.directOrder.findFirst({
        where: {
          buyerId: buyer.id,
          listingId: listing.id,
          requestedQtyKg,
          status: 'PENDING_FARMER_RESPONSE',
          reservationStatus: 'ACTIVE',
          reservationExpiresAt: { gt: now },
          createdAt: { gte: new Date(now.getTime() - 10000) },
        },
      });
      if (recentDuplicate) {
        throw new ConflictError('A matching pending order request was just submitted for this listing.');
      }
    }

    const { grade, unitPrice } = resolveListingGradePrice(listing, preferredGrade);
    if (unitPrice == null || !Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new ValidationError(`Selected grade ${grade} pricing is not defined on this listing.`);
    }

    const estimatedProduceAmount = round2(qtyNum * unitPrice);
    const deliveryAddressText = addressRecord
      ? [
          addressRecord.recipientName,
          addressRecord.addressLine1,
          addressRecord.addressLine2,
          addressRecord.city,
          addressRecord.state,
          addressRecord.postalCode,
        ]
          .filter(Boolean)
          .join(', ')
      : [buyer.deliveryAddress, buyer.deliveryDistrict, buyer.deliveryState].filter(Boolean).join(', ') ||
        'Buyer Default Delivery Location';

    const initialTerms = {
      version: 1,
      grade,
      unitPrice,
      quantity: qtyNum,
      quantityKg: requestedQtyKg,
      unit: listingUnit,
      packaging: packagingRequirements || 'Standard agricultural gunny bags / crates',
      loadingArrangements: loadingExpectations || 'Farm-gate loading coordination',
      pickupWindow: schedulingPreference || 'Flexible dispatch within 48 hours of confirmation',
      logisticsCoordination: 'Direct pickup from farm/FPO location upon mutual agreement',
      notes: additionalInstructions || '',
      proposedByUserId: buyerUserId,
      proposedByRole: 'BUYER',
      updatedAt: now.toISOString(),
    };

    const nextReservedQty = round2(listing.reservedQty + requestedQtyKg);
    await tx.produceListing.update({
      where: { id: listing.id },
      data: {
        reservedQty: nextReservedQty,
        status: computeListingStatus(listing, nextReservedQty),
      },
    });

    const requestNumber = generateRequestNumber();
    const order = await tx.directOrder.create({
      data: {
        requestNumber,
        idempotencyKey: idempotencyKey || null,
        listingId: listing.id,
        buyerId: buyer.id,
        farmerId: listing.farmerId,
        fpoId: listing.fpoId || null,
        cropName: listing.cropName,
        unit: listingUnit,
        requestedQty: qtyNum,
        requestedQtyKg,
        preferredGrade: grade,
        proposedUnitPrice: unitPrice,
        estimatedProduceAmount,
        deliveryAddressId: addressRecord?.id || null,
        deliveryAddressJson: addressRecord
          ? {
              id: addressRecord.id,
              recipientName: addressRecord.recipientName,
              addressLine1: addressRecord.addressLine1,
              city: addressRecord.city,
              state: addressRecord.state,
              postalCode: addressRecord.postalCode,
              latitude: addressRecord.latitude,
              longitude: addressRecord.longitude,
            }
          : undefined,
        deliveryAddressText,
        schedulingPreference: initialTerms.pickupWindow,
        packagingRequirements: initialTerms.packaging,
        loadingExpectations: initialTerms.loadingArrangements,
        additionalInstructions: additionalInstructions || null,
        reservedQtyKg: requestedQtyKg,
        reservationCreatedAt: now,
        reservationExpiresAt: expiresAt,
        reservationStatus: 'ACTIVE',
        status: 'PENDING_FARMER_RESPONSE',
        termsVersion: 1,
        latestTermsJson: initialTerms,
        lastTermsProposedBy: 'BUYER',
        isAgreedByBuyer: false,
        isAgreedByFarmer: false,
      },
      include: DIRECT_ORDER_INCLUDE,
    });

    await tx.orderDiscussionMessage.create({
      data: {
        orderId: order.id,
        senderId: buyerUserId,
        senderName: buyer.organizationName || buyer.user?.name || 'Buyer',
        senderRole: 'BUYER',
        message: `Submitted Order Request ${requestNumber} for ${qtyNum} ${listingUnit} (${grade.replace('GRADE_', 'Grade ')}) at ₹${unitPrice}/${listingUnit}. 15-minute soft inventory reservation active.`,
        termsVersion: 1,
        proposedTermsJson: initialTerms,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: buyerUserId,
        action: 'DIRECT_ORDER_CREATED',
        entityType: 'DirectOrder',
        entityId: order.id,
        metadata: {
          requestNumber,
          listingId: listing.id,
          requestedQtyKg,
          preferredGrade: grade,
          reservationExpiresAt: expiresAt.toISOString(),
        },
      },
    });

    return order;
  });

  // Notify Farmer Portal user asynchronously
  const farmerUserId = createdOrder.farmer?.userId;
  if (farmerUserId) {
    setImmediate(() => {
      notificationService
        .createNotification({
          userId: farmerUserId,
          type: 'ORDER_UPDATE',
          title: `New Direct Order Request ${createdOrder.requestNumber}`,
          message: `${buyer.organizationName || buyer.user?.name || 'A buyer'} requested ${createdOrder.requestedQty} ${createdOrder.unit} of ${createdOrder.cropName} (₹${createdOrder.proposedUnitPrice}/${createdOrder.unit}). 15-min reservation expires at ${expiresAt.toISOString()}.`,
          metadata: {
            directOrderId: createdOrder.id,
            requestNumber: createdOrder.requestNumber,
            listingId: createdOrder.listingId,
            requestedQtyKg: createdOrder.requestedQtyKg,
            reservationExpiresAt: expiresAt.toISOString(),
          },
        })
        .catch((err) => logger.warn('Farmer direct-order notification failed:', err.message));
    });
  }

  const withMessages = await prisma.directOrder.findUnique({
    where: { id: createdOrder.id },
    include: {
      ...DIRECT_ORDER_INCLUDE,
      messages: { orderBy: { createdAt: 'asc' } },
    },
  });

  return { order: formatDirectOrder(withMessages), duplicateSuppressed: false };
}

/**
 * 2. List Buyer Direct Order Requests (enforcing live server-side expiry check)
 */
async function listBuyerDirectOrders(buyerUserId, { status } = {}) {
  const buyer = await resolveBuyerProfile(buyerUserId);

  // Opportunistically expire any elapsed active orders owned by this buyer first
  const now = new Date();
  const elapsed = await prisma.directOrder.findMany({
    where: {
      buyerId: buyer.id,
      reservationStatus: 'ACTIVE',
      status: { in: ACTIVE_RESERVATION_STATUSES },
      reservationExpiresAt: { lte: now },
    },
    select: { id: true },
  });
  for (const item of elapsed) {
    await expireDirectOrderIfElapsed(item.id, 'Buyer list refresh expiry check');
  }

  const where = { buyerId: buyer.id };
  if (status && status !== 'ALL') {
    where.status = status;
  }

  const orders = await prisma.directOrder.findMany({
    where,
    include: {
      ...DIRECT_ORDER_INCLUDE,
      messages: { orderBy: { createdAt: 'asc' }, take: 5 },
    },
    orderBy: { createdAt: 'desc' },
  });

  const currentNow = new Date();
  return {
    serverTime: currentNow.toISOString(),
    total: orders.length,
    orders: orders.map((o) => formatDirectOrder(o, currentNow)),
  };
}

/**
 * 3. Get Single Direct Order Details for Authenticated Buyer
 */
async function getBuyerDirectOrderById(buyerUserId, orderId) {
  const buyer = await resolveBuyerProfile(buyerUserId);
  const existing = await prisma.directOrder.findUnique({
    where: { id: orderId },
    select: { id: true, buyerId: true },
  });
  if (!existing) throw new NotFoundError('Order request not found.');
  if (existing.buyerId !== buyer.id) {
    throw new AuthorizationError('You do not have permission to view this order request.');
  }

  await expireDirectOrderIfElapsed(orderId, 'Order detail refresh check');

  const [full, rateContext] = await Promise.all([
    prisma.directOrder.findUnique({
      where: { id: orderId },
      include: {
        ...DIRECT_ORDER_INCLUDE,
        messages: { orderBy: { createdAt: 'asc' } },
      },
    }),
    loadFreightRateContext().catch(() => ({})),
  ]);
  return formatDirectOrder(full, new Date(), rateContext);
}

/**
 * 4. Cancel Eligible Direct Order Request (Atomically Releases Reserved Inventory)
 */
async function cancelDirectOrderAsBuyer(buyerUserId, orderId, reason = 'Cancelled by buyer') {
  const buyer = await resolveBuyerProfile(buyerUserId);
  const existing = await prisma.directOrder.findUnique({ where: { id: orderId } });
  if (!existing) throw new NotFoundError('Order request not found.');
  if (existing.buyerId !== buyer.id) {
    throw new AuthorizationError('You do not have permission to cancel this order request.');
  }

  await expireDirectOrderIfElapsed(orderId, 'Pre-cancel expiry check');

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw`
      SELECT id, "listingId", status, "reservationStatus", "reservedQtyKg", "termsVersion"
      FROM "DirectOrder"
      WHERE id = ${orderId}
      FOR UPDATE
    `;
    const row = locked?.[0];
    if (!row) throw new NotFoundError('Order request not found.');
    if (['REJECTED', 'CANCELLED', 'RESERVATION_EXPIRED', 'AGREEMENT_CONFIRMED'].includes(row.status)) {
      throw new ConflictError(`Cannot cancel order request because it is already ${row.status}.`);
    }

    await tx.$queryRaw`SELECT id FROM "ProduceListing" WHERE id = ${row.listingId} FOR UPDATE`;
    const listing = await tx.produceListing.findUnique({ where: { id: row.listingId } });

    const cancelledOrder = await tx.directOrder.update({
      where: { id: orderId },
      data: {
        status: 'CANCELLED',
        reservationStatus: 'RELEASED',
        reservationReleasedAt: now,
        cancelledAt: now,
        cancelReason: reason,
      },
      include: {
        ...DIRECT_ORDER_INCLUDE,
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (listing && row.reservationStatus === 'ACTIVE') {
      const nextReserved = Math.max(0, round2(listing.reservedQty - Number(row.reservedQtyKg || 0)));
      await tx.produceListing.update({
        where: { id: listing.id },
        data: {
          reservedQty: nextReserved,
          status: computeListingStatus(listing, nextReserved),
        },
      });
    }

    await tx.orderDiscussionMessage.create({
      data: {
        orderId,
        senderId: buyerUserId,
        senderName: buyer.organizationName || buyer.user?.name || 'Buyer',
        senderRole: 'SYSTEM',
        message: `Buyer cancelled order request: ${reason}. Reserved stock released.`,
        termsVersion: row.termsVersion || 1,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: buyerUserId,
        action: 'DIRECT_ORDER_CANCELLED',
        entityType: 'DirectOrder',
        entityId: orderId,
        metadata: { reason, releasedKg: row.reservedQtyKg },
      },
    });

    return cancelledOrder;
  });

  if (updated.farmer?.userId) {
    setImmediate(() => {
      notificationService
        .createNotification({
          userId: updated.farmer.userId,
          type: 'ORDER_UPDATE',
          title: `Order Request Cancelled (${updated.requestNumber})`,
          message: `Buyer cancelled request for ${updated.requestedQty} ${updated.unit} of ${updated.cropName}. Inventory released.`,
          metadata: { directOrderId: updated.id, status: 'CANCELLED' },
        })
        .catch(() => {});
    });
  }

  return formatDirectOrder(updated, now);
}

/**
 * 5. Shared Contract: Farmer Accepts or Rejects Order Request (Enforces Ownership & Release)
 */
async function respondToDirectOrderAsFarmer(farmerUserId, orderId, { decision, note, rejectionReason }) {
  const farmer = await prisma.farmerProfile.findUnique({
    where: { userId: farmerUserId },
    include: { user: { select: { id: true, name: true } } },
  });
  if (!farmer) {
    throw new NotFoundError('Farmer profile not found for user.');
  }

  const target = await prisma.directOrder.findUnique({ where: { id: orderId } });
  if (!target) throw new NotFoundError('Order request not found.');
  if (target.farmerId !== farmer.id) {
    throw new AuthorizationError('Only the associated farmer can respond to this order request.');
  }

  const expiredNow = await expireDirectOrderIfElapsed(orderId, 'Pre-farmer-response expiry check');
  if (expiredNow) {
    throw new ConflictError('Cannot respond: the 15-minute reservation has already expired.');
  }

  const now = new Date();
  const normalizedDecision = String(decision || '').toUpperCase();
  if (!['ACCEPT', 'REJECT'].includes(normalizedDecision)) {
    throw new ValidationError('Decision must be ACCEPT or REJECT.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw`
      SELECT id, "listingId", status, "reservationStatus", "reservationExpiresAt", "reservedQtyKg", "termsVersion"
      FROM "DirectOrder"
      WHERE id = ${orderId}
      FOR UPDATE
    `;
    const row = locked?.[0];
    if (!row) throw new NotFoundError('Order request not found.');
    if (row.status !== 'PENDING_FARMER_RESPONSE') {
      throw new ConflictError(`Order request is already ${row.status}.`);
    }
    if (new Date(row.reservationExpiresAt).getTime() <= now.getTime()) {
      throw new ConflictError('Reservation window expired before farmer response.');
    }

    if (normalizedDecision === 'ACCEPT') {
      const accepted = await tx.directOrder.update({
        where: { id: orderId },
        data: {
          status: 'ACCEPTED',
          farmerRespondedAt: now,
          farmerResponseNote: note || 'Accepted for discussion',
        },
        include: {
          ...DIRECT_ORDER_INCLUDE,
          messages: { orderBy: { createdAt: 'asc' } },
        },
      });

      await tx.orderDiscussionMessage.create({
        data: {
          orderId,
          senderId: farmerUserId,
          senderName: farmer.user?.name || 'Farmer',
          senderRole: 'FARMER',
          message: note
            ? `Accepted order request: ${note}`
            : 'Accepted the order request. Discussion Room is now open to finalize terms.',
          termsVersion: row.termsVersion || 1,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: farmerUserId,
          action: 'DIRECT_ORDER_ACCEPTED',
          entityType: 'DirectOrder',
          entityId: orderId,
          metadata: { note },
        },
      });

      return accepted;
    }

    // REJECT: Atomically release the 15-minute soft inventory lock
    const reasonText = (rejectionReason || note || 'Declined by farmer').trim();
    await tx.$queryRaw`SELECT id FROM "ProduceListing" WHERE id = ${row.listingId} FOR UPDATE`;
    const listing = await tx.produceListing.findUnique({ where: { id: row.listingId } });

    const rejected = await tx.directOrder.update({
      where: { id: orderId },
      data: {
        status: 'REJECTED',
        farmerRespondedAt: now,
        rejectionReason: reasonText,
        farmerResponseNote: note || null,
        reservationStatus: 'RELEASED',
        reservationReleasedAt: now,
      },
      include: {
        ...DIRECT_ORDER_INCLUDE,
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (listing && row.reservationStatus === 'ACTIVE') {
      const nextReserved = Math.max(0, round2(listing.reservedQty - Number(row.reservedQtyKg || 0)));
      await tx.produceListing.update({
        where: { id: listing.id },
        data: {
          reservedQty: nextReserved,
          status: computeListingStatus(listing, nextReserved),
        },
      });
    }

    await tx.orderDiscussionMessage.create({
      data: {
        orderId,
        senderId: farmerUserId,
        senderName: farmer.user?.name || 'Farmer',
        senderRole: 'FARMER',
        message: `Rejected order request: ${reasonText}. Soft reservation released.`,
        termsVersion: row.termsVersion || 1,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: farmerUserId,
        action: 'DIRECT_ORDER_REJECTED',
        entityType: 'DirectOrder',
        entityId: orderId,
        metadata: { reason: reasonText, releasedKg: row.reservedQtyKg },
      },
    });

    return rejected;
  });

  if (updated.buyer?.userId) {
    setImmediate(() => {
      const isAcc = normalizedDecision === 'ACCEPT';
      notificationService
        .createNotification({
          userId: updated.buyer.userId,
          type: 'ORDER_UPDATE',
          title: isAcc
            ? `Order Request Accepted (${updated.requestNumber})`
            : `Order Request Rejected (${updated.requestNumber})`,
          message: isAcc
            ? `${updated.farmer?.user?.name || 'Farmer'} accepted your request for ${updated.cropName}. Open the Discussion Room to confirm final terms.`
            : `${updated.farmer?.user?.name || 'Farmer'} declined your request: ${updated.rejectionReason}`,
          metadata: { directOrderId: updated.id, status: updated.status },
        })
        .catch(() => {});
    });
  }

  return formatDirectOrder(updated, now);
}

/**
 * Authorize participant and return order + participantRole ('BUYER' | 'FARMER').
 */
async function authorizeOrderParticipant(actorUser, orderId) {
  const order = await prisma.directOrder.findUnique({
    where: { id: orderId },
    include: DIRECT_ORDER_INCLUDE,
  });
  if (!order) throw new NotFoundError('Order request not found.');

  if (actorUser.role === 'BUYER' && order.buyer?.userId === actorUser.id) {
    return {
      order,
      actorRole: 'BUYER',
      actorName: order.buyer?.organizationName || order.buyer?.user?.name || 'Buyer',
      counterpartyUserId: order.farmer?.userId || null,
    };
  }
  if (actorUser.role === 'FARMER' && order.farmer?.userId === actorUser.id) {
    return {
      order,
      actorRole: 'FARMER',
      actorName: order.farmer?.user?.name || 'Farmer',
      counterpartyUserId: order.buyer?.userId || null,
    };
  }
  throw new AuthorizationError('Access denied: only the buyer and farmer of this order can access its discussion room.');
}

/**
 * 6. Retrieve Order Discussion Messages + Current Terms & Reservation Status
 */
async function getOrderMessages(actorUser, orderId) {
  await authorizeOrderParticipant(actorUser, orderId);
  await expireDirectOrderIfElapsed(orderId, 'Discussion fetch check');

  const [full, rateContext] = await Promise.all([
    prisma.directOrder.findUnique({
      where: { id: orderId },
      include: {
        ...DIRECT_ORDER_INCLUDE,
        messages: { orderBy: { createdAt: 'asc' } },
      },
    }),
    loadFreightRateContext().catch(() => ({})),
  ]);
  const now = new Date();
  const formattedOrder = formatDirectOrder(full, now, rateContext);
  return {
    serverTime: now.toISOString(),
    order: formattedOrder,
    freightEstimate: formattedOrder?.freightEstimate || null,
    logisticsCharges: formattedOrder?.logisticsCharges ?? null,
    estimatedLogisticsFee: formattedOrder?.estimatedLogisticsFee ?? null,
    logisticsDistanceKm: formattedOrder?.logisticsDistanceKm ?? null,
    messages: full.messages || [],
  };
}

/**
 * 7. Send Persistent Discussion Message (Order-Scoped, Anti-Duplicate, Never Auto-Confirms Terms)
 */
async function sendDiscussionMessage(actorUser, orderId, { message, clientMessageId }) {
  const trimmed = String(message || '').trim();
  if (!trimmed) {
    throw new ValidationError('Discussion message cannot be empty.');
  }
  if (trimmed.length > 2000) {
    throw new ValidationError('Message exceeds maximum length of 2000 characters.');
  }

  const auth = await authorizeOrderParticipant(actorUser, orderId);
  const expiredNow = await expireDirectOrderIfElapsed(orderId, 'Pre-message expiry check');
  if (expiredNow) {
    throw new ConflictError('Cannot send messages: the 15-minute reservation for this request has expired.');
  }

  if (clientMessageId) {
    const existingMsg = await prisma.orderDiscussionMessage.findFirst({
      where: {
        orderId,
        senderId: actorUser.id,
        clientMessageId,
      },
    });
    if (existingMsg) {
      return { messageRecord: existingMsg, duplicateSuppressed: true };
    }
  }

  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.directOrder.findUnique({ where: { id: orderId } });
    if (!current) throw new NotFoundError('Order request not found.');
    if (!DISCUSSION_ENABLED_STATUSES.includes(current.status)) {
      throw new ConflictError(`Discussion room is not active in state ${current.status}.`);
    }

    const msg = await tx.orderDiscussionMessage.create({
      data: {
        orderId,
        senderId: actorUser.id,
        senderName: auth.actorName,
        senderRole: auth.actorRole,
        message: trimmed,
        clientMessageId: clientMessageId || null,
        termsVersion: current.termsVersion,
        isAgreedByBuyer: current.isAgreedByBuyer,
        isAgreedByFarmer: current.isAgreedByFarmer,
      },
    });

    const nextStatus = current.status === 'ACCEPTED' ? 'DISCUSSION_IN_PROGRESS' : current.status;
    await tx.directOrder.update({
      where: { id: orderId },
      data: {
        status: nextStatus,
        lastDiscussionAt: now,
      },
    });

    return msg;
  });

  if (auth.counterpartyUserId) {
    setImmediate(() => {
      notificationService
        .createNotification({
          userId: auth.counterpartyUserId,
          type: 'ORDER_UPDATE',
          title: `New message in ${auth.order.requestNumber}`,
          message: `${auth.actorName} (${auth.actorRole}): ${trimmed.slice(0, 120)}`,
          metadata: { directOrderId: orderId, senderRole: auth.actorRole },
        })
        .catch(() => {});
    });
  }

  return { messageRecord: result, duplicateSuppressed: false };
}

/**
 * 8. Propose Revised Commercial & Logistical Terms (Resets Prior Single-Side Confirmations!)
 */
async function proposeNegotiatedTerms(actorUser, orderId, payload) {
  const auth = await authorizeOrderParticipant(actorUser, orderId);
  const expiredNow = await expireDirectOrderIfElapsed(orderId, 'Pre-proposal expiry check');
  if (expiredNow) {
    throw new ConflictError('Cannot propose revised terms: the 15-minute reservation has expired.');
  }

  const now = new Date();
  const updatedOrder = await prisma.$transaction(async (tx) => {
    const lockedRows = await tx.$queryRaw`
      SELECT id, "listingId", status, "reservationStatus", "reservationExpiresAt", "reservedQtyKg", "termsVersion"
      FROM "DirectOrder"
      WHERE id = ${orderId}
      FOR UPDATE
    `;
    const row = lockedRows?.[0];
    if (!row) throw new NotFoundError('Order request not found.');
    if (!DISCUSSION_ENABLED_STATUSES.includes(row.status)) {
      throw new ConflictError(`Cannot revise terms while order status is ${row.status}.`);
    }
    if (new Date(row.reservationExpiresAt).getTime() <= now.getTime()) {
      throw new ConflictError('Cannot revise terms: 15-minute reservation expired.');
    }
    if (payload.expectedTermsVersion != null && Number(payload.expectedTermsVersion) !== row.termsVersion) {
      throw new ConflictError(
        `Terms version mismatch (expected v${payload.expectedTermsVersion}, latest is v${row.termsVersion}). Refresh to review latest proposal.`,
      );
    }

    const order = await tx.directOrder.findUnique({ where: { id: orderId } });
    const prevTerms = order.latestTermsJson || {};
    const listing = await tx.produceListing.findUnique({ where: { id: row.listingId } });
    if (!listing) throw new NotFoundError('Associated produce listing not found.');

    const nextUnit = order.unit || 'kg';
    const unitFactor = getUnitFactor(nextUnit) || 1;
    const nextQty = payload.quantity != null ? Number(payload.quantity) : Number(prevTerms.quantity ?? order.requestedQty);
    if (!Number.isFinite(nextQty) || nextQty <= 0) {
      throw new ValidationError('Negotiated quantity must be greater than zero.');
    }
    const nextQtyKg = round2(nextQty * unitFactor);

    const nextUnitPrice = payload.unitPrice != null ? Number(payload.unitPrice) : Number(prevTerms.unitPrice ?? order.proposedUnitPrice);
    if (!Number.isFinite(nextUnitPrice) || nextUnitPrice <= 0) {
      throw new ValidationError('Negotiated unit price must be greater than zero.');
    }

    const nextGrade = payload.grade && GRADE_KEYS.includes(payload.grade)
      ? payload.grade
      : (prevTerms.grade || order.preferredGrade);

    let nextLogistics = prevTerms.logisticsCharges ?? order.logisticsCharges ?? null;
    if (payload.logisticsCharges !== undefined && payload.logisticsCharges !== null && payload.logisticsCharges !== '') {
      const parsedLogistics = Number(payload.logisticsCharges);
      if (!Number.isFinite(parsedLogistics) || parsedLogistics < 0) {
        throw new ValidationError('Negotiated logistics fee must be zero or positive.');
      }
      nextLogistics = round2(parsedLogistics);
    }

    // Adjust locked inventory atomically if negotiated quantity changed
    const deltaKg = round2(nextQtyKg - Number(row.reservedQtyKg || 0));
    if (deltaKg !== 0) {
      await tx.$queryRaw`SELECT id FROM "ProduceListing" WHERE id = ${listing.id} FOR UPDATE`;
      const freshListing = await tx.produceListing.findUnique({ where: { id: listing.id } });
      const freeKg = Math.max(0, round2(freshListing.totalQuantityKg - freshListing.reservedQty - freshListing.soldQty));
      if (deltaKg > freeKg) {
        throw new ConflictError(
          `Cannot increase quantity to ${nextQty} ${nextUnit} (${nextQtyKg} kg): only ${round2(freeKg + row.reservedQtyKg)} kg total available.`,
        );
      }
      const nextListingReserved = Math.max(0, round2(freshListing.reservedQty + deltaKg));
      await tx.produceListing.update({
        where: { id: listing.id },
        data: {
          reservedQty: nextListingReserved,
          status: computeListingStatus(freshListing, nextListingReserved),
        },
      });
    }

    const nextVersion = order.termsVersion + 1;
    const nextTerms = {
      version: nextVersion,
      grade: nextGrade,
      unitPrice: nextUnitPrice,
      quantity: nextQty,
      quantityKg: nextQtyKg,
      unit: nextUnit,
      ...(nextLogistics != null ? { logisticsCharges: nextLogistics } : {}),
      packaging: payload.packaging !== undefined ? payload.packaging : prevTerms.packaging,
      loadingArrangements: payload.loadingArrangements !== undefined ? payload.loadingArrangements : prevTerms.loadingArrangements,
      pickupWindow: payload.pickupWindow !== undefined ? payload.pickupWindow : prevTerms.pickupWindow,
      logisticsCoordination: payload.logisticsCoordination !== undefined ? payload.logisticsCoordination : prevTerms.logisticsCoordination,
      notes: payload.notes !== undefined ? payload.notes : (prevTerms.notes || ''),
      proposedByUserId: actorUser.id,
      proposedByRole: auth.actorRole,
      updatedAt: now.toISOString(),
    };

    // Wait-on-counterparty status + strictly RESET prior partial confirmations on terms revision
    const nextStatus = auth.actorRole === 'BUYER'
      ? 'AWAITING_FARMER_CONFIRMATION'
      : 'AWAITING_BUYER_CONFIRMATION';

    const saved = await tx.directOrder.update({
      where: { id: orderId },
      data: {
        termsVersion: nextVersion,
        previousTermsJson: prevTerms,
        latestTermsJson: nextTerms,
        ...(nextLogistics != null ? { logisticsCharges: nextLogistics } : {}),
        lastTermsProposedBy: auth.actorRole,
        reservedQtyKg: nextQtyKg,
        isAgreedByBuyer: false,
        buyerAgreedVersion: null,
        buyerAgreedAt: null,
        isAgreedByFarmer: false,
        farmerAgreedVersion: null,
        farmerAgreedAt: null,
        status: nextStatus,
        lastDiscussionAt: now,
      },
      include: DIRECT_ORDER_INCLUDE,
    });

    await tx.orderDiscussionMessage.create({
      data: {
        orderId,
        senderId: actorUser.id,
        senderName: auth.actorName,
        senderRole: auth.actorRole,
        message:
          payload.summaryNote ||
          `Proposed revised terms (v${nextVersion}): ${nextQty} ${nextUnit} · ${nextGrade.replace('GRADE_', 'Grade ')} @ ₹${nextUnitPrice}/${nextUnit}${nextLogistics != null ? ` · Logistics ₹${nextLogistics}` : ''}. Prior confirmations reset.`,
        termsVersion: nextVersion,
        proposedTermsJson: nextTerms,
        isAgreedByBuyer: false,
        isAgreedByFarmer: false,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: actorUser.id,
        action: 'DIRECT_ORDER_TERMS_PROPOSED',
        entityType: 'DirectOrder',
        entityId: orderId,
        metadata: { termsVersion: nextVersion, proposedBy: auth.actorRole, nextTerms },
      },
    });

    return saved;
  });

  if (auth.counterpartyUserId) {
    setImmediate(() => {
      notificationService
        .createNotification({
          userId: auth.counterpartyUserId,
          type: 'ORDER_UPDATE',
          title: `Revised Terms Proposed (${updatedOrder.requestNumber})`,
          message: `${auth.actorName} proposed v${updatedOrder.termsVersion} terms for ${updatedOrder.cropName}. Review and confirm in the Discussion Room.`,
          metadata: { directOrderId: orderId, termsVersion: updatedOrder.termsVersion },
        })
        .catch(() => {});
    });
  }

  const withMessages = await prisma.directOrder.findUnique({
    where: { id: orderId },
    include: {
      ...DIRECT_ORDER_INCLUDE,
      messages: { orderBy: { createdAt: 'asc' } },
    },
  });
  return formatDirectOrder(withMessages, now);
}

/**
 * 9. Confirm Final Agreement (Buyer or Farmer)
 * Transitions to AGREEMENT_CONFIRMED strictly when BOTH parties confirm the EXACT same termsVersion.
 */
async function confirmFinalAgreement(actorUser, orderId, { termsVersion } = {}) {
  const auth = await authorizeOrderParticipant(actorUser, orderId);
  const expiredNow = await expireDirectOrderIfElapsed(orderId, 'Pre-confirmation expiry check');
  if (expiredNow) {
    throw new ConflictError('Cannot confirm agreement: the 15-minute soft reservation has expired.');
  }

  const now = new Date();
  const confirmed = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw`
      SELECT id, status, "reservationStatus", "reservationExpiresAt", "termsVersion",
             "isAgreedByBuyer", "buyerAgreedVersion", "isAgreedByFarmer", "farmerAgreedVersion"
      FROM "DirectOrder"
      WHERE id = ${orderId}
      FOR UPDATE
    `;
    const row = locked?.[0];
    if (!row) throw new NotFoundError('Order request not found.');
    if (row.status === 'AGREEMENT_CONFIRMED') {
      return tx.directOrder.findUnique({ where: { id: orderId }, include: DIRECT_ORDER_INCLUDE });
    }
    if (!DISCUSSION_ENABLED_STATUSES.includes(row.status)) {
      throw new ConflictError(`Agreement cannot be confirmed while order status is ${row.status}.`);
    }
    if (new Date(row.reservationExpiresAt).getTime() <= now.getTime()) {
      throw new ConflictError('Cannot confirm agreement: 15-minute reservation expired.');
    }
    if (termsVersion != null && Number(termsVersion) !== row.termsVersion) {
      throw new ConflictError(
        `Outdated terms version v${termsVersion}. Latest version is v${row.termsVersion}; please review and confirm current terms.`,
      );
    }

    const order = await tx.directOrder.findUnique({ where: { id: orderId } });
    const latestTerms = order.latestTermsJson || {
      version: order.termsVersion,
      grade: order.preferredGrade,
      unitPrice: order.proposedUnitPrice,
      quantity: order.requestedQty,
      quantityKg: order.requestedQtyKg,
      unit: order.unit,
    };

    const nextIsBuyerAgreed = auth.actorRole === 'BUYER' ? true : Boolean(order.isAgreedByBuyer);
    const nextBuyerVersion = auth.actorRole === 'BUYER' ? order.termsVersion : order.buyerAgreedVersion;
    const nextBuyerAt = auth.actorRole === 'BUYER' ? now : order.buyerAgreedAt;

    const nextIsFarmerAgreed = auth.actorRole === 'FARMER' ? true : Boolean(order.isAgreedByFarmer);
    const nextFarmerVersion = auth.actorRole === 'FARMER' ? order.termsVersion : order.farmerAgreedVersion;
    const nextFarmerAt = auth.actorRole === 'FARMER' ? now : order.farmerAgreedAt;

    const bothConfirmed =
      nextIsBuyerAgreed &&
      nextIsFarmerAgreed &&
      nextBuyerVersion === order.termsVersion &&
      nextFarmerVersion === order.termsVersion;

    const nextStatus = bothConfirmed
      ? 'AGREEMENT_CONFIRMED'
      : auth.actorRole === 'BUYER'
      ? 'AWAITING_FARMER_CONFIRMATION'
      : 'AWAITING_BUYER_CONFIRMATION';

    const lockedQty = Number(latestTerms.quantity ?? order.requestedQty);
    const lockedQtyKg = Number(latestTerms.quantityKg ?? order.requestedQtyKg);
    const lockedPrice = Number(latestTerms.unitPrice ?? order.proposedUnitPrice);
    const lockedGrade = latestTerms.grade || order.preferredGrade;
    const lockedTotal = round2(lockedQty * lockedPrice);
    const lockedLogistics =
      latestTerms.logisticsCharges != null
        ? round2(latestTerms.logisticsCharges)
        : order.logisticsCharges != null
        ? round2(order.logisticsCharges)
        : null;

    const saved = await tx.directOrder.update({
      where: { id: orderId },
      data: {
        isAgreedByBuyer: nextIsBuyerAgreed,
        buyerAgreedVersion: nextBuyerVersion,
        buyerAgreedAt: nextBuyerAt,
        isAgreedByFarmer: nextIsFarmerAgreed,
        farmerAgreedVersion: nextFarmerVersion,
        farmerAgreedAt: nextFarmerAt,
        status: nextStatus,
        reservationStatus: bothConfirmed ? 'CONFIRMED' : order.reservationStatus,
        negotiatedGrade: bothConfirmed ? lockedGrade : null,
        lockedUnitPrice: bothConfirmed ? lockedPrice : null,
        agreedQuantityKg: bothConfirmed ? lockedQtyKg : null,
        lockedTotalAmount: bothConfirmed ? lockedTotal : null,
        ...(bothConfirmed && lockedLogistics != null ? { logisticsCharges: lockedLogistics } : {}),
        agreementConfirmedAt: bothConfirmed ? now : null,
        lastDiscussionAt: now,
      },
      include: DIRECT_ORDER_INCLUDE,
    });

    await tx.orderDiscussionMessage.create({
      data: {
        orderId,
        senderId: actorUser.id,
        senderName: auth.actorName,
        senderRole: auth.actorRole,
        message: bothConfirmed
          ? `Final agreement confirmed by both parties on terms v${order.termsVersion}: ${lockedQty} ${order.unit} of ${order.cropName} (${lockedGrade.replace('GRADE_', 'Grade ')}) locked at ₹${lockedPrice}/${order.unit} (Total: ₹${lockedTotal}). Ready for pre-dispatch quality verification phase.`
          : `${auth.actorRole === 'BUYER' ? 'Buyer' : 'Farmer'} confirmed final terms v${order.termsVersion}. Awaiting ${auth.actorRole === 'BUYER' ? 'Farmer' : 'Buyer'} confirmation.`,
        termsVersion: order.termsVersion,
        isAgreedByBuyer: nextIsBuyerAgreed,
        isAgreedByFarmer: nextIsFarmerAgreed,
      },
    });

    if (bothConfirmed) {
      await tx.auditLog.create({
        data: {
          userId: actorUser.id,
          action: 'DIRECT_ORDER_CONFIRMED',
          entityType: 'DirectOrder',
          entityId: orderId,
          metadata: {
            termsVersion: order.termsVersion,
            negotiatedGrade: lockedGrade,
            lockedUnitPrice: lockedPrice,
            agreedQuantityKg: lockedQtyKg,
            lockedTotalAmount: lockedTotal,
          },
        },
      });
    }

    return saved;
  });

  if (auth.counterpartyUserId) {
    setImmediate(() => {
      const isFinal = confirmed.status === 'AGREEMENT_CONFIRMED';
      notificationService
        .createNotification({
          userId: auth.counterpartyUserId,
          type: 'ORDER_UPDATE',
          title: isFinal
            ? `Agreement Confirmed (${confirmed.requestNumber})`
            : `Confirmation Pending (${confirmed.requestNumber})`,
          message: isFinal
            ? `Both Buyer and Farmer confirmed v${confirmed.termsVersion} final terms for ${confirmed.cropName} at ₹${confirmed.lockedUnitPrice}/${confirmed.unit}.`
            : `${auth.actorName} confirmed final terms v${confirmed.termsVersion}. Please review and confirm.`,
          metadata: { directOrderId: orderId, status: confirmed.status },
        })
        .catch(() => {});
    });
  }

  const withMessages = await prisma.directOrder.findUnique({
    where: { id: orderId },
    include: {
      ...DIRECT_ORDER_INCLUDE,
      messages: { orderBy: { createdAt: 'asc' } },
    },
  });

  return formatDirectOrder(withMessages, now);
}

module.exports = {
  RESERVATION_DURATION_MINUTES,
  RESERVATION_DURATION_MS,
  createDirectOrderRequest,
  listBuyerDirectOrders,
  getBuyerDirectOrderById,
  cancelDirectOrderAsBuyer,
  respondToDirectOrderAsFarmer,
  getOrderMessages,
  sendDiscussionMessage,
  proposeNegotiatedTerms,
  confirmFinalAgreement,
  expireDirectOrderIfElapsed,
  sweepExpiredDirectOrders,
  formatDirectOrder,
};
