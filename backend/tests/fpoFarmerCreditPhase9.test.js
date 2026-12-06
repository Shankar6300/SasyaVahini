/**
 * SasyaVahini — Phase 9: Farmer Credit Scorecard & Instant Settlements Test Suite
 *
 * Requirements Covered:
 * 1. Algorithmic Credit Engine: Deterministic 300-900 score computation, risk tiers, and seasonal credit limit.
 * 2. GET /api/farmers/credit-profile: Live scorecard, factors breakdown, and NABARD/Bank financial dossier JSON.
 * 3. POST /api/farmers/credit-applications: Pre-harvest seasonal input loan request through active FPO.
 * 4. FPO Endorsements: GET /api/fpo/credit-applications & PATCH /api/fpo/credit-applications/:id/endorse.
 * 5. FPO Multi-Tenant Isolation: FPO 2 cannot endorse or access FPO 1's member loan applications.
 * 6. POST /api/fpo/settlements/:settlementId/instant-payout: Programmatic webhook payout trigger with auto-UTR.
 * 7. Overpayment Prevention: Enforces HTTP 422 when payout amount exceeds outstanding balance.
 * 8. Idempotency Key Handling: Duplicate requests with same idempotency key are safely replayed without double-charge.
 */

const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const {
  computeScoreComponents,
  calculateEligibleCreditLimit
} = require('../src/services/farmerCredit.service');

process.env.NODE_ENV = 'test';
jest.setTimeout(180000);

describe('Phase 9: Farmer Credit Scorecard & Instant Settlements', () => {
  let fpoToken = null;
  let fpoUser = null;
  let fpoProfile = null;

  let fpo2Token = null;
  let fpo2User = null;
  let fpo2Profile = null;

  let farmerUser = null;
  let farmerProfile = null;
  let farmerToken = null;

  let independentFarmerUser = null;
  let independentFarmerToken = null;

  let testOrder = null;
  let testSettlement = null;
  let testCreditApplication = null;

  let createdUserIds = [];
  let createdOrderIds = [];
  let createdSettlementIds = [];

  beforeAll(async () => {
    const hash = await bcrypt.hash('DemoPass1', 10);

    // 1. Authenticate Demo FPO
    const fpoRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'fpo@demo.sasyavahini.in', password: 'DemoPass1' });
    expect(fpoRes.status).toBe(200);
    fpoToken = fpoRes.body.data.accessToken;
    fpoUser = fpoRes.body.data.user;

    fpoProfile = await prisma.fPOProfile.findUnique({
      where: { userId: fpoUser.id }
    });
    expect(fpoProfile).toBeDefined();

    // 2. Create Secondary FPO for Tenant Isolation
    const fpo2Email = `fpo2_phase9_${Date.now()}@test.sasyavahini.in`;
    fpo2User = await prisma.user.create({
      data: {
        name: 'Baramati Agro Producer Co',
        email: fpo2Email,
        phone: '+919875' + Math.floor(100000 + Math.random() * 900000),
        role: 'FPO',
        passwordHash: hash,
        status: 'ACTIVE',
        isPhoneVerified: true,
        isEmailVerified: true,
        fpoProfile: {
          create: {
            fpoName: 'Baramati Agro Producer Co',
            registrationNo: `FPO-P9-${Date.now().toString().slice(-6)}`,
            district: 'Pune',
            state: 'Maharashtra',
            memberCount: 0
          }
        }
      },
      include: { fpoProfile: true }
    });
    createdUserIds.push(fpo2User.id);
    fpo2Profile = fpo2User.fpoProfile;

    const fpo2Login = await request(app)
      .post('/api/auth/login')
      .send({ email: fpo2Email, password: 'DemoPass1' });
    expect(fpo2Login.status).toBe(200);
    fpo2Token = fpo2Login.body.data.accessToken;

    // 3. Create Affiliated Farmer under FPO 1
    const farmerEmail = `farmer_phase9_${Date.now()}@test.sasyavahini.in`;
    farmerUser = await prisma.user.create({
      data: {
        name: 'Ramesh Balu Gaikwad',
        email: farmerEmail,
        phone: '+919765' + Math.floor(100000 + Math.random() * 900000),
        role: 'FARMER',
        passwordHash: hash,
        status: 'ACTIVE',
        isPhoneVerified: true,
        isEmailVerified: true,
        farmerProfile: {
          create: {
            fpoId: fpoProfile.id,
            landSizeAcres: 3.5,
            produceTypes: ['Tomato', 'Onion'],
            district: 'Pune',
            state: 'Maharashtra',
            village: 'Junnar',
            aadhaarVerified: true,
            bankAccountVerified: true
          }
        }
      },
      include: { farmerProfile: true }
    });
    createdUserIds.push(farmerUser.id);
    farmerProfile = farmerUser.farmerProfile;

    const farmerLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: farmerEmail, password: 'DemoPass1' });
    expect(farmerLogin.status).toBe(200);
    farmerToken = farmerLogin.body.data.accessToken;

    // 4. Create Independent Farmer (Not in FPO)
    const indEmail = `ind_farmer_p9_${Date.now()}@test.sasyavahini.in`;
    independentFarmerUser = await prisma.user.create({
      data: {
        name: 'Anand Independent Farmer',
        email: indEmail,
        phone: '+919654' + Math.floor(100000 + Math.random() * 900000),
        role: 'FARMER',
        passwordHash: hash,
        status: 'ACTIVE',
        isPhoneVerified: true,
        isEmailVerified: true,
        farmerProfile: {
          create: {
            landSizeAcres: 1.5,
            produceTypes: ['Potato'],
            district: 'Nashik',
            state: 'Maharashtra',
            aadhaarVerified: false,
            bankAccountVerified: false
          }
        }
      },
      include: { farmerProfile: true }
    });
    createdUserIds.push(independentFarmerUser.id);

    const indLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: indEmail, password: 'DemoPass1' });
    expect(indLogin.status).toBe(200);
    independentFarmerToken = indLogin.body.data.accessToken;

    // 5. Create a Buyer User, Requirement, and Order for Settlement Testing
    const buyerEmail = `buyer_p9_${Date.now()}@test.sasyavahini.in`;
    const buyerUser = await prisma.user.create({
      data: {
        name: 'Reliance Fresh Agro Hub',
        email: buyerEmail,
        phone: '+919123' + Math.floor(100000 + Math.random() * 900000),
        role: 'BUYER',
        passwordHash: hash,
        status: 'ACTIVE',
        isPhoneVerified: true,
        isEmailVerified: true,
        buyerProfile: {
          create: {
            organizationName: 'Reliance Retail Wholesale',
            buyerType: 'Wholesaler',
            deliveryAddress: 'Ghansoli APMC Hub',
            deliveryState: 'Maharashtra',
            deliveryDistrict: 'Thane'
          }
        }
      },
      include: { buyerProfile: true }
    });
    createdUserIds.push(buyerUser.id);

    const reqBulk = await prisma.buyerRequirement.create({
      data: {
        buyerId: buyerUser.buyerProfile.id,
        cropName: 'Tomato',
        quantityKg: 2000,
        maxPricePerKg: 30.0,
        requiredByDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        qualityGrade: 'GRADE_A',
        deliveryState: 'Maharashtra',
        deliveryDistrict: 'Thane',
        deliveryAddress: 'Ghansoli APMC Hub',
        status: 'OPEN'
      }
    });

    testOrder = await prisma.order.create({
      data: {
        orderNumber: `ORD-P9-${Date.now().toString().slice(-6)}`,
        buyerId: buyerUser.buyerProfile.id,
        requirementId: reqBulk.id,
        totalQuantityKg: 2000,
        agreedPriceTotal: 60000,
        status: 'DELIVERED',
        deliveryAddress: 'Ghansoli APMC Hub'
      }
    });
    createdOrderIds.push(testOrder.id);

    // 6. Create a Farmer Settlement for Payout Testing
    const settlementNum = `SET-P9-${Date.now().toString().slice(-6)}`;
    testSettlement = await prisma.farmerSettlement.create({
      data: {
        settlementNumber: settlementNum,
        orderId: testOrder.id,
        fpoId: fpoProfile.id,
        farmerId: farmerProfile.id,
        cropName: 'Tomato',
        variety: 'Vaishali',
        quantityKg: 2000,
        agreedPricePerKg: 30,
        grossAmount: 60000,
        commissionRatePercent: 4.0,
        commissionAmount: 2400,
        logisticsFeeShare: 600,
        netPayable: 57000,
        paidAmount: 0,
        outstandingAmount: 57000,
        status: 'PENDING'
      }
    });
    createdSettlementIds.push(testSettlement.id);
  });

  afterAll(async () => {
    try {
      // Clean up in reverse dependency order
      if (createdSettlementIds.length > 0) {
        await prisma.settlementPaymentRecord.deleteMany({
          where: { settlementId: { in: createdSettlementIds } }
        });
        await prisma.farmerSettlement.deleteMany({
          where: { id: { in: createdSettlementIds } }
        });
      }

      await prisma.creditApplication.deleteMany({
        where: { farmerId: farmerProfile ? farmerProfile.id : undefined }
      });

      await prisma.farmerCreditProfile.deleteMany({
        where: { farmerId: farmerProfile ? farmerProfile.id : undefined }
      });

      if (createdOrderIds.length > 0) {
        await prisma.order.deleteMany({
          where: { id: { in: createdOrderIds } }
        });
      }

      await prisma.buyerRequirement.deleteMany({
        where: { buyer: { userId: { in: createdUserIds } } }
      });

      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } }
        });
      }
    } catch {
      // Non-fatal cleanup
    }
  });

  // ===========================================================================
  // 1. ALGORITHMIC CREDIT ENGINE (UNIT TESTS)
  // ===========================================================================
  describe('1. Algorithmic Credit Engine (Unit Tests)', () => {
    test('computes PRIME rating (score >= 750) for high-performing, verified farmer', () => {
      const result = computeScoreComponents({
        fulfillmentRatePercent: 100,
        gradeAConsistencyPercent: 95,
        totalSettledValueInr: 250000,
        totalSettledVolumeKg: 8500,
        aadhaarVerified: true,
        bankAccountVerified: true,
        hasFpoAffiliation: true,
        hasQualityAssays: true
      });

      expect(result.creditScore).toBeGreaterThanOrEqual(750);
      expect(result.creditScore).toBeLessThanOrEqual(900);
      expect(result.riskTier).toBe('PRIME');
      expect(result.factors.baseScore).toBe(300);
      expect(result.factors.fulfillmentScore).toBe(200);
      expect(result.factors.trustScore).toBe(80); // 35 + 25 + 20
    });

    test('computes STANDARD or DEVELOPING rating for new farmer without history', () => {
      const result = computeScoreComponents({
        fulfillmentRatePercent: 100,
        gradeAConsistencyPercent: 0,
        totalSettledValueInr: 0,
        totalSettledVolumeKg: 0,
        aadhaarVerified: false,
        bankAccountVerified: false,
        hasFpoAffiliation: false,
        hasQualityAssays: false
      });

      // Base (300) + Fulfillment (200) + Neutral baseline quality (80) = 580
      expect(result.creditScore).toBeGreaterThanOrEqual(300);
      expect(result.creditScore).toBeLessThan(650);
      expect(result.riskTier).toBe('DEVELOPING');
    });

    test('derives eligible seasonal credit limit correctly with acreage baseline and turnover multiplier', () => {
      const limitPrime = calculateEligibleCreditLimit({
        landSizeAcres: 3.0,
        totalSettledValueInr: 300000,
        creditScore: 810,
        hasFpoAffiliation: true
      });

      // Baseline: 3 * 25000 = 75,000. Turnover: 300,000 * 0.35 = 105,000. Boost: 1.25 -> 131,250
      expect(limitPrime).toBeGreaterThanOrEqual(100000);

      const limitNew = calculateEligibleCreditLimit({
        landSizeAcres: 2.0,
        totalSettledValueInr: 0,
        creditScore: 520,
        hasFpoAffiliation: false
      });
      // Baseline non-FPO: 2 * 15000 = 30,000
      expect(limitNew).toBe(30000);
    });
  });

  // ===========================================================================
  // 2. GET /api/farmers/credit-profile — Scorecard & Dossier
  // ===========================================================================
  describe('2. GET /api/farmers/credit-profile — Live Scorecard & NABARD Dossier', () => {
    test('returns live scorecard, factor breakdown, and verifiable financial dossier for authenticated farmer', async () => {
      const res = await request(app)
        .get('/api/farmers/credit-profile')
        .set('Authorization', `Bearer ${farmerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const { creditProfile, factors, financialDossier } = res.body.data;
      expect(creditProfile).toBeDefined();
      expect(creditProfile.creditScore).toBeGreaterThanOrEqual(300);
      expect(creditProfile.creditScore).toBeLessThanOrEqual(900);
      expect(['PRIME', 'STANDARD', 'DEVELOPING']).toContain(creditProfile.riskTier);

      expect(factors).toBeDefined();
      expect(factors.baseScore).toBe(300);

      expect(financialDossier).toBeDefined();
      expect(financialDossier.dossierId).toMatch(/^DOSSIER-/);
      expect(financialDossier.verification).toBeDefined();
      expect(financialDossier.verification.signatureHash).toBeDefined();
      expect(financialDossier.verification.signatureHash.length).toBe(64); // SHA-256
    });

    test('supports alias route GET /api/farmer/credit-profile seamlessly', async () => {
      const res = await request(app)
        .get('/api/farmer/credit-profile')
        .set('Authorization', `Bearer ${farmerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.creditProfile.creditScore).toBeDefined();
    });
  });

  // ===========================================================================
  // 3. POST /api/farmers/credit-applications — Loan Submission
  // ===========================================================================
  describe('3. POST /api/farmers/credit-applications — Seasonal Loan Submission', () => {
    test('allows affiliated farmer to submit seasonal input credit application', async () => {
      const res = await request(app)
        .post('/api/farmers/credit-applications')
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({
          requestedAmountInr: 45000,
          purpose: 'Seeds',
          cropSeason: 'Kharif 2026',
          notes: 'High-yield hybrid tomato seeds for 3.5 acres'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      testCreditApplication = res.body.data;
      expect(testCreditApplication.id).toBeDefined();
      expect(Number(testCreditApplication.requestedAmountInr)).toBe(45000);
      expect(testCreditApplication.purpose).toBe('Seeds');
      expect(testCreditApplication.status).toBe('DRAFT');
    });

    test('rejects non-FPO / unaffiliated farmer from submitting FPO seasonal credit application', async () => {
      const res = await request(app)
        .post('/api/farmers/credit-applications')
        .set('Authorization', `Bearer ${independentFarmerToken}`)
        .send({
          requestedAmountInr: 20000,
          purpose: 'Fertilizers',
          cropSeason: 'Rabi 2026'
        });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toMatch(/active member of an FPO/i);
    });

    test('rejects negative or zero requested amount with HTTP 422', async () => {
      const res = await request(app)
        .post('/api/farmers/credit-applications')
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({
          requestedAmountInr: -5000,
          purpose: 'Seeds',
          cropSeason: 'Kharif 2026'
        });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
    });
  });

  // ===========================================================================
  // 4. FPO ENDORSEMENTS & MULTI-TENANT ISOLATION
  // ===========================================================================
  describe('4. FPO Credit Application Endorsement & Tenant Isolation', () => {
    test('allows FPO 1 manager to list member credit applications', async () => {
      const res = await request(app)
        .get('/api/fpo/credit-applications')
        .set('Authorization', `Bearer ${fpoToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);

      const found = res.body.data.find(a => a.id === testCreditApplication.id);
      expect(found).toBeDefined();
      expect(found.farmer.user.name).toBe('Ramesh Balu Gaikwad');
      expect(found.farmer.creditProfile).toBeDefined();
    });

    test('FPO 1 manager successfully endorses member credit application', async () => {
      const res = await request(app)
        .patch(`/api/fpo/credit-applications/${testCreditApplication.id}/endorse`)
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          action: 'ENDORSE',
          endorsementNotes: 'Verified farmer acreage and 2026 crop plan. Fully recommended for commercial lending.'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('FPO_ENDORSED');
      expect(res.body.data.endorsementNotes).toMatch(/Fully recommended/);
      expect(res.body.data.endorsedAt).toBeDefined();
      expect(res.body.data.fpoEndorsedByUserId).toBe(fpoUser.id);
    });

    test('rejects FPO 2 attempting to endorse FPO 1 member application with HTTP 403 Forbidden', async () => {
      const res = await request(app)
        .patch(`/api/fpo/credit-applications/${testCreditApplication.id}/endorse`)
        .set('Authorization', `Bearer ${fpo2Token}`)
        .send({
          action: 'REJECT',
          endorsementNotes: 'Unauthorized cross-tenant attempt'
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toMatch(/does not belong to your FPO/i);
    });
  });

  // ===========================================================================
  // 5. POST /api/fpo/settlements/:settlementId/instant-payout
  // ===========================================================================
  describe('5. Instant Settlement Payouts, Idempotency & Overpayment Prevention', () => {
    test('enforces HTTP 422 when payout amount exceeds outstanding balance', async () => {
      const res = await request(app)
        .post(`/api/fpo/settlements/${testSettlement.id}/instant-payout`)
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          amount: 80000, // Outstanding is ₹57,000
          idempotencyKey: `IDEMP-EXCESS-${Date.now()}`
        });

      expect(res.status).toBe(422);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toMatch(/exceeds the outstanding balance/i);
    });

    test('rejects FPO 2 attempting instant payout on FPO 1 settlement with HTTP 403', async () => {
      const res = await request(app)
        .post(`/api/fpo/settlements/${testSettlement.id}/instant-payout`)
        .set('Authorization', `Bearer ${fpo2Token}`)
        .send({
          amount: 10000,
          idempotencyKey: `IDEMP-FPO2-${Date.now()}`
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.message).toMatch(/does not belong to your FPO/i);
    });

    test('successfully clears instant payout with webhook simulation and auto-UTR', async () => {
      const idempKey = `IDEMP-SUCCESS-${Date.now()}`;
      const res = await request(app)
        .post(`/api/fpo/settlements/${testSettlement.id}/instant-payout`)
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          amount: 25000,
          idempotencyKey: idempKey,
          notes: 'Phase 9 Automated Instant Payout'
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const { settlement, paymentRecord, idempotentReplay } = res.body.data;
      expect(idempotentReplay).toBe(false);
      expect(settlement.paidAmount).toBe(25000);
      expect(settlement.outstandingAmount).toBe(32000);
      expect(settlement.status).toBe('PARTIALLY_PAID');

      expect(paymentRecord).toBeDefined();
      expect(paymentRecord.payoutMode).toBe('INSTANT_WEBHOOK');
      expect(paymentRecord.transactionRef).toMatch(/^UTR-INSTANT-/);
      expect(paymentRecord.gatewayReferenceId).toBe(`GW-INSTANT-${idempKey}`);
      expect(paymentRecord.webhookVerifiedAt).toBeDefined();

      // Test Idempotent Replay: send same key again
      const replayRes = await request(app)
        .post(`/api/fpo/settlements/${testSettlement.id}/instant-payout`)
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          amount: 25000,
          idempotencyKey: idempKey,
          notes: 'Replay attempt'
        });

      expect(replayRes.status).toBe(200);
      expect(replayRes.body.data.idempotentReplay).toBe(true);
      expect(replayRes.body.data.paymentRecord.gatewayReferenceId).toBe(`GW-INSTANT-${idempKey}`);
    });

    test('fully settles remaining balance and advances status to PAID', async () => {
      const finalIdemp = `IDEMP-FINAL-${Date.now()}`;
      const res = await request(app)
        .post(`/api/fpo/settlements/${testSettlement.id}/instant-payout`)
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          amount: 32000, // exact remaining balance
          idempotencyKey: finalIdemp
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.settlement.outstandingAmount).toBe(0);
      expect(res.body.data.settlement.status).toBe('PAID');
      expect(res.body.data.settlement.settledAt).toBeDefined();
    });
  });
});
