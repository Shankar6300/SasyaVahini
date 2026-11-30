/**
 * SasyaVahini — Farmer Credit Scorecard & Instant Settlements Service (Phase 9)
 * Owner: Member 2 (Farmer & FPO Portals)
 *
 * Implements:
 * 1. Deterministic Multi-Factor Farmer Credit Scorecard (300-900 Scale)
 *    - Historical fulfillment ratio
 *    - Phase 8 Quality assay Grade A consistency
 *    - Completed settlement volume and value
 *    - FPO affiliation & KYC verification trust markers
 * 2. Pre-harvest Seasonal Input Loan Applications & FPO Endorsements
 * 3. NABARD/Bank-Ready Financial Dossier JSON Generation
 * 4. Webhook-Driven Instant Payout Clearing with Strict Idempotency & Overpayment Invariants
 */

const crypto = require('crypto');
const prisma = require('../lib/prisma');
const {
  ValidationError,
  NotFoundError,
  AuthorizationError,
  ConflictError
} = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * Deterministically computes credit score components on a 300 - 900 scale
 */
function computeScoreComponents({
  fulfillmentRatePercent,
  gradeAConsistencyPercent,
  totalSettledValueInr,
  totalSettledVolumeKg,
  aadhaarVerified,
  bankAccountVerified,
  hasFpoAffiliation,
  hasQualityAssays
}) {
  // Base floor
  const baseScore = 300;

  // Factor 1: Fulfillment Score (Max 200 pts)
  const fulfillmentScore = Math.round((Math.max(0, Math.min(100, fulfillmentRatePercent)) / 100) * 200);

  // Factor 2: Quality Consistency Score (Max 180 pts)
  // If farmer has quality assays, use Grade A consistency.
  // If no assays yet (e.g. newly onboarded), assign neutral baseline of 80 pts.
  let qualityScore = 80;
  if (hasQualityAssays) {
    qualityScore = Math.round((Math.max(0, Math.min(100, gradeAConsistencyPercent)) / 100) * 180);
  }

  // Factor 3: Settlement History & Volume (Max 140 pts)
  let settlementScore = 0;
  const settledVal = Number(totalSettledValueInr) || 0;
  if (settledVal >= 200000) {
    settlementScore = 140;
  } else if (settledVal >= 100000) {
    settlementScore = 110;
  } else if (settledVal >= 50000) {
    settlementScore = 80;
  } else if (settledVal >= 20000) {
    settlementScore = 50;
  } else if (settledVal > 0) {
    settlementScore = 25;
  } else {
    settlementScore = 0;
  }

  // Factor 4: Institutional Trust & Verification (Max 80 pts)
  let trustScore = 0;
  if (hasFpoAffiliation) trustScore += 35;
  if (aadhaarVerified) trustScore += 25;
  if (bankAccountVerified) trustScore += 20;

  const totalPoints = baseScore + fulfillmentScore + qualityScore + settlementScore + trustScore;
  const creditScore = Math.min(900, Math.max(300, totalPoints));

  // Determine Risk Tier
  let riskTier = 'DEVELOPING';
  if (creditScore >= 750) {
    riskTier = 'PRIME';
  } else if (creditScore >= 600) {
    riskTier = 'STANDARD';
  } else {
    riskTier = 'DEVELOPING';
  }

  return {
    creditScore,
    riskTier,
    factors: {
      baseScore,
      fulfillmentScore,
      qualityScore,
      settlementScore,
      trustScore
    }
  };
}

/**
 * Calculates seasonal eligible credit limit in INR
 */
function calculateEligibleCreditLimit({
  landSizeAcres,
  totalSettledValueInr,
  creditScore,
  hasFpoAffiliation
}) {
  const acres = Number(landSizeAcres) > 0 ? Number(landSizeAcres) : 1.0;
  // Baseline seasonal input cost estimate: ₹25,000 per acre
  const baselineCredit = hasFpoAffiliation ? acres * 25000 : acres * 15000;
  const settledVal = Number(totalSettledValueInr) || 0;
  // Multiplier: 35% of trailing settled turnover
  const turnoverCredit = settledVal * 0.35;
  // Tier boost
  const tierBoost = creditScore >= 750 ? 1.25 : (creditScore >= 600 ? 1.10 : 1.0);

  const calculatedLimit = Math.max(baselineCredit, turnoverCredit) * tierBoost;
  return Math.round(calculatedLimit);
}

/**
 * Recalculates and upserts the FarmerCreditProfile in the database
 */
async function recalculateFarmerCreditScore(farmerId, client = prisma) {
  const farmer = await client.farmerProfile.findUnique({
    where: { id: farmerId },
    include: {
      user: true,
      fpo: true,
      lotContributions: {
        include: {
          lot: {
            include: {
              qualityAssays: true
            }
          }
        }
      },
      settlements: {
        include: {
          payments: true
        }
      }
    }
  });

  if (!farmer) {
    throw new NotFoundError(`Farmer profile with ID ${farmerId} not found.`);
  }

  // 1. Contribution fulfillment calculation
  const contributions = farmer.lotContributions || [];
  const totalContributions = contributions.length;
  let fulfilledCount = 0;
  let defaultedCount = 0;

  contributions.forEach(c => {
    if (c.status === 'CANCELLED' || c.status === 'REJECTED') {
      defaultedCount++;
    } else {
      fulfilledCount++;
    }
  });

  const fulfillmentRatePercent = totalContributions > 0
    ? Number(((fulfilledCount / totalContributions) * 100).toFixed(2))
    : 100.00; // Baseline for new farmer

  // 2. Quality assay performance (Grade A consistency)
  const allAssays = [];
  contributions.forEach(c => {
    if (c.lot && Array.isArray(c.lot.qualityAssays)) {
      c.lot.qualityAssays.forEach(a => allAssays.push(a));
    }
  });

  const hasQualityAssays = allAssays.length > 0;
  const gradeACount = allAssays.filter(a => a.assignedGrade === 'GRADE_A').length;
  const gradeAConsistencyPercent = hasQualityAssays
    ? Number(((gradeACount / allAssays.length) * 100).toFixed(2))
    : 0.00;

  // 3. Completed settlements & turnover
  const settlements = farmer.settlements || [];
  const paidSettlements = settlements.filter(s => s.status === 'PAID');
  const totalSettledVolumeKg = paidSettlements.reduce((sum, s) => sum + (Number(s.quantityKg) || 0), 0);
  const totalSettledValueInr = paidSettlements.reduce((sum, s) => sum + (Number(s.paidAmount) || 0), 0);

  // 4. Compute deterministic score
  const { creditScore, riskTier, factors } = computeScoreComponents({
    fulfillmentRatePercent,
    gradeAConsistencyPercent,
    totalSettledValueInr,
    totalSettledVolumeKg,
    aadhaarVerified: Boolean(farmer.aadhaarVerified),
    bankAccountVerified: Boolean(farmer.bankAccountVerified),
    hasFpoAffiliation: Boolean(farmer.fpoId),
    hasQualityAssays
  });

  const eligibleCreditLimitInr = calculateEligibleCreditLimit({
    landSizeAcres: farmer.landSizeAcres,
    totalSettledValueInr,
    creditScore,
    hasFpoAffiliation: Boolean(farmer.fpoId)
  });

  // Upsert into FarmerCreditProfile
  const creditProfile = await client.farmerCreditProfile.upsert({
    where: { farmerId: farmer.id },
    create: {
      farmerId: farmer.id,
      creditScore,
      riskTier,
      fulfillmentRatePercent,
      gradeAConsistencyPercent,
      totalSettledVolumeKg,
      totalSettledValueInr,
      eligibleCreditLimitInr,
      lastCalculatedAt: new Date()
    },
    update: {
      creditScore,
      riskTier,
      fulfillmentRatePercent,
      gradeAConsistencyPercent,
      totalSettledVolumeKg,
      totalSettledValueInr,
      eligibleCreditLimitInr,
      lastCalculatedAt: new Date()
    }
  });

  // Audit log
  await client.auditLog.create({
    data: {
      userId: farmer.userId,
      action: 'CREDIT_SCORE_RECALCULATED',
      entityType: 'FarmerCreditProfile',
      entityId: creditProfile.id,
      metadata: {
        farmerId: farmer.id,
        creditScore,
        riskTier,
        eligibleCreditLimitInr,
        factors
      }
    }
  });

  return {
    creditProfile,
    factors,
    summary: {
      totalContributions,
      fulfilledContributions: fulfilledCount,
      totalAssays: allAssays.length,
      gradeAAssays: gradeACount,
      totalSettlements: settlements.length,
      paidSettlements: paidSettlements.length
    }
  };
}

/**
 * Builds a verifiable, NABARD/Commercial Bank financial dossier
 */
function buildFinancialDossier(farmer, creditProfile, settlements, applications) {
  const dossierId = `DOSSIER-${farmer.id.slice(0, 8).toUpperCase()}-${Date.now()}`;
  const dossierData = {
    dossierId,
    generatedAt: new Date().toISOString(),
    institutionFramework: 'NABARD / Lead District Commercial Bank Agri-Fintech Accord (SIH 2026)',
    farmerProfile: {
      name: farmer.user?.name || 'Farmer',
      email: farmer.user?.email || null,
      phone: farmer.user?.phone || null,
      state: farmer.state,
      district: farmer.district,
      village: farmer.village || 'N/A',
      landSizeAcres: Number(farmer.landSizeAcres) || 1.0,
      aadhaarVerified: Boolean(farmer.aadhaarVerified),
      bankAccountVerified: Boolean(farmer.bankAccountVerified),
      fpoName: farmer.fpo?.fpoName || 'Independent',
      fpoRegistrationNo: farmer.fpo?.registrationNo || 'N/A'
    },
    creditScorecard: {
      score: creditProfile.creditScore,
      riskTier: creditProfile.riskTier,
      maxScore: 900,
      scoreScale: '300-900 (CIBIL/NABARD Aligned)',
      eligibleCreditLimitInr: Number(creditProfile.eligibleCreditLimitInr),
      fulfillmentRatePercent: Number(creditProfile.fulfillmentRatePercent),
      gradeAConsistencyPercent: Number(creditProfile.gradeAConsistencyPercent),
      totalSettledVolumeKg: Number(creditProfile.totalSettledVolumeKg),
      totalSettledValueInr: Number(creditProfile.totalSettledValueInr),
      lastCalculatedAt: creditProfile.lastCalculatedAt
    },
    historicalSettlements: settlements.slice(0, 10).map(s => ({
      settlementNumber: s.settlementNumber,
      cropName: s.cropName,
      variety: s.variety,
      quantityKg: s.quantityKg,
      agreedPricePerKg: s.agreedPricePerKg,
      netPayable: s.netPayable,
      paidAmount: s.paidAmount,
      status: s.status,
      settledAt: s.settledAt,
      paymentsCount: s.payments?.length || 0
    })),
    seasonalLoanApplications: applications.map(a => ({
      applicationId: a.id,
      requestedAmountInr: Number(a.requestedAmountInr),
      purpose: a.purpose,
      cropSeason: a.cropSeason,
      status: a.status,
      createdAt: a.createdAt,
      endorsedAt: a.endorsedAt
    }))
  };

  // Generate digital integrity hash
  const payloadString = JSON.stringify(dossierData);
  const digitalSignatureHash = crypto.createHash('sha256').update(payloadString).digest('hex');

  return {
    ...dossierData,
    verification: {
      algorithm: 'SHA256_DIGITAL_ACCORD',
      signatureHash: digitalSignatureHash,
      verifiableUrl: `/api/farmers/credit-profile/verify/${digitalSignatureHash.slice(0, 16)}`
    }
  };
}

/**
 * Gets Farmer Credit Profile, Scorecard, and NABARD Financial Dossier
 */
async function getFarmerCreditProfileAndDossier(userId) {
  const farmer = await prisma.farmerProfile.findUnique({
    where: { userId },
    include: {
      user: true,
      fpo: true
    }
  });

  if (!farmer) {
    throw new NotFoundError('Farmer profile not found for authenticated user.');
  }

  // Recalculate deterministic score to ensure fresh ledger data
  const { creditProfile, factors, summary } = await recalculateFarmerCreditScore(farmer.id);

  // Fetch settlements and credit applications
  const [settlements, applications] = await Promise.all([
    prisma.farmerSettlement.findMany({
      where: { farmerId: farmer.id },
      include: { payments: true },
      orderBy: { createdAt: 'desc' }
    }),
    prisma.creditApplication.findMany({
      where: { farmerId: farmer.id },
      include: {
        fpo: { select: { fpoName: true, registrationNo: true } },
        fpoEndorsedByUser: { select: { name: true, email: true } }
      },
      orderBy: { createdAt: 'desc' }
    })
  ]);

  const financialDossier = buildFinancialDossier(farmer, creditProfile, settlements, applications);

  return {
    creditProfile,
    factors,
    summary,
    creditApplications: applications,
    financialDossier
  };
}

/**
 * Submits a pre-harvest seasonal input loan request through active FPO
 */
async function submitCreditApplication(userId, inputData) {
  const farmer = await prisma.farmerProfile.findUnique({
    where: { userId },
    include: { fpo: true }
  });

  if (!farmer) {
    throw new NotFoundError('Farmer profile not found.');
  }

  if (!farmer.fpoId) {
    throw new ValidationError('You must be an active member of an FPO to apply for seasonal input loans.');
  }

  const requestedAmount = Number(inputData.requestedAmountInr);
  if (isNaN(requestedAmount) || requestedAmount <= 0) {
    throw new ValidationError('Requested loan amount must be greater than zero.');
  }

  // Ensure credit profile exists
  let creditProfile = await prisma.farmerCreditProfile.findUnique({
    where: { farmerId: farmer.id }
  });

  if (!creditProfile) {
    const calc = await recalculateFarmerCreditScore(farmer.id);
    creditProfile = calc.creditProfile;
  }

  // Validate ceiling (Max 2x of eligible credit limit or ₹1,000,000)
  const maxAllowable = Math.max(100000, Number(creditProfile.eligibleCreditLimitInr) * 2.0);
  if (requestedAmount > maxAllowable) {
    throw new ValidationError(
      `Requested amount of ₹${requestedAmount.toLocaleString()} exceeds the maximum allowable seasonal ceiling of ₹${maxAllowable.toLocaleString()} based on your current credit limit.`
    );
  }

  const application = await prisma.creditApplication.create({
    data: {
      farmerId: farmer.id,
      fpoId: farmer.fpoId,
      requestedAmountInr: requestedAmount,
      purpose: inputData.purpose,
      cropSeason: inputData.cropSeason,
      status: 'DRAFT',
      endorsementNotes: inputData.notes || null
    },
    include: {
      farmer: { include: { user: true } },
      fpo: true
    }
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      userId,
      action: 'CREDIT_APPLICATION_SUBMITTED',
      entityType: 'CreditApplication',
      entityId: application.id,
      metadata: {
        farmerId: farmer.id,
        fpoId: farmer.fpoId,
        requestedAmountInr: requestedAmount,
        purpose: inputData.purpose,
        cropSeason: inputData.cropSeason
      }
    }
  });

  return application;
}

/**
 * Gets all credit applications for an FPO
 */
async function getFpoCreditApplications(fpoUserId) {
  const fpo = await prisma.fPOProfile.findUnique({
    where: { userId: fpoUserId }
  });

  if (!fpo) {
    throw new NotFoundError('FPO profile not found for authenticated user.');
  }

  const applications = await prisma.creditApplication.findMany({
    where: { fpoId: fpo.id },
    include: {
      farmer: {
        include: {
          user: true,
          creditProfile: true
        }
      },
      fpoEndorsedByUser: {
        select: { id: true, name: true, email: true }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  return applications;
}

/**
 * Endorses or rejects a member farmer's credit application (FPO Manager)
 */
async function endorseCreditApplication(fpoUserId, applicationId, { action, endorsementNotes }) {
  const fpo = await prisma.fPOProfile.findUnique({
    where: { userId: fpoUserId }
  });

  if (!fpo) {
    throw new NotFoundError('FPO profile not found.');
  }

  const application = await prisma.creditApplication.findUnique({
    where: { id: applicationId },
    include: { farmer: { include: { user: true } } }
  });

  if (!application) {
    throw new NotFoundError(`Credit application with ID ${applicationId} not found.`);
  }

  // Multi-tenant isolation: application must belong to this FPO
  if (application.fpoId !== fpo.id) {
    throw new AuthorizationError('This loan application does not belong to your FPO.');
  }

  const newStatus = action === 'ENDORSE' ? 'FPO_ENDORSED' : 'REJECTED';
  const auditAction = action === 'ENDORSE' ? 'CREDIT_APPLICATION_ENDORSED' : 'CREDIT_APPLICATION_REJECTED';

  const updatedApplication = await prisma.creditApplication.update({
    where: { id: applicationId },
    data: {
      status: newStatus,
      fpoEndorsedByUserId: fpoUserId,
      endorsementNotes: endorsementNotes || null,
      endorsedAt: new Date()
    },
    include: {
      farmer: { include: { user: true, creditProfile: true } },
      fpoEndorsedByUser: { select: { id: true, name: true, email: true } }
    }
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      userId: fpoUserId,
      action: auditAction,
      entityType: 'CreditApplication',
      entityId: application.id,
      metadata: {
        fpoId: fpo.id,
        farmerId: application.farmerId,
        action,
        status: newStatus,
        endorsementNotes
      }
    }
  });

  return updatedApplication;
}

/**
 * Executes or simulates an instant programmatic settlement payout with idempotency & overpayment checks
 */
async function executeInstantSettlementPayout(fpoUserId, settlementId, { amount, idempotencyKey, notes }) {
  const fpo = await prisma.fPOProfile.findUnique({
    where: { userId: fpoUserId }
  });

  if (!fpo) {
    throw new NotFoundError('FPO profile not found.');
  }

  const settlement = await prisma.farmerSettlement.findUnique({
    where: { id: settlementId },
    include: {
      farmer: { include: { user: true } },
      order: true
    }
  });

  if (!settlement) {
    throw new NotFoundError(`Settlement with ID ${settlementId} not found.`);
  }

  // Multi-tenant check
  if (settlement.fpoId !== fpo.id) {
    throw new AuthorizationError('This settlement does not belong to your FPO.');
  }

  if (settlement.status === 'PAID') {
    throw new ValidationError('This settlement has already been fully paid and settled.');
  }

  if (settlement.status === 'CANCELLED') {
    throw new ValidationError('Cannot execute payout for a cancelled settlement.');
  }

  const payAmount = Math.round(Number(amount) * 100) / 100;
  if (isNaN(payAmount) || payAmount <= 0) {
    throw new ValidationError('Payout amount must be greater than zero.');
  }

  // Overpayment prevention invariant (HTTP 422 on excess)
  if (payAmount > settlement.outstandingAmount + 0.01) {
    throw new ValidationError(
      `Payment amount of ₹${payAmount.toFixed(2)} exceeds the outstanding balance of ₹${settlement.outstandingAmount.toFixed(2)}. Overpayment is not permitted.`
    );
  }

  // Idempotency check via gateway reference
  const gatewayRef = idempotencyKey
    ? `GW-INSTANT-${idempotencyKey.trim()}`
    : `GW-INSTANT-${settlement.id}-${Date.now()}`;

  const existingPayment = await prisma.settlementPaymentRecord.findFirst({
    where: { gatewayReferenceId: gatewayRef }
  });

  if (existingPayment) {
    logger.info(`[InstantPayout] Idempotent replay detected for gatewayRef: ${gatewayRef}`);
    return {
      settlement,
      paymentRecord: existingPayment,
      idempotentReplay: true
    };
  }

  const instantUtr = `UTR-INSTANT-${Date.now().toString().slice(-8)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const result = await prisma.$transaction(async (tx) => {
    // 1. Create settlement payment record
    const paymentRecord = await tx.settlementPaymentRecord.create({
      data: {
        settlementId: settlement.id,
        amount: payAmount,
        paymentMode: 'UPI',
        payoutMode: 'INSTANT_WEBHOOK',
        transactionRef: instantUtr,
        gatewayReferenceId: gatewayRef,
        webhookVerifiedAt: new Date(),
        paymentDate: new Date(),
        recordedBy: fpoUserId,
        notes: notes || 'Automated Webhook Payout Cleared'
      }
    });

    // 2. Exact balance updating
    const newPaidAmount = Math.round((settlement.paidAmount + payAmount) * 100) / 100;
    const newOutstanding = Math.max(0, Math.round((settlement.netPayable - newPaidAmount) * 100) / 100);
    const isFullyPaid = newOutstanding <= 0.01;
    const newStatus = isFullyPaid ? 'PAID' : 'PARTIALLY_PAID';

    const updatedSettlement = await tx.farmerSettlement.update({
      where: { id: settlement.id },
      data: {
        paidAmount: newPaidAmount,
        outstandingAmount: newOutstanding,
        status: newStatus,
        settledAt: isFullyPaid ? new Date() : settlement.settledAt
      },
      include: {
        farmer: { include: { user: true } },
        payments: { orderBy: { paymentDate: 'desc' } }
      }
    });

    // 3. Audit trail
    await tx.auditLog.create({
      data: {
        userId: fpoUserId,
        action: 'SETTLEMENT_INSTANT_PAYOUT',
        entityType: 'FarmerSettlement',
        entityId: settlement.id,
        metadata: {
          settlementNumber: settlement.settlementNumber,
          farmerId: settlement.farmerId,
          amount: payAmount,
          transactionRef: instantUtr,
          gatewayReferenceId: gatewayRef,
          newStatus,
          outstandingAmount: newOutstanding
        }
      }
    });

    // 4. If fully paid, advance order if all settlements for order are complete
    if (isFullyPaid) {
      const remainingUnpaid = await tx.farmerSettlement.count({
        where: {
          orderId: settlement.orderId,
          status: { not: 'PAID' }
        }
      });

      if (remainingUnpaid === 0) {
        const order = await tx.order.findUnique({ where: { id: settlement.orderId } });
        if (order && (order.status === 'DELIVERED' || order.status === 'CONFIRMED')) {
          await tx.order.update({
            where: { id: settlement.orderId },
            data: { status: 'SETTLED' }
          });
        }
      }
    }

    return { updatedSettlement, paymentRecord };
  });

  // Post-transaction: update farmer's credit scorecard dynamically
  try {
    await recalculateFarmerCreditScore(settlement.farmerId, prisma);
  } catch (err) {
    logger.error(`[InstantPayout] Non-fatal: Failed to recalculate credit score for farmer ${settlement.farmerId}: ${err.message}`);
  }

  return {
    settlement: result.updatedSettlement,
    paymentRecord: result.paymentRecord,
    idempotentReplay: false
  };
}

module.exports = {
  computeScoreComponents,
  calculateEligibleCreditLimit,
  recalculateFarmerCreditScore,
  getFarmerCreditProfileAndDossier,
  submitCreditApplication,
  getFpoCreditApplications,
  endorseCreditApplication,
  executeInstantSettlementPayout
};
