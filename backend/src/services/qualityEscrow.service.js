/**
 * SasyaVahini — Version 2 Phase 4: Quality Report Review, Buyer Approval,
 * Escrow Funding & Quality Dispute Initiation Service
 *
 * Strictly Buyer-side service reusing:
 * - QualityAssay (authoritative farm-gate quality inspection record)
 * - DirectOrder (Phase 3 negotiated terms & reservation)
 * - PaymentTransaction & PaymentGatewayService (Phase 6 HMAC gateway & webhooks)
 * - DisputeTicket & NotificationService
 *
 * Owner: Member 3 (Buyer Portal — Version 2 Phase 4)
 */

const crypto = require('crypto');
const prisma = require('../lib/prisma');
const logger = require('../utils/logger');
const logisticsConfig = require('../config/logistics.config');
const paymentGateway = require('./paymentGateway.service');
const notificationService = require('./notification.service');
const {
  ValidationError,
  NotFoundError,
  AuthorizationError,
  ConflictError,
} = require('../utils/errors');

const UNIT_TO_KG = {
  kg: 1,
  quintal: 100,
  qtl: 100,
  tonne: 1000,
  ton: 1000,
};

const ELIGIBLE_PHASE4_STATUSES = [
  'AGREEMENT_CONFIRMED',
  'QUALITY_REPORT_SUBMITTED',
  'QUALITY_UNDER_REVIEW',
  'ESCROW_PAYMENT_PENDING',
  'ESCROW_FUNDED',
  'QUALITY_REJECTED',
  'DISPUTED',
];

const GRADE_PRICE_FIELD_MAP = {
  GRADE_A: 'gradeAPrice',
  ORGANIC_PREMIUM: 'gradeAPrice',
  GRADE_B: 'gradeBPrice',
  GRADE_C: 'gradeCPrice',
};

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function getUnitFactor(unit = 'kg') {
  return UNIT_TO_KG[String(unit || 'kg').trim().toLowerCase()] || 1;
}

function generateTicketNumber(prefix = 'SV-DSP') {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${suffix}`;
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
 * Resolve authoritative Platform Fee configuration from PlatformConfig table or backend logistics.config.
 */
async function resolveAuthoritativePlatformFeePct() {
  if (prisma.platformConfig && typeof prisma.platformConfig.findFirst === 'function') {
    const cfg = await prisma.platformConfig.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
    });
    if (cfg) {
      const pct = cfg.platformFeePct != null
        ? Number(cfg.platformFeePct)
        : (cfg.platformFeePercent != null ? Number(cfg.platformFeePercent) / 100 : null);
      if (pct != null && Number.isFinite(pct) && pct >= 0) {
        return {
          feePct: pct,
          feePercentDisplay: round2(pct * 100),
          source: 'PLATFORM_CONFIG',
        };
      }
    }
  }
  const fallbackPct = logisticsConfig?.costing?.platformFeePct;
  if (typeof fallbackPct === 'number' && Number.isFinite(fallbackPct) && fallbackPct >= 0) {
    return {
      feePct: fallbackPct,
      feePercentDisplay: round2(fallbackPct * 100),
      source: 'BACKEND_LOGISTICS_CONFIG',
    };
  }
  return { feePct: null, feePercentDisplay: null, source: 'UNAVAILABLE' };
}

/**
 * Look up explicit grade price from ProduceListing without fabricating missing tiers.
 */
function getListingTierPrice(listing, grade) {
  const field = GRADE_PRICE_FIELD_MAP[grade];
  if (!field) return null;
  const explicit = listing[field];
  if (explicit != null && Number.isFinite(Number(explicit)) && Number(explicit) > 0) {
    return Number(explicit);
  }
  // Legacy fallback only for GRADE_A / ORGANIC_PREMIUM when askingPricePerKg is set and no explicit gradeA exists
  if ((grade === 'GRADE_A' || grade === 'ORGANIC_PREMIUM') && listing.askingPricePerKg > 0 && listing.gradeAPrice == null) {
    return Number(listing.askingPricePerKg);
  }
  return null;
}

/**
 * Calculate verified grade pricing & validate against Phase 3 agreement & listing tiers.
 * Never fabricates missing prices; flags inconsistencies strictly.
 */
async function calculateVerifiedPricing(order, listing, assay) {
  const unit = order.unit || listing.unit || 'kg';
  const unitFactor = getUnitFactor(unit);
  const agreedQtyKg = Number(order.agreedQuantityKg ?? order.requestedQtyKg);
  const agreedQtyInUnit = round2(agreedQtyKg / unitFactor);

  const negotiatedGrade = order.negotiatedGrade || order.preferredGrade || 'GRADE_A';
  const negotiatedUnitPrice = Number(order.lockedUnitPrice ?? order.proposedUnitPrice);
  const verifiedGrade = assay.assignedGrade;
  const assumedListingGrade = listing.assumedGrade || listing.qualityGrade || 'GRADE_A';

  const listingTierPriceForVerified = getListingTierPrice(listing, verifiedGrade);
  const gradeDiffers = verifiedGrade !== negotiatedGrade;

  let verifiedUnitPrice = null;
  let missingGradePrice = false;
  let missingPriceMessage = null;
  let priceConflict = false;
  let priceConflictReason = null;

  if (!gradeDiffers) {
    // Verified grade matches negotiated grade: honor Phase 3 lockedUnitPrice
    verifiedUnitPrice = Number.isFinite(negotiatedUnitPrice) && negotiatedUnitPrice > 0
      ? negotiatedUnitPrice
      : listingTierPriceForVerified;

    if (verifiedUnitPrice == null || verifiedUnitPrice <= 0) {
      missingGradePrice = true;
      missingPriceMessage = `Grade-specific price for ${verifiedGrade} is missing on this listing.`;
    } else if (
      assay.verifiedUnitPrice != null &&
      Math.abs(Number(assay.verifiedUnitPrice) - verifiedUnitPrice) > 0.01
    ) {
      priceConflict = true;
      priceConflictReason = `Quality report unit price (₹${assay.verifiedUnitPrice}/${unit}) conflicts with agreed Phase 3 locked unit price (₹${verifiedUnitPrice}/${unit}).`;
    } else if (
      listingTierPriceForVerified != null &&
      order.lockedUnitPrice != null &&
      Number(order.lockedUnitPrice) > listingTierPriceForVerified + 0.01
    ) {
      // Safeguard if locked price somehow exceeded catalog tier unexpectedly? Usually negotiated <= catalog. Only block if assay price conflicts.
    }
  } else {
    // Verified grade differs from Phase 3 negotiated grade -> must use exact listing tier price for verified grade
    if (listingTierPriceForVerified == null) {
      missingGradePrice = true;
      missingPriceMessage = `Verified grade ${verifiedGrade.replace('GRADE_', 'Grade ')} differs from negotiated ${negotiatedGrade.replace('GRADE_', 'Grade ')}, and grade-specific pricing for ${verifiedGrade} is missing on the listing.`;
    } else {
      verifiedUnitPrice = listingTierPriceForVerified;
      if (
        assay.verifiedUnitPrice != null &&
        Math.abs(Number(assay.verifiedUnitPrice) - verifiedUnitPrice) > 0.01
      ) {
        priceConflict = true;
        priceConflictReason = `Quality report unit price (₹${assay.verifiedUnitPrice}/${unit}) conflicts with listing's ${verifiedGrade} rate (₹${verifiedUnitPrice}/${unit}).`;
      } else if (
        Number.isFinite(negotiatedUnitPrice) &&
        negotiatedUnitPrice > 0 &&
        verifiedUnitPrice > negotiatedUnitPrice + 0.01
      ) {
        priceConflict = true;
        priceConflictReason = `Verified grade ${verifiedGrade.replace('GRADE_', 'Grade ')} rate (₹${verifiedUnitPrice}/${unit}) exceeds the Phase 3 agreed unit price ceiling (₹${negotiatedUnitPrice}/${unit}). Re-negotiation or dispute review is required before funding escrow.`;
      }
    }
  }

  const feeMeta = await resolveAuthoritativePlatformFeePct();

  if (missingGradePrice || verifiedUnitPrice == null) {
    return {
      canApprove: false,
      missingGradePrice: true,
      missingPriceMessage,
      priceConflict: false,
      priceConflictReason: null,
      unit,
      agreedQtyKg,
      agreedQtyInUnit,
      assumedListingGrade,
      negotiatedGrade,
      negotiatedUnitPrice,
      verifiedGrade,
      verifiedUnitPrice: null,
      gradeDiffers,
      finalProduceAmount: null,
      logisticsEstimateAmount: null,
      platformFeePct: feeMeta.feePercentDisplay,
      platformFeeSource: feeMeta.source,
      platformFeeAmount: null,
      finalPayableAmount: null,
    };
  }

  const rawLogistics = order.logisticsCharges ?? order.latestTermsJson?.logisticsCharges ?? 0;
  const logisticsCharges =
    Number.isFinite(Number(rawLogistics)) && Number(rawLogistics) >= 0 ? round2(Number(rawLogistics)) : 0;
  const finalProduceAmount = round2(verifiedUnitPrice * agreedQtyInUnit);
  const platformFeeAmount = feeMeta.feePct != null ? round2(finalProduceAmount * feeMeta.feePct) : 0;
  // DirectOrder Phase 4 escrow covers verified produce + agreed fair logistics fee + platform fee
  const finalPayableAmount = round2(finalProduceAmount + logisticsCharges + platformFeeAmount);

  return {
    canApprove: !priceConflict,
    missingGradePrice: false,
    missingPriceMessage: null,
    priceConflict,
    priceConflictReason,
    unit,
    agreedQtyKg,
    agreedQtyInUnit,
    assumedListingGrade,
    negotiatedGrade,
    negotiatedUnitPrice,
    verifiedGrade,
    verifiedUnitPrice,
    gradeDiffers,
    priceDeltaPerUnit: round2(verifiedUnitPrice - negotiatedUnitPrice),
    finalProduceAmount,
    logisticsCharges,
    logisticsEstimateAmount: logisticsCharges,
    logisticsNote:
      logisticsCharges > 0
        ? 'Agreed fair logistics fee included in escrow before driver dispatch.'
        : 'No separate logistics fee agreed in terms.',
    platformFeePct: feeMeta.feePercentDisplay,
    platformFeeSource: feeMeta.source,
    platformFeeAmount,
    finalPayableAmount,
    currency: 'INR',
  };
}

/**
 * Shared Quality Assay Creation Contract (used by Farmer/Inspector portals & integration tests;
 * Buyer Portal routes never expose submitQualityAssay).
 */
async function submitQualityAssayForOrder({
  directOrderId,
  produceLotId = null,
  certificateCode,
  moisturePercent = null,
  foreignMatterPercent = null,
  sizeUniformity = null,
  visualDefects = null,
  assignedGrade,
  verifiedUnitPrice = null,
  photoUrls = [],
  evidenceAttachments = null,
  readingsJson = null,
  inspectorId = null,
  inspectorName = null,
  inspectorRole = null,
  isInspectorVerified = false,
  inspectorVerificationSource = null,
  inspectedAt = new Date(),
}) {
  if (!directOrderId && !produceLotId) {
    throw new ValidationError('QualityAssay must be linked to directOrderId or produceLotId.');
  }

  let order = null;
  if (directOrderId) {
    order = await prisma.directOrder.findUnique({
      where: { id: directOrderId },
      include: {
        buyer: { include: { user: { select: { id: true, name: true } } } },
        farmer: { include: { user: { select: { id: true, name: true } } } },
      },
    });
    if (!order) throw new NotFoundError('Direct order not found for quality report.');
    if (!['AGREEMENT_CONFIRMED', 'QUALITY_REPORT_SUBMITTED', 'QUALITY_UNDER_REVIEW', 'QUALITY_REJECTED'].includes(order.status)) {
      throw new ConflictError(`Cannot submit quality report when order status is ${order.status}.`);
    }
  }

  const code = certificateCode || `SV-QA-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const createdAssay = await prisma.$transaction(async (tx) => {
    // Supersede any older active report on this direct order so stale reports cannot be approved later
    if (directOrderId) {
      await tx.qualityAssay.updateMany({
        where: { directOrderId, isSuperseded: false },
        data: { isSuperseded: true },
      });
    }

    const assay = await tx.qualityAssay.create({
      data: {
        certificateCode: code,
        produceLotId,
        directOrderId,
        moisturePercent,
        foreignMatterPercent,
        sizeUniformity,
        visualDefects,
        assignedGrade,
        verifiedUnitPrice,
        photoUrls: Array.isArray(photoUrls) ? photoUrls : [],
        evidenceAttachments: evidenceAttachments || undefined,
        readingsJson: readingsJson || undefined,
        inspectorId,
        inspectorName,
        inspectorRole,
        isInspectorVerified: Boolean(isInspectorVerified),
        inspectorVerificationSource,
        isSuperseded: false,
        inspectedAt: new Date(inspectedAt),
      },
    });

    if (directOrderId) {
      await tx.directOrder.update({
        where: { id: directOrderId },
        data: {
          qualityReportId: assay.id,
          status: 'QUALITY_REPORT_SUBMITTED',
          buyerQualityDecision: null,
          buyerQualityDecisionAt: null,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'QUALITY_REPORT_SUBMITTED',
          entityType: 'QualityAssay',
          entityId: assay.id,
          metadata: {
            directOrderId,
            certificateCode: code,
            assignedGrade,
            isInspectorVerified: Boolean(isInspectorVerified),
          },
        },
      });
    }

    return assay;
  });

  if (order?.buyer?.userId) {
    setImmediate(() => {
      notificationService
        .createNotification({
          userId: order.buyer.userId,
          type: 'ORDER_UPDATE',
          title: `Quality Report Available (${order.requestNumber})`,
          message: `Farm-gate inspection completed for ${order.cropName} (Grade: ${assignedGrade.replace('GRADE_', 'Grade ')}, Cert: ${code}). Please review and approve or dispute.`,
          metadata: { directOrderId, qualityReportId: createdAssay.id, certificateCode: code },
        })
        .catch(() => {});
    });
  }

  return createdAssay;
}

function formatQualityAssayResponse(assay, order, pricing) {
  return {
    id: assay.id,
    certificateCode: assay.certificateCode,
    directOrderId: assay.directOrderId,
    produceLotId: assay.produceLotId,
    isSuperseded: assay.isSuperseded,
    inspectedAt: assay.inspectedAt,
    createdAt: assay.createdAt,
    readings: {
      moisturePercent: assay.moisturePercent,
      foreignMatterPercent: assay.foreignMatterPercent,
      sizeUniformity: assay.sizeUniformity,
      visualDefects: assay.visualDefects,
      extra: assay.readingsJson || null,
    },
    assignedGrade: assay.assignedGrade,
    verifiedUnitPrice: assay.verifiedUnitPrice,
    evidence: {
      photoUrls: Array.isArray(assay.photoUrls) ? assay.photoUrls : [],
      attachments: assay.evidenceAttachments || null,
    },
    inspector: {
      id: assay.inspectorId || null,
      name: assay.inspectorName || null,
      role: assay.inspectorRole || null,
      isVerified: Boolean(assay.isInspectorVerified),
      verificationSource: assay.inspectorVerificationSource || null,
      verificationMessage: assay.isInspectorVerified
        ? 'Authorized / Admin-Certified Quality Inspector'
        : (assay.inspectorName ? 'Inspector verification status unavailable' : 'Inspector verification could not be confirmed'),
    },
    gradeComparison: {
      assumedListingGrade: pricing.assumedListingGrade,
      negotiatedGrade: pricing.negotiatedGrade,
      negotiatedUnitPrice: pricing.negotiatedUnitPrice,
      verifiedGrade: pricing.verifiedGrade,
      gradeDiffers: pricing.gradeDiffers,
    },
    pricing,
    orderSummary: {
      id: order.id,
      requestNumber: order.requestNumber,
      cropName: order.cropName,
      unit: order.unit,
      supplierName: order.fpo?.fpoName || order.farmer?.user?.name || 'Agricultural Producer',
      agreedQuantityKg: pricing.agreedQtyKg,
      agreedQuantityInUnit: pricing.agreedQtyInUnit,
      negotiatedGrade: pricing.negotiatedGrade,
      lockedUnitPrice: pricing.negotiatedUnitPrice,
      agreementConfirmedAt: order.agreementConfirmedAt,
      status: order.status,
      escrowStatus: order.escrowStatus || 'UNFUNDED',
      escrowAmount: order.escrowAmount,
      escrowFundedAt: order.escrowFundedAt,
      escrowTransactionId: order.escrowTransactionId,
      buyerQualityDecision: order.buyerQualityDecision,
      buyerQualityDecisionAt: order.buyerQualityDecisionAt,
    },
  };
}

/**
 * 1. List Buyer Orders Eligible for / Pending Quality Review & Escrow
 */
async function listBuyerQualityReviewOrders(buyerUserId) {
  const buyer = await resolveBuyerProfile(buyerUserId);

  const orders = await prisma.directOrder.findMany({
    where: {
      buyerId: buyer.id,
      status: { in: ELIGIBLE_PHASE4_STATUSES },
    },
    include: {
      listing: true,
      farmer: { include: { user: { select: { id: true, name: true } } } },
      fpo: true,
      qualityAssays: {
        orderBy: { createdAt: 'desc' },
      },
      disputeTickets: {
        orderBy: { createdAt: 'desc' },
      },
      paymentTransactions: {
        orderBy: { createdAt: 'desc' },
        take: 3,
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return orders.map((ord) => {
    const activeAssay = ord.qualityAssays.find((a) => a.id === ord.qualityReportId) ||
      ord.qualityAssays.find((a) => !a.isSuperseded) ||
      null;
    const latestDispute = ord.disputeTickets[0] || null;
    const latestTx = ord.paymentTransactions[0] || null;

    let phase4Stage = 'QUALITY_REPORT_PENDING';
    if (ord.status === 'DISPUTED' || (latestDispute && ['OPEN', 'UNDER_REVIEW'].includes(latestDispute.status))) {
      phase4Stage = latestDispute?.status === 'UNDER_REVIEW' ? 'DISPUTE_UNDER_REVIEW' : 'DISPUTE_RAISED';
    } else if (ord.status === 'QUALITY_REJECTED') {
      phase4Stage = 'QUALITY_REJECTED';
    } else if (ord.status === 'ESCROW_FUNDED' || ord.escrowStatus === 'ESCROW_HELD') {
      phase4Stage = 'ESCROW_FUNDED';
    } else if (ord.status === 'ESCROW_PAYMENT_PENDING') {
      phase4Stage = latestTx?.status === 'PROCESSING' ? 'PAYMENT_PROCESSING' : 'ESCROW_PAYMENT_PENDING';
    } else if (ord.status === 'QUALITY_UNDER_REVIEW' && activeAssay) {
      phase4Stage = 'QUALITY_UNDER_REVIEW';
    } else if (activeAssay) {
      phase4Stage = 'QUALITY_REPORT_AVAILABLE';
    }

    return {
      id: ord.id,
      requestNumber: ord.requestNumber,
      cropName: ord.cropName,
      unit: ord.unit,
      supplierName: ord.fpo?.fpoName || ord.farmer?.user?.name || 'Producer',
      agreedQuantityKg: ord.agreedQuantityKg ?? ord.requestedQtyKg,
      negotiatedGrade: ord.negotiatedGrade || ord.preferredGrade,
      lockedUnitPrice: ord.lockedUnitPrice ?? ord.proposedUnitPrice,
      lockedTotalAmount: ord.lockedTotalAmount ?? ord.estimatedProduceAmount,
      agreementConfirmedAt: ord.agreementConfirmedAt,
      status: ord.status,
      phase4Stage,
      escrowStatus: ord.escrowStatus || 'UNFUNDED',
      escrowAmount: ord.escrowAmount,
      escrowFundedAt: ord.escrowFundedAt,
      escrowTransactionId: ord.escrowTransactionId,
      buyerQualityDecision: ord.buyerQualityDecision,
      buyerQualityDecisionAt: ord.buyerQualityDecisionAt,
      hasQualityReport: Boolean(activeAssay),
      canReviewQuality:
        Boolean(activeAssay) &&
        !activeAssay.isSuperseded &&
        ['AGREEMENT_CONFIRMED', 'QUALITY_REPORT_SUBMITTED', 'QUALITY_UNDER_REVIEW', 'ESCROW_PAYMENT_PENDING'].includes(ord.status),
      latestQualityAssay: activeAssay
        ? {
            id: activeAssay.id,
            certificateCode: activeAssay.certificateCode,
            assignedGrade: activeAssay.assignedGrade,
            inspectedAt: activeAssay.inspectedAt,
            createdAt: activeAssay.createdAt,
            isInspectorVerified: activeAssay.isInspectorVerified,
          }
        : null,
      qualityReportHistoryCount: ord.qualityAssays.length,
      latestTransaction: latestTx
        ? {
            id: latestTx.id,
            checkoutRef: latestTx.checkoutRef,
            gatewayOrderId: latestTx.gatewayOrderId,
            gatewayPaymentId: latestTx.gatewayPaymentId,
            amount: latestTx.amount,
            status: latestTx.status,
            paymentMethod: latestTx.paymentMethod,
            failureReason: latestTx.failureReason,
            verifiedAt: latestTx.verifiedAt,
          }
        : null,
      latestDispute: latestDispute
        ? {
            id: latestDispute.id,
            ticketNumber: latestDispute.ticketNumber,
            category: latestDispute.category,
            status: latestDispute.status,
            createdAt: latestDispute.createdAt,
          }
        : null,
    };
  });
}

/**
 * 2. Get Detailed Quality Report for Buyer Order Review
 */
async function getOrderQualityReportForBuyer(buyerUserId, directOrderId, { reportId = null } = {}) {
  const buyer = await resolveBuyerProfile(buyerUserId);

  const order = await prisma.directOrder.findUnique({
    where: { id: directOrderId },
    include: {
      listing: true,
      farmer: { include: { user: { select: { id: true, name: true } } } },
      fpo: true,
      disputeTickets: { orderBy: { createdAt: 'desc' } },
      paymentTransactions: { orderBy: { createdAt: 'desc' }, take: 3 },
      qualityAssays: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (!order) throw new NotFoundError('Order not found.');
  if (order.buyerId !== buyer.id) {
    throw new AuthorizationError('You do not have permission to view quality reports for this order.');
  }
  if (!ELIGIBLE_PHASE4_STATUSES.includes(order.status)) {
    const postPhase4Statuses = [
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
    ];
    const msg = postPhase4Statuses.includes(order.status)
      ? `Quality report review is closed because order status is already ${order.status}.`
      : `Quality report review is unavailable while order status is ${order.status}. Agreement must be confirmed first.`;
    throw new ConflictError(msg);
  }

  let assay = null;
  if (reportId) {
    assay = await prisma.qualityAssay.findUnique({ where: { id: reportId } });
    if (!assay) throw new NotFoundError('Requested quality report was not found.');
    if (assay.directOrderId !== order.id) {
      throw new ConflictError('Quality report does not belong to this order.');
    }
    if (assay.isSuperseded || (order.qualityReportId && assay.id !== order.qualityReportId)) {
      throw new ConflictError('This quality report has been superseded by a newer report.');
    }
  } else {
    assay = order.qualityReportId
      ? await prisma.qualityAssay.findUnique({ where: { id: order.qualityReportId } })
      : order.qualityAssays.find((a) => !a.isSuperseded);
  }

  if (!assay) {
    throw new NotFoundError('No farm-gate quality report has been submitted for this order yet.');
  }
  if (assay.directOrderId !== order.id) {
    throw new ConflictError('Quality report order mismatch detected.');
  }
  if (assay.isSuperseded) {
    throw new ConflictError('Quality report is outdated/superseded.');
  }

  // Transition QUALITY_REPORT_SUBMITTED -> QUALITY_UNDER_REVIEW cleanly on inspection open
  let freshOrder = order;
  if (order.status === 'QUALITY_REPORT_SUBMITTED') {
    freshOrder = await prisma.directOrder.update({
      where: { id: order.id },
      data: { status: 'QUALITY_UNDER_REVIEW' },
      include: {
        listing: true,
        farmer: { include: { user: { select: { id: true, name: true } } } },
        fpo: true,
      },
    });
  }

  const pricing = await calculateVerifiedPricing(freshOrder, freshOrder.listing, assay);
  const formatted = formatQualityAssayResponse(assay, freshOrder, pricing);
  const latestDispute = order.disputeTickets?.[0] || null;
  const latestTx = order.paymentTransactions?.[0] || null;

  return {
    ...formatted,
    latestDispute: latestDispute
      ? {
          id: latestDispute.id,
          ticketNumber: latestDispute.ticketNumber,
          category: latestDispute.category,
          description: latestDispute.description,
          status: latestDispute.status,
          createdAt: latestDispute.createdAt,
        }
      : null,
    latestTransaction: latestTx
      ? {
          id: latestTx.id,
          checkoutRef: latestTx.checkoutRef,
          gatewayOrderId: latestTx.gatewayOrderId,
          gatewayPaymentId: latestTx.gatewayPaymentId,
          amount: latestTx.amount,
          status: latestTx.status,
          paymentMethod: latestTx.paymentMethod,
          failureReason: latestTx.failureReason,
          verifiedAt: latestTx.verifiedAt,
        }
      : null,
  };
}

/**
 * 3. Approve Quality Report & Initialize Escrow Payment Transaction (Authoritative Server Calc)
 */
async function approveQualityAndInitiateEscrow(
  buyerUserId,
  directOrderId,
  { qualityReportId, paymentMethod = 'ESCROW', idempotencyKey = null, confirmApproval = false } = {},
) {
  if (!confirmApproval) {
    throw new ValidationError('Explicit buyer confirmation is required before initiating escrow payment.');
  }

  const buyer = await resolveBuyerProfile(buyerUserId);

  const order = await prisma.directOrder.findUnique({
    where: { id: directOrderId },
    include: {
      listing: true,
      farmer: { include: { user: { select: { id: true, name: true } } } },
      fpo: true,
      disputeTickets: {
        where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } },
      },
    },
  });

  if (!order) throw new NotFoundError('Order not found.');
  if (order.buyerId !== buyer.id) {
    throw new AuthorizationError('You do not have permission to approve quality for this order.');
  }
  if (!ELIGIBLE_PHASE4_STATUSES.includes(order.status)) {
    throw new ConflictError(`Cannot approve quality before Phase 3 agreement confirmation (current status: ${order.status}).`);
  }
  if (order.status === 'DISPUTED' || order.status === 'QUALITY_REJECTED' || order.disputeTickets.length > 0) {
    throw new ConflictError('Cannot approve quality or fund escrow while an active quality dispute exists on this order.');
  }
  if (order.status === 'ESCROW_FUNDED' || order.escrowStatus === 'ESCROW_HELD') {
    throw new ConflictError('Quality is already approved and escrow is already funded for this order.');
  }

  const targetReportId = qualityReportId || order.qualityReportId;
  if (!targetReportId) {
    throw new NotFoundError('No valid quality report found for this order.');
  }

  const assay = await prisma.qualityAssay.findUnique({ where: { id: targetReportId } });
  if (!assay) {
    throw new NotFoundError('Quality report not found.');
  }
  if (assay.directOrderId !== order.id) {
    throw new ConflictError('Quality report does not belong to this order.');
  }
  if (assay.isSuperseded || (order.qualityReportId && assay.id !== order.qualityReportId)) {
    throw new ConflictError('Cannot approve an outdated or superseded quality report.');
  }

  // Server-authoritative verified grade price calculation & conflict validation
  const pricing = await calculateVerifiedPricing(order, order.listing, assay);
  if (pricing.missingGradePrice) {
    throw new ValidationError(pricing.missingPriceMessage);
  }
  if (pricing.priceConflict || !pricing.canApprove) {
    throw new ConflictError(pricing.priceConflictReason || 'Quality grade pricing conflicts with agreed contract terms.');
  }

  // Idempotency by caller key
  if (idempotencyKey) {
    const existingKeyTx = await prisma.paymentTransaction.findUnique({
      where: { idempotencyKey },
    });
    if (existingKeyTx) {
      if (existingKeyTx.directOrderId !== order.id || existingKeyTx.buyerId !== buyer.id) {
        throw new ConflictError('Idempotency key belongs to a different transaction.');
      }
      return {
        idempotentReplay: true,
        transactionId: existingKeyTx.id,
        checkoutRef: existingKeyTx.checkoutRef,
        gatewayOrderId: existingKeyTx.gatewayOrderId,
        gateway: paymentGateway.isLive ? 'Razorpay' : 'Razorpay_Sandbox',
        keyId: paymentGateway.keyId,
        amount: existingKeyTx.amount,
        currency: existingKeyTx.currency,
        status: existingKeyTx.status,
        pricing,
        orderStatus: order.status,
        escrowStatus: order.escrowStatus,
      };
    }
  }

  // Check if a pending/active PaymentTransaction for this same amount & order already exists -> prevent duplicate payment init
  const existingPendingTx = await prisma.paymentTransaction.findFirst({
    where: {
      directOrderId: order.id,
      buyerId: buyer.id,
      status: { in: ['CREATED', 'PENDING', 'PROCESSING'] },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (existingPendingTx && Math.abs(existingPendingTx.amount - pricing.finalPayableAmount) <= 0.01) {
    return {
      idempotentReplay: true,
      transactionId: existingPendingTx.id,
      checkoutRef: existingPendingTx.checkoutRef,
      gatewayOrderId: existingPendingTx.gatewayOrderId,
      gateway: paymentGateway.isLive ? 'Razorpay' : 'Razorpay_Sandbox',
      keyId: paymentGateway.keyId,
      amount: existingPendingTx.amount,
      currency: existingPendingTx.currency,
      status: existingPendingTx.status,
      pricing,
      orderStatus: order.status,
      escrowStatus: order.escrowStatus,
    };
  }

  const checkoutRef = `ESC-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const gatewayOrder = await paymentGateway.createPaymentOrder({
    amount: pricing.finalPayableAmount,
    currency: 'INR',
    receipt: checkoutRef,
    notes: {
      directOrderId: order.id,
      requestNumber: order.requestNumber,
      qualityReportId: assay.id,
      certificateCode: assay.certificateCode,
      verifiedGrade: pricing.verifiedGrade,
    },
  });

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id, status, "escrowStatus" FROM "DirectOrder" WHERE id = ${order.id} FOR UPDATE`;
    const lockedOrder = await tx.directOrder.findUnique({ where: { id: order.id } });
    if (lockedOrder.status === 'ESCROW_FUNDED' || lockedOrder.escrowStatus === 'ESCROW_HELD') {
      throw new ConflictError('Escrow has already been funded for this order.');
    }
    if (lockedOrder.status === 'DISPUTED' || lockedOrder.status === 'QUALITY_REJECTED') {
      throw new ConflictError('Order is disputed or quality rejected.');
    }

    const txRecord = await tx.paymentTransaction.create({
      data: {
        buyerId: buyer.id,
        directOrderId: order.id,
        idempotencyKey: idempotencyKey || null,
        checkoutRef,
        gatewayOrderId: gatewayOrder.gatewayOrderId,
        amount: pricing.finalPayableAmount,
        currency: 'INR',
        paymentMethod,
        status: 'PENDING',
        breakdownJson: pricing,
        itemsSnapshotJson: [
          {
            directOrderId: order.id,
            listingId: order.listingId,
            cropName: order.cropName,
            verifiedGrade: pricing.verifiedGrade,
            certificateCode: assay.certificateCode,
            quantityKg: pricing.agreedQtyKg,
            quantityInUnit: pricing.agreedQtyInUnit,
            unit: pricing.unit,
            unitPrice: pricing.verifiedUnitPrice,
            produceAmount: pricing.finalProduceAmount,
          },
        ],
        deliveryAddressJson: order.deliveryAddressJson || { text: order.deliveryAddressText || '' },
      },
    });

    await tx.directOrder.update({
      where: { id: order.id },
      data: {
        status: 'ESCROW_PAYMENT_PENDING',
        escrowStatus: 'PENDING',
        escrowTransactionId: txRecord.id,
        escrowAmount: pricing.finalPayableAmount,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: buyerUserId,
        action: 'ESCROW_INITIALIZED',
        entityType: 'DirectOrder',
        entityId: order.id,
        metadata: {
          transactionId: txRecord.id,
          checkoutRef,
          gatewayOrderId: gatewayOrder.gatewayOrderId,
          amount: pricing.finalPayableAmount,
          verifiedGrade: pricing.verifiedGrade,
          certificateCode: assay.certificateCode,
        },
      },
    });

    return txRecord;
  });

  return {
    idempotentReplay: false,
    transactionId: result.id,
    checkoutRef: result.checkoutRef,
    gatewayOrderId: gatewayOrder.gatewayOrderId,
    gateway: gatewayOrder.gateway,
    keyId: gatewayOrder.keyId,
    amount: result.amount,
    currency: result.currency,
    status: result.status,
    isLiveGateway: paymentGateway.isLive,
    pricing,
    orderStatus: 'ESCROW_PAYMENT_PENDING',
    escrowStatus: 'PENDING',
  };
}

/**
 * 4. Verify & Confirm Escrow Payment (Strict HMAC Verification — No Client Trust)
 */
async function verifyDirectOrderEscrowPayment(
  buyerUserId,
  directOrderId,
  { transactionId, gatewayOrderId, gatewayPaymentId, gatewaySignature, outcome } = {},
) {
  const buyer = await resolveBuyerProfile(buyerUserId);

  const order = await prisma.directOrder.findUnique({
    where: { id: directOrderId },
    include: {
      farmer: { include: { user: { select: { id: true, name: true } } } },
    },
  });
  if (!order) throw new NotFoundError('Order not found.');
  if (order.buyerId !== buyer.id) {
    throw new AuthorizationError('You do not have permission to verify payment for this order.');
  }

  const txRecord = await prisma.paymentTransaction.findUnique({ where: { id: transactionId } });
  if (!txRecord || txRecord.buyerId !== buyer.id || txRecord.directOrderId !== order.id) {
    throw new NotFoundError('Escrow payment transaction not found for this order.');
  }

  if (txRecord.status === 'SUCCESS' && order.escrowStatus === 'ESCROW_HELD') {
    return {
      verified: true,
      alreadyVerified: true,
      transaction: txRecord,
      escrowStatus: order.escrowStatus,
      orderStatus: order.status,
    };
  }

  if (order.status === 'DISPUTED' || order.status === 'QUALITY_REJECTED') {
    throw new ConflictError('Cannot confirm escrow funding on a disputed or quality-rejected order.');
  }

  const normalizedOutcome = String(outcome || '').toUpperCase();
  if (normalizedOutcome === 'CANCEL') {
    const now = new Date();
    const cancelledTx = await prisma.$transaction(async (tx) => {
      const updatedTx = await tx.paymentTransaction.update({
        where: { id: txRecord.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: now,
          failureReason: 'Payment cancelled by buyer',
        },
      });
      await tx.directOrder.update({
        where: { id: order.id },
        data: {
          status: 'QUALITY_UNDER_REVIEW',
          escrowStatus: 'UNFUNDED',
        },
      });
      return updatedTx;
    });

    return {
      verified: false,
      cancelled: true,
      message: 'Escrow payment cancelled. You can retry payment or review the quality report again.',
      transaction: cancelledTx,
      escrowStatus: 'UNFUNDED',
      orderStatus: 'QUALITY_UNDER_REVIEW',
    };
  }

  // Strict HMAC cryptographic signature verification
  const expectedOrderId = gatewayOrderId || txRecord.gatewayOrderId;
  const isValidSignature = paymentGateway.verifyPaymentSignature({
    orderId: expectedOrderId,
    paymentId: gatewayPaymentId,
    signature: gatewaySignature,
  });

  if (!isValidSignature) {
    const failedTx = await prisma.$transaction(async (tx) => {
      const fTx = await tx.paymentTransaction.update({
        where: { id: txRecord.id },
        data: {
          status: 'FAILED',
          gatewayPaymentId: gatewayPaymentId || null,
          failureReason: 'Gateway HMAC-SHA256 signature verification failed or payment declined.',
        },
      });
      await tx.directOrder.update({
        where: { id: order.id },
        data: {
          status: 'QUALITY_UNDER_REVIEW',
          escrowStatus: 'UNFUNDED',
        },
      });
      return fTx;
    });

    const err = new ValidationError('Payment signature verification failed. Escrow remains unfunded.');
    err.transaction = failedTx;
    throw err;
  }

  const now = new Date();
  const pricingJson = txRecord.breakdownJson && typeof txRecord.breakdownJson === 'object' ? txRecord.breakdownJson : {};

  const finalized = await prisma.$transaction(async (tx) => {
    const updatedTx = await tx.paymentTransaction.update({
      where: { id: txRecord.id },
      data: {
        status: 'SUCCESS',
        gatewayPaymentId,
        gatewaySignature,
        verifiedAt: now,
      },
    });

    const updatedOrder = await tx.directOrder.update({
      where: { id: order.id },
      data: {
        status: 'ESCROW_FUNDED',
        escrowStatus: 'ESCROW_HELD',
        buyerQualityDecision: 'APPROVED',
        buyerQualityDecisionAt: now,
        escrowTransactionId: updatedTx.id,
        escrowAmount: updatedTx.amount,
        escrowFundedAt: now,
        negotiatedGrade: pricingJson.verifiedGrade || order.negotiatedGrade,
        lockedUnitPrice: pricingJson.verifiedUnitPrice ?? order.lockedUnitPrice,
        lockedTotalAmount: pricingJson.finalProduceAmount ?? order.lockedTotalAmount,
        ...(pricingJson.logisticsCharges != null ? { logisticsCharges: Number(pricingJson.logisticsCharges) } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        userId: buyerUserId,
        action: 'QUALITY_APPROVED_BY_BUYER',
        entityType: 'DirectOrder',
        entityId: order.id,
        metadata: {
          qualityReportId: order.qualityReportId,
          transactionId: updatedTx.id,
          escrowAmount: updatedTx.amount,
        },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: buyerUserId,
        action: 'ESCROW_HELD',
        entityType: 'DirectOrder',
        entityId: order.id,
        metadata: {
          transactionId: updatedTx.id,
          gatewayPaymentId,
          escrowAmount: updatedTx.amount,
        },
      },
    });

    return { updatedTx, updatedOrder };
  });

  // Notify Buyer & Farmer (escrow held — NO payout release here)
  setImmediate(() => {
    notificationService
      .createNotification({
        userId: buyerUserId,
        type: 'PAYMENT',
        title: `Payment Secured in Escrow (${order.requestNumber})`,
        message: `₹${finalized.updatedTx.amount} secured in SasyaVahini Escrow (Ref: ${finalized.updatedTx.gatewayPaymentId || finalized.updatedTx.checkoutRef}). Order is eligible for dispatch.`,
        metadata: { directOrderId: order.id, transactionId: finalized.updatedTx.id, escrowStatus: 'ESCROW_HELD' },
      })
      .catch(() => {});

    if (order.farmer?.userId) {
      notificationService
        .createNotification({
          userId: order.farmer.userId,
          type: 'PAYMENT',
          title: `Escrow Funded by Buyer (${order.requestNumber})`,
          message: `Buyer approved quality and secured ₹${finalized.updatedTx.amount} in escrow for ${order.cropName}.`,
          metadata: { directOrderId: order.id, transactionId: finalized.updatedTx.id, escrowStatus: 'ESCROW_HELD' },
        })
        .catch(() => {});
    }
  });

  return {
    verified: true,
    alreadyVerified: false,
    message: 'Payment Secured in Escrow. Funds are held safely until delivery verification.',
    transaction: finalized.updatedTx,
    escrowStatus: finalized.updatedOrder.escrowStatus,
    orderStatus: finalized.updatedOrder.status,
    escrowAmount: finalized.updatedOrder.escrowAmount,
    escrowFundedAt: finalized.updatedOrder.escrowFundedAt,
  };
}

/**
 * Sandbox Gateway Simulator Endpoint Handler (Disabled when PAYMENT_GATEWAY_MODE=live)
 * Keeps HMAC secret purely server-side while letting Sandbox UI trigger Success, Fail, or Cancel.
 */
async function sandboxAuthorizeEscrowPayment(buyerUserId, directOrderId, { transactionId, action = 'SUCCESS' } = {}) {
  if (paymentGateway.isLive) {
    throw new AuthorizationError('Sandbox gateway simulation is disabled in live payment mode.');
  }

  const normalizedAction = String(action || 'SUCCESS').toUpperCase();
  if (normalizedAction === 'CANCEL') {
    return verifyDirectOrderEscrowPayment(buyerUserId, directOrderId, {
      transactionId,
      outcome: 'CANCEL',
    });
  }

  const txRecord = await prisma.paymentTransaction.findUnique({ where: { id: transactionId } });
  if (!txRecord || txRecord.directOrderId !== directOrderId) {
    throw new NotFoundError('Escrow payment transaction not found.');
  }

  const paymentId = `pay_sbox_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  if (normalizedAction === 'FAIL') {
    return verifyDirectOrderEscrowPayment(buyerUserId, directOrderId, {
      transactionId,
      gatewayOrderId: txRecord.gatewayOrderId,
      gatewayPaymentId: paymentId,
      gatewaySignature: 'invalid_sandbox_bank_declined_signature',
    });
  }

  const validSig = paymentGateway.generateSandboxSignature(txRecord.gatewayOrderId, paymentId);
  return verifyDirectOrderEscrowPayment(buyerUserId, directOrderId, {
    transactionId,
    gatewayOrderId: txRecord.gatewayOrderId,
    gatewayPaymentId: paymentId,
    gatewaySignature: validSig,
  });
}

/**
 * Get Current Escrow & Payment Transaction Status for Buyer Order
 */
async function getDirectOrderEscrowStatus(buyerUserId, directOrderId) {
  const buyer = await resolveBuyerProfile(buyerUserId);
  const order = await prisma.directOrder.findUnique({
    where: { id: directOrderId },
    include: {
      paymentTransactions: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });
  if (!order) throw new NotFoundError('Order not found.');
  if (order.buyerId !== buyer.id) {
    throw new AuthorizationError('Unauthorized access to escrow status.');
  }

  const latestTx = order.paymentTransactions[0] || null;
  return {
    orderId: order.id,
    requestNumber: order.requestNumber,
    orderStatus: order.status,
    escrowStatus: order.escrowStatus || 'UNFUNDED',
    escrowAmount: order.escrowAmount,
    escrowFundedAt: order.escrowFundedAt,
    escrowTransactionId: order.escrowTransactionId,
    latestTransaction: latestTx,
    transactions: order.paymentTransactions,
  };
}

/**
 * 5. Reject Quality & Raise Dispute (With Escrow Protection & Duplicate Guard)
 */
async function raiseDirectOrderDispute(
  buyerUserId,
  directOrderId,
  { qualityReportId = null, category, description, evidenceUrls = [] } = {},
) {
  const trimmedDesc = String(description || '').trim();
  if (!trimmedDesc || trimmedDesc.length < 10) {
    throw new ValidationError('Please provide a detailed description of the quality concern (minimum 10 characters).');
  }

  const buyer = await resolveBuyerProfile(buyerUserId);
  const order = await prisma.directOrder.findUnique({
    where: { id: directOrderId },
    include: {
      farmer: { include: { user: { select: { id: true, name: true } } } },
      disputeTickets: {
        where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } },
      },
    },
  });

  if (!order) throw new NotFoundError('Order not found.');
  if (order.buyerId !== buyer.id) {
    throw new AuthorizationError('You do not have permission to raise a dispute on this order.');
  }
  if (!ELIGIBLE_PHASE4_STATUSES.includes(order.status)) {
    throw new ConflictError(`Quality dispute can only be raised after agreement confirmation and inspection (current status: ${order.status}).`);
  }
  if (order.disputeTickets.length > 0 || order.status === 'DISPUTED') {
    throw new ConflictError('An active quality dispute already exists for this order.');
  }

  const linkedReportId = qualityReportId || order.qualityReportId;
  if (!linkedReportId) {
    throw new NotFoundError('Cannot raise quality dispute without an associated quality report.');
  }
  const assay = await prisma.qualityAssay.findUnique({ where: { id: linkedReportId } });
  if (!assay || assay.directOrderId !== order.id) {
    throw new ConflictError('Specified quality report does not belong to this order.');
  }

  const now = new Date();
  const ticketNumber = generateTicketNumber('SV-DSP');
  const nextEscrowSnapshot = order.escrowStatus === 'ESCROW_HELD' ? 'DISPUTE_FROZEN' : 'UNFUNDED';

  const result = await prisma.$transaction(async (tx) => {
    const ticket = await tx.disputeTicket.create({
      data: {
        ticketNumber,
        directOrderId: order.id,
        qualityAssayId: assay.id,
        raisedByUserId: buyerUserId,
        againstUserId: order.farmer?.userId || order.farmerId,
        category,
        description: trimmedDesc,
        evidenceUrls: Array.isArray(evidenceUrls) ? evidenceUrls : [],
        status: 'OPEN',
        escrowSnapshotStatus: nextEscrowSnapshot,
      },
    });

    // Cancel any unverified pending escrow payment transactions so rejected quality cannot later auto-fund
    await tx.paymentTransaction.updateMany({
      where: {
        directOrderId: order.id,
        status: { in: ['CREATED', 'PENDING', 'PROCESSING'] },
      },
      data: {
        status: 'CANCELLED',
        cancelledAt: now,
        failureReason: `Order quality rejected & dispute ${ticketNumber} raised.`,
      },
    });

    await tx.directOrder.update({
      where: { id: order.id },
      data: {
        status: 'DISPUTED',
        buyerQualityDecision: 'REJECTED',
        buyerQualityDecisionAt: now,
        escrowStatus: nextEscrowSnapshot,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: buyerUserId,
        action: 'QUALITY_REJECTED_BY_BUYER',
        entityType: 'DirectOrder',
        entityId: order.id,
        metadata: { qualityAssayId: assay.id, category, ticketNumber },
      },
    });

    await tx.auditLog.create({
      data: {
        userId: buyerUserId,
        action: 'DISPUTE_RAISED',
        entityType: 'DisputeTicket',
        entityId: ticket.id,
        metadata: {
          directOrderId: order.id,
          qualityAssayId: assay.id,
          category,
          ticketNumber,
          escrowSnapshotStatus: nextEscrowSnapshot,
        },
      },
    });

    return ticket;
  });

  // Notify Farmer and Admin users via NotificationService
  setImmediate(async () => {
    try {
      if (order.farmer?.userId) {
        await notificationService.createNotification({
          userId: order.farmer.userId,
          type: 'ALERT',
          title: `Quality Dispute Raised (${ticketNumber})`,
          message: `Buyer rejected quality report ${assay.certificateCode} for ${order.cropName} (${category}). Reason: ${trimmedDesc.slice(0, 120)}`,
          metadata: { directOrderId: order.id, disputeId: result.id, ticketNumber },
        });
      }
      const admins = await prisma.user.findMany({
        where: { role: 'ADMIN', status: 'ACTIVE' },
        select: { id: true },
        take: 5,
      });
      for (const adminUser of admins) {
        await notificationService.createNotification({
          userId: adminUser.id,
          type: 'ALERT',
          title: `New Quality Dispute ${ticketNumber} (${order.requestNumber})`,
          message: `Category: ${category}. Report: ${assay.certificateCode}. Escrow safeguard: ${nextEscrowSnapshot}.`,
          metadata: { directOrderId: order.id, disputeId: result.id, ticketNumber },
        });
      }
    } catch (err) {
      logger.warn('Dispute notification dispatch error:', err.message);
    }
  });

  return result;
}

/**
 * 6. Retrieve Buyer Dispute Status for Order
 */
async function getBuyerDisputeStatus(buyerUserId, directOrderId) {
  const buyer = await resolveBuyerProfile(buyerUserId);
  const order = await prisma.directOrder.findUnique({
    where: { id: directOrderId },
    include: {
      disputeTickets: {
        include: { qualityAssay: true },
        orderBy: { createdAt: 'desc' },
      },
    },
  });
  if (!order) throw new NotFoundError('Order not found.');
  if (order.buyerId !== buyer.id) {
    throw new AuthorizationError('Unauthorized access to dispute records.');
  }
  return order.disputeTickets;
}

module.exports = {
  submitQualityAssayForOrder,
  listBuyerQualityReviewOrders,
  getOrderQualityReportForBuyer,
  calculateVerifiedPricing,
  approveQualityAndInitiateEscrow,
  verifyDirectOrderEscrowPayment,
  sandboxAuthorizeEscrowPayment,
  getDirectOrderEscrowStatus,
  raiseDirectOrderDispute,
  getBuyerDisputeStatus,
  resolveAuthoritativePlatformFeePct,
};
