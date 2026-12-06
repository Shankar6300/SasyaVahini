/**
 * SasyaVahini — Quality Assaying & Visual Inspection Service (Phase 8)
 *
 * Implements scientific quality grading at the farm gate and FPO collection center.
 * Evaluates physical parameters (moisture, foreign matter, size uniformity, color maturity, defect rate),
 * assigns verifiable quality grades (GRADE_A, GRADE_B, GRADE_C), computes fair price adjustment factors,
 * produces tamper-evident digital inspection certificates with farmer traceability,
 * and maintains atomic transactional integrity with the ProduceLot inventory ledger.
 *
 * Owner: Member 2 (Farmer & FPO Portals)
 */

const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { ConflictError, NotFoundError, AuthorizationError } = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * Standard Scientific Quality Thresholds for Produce Assaying
 *
 * Grade A (Premium Export / Supermarket Quality):
 * - Moisture <= 12.0%
 * - Foreign Matter <= 1.0%
 * - Defect Rate <= 2.0%
 * - Size Uniformity Score >= 80
 * - Color / Maturity Score >= 80
 * - Price Adjustment Factor: 1.00 (Standard benchmark)
 *
 * Grade B (Fair Commercial Trade Quality):
 * - Moisture <= 15.0%
 * - Foreign Matter <= 3.0%
 * - Defect Rate <= 5.0%
 * - Size Uniformity Score >= 65
 * - Color / Maturity Score >= 65
 * - Price Adjustment Factor: 0.90 (10% standard reduction)
 *
 * Grade C (Processing / Distressed Quality):
 * - Moisture > 15.0% OR Foreign Matter > 3.0% OR Defect Rate > 5.0% OR Uniformity < 65 OR Maturity < 65
 * - Price Adjustment Factor: 0.78 (22% standard discount)
 */
function calculateQualityGrade(metrics) {
  const moisture = Number(metrics.moisturePercent);
  const foreignMatter = Number(metrics.foreignMatterPercent);
  const defectRate = Number(metrics.defectRatePercent);
  const sizeUniformity = Number(metrics.sizeUniformityScore);
  const colorMaturity = Number(metrics.colorMaturityScore);

  // Check Grade A
  const isGradeA =
    moisture <= 12.0 &&
    foreignMatter <= 1.0 &&
    defectRate <= 2.0 &&
    sizeUniformity >= 80 &&
    colorMaturity >= 80;

  if (isGradeA) {
    return {
      assignedGrade: 'GRADE_A',
      priceAdjustmentFactor: 1.00,
      reason: 'Exceeds Grade A scientific standards across moisture, purity, defect tolerance, and uniformity.'
    };
  }

  // Check Grade B
  const isGradeB =
    moisture <= 15.0 &&
    foreignMatter <= 3.0 &&
    defectRate <= 5.0 &&
    sizeUniformity >= 65 &&
    colorMaturity >= 65;

  if (isGradeB) {
    return {
      assignedGrade: 'GRADE_B',
      priceAdjustmentFactor: 0.90,
      reason: 'Meets Grade B fair commercial trade standards with acceptable physical tolerances.'
    };
  }

  // Fallback to Grade C
  return {
    assignedGrade: 'GRADE_C',
    priceAdjustmentFactor: 0.78,
    reason: 'Sub-optimal physical parameters (excess moisture, foreign matter, defects, or low uniformity); classified as Grade C.'
  };
}

/**
 * Generate a cryptographically unique certificate code
 * Format: CERT-YYYY-XXXXXX (e.g. CERT-2026-9E4B2F)
 */
function generateCertificateCode() {
  const year = new Date().getFullYear();
  const hex = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CERT-${year}-${hex}`;
}

/**
 * Submit scientific quality assay for a consolidated produce lot.
 * Updates lot grade and price according to the price adjustment factor.
 * Enforces HTTP 409 Conflict if lot is already ALLOCATED or FULFILLED.
 */
async function recordLotQualityAssay({ lotId, fpoId, assayedByUserId, assayData }) {
  const lot = await prisma.produceLot.findUnique({
    where: { id: lotId },
    include: {
      fpo: {
        select: { id: true, fpoName: true, registrationNo: true, state: true, district: true, address: true }
      },
      contributions: {
        include: {
          farmer: {
            include: {
              user: { select: { id: true, name: true, phone: true } }
            }
          },
          listing: true
        }
      }
    }
  });

  if (!lot || lot.fpoId !== fpoId) {
    throw new NotFoundError('Produce lot not found in your organization.');
  }

  // Invariant Guard: If lot is already allocated or fulfilled or shipped, assay cannot be retroactively applied
  const nonModifiableStatuses = ['ALLOCATED', 'FULFILLED', 'SHIPPED', 'CANCELLED'];
  if (nonModifiableStatuses.includes(lot.status)) {
    throw new ConflictError(
      `Cannot record quality assay for a lot that is already ${lot.status.toLowerCase()}. Quality grading must be finalized prior to buyer order allocation.`
    );
  }

  // Determine scientific grade and price adjustment
  const { assignedGrade, priceAdjustmentFactor, reason } = calculateQualityGrade(assayData);
  const previousGrade = lot.qualityGrade;

  // Generate unique certificate code
  const certificateCode = generateCertificateCode();

  // Calculate adjusted weighted average price per kg
  const basePrice = lot.weightedAvgPricePerKg;
  const newPricePerKg = Math.round(basePrice * priceAdjustmentFactor * 100) / 100;

  const [assay, updatedLot] = await prisma.$transaction(async (tx) => {
    // 1. Create QualityAssay record
    const createdAssay = await tx.qualityAssay.create({
      data: {
        produceLotId: lot.id,
        assayedByUserId,
        assayerRole: assayData.assayerRole || 'SELF_FPO',
        moisturePercent: assayData.moisturePercent,
        foreignMatterPercent: assayData.foreignMatterPercent,
        sizeUniformityScore: parseInt(assayData.sizeUniformityScore, 10),
        colorMaturityScore: parseInt(assayData.colorMaturityScore, 10),
        defectRatePercent: assayData.defectRatePercent,
        assignedGrade,
        previousGrade,
        priceAdjustmentFactor,
        certificateCode,
        photoUrls: Array.isArray(assayData.photoUrls) ? assayData.photoUrls : [],
        inspectorNotes: assayData.inspectorNotes || null,
        assayedAt: new Date()
      },
      include: {
        assayedByUser: {
          select: { id: true, name: true, email: true, phone: true, role: true }
        }
      }
    });

    // 2. Update ProduceLot state, grade, and price
    const lotUpdate = await tx.produceLot.update({
      where: { id: lot.id },
      data: {
        qualityGrade: assignedGrade,
        weightedAvgPricePerKg: newPricePerKg,
        status: 'TESTED'
      }
    });

    // 3. Record AuditLog
    await tx.auditLog.create({
      data: {
        userId: assayedByUserId,
        action: 'ASSAY_CREATED',
        entityType: 'ProduceLot',
        entityId: lot.id,
        metadata: {
          assayId: createdAssay.id,
          certificateCode,
          assignedGrade,
          previousGrade,
          priceAdjustmentFactor,
          previousPrice: basePrice,
          newPrice: newPricePerKg,
          reason
        }
      }
    });

    return [createdAssay, lotUpdate];
  });

  logger.info(`[QualityAssay] Lot ${lot.lotNumber} assayed: ${assignedGrade} (Factor: ${priceAdjustmentFactor}). New Price: ₹${newPricePerKg}/kg. Cert: ${certificateCode}`);

  return {
    assay: {
      ...assay,
      moisturePercent: Number(assay.moisturePercent),
      foreignMatterPercent: Number(assay.foreignMatterPercent),
      defectRatePercent: Number(assay.defectRatePercent),
      priceAdjustmentFactor: Number(assay.priceAdjustmentFactor)
    },
    updatedLot,
    evaluation: {
      assignedGrade,
      previousGrade,
      priceAdjustmentFactor,
      previousPrice: basePrice,
      newPrice: newPricePerKg,
      reason
    }
  };
}

/**
 * Retrieve all quality assays recorded for a produce lot.
 */
async function getLotQualityAssays(lotId, fpoId) {
  const lot = await prisma.produceLot.findUnique({
    where: { id: lotId },
    select: { id: true, fpoId: true, lotNumber: true, cropName: true, status: true }
  });

  if (!lot || lot.fpoId !== fpoId) {
    throw new NotFoundError('Produce lot not found in your organization.');
  }

  const assays = await prisma.qualityAssay.findMany({
    where: { produceLotId: lotId },
    include: {
      assayedByUser: {
        select: { id: true, name: true, email: true, phone: true, role: true }
      }
    },
    orderBy: { assayedAt: 'desc' }
  });

  return assays.map((a) => ({
    ...a,
    moisturePercent: Number(a.moisturePercent),
    foreignMatterPercent: Number(a.foreignMatterPercent),
    defectRatePercent: Number(a.defectRatePercent),
    priceAdjustmentFactor: Number(a.priceAdjustmentFactor)
  }));
}

/**
 * Build a structured, high-trust digital inspection certificate payload
 * with full provenance, lab readings, inspector credentials, and contributing farmer traceability.
 */
async function getLotInspectionCertificate(lotId, fpoId) {
  const lot = await prisma.produceLot.findUnique({
    where: { id: lotId },
    include: {
      fpo: {
        include: {
          user: { select: { id: true, name: true, phone: true, email: true } }
        }
      },
      contributions: {
        include: {
          farmer: {
            include: {
              user: { select: { id: true, name: true, phone: true } }
            }
          },
          listing: {
            select: { id: true, harvestDate: true, cropName: true, village: true, district: true, state: true }
          }
        }
      },
      qualityAssays: {
        include: {
          assayedByUser: {
            select: { id: true, name: true, email: true, phone: true, role: true }
          }
        },
        orderBy: { assayedAt: 'desc' },
        take: 1
      }
    }
  });

  if (!lot || lot.fpoId !== fpoId) {
    throw new NotFoundError('Produce lot not found in your organization.');
  }

  const latestAssay = lot.qualityAssays[0];
  if (!latestAssay) {
    throw new NotFoundError('No quality assay record found for this produce lot.');
  }

  // Contributing farmers summary
  const contributingFarmers = lot.contributions.map((c) => {
    const sharePct = lot.totalQuantityKg > 0
      ? Math.round((c.allocatedQtyKg / lot.totalQuantityKg) * 1000) / 10
      : 0;
    return {
      contributionId: c.id,
      farmerId: c.farmerId,
      farmerName: c.farmer?.user?.name || 'Member Farmer',
      farmerPhone: c.farmer?.user?.phone || null,
      village: c.farmer?.village || 'Member Cluster',
      allocatedQtyKg: c.allocatedQtyKg,
      agreedPricePerKg: c.agreedPricePerKg,
      sharePercentage: sharePct,
      harvestDate: c.listing?.harvestDate || null
    };
  });

  return {
    certificateCode: latestAssay.certificateCode,
    verificationCode: latestAssay.certificateCode,
    verificationUrl: `/verify/certificate/${latestAssay.certificateCode}`,
    issuedAt: latestAssay.assayedAt,
    fpo: {
      id: lot.fpo.id,
      name: lot.fpo.fpoName,
      registrationNo: lot.fpo.registrationNo,
      state: lot.fpo.state,
      district: lot.fpo.district,
      address: lot.fpo.address,
      contactPerson: lot.fpo.user?.name || null,
      contactPhone: lot.fpo.user?.phone || null
    },
    lot: {
      id: lot.id,
      lotNumber: lot.lotNumber,
      cropName: lot.cropName,
      variety: lot.variety,
      totalQuantityKg: lot.totalQuantityKg,
      availableQuantityKg: lot.availableQuantityKg,
      unit: lot.unit,
      status: lot.status,
      storageLocation: lot.storageLocation,
      weightedAvgPricePerKg: lot.weightedAvgPricePerKg
    },
    assay: {
      id: latestAssay.id,
      assignedGrade: latestAssay.assignedGrade,
      previousGrade: latestAssay.previousGrade,
      priceAdjustmentFactor: Number(latestAssay.priceAdjustmentFactor),
      moisturePercent: Number(latestAssay.moisturePercent),
      foreignMatterPercent: Number(latestAssay.foreignMatterPercent),
      sizeUniformityScore: latestAssay.sizeUniformityScore,
      colorMaturityScore: latestAssay.colorMaturityScore,
      defectRatePercent: Number(latestAssay.defectRatePercent),
      photoUrls: latestAssay.photoUrls,
      inspectorNotes: latestAssay.inspectorNotes,
      assayedAt: latestAssay.assayedAt
    },
    inspector: {
      id: latestAssay.assayedByUser.id,
      name: latestAssay.assayedByUser.name,
      role: latestAssay.assayedByUser.role,
      email: latestAssay.assayedByUser.email
    },
    traceability: {
      contributingFarmersCount: lot.contributions.length,
      contributingFarmers
    }
  };
}

/**
 * Retrieve quality assay and inspection certificate breakdown for a specific member farmer contribution.
 * Protects farmer privacy and isolation: only the contributing farmer can view their own contribution assay.
 */
async function getContributionAssayCertificate(contributionId, farmerUserId) {
  const contribution = await prisma.produceLotContribution.findUnique({
    where: { id: contributionId },
    include: {
      farmer: {
        include: {
          user: { select: { id: true, name: true, phone: true, email: true } }
        }
      },
      listing: {
        select: { id: true, cropName: true, harvestDate: true, village: true, district: true, state: true }
      },
      lot: {
        include: {
          fpo: {
            include: {
              user: { select: { id: true, name: true, phone: true, email: true } }
            }
          },
          qualityAssays: {
            include: {
              assayedByUser: { select: { id: true, name: true, email: true, phone: true, role: true } }
            },
            orderBy: { assayedAt: 'desc' },
            take: 1
          }
        }
      }
    }
  });

  if (!contribution) {
    throw new NotFoundError('Produce contribution record not found.');
  }

  // Tenant / Farmer Authorization Guard: only the contributing farmer or admin can view
  if (contribution.farmer?.userId !== farmerUserId) {
    throw new AuthorizationError('You are not authorized to view quality assay for another farmer\'s contribution.');
  }

  const latestAssay = contribution.lot?.qualityAssays?.[0];

  if (!latestAssay) {
    return {
      status: 'PENDING_ASSAY',
      message: 'Quality assay has not yet been performed on this produce lot.',
      contribution: {
        id: contribution.id,
        lotNumber: contribution.lot?.lotNumber,
        cropName: contribution.lot?.cropName,
        allocatedQtyKg: contribution.allocatedQtyKg,
        agreedPricePerKg: contribution.agreedPricePerKg
      }
    };
  }

  return {
    status: 'ASSAYED',
    certificateCode: latestAssay.certificateCode,
    issuedAt: latestAssay.assayedAt,
    fpo: {
      id: contribution.lot.fpo.id,
      name: contribution.lot.fpo.fpoName,
      registrationNo: contribution.lot.fpo.registrationNo,
      district: contribution.lot.fpo.district,
      state: contribution.lot.fpo.state
    },
    lot: {
      id: contribution.lot.id,
      lotNumber: contribution.lot.lotNumber,
      cropName: contribution.lot.cropName,
      variety: contribution.lot.variety,
      qualityGrade: contribution.lot.qualityGrade,
      status: contribution.lot.status
    },
    contribution: {
      id: contribution.id,
      allocatedQtyKg: contribution.allocatedQtyKg,
      agreedPricePerKg: contribution.agreedPricePerKg,
      payoutAmount: Math.round(contribution.allocatedQtyKg * contribution.agreedPricePerKg)
    },
    assay: {
      id: latestAssay.id,
      assignedGrade: latestAssay.assignedGrade,
      priceAdjustmentFactor: Number(latestAssay.priceAdjustmentFactor),
      moisturePercent: Number(latestAssay.moisturePercent),
      foreignMatterPercent: Number(latestAssay.foreignMatterPercent),
      sizeUniformityScore: latestAssay.sizeUniformityScore,
      colorMaturityScore: latestAssay.colorMaturityScore,
      defectRatePercent: Number(latestAssay.defectRatePercent),
      inspectorNotes: latestAssay.inspectorNotes,
      assayedAt: latestAssay.assayedAt
    },
    inspector: {
      name: latestAssay.assayedByUser.name,
      role: latestAssay.assayedByUser.role
    }
  };
}


/**
 * Record Farm-Gate Quality Assay on Direct Buyer Orders (Member 1 Upgrades)
 *
 * Automatically locks direct order lockedUnitPrice to the farmer's listing 3-tier price:
 * - GRADE_A -> gradeAPrice (or askingPricePerKg)
 * - GRADE_B -> gradeBPrice (or askingPricePerKg * 0.90)
 * - GRADE_C -> gradeCPrice (or askingPricePerKg * 0.78)
 *
 * Gated Invariant: Blocks re-assay with HTTP 409 Conflict if escrow is already held (ESCROW_HELD)
 * or delivery pickup has been released.
 */
async function recordDirectOrderQualityAssay({ orderId, assayedByUserId, userRole, assayData }) {
  const order = await prisma.directOrder.findUnique({
    where: { id: orderId },
    include: {
      listing: true,
      farmer: { include: { user: true } },
      buyer: { include: { user: true } }
    }
  });

  if (!order) {
    throw new NotFoundError('Direct order not found.');
  }

  const isFarmer = order.farmer.userId === assayedByUserId;
  const isBuyer = order.buyer.userId === assayedByUserId;
  const isAdmin = userRole === 'ADMIN';

  if (!isFarmer && !isBuyer && !isAdmin) {
    throw new AuthorizationError('You are not authorized to assay this direct order.');
  }

  // Invariant Guard: Block re-assay once escrow is held or pickup released
  const postEscrowStatuses = ['ESCROW_HELD', 'PICKUP_RELEASED', 'COMPLETED'];
  const postEscrowOrderStatuses = [
    'ESCROW_FUNDED',
    'DELIVERY_PARTNER_REQUESTED',
    'DRIVER_ASSIGNED',
    'PICKUP_SCHEDULED',
    'PICKED_UP',
    'IN_TRANSIT',
    'REACHED_DELIVERY_LOCATION',
    'DELIVERED',
    'COMPLETED'
  ];
  if (postEscrowStatuses.includes(order.escrowStatus) || postEscrowOrderStatuses.includes(order.status)) {
    throw new ConflictError('Cannot re-assay produce once escrow is held or order is released.');
  }

  const isBuyerV2Flow = Boolean(
    order.reservationExpiresAt ||
    order.latestTermsJson ||
    ['AGREEMENT_CONFIRMED', 'QUALITY_REPORT_SUBMITTED', 'QUALITY_UNDER_REVIEW', 'QUALITY_REJECTED'].includes(order.status)
  );
  const assayAllowedStatuses = [
    'ACCEPTED',
    'AGREEMENT_CONFIRMED',
    'QUALITY_REPORT_SUBMITTED',
    'QUALITY_UNDER_REVIEW',
    'QUALITY_REJECTED'
  ];
  if (isBuyerV2Flow && (!assayAllowedStatuses.includes(order.status) || !(order.isAgreedByFarmer && order.isAgreedByBuyer))) {
    throw new ConflictError(
      'Both Farmer and Buyer must confirm final terms in the Discussion Room before submitting the farm-gate quality assay.'
    );
  }

  // Scientific calculation
  const { assignedGrade, priceAdjustmentFactor, reason } = calculateQualityGrade(assayData);
  const previousGrade = order.negotiatedGrade || order.preferredGrade || null;

  // Determine locked unit price: preserve agreed Phase 3 lockedUnitPrice when assayed grade matches negotiated grade;
  // otherwise resolve from produce listing's 3-tier grade prices.
  const listing = order.listing;
  const negotiatedGradeBeforeAssay = order.negotiatedGrade || order.preferredGrade || null;
  const hasAgreedUnitPrice = order.lockedUnitPrice != null && Number(order.lockedUnitPrice) > 0;
  let lockedUnitPrice = null;
  if (hasAgreedUnitPrice && (!negotiatedGradeBeforeAssay || assignedGrade === negotiatedGradeBeforeAssay)) {
    lockedUnitPrice = Number(order.lockedUnitPrice);
  } else if (assignedGrade === 'GRADE_A') {
    lockedUnitPrice = listing.gradeAPrice !== null && listing.gradeAPrice !== undefined
      ? Number(listing.gradeAPrice)
      : Number(listing.askingPricePerKg);
  } else if (assignedGrade === 'GRADE_B') {
    lockedUnitPrice = listing.gradeBPrice !== null && listing.gradeBPrice !== undefined
      ? Number(listing.gradeBPrice)
      : Math.round(Number(listing.askingPricePerKg) * 0.9 * 100) / 100;
  } else {
    // GRADE_C
    lockedUnitPrice = listing.gradeCPrice !== null && listing.gradeCPrice !== undefined
      ? Number(listing.gradeCPrice)
      : Math.round(Number(listing.askingPricePerKg) * 0.78 * 100) / 100;
  }

  const effectiveQtyKg = Number(order.agreedQuantityKg ?? order.quantityKg ?? order.requestedQtyKg ?? order.requestedQty ?? 0);
  const lockedTotalAmount = Math.round(lockedUnitPrice * effectiveQtyKg * 100) / 100;
  const certificateCode = generateCertificateCode();
  const effectiveAssayerRole = assayData.assayerRole || (userRole === 'INSPECTOR' ? 'CERTIFIED_INSPECTOR' : 'SELF_FPO');
  const isInspectorVerified = effectiveAssayerRole === 'CERTIFIED_INSPECTOR' || userRole === 'INSPECTOR' || userRole === 'ADMIN';
  const assayerUser = assayedByUserId === order.farmer.userId
    ? order.farmer.user
    : assayedByUserId === order.buyer.userId
      ? order.buyer.user
      : await prisma.user.findUnique({ where: { id: assayedByUserId }, select: { id: true, name: true, role: true } });
  const inspectorName = assayData.inspectorName
    || assayerUser?.name
    || (isInspectorVerified ? 'Certified Field Grader' : 'Farmer Self-Assay');
  const sizeUniformityScoreInt = parseInt(assayData.sizeUniformityScore, 10);
  const colorMaturityScoreInt = parseInt(assayData.colorMaturityScore, 10);
  const photoUrlsList = Array.isArray(assayData.photoUrls) ? assayData.photoUrls.filter(Boolean) : [];
  let resolvedInspectorId = null;
  if (assayData.inspectorId) {
    const fiById = await prisma.fieldInspector.findUnique({
      where: { id: assayData.inspectorId },
      select: { id: true }
    });
    resolvedInspectorId = fiById?.id || null;
  } else if (assayerUser?.email) {
    const fiByEmail = await prisma.fieldInspector.findFirst({
      where: { email: assayerUser.email },
      select: { id: true }
    });
    resolvedInspectorId = fiByEmail?.id || null;
  }
  const now = new Date();

  const [createdAssay, updatedOrder] = await prisma.$transaction(async (tx) => {
    const priorActive = await tx.qualityAssay.findMany({
      where: { directOrderId: order.id, isSuperseded: false },
      select: { id: true }
    });

    // 1. Create QualityAssay
    const assay = await tx.qualityAssay.create({
      data: {
        directOrderId: order.id,
        assayedByUserId,
        assayerRole: effectiveAssayerRole,
        moisturePercent: Number(assayData.moisturePercent),
        foreignMatterPercent: Number(assayData.foreignMatterPercent),
        sizeUniformityScore: sizeUniformityScoreInt,
        colorMaturityScore: colorMaturityScoreInt,
        defectRatePercent: Number(assayData.defectRatePercent),
        sizeUniformity: assayData.sizeUniformity || `${sizeUniformityScoreInt}/100 uniformity (${colorMaturityScoreInt}/100 maturity)`,
        visualDefects: assayData.visualDefects || `${Number(assayData.defectRatePercent).toFixed(1)}% visual defects observed`,
        assignedGrade,
        previousGrade,
        priceAdjustmentFactor,
        verifiedUnitPrice: lockedUnitPrice,
        certificateCode,
        photoUrls: photoUrlsList,
        evidenceAttachments: photoUrlsList.map((url, idx) => ({ url, label: `Farm-Gate Photo ${idx + 1}` })),
        inspectorNotes: assayData.inspectorNotes || null,
        inspectorId: resolvedInspectorId,
        inspectorName,
        inspectorRole: effectiveAssayerRole,
        isInspectorVerified,
        inspectorVerificationSource: isInspectorVerified ? 'CERTIFIED_INSPECTOR' : 'FARM_GATE_SELF_ASSAY',
        isSuperseded: false,
        inspectedAt: now,
        assayedAt: now
      },
      include: {
        assayedByUser: {
          select: { id: true, name: true, email: true, phone: true, role: true }
        }
      }
    });

    if (priorActive.length > 0) {
      await tx.qualityAssay.updateMany({
        where: { id: { in: priorActive.map(r => r.id) } },
        data: { isSuperseded: true, supersededById: assay.id }
      });
    }

    // 2. Update DirectOrder
    const orderUpdateData = {
      negotiatedGrade: assignedGrade,
      lockedUnitPrice,
      agreedQuantityKg: effectiveQtyKg,
      lockedTotalAmount,
      agreedPriceTotal: lockedTotalAmount,
      qualityReportId: assay.id,
      buyerQualityDecision: null,
      buyerQualityDecisionAt: null
    };
    if (isBuyerV2Flow) {
      orderUpdateData.status = 'QUALITY_REPORT_SUBMITTED';
    }

    const updated = await tx.directOrder.update({
      where: { id: order.id },
      data: orderUpdateData
    });

    // 3. Notify Buyer
    const orderRef = order.directOrderNumber || order.requestNumber || order.id.slice(0, 8);
    await tx.notification.create({
      data: {
        userId: order.buyer.userId,
        type: 'ORDER_UPDATE',
        title: `Farm-Gate Quality Report Uploaded (${orderRef})`,
        body: `Order ${orderRef} was assayed at ${assignedGrade.replace('_', ' ')} (${certificateCode}). Unit price locked at ₹${lockedUnitPrice}/kg (Total ₹${lockedTotalAmount}). Please review and approve.`
      }
    }).catch(e => logger.warn('Notification create error', { error: e.message }));

    return [assay, updated];
  });

  return {
    assay: createdAssay,
    directOrder: updatedOrder,
    gradeDetermination: {
      assignedGrade,
      priceAdjustmentFactor,
      lockedUnitPrice,
      lockedTotalAmount,
      reason
    }
  };
}

async function getDirectOrderQualityAssay(orderId, userId) {
  let order = await prisma.directOrder.findUnique({
    where: { id: orderId },
    include: {
      qualityReport: {
        include: {
          assayedByUser: {
            select: { id: true, name: true, email: true, phone: true, role: true }
          }
        }
      },
      farmer: true,
      buyer: true
    }
  });

  if (!order) {
    order = await prisma.directOrder.findFirst({
      where: { OR: [{ directOrderNumber: orderId }, { requestNumber: orderId }] },
      include: {
        qualityReport: {
          include: {
            assayedByUser: {
              select: { id: true, name: true, email: true, phone: true, role: true }
            }
          }
        },
        farmer: true,
        buyer: true
      }
    });
  }

  if (!order) {
    throw new NotFoundError('Direct order not found.');
  }

  if (!order.qualityReport) {
    throw new NotFoundError('No quality assay certificate found for this direct order.');
  }

  return {
    orderNumber: order.directOrderNumber || order.requestNumber,
    lockedUnitPrice: order.lockedUnitPrice,
    negotiatedGrade: order.negotiatedGrade,
    assay: order.qualityReport
  };
}

module.exports = {
  calculateQualityGrade,
  generateCertificateCode,
  recordLotQualityAssay,
  getLotQualityAssays,
  getLotInspectionCertificate,
  getContributionAssayCertificate,
  recordDirectOrderQualityAssay,
  getDirectOrderQualityAssay
};
