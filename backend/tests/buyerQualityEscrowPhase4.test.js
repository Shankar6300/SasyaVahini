/**
 * SasyaVahini — Version 2 Phase 4: Quality Report Review, Approval, Escrow & Dispute Tests
 *
 * Covers Section 15 Scenarios 1–30 against real PostgreSQL & Express API.
 */

const crypto = require('crypto');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const directOrderService = require('../src/services/directOrder.service');
const qualityEscrowService = require('../src/services/qualityEscrow.service');
const paymentGateway = require('../src/services/paymentGateway.service');

describe('Version 2 Phase 4: Quality Report Review, Approval, Escrow & Disputes', () => {
  let buyerAToken;
  let buyerBToken;
  let farmerUser;
  let farmerProfile;
  let buyerAAddressId;
  let listingStandard;
  let listingMissingTier;

  const createdUserIds = [];
  const createdListingIds = [];
  const createdOrderIds = [];

  async function createConfirmedDirectOrder(listing, qty = 100, grade = 'GRADE_A') {
    const reqRes = await request(app)
      .post('/api/buyer/order-requests')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        listingId: listing.id,
        quantity: qty,
        unit: listing.unit || 'kg',
        preferredGrade: grade,
        deliveryAddressId: buyerAAddressId,
        idempotencyKey: `p4-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      });
    expect(reqRes.status).toBe(201);
    const order = reqRes.body.data.order;
    createdOrderIds.push(order.id);

    await directOrderService.respondToDirectOrderAsFarmer(farmerUser.id, order.id, {
      decision: 'ACCEPT',
    });
    await directOrderService.confirmFinalAgreement({ id: (await prisma.buyerProfile.findFirst({ where: { id: order.buyerId } })).userId, role: 'BUYER' }, order.id, {
      termsVersion: 1,
    });
    const confirmed = await directOrderService.confirmFinalAgreement(farmerUser, order.id, {
      termsVersion: 1,
    });
    expect(confirmed.status).toBe('AGREEMENT_CONFIRMED');
    return confirmed;
  }

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('DemoPass1!', 6);
    const ts = Date.now();

    const loginA = await request(app)
      .post('/api/auth/login')
      .send({ email: 'buyer@demo.sasyavahini.in', password: 'DemoPass1' });
    buyerAToken = loginA.body.data.accessToken;

    const addrRes = await request(app)
      .get('/api/buyer/addresses')
      .set('Authorization', `Bearer ${buyerAToken}`);
    buyerAAddressId = addrRes.body.data?.[0]?.id || null;

    const bUser = await prisma.user.create({
      data: {
        email: `p4-buyer-b-${ts}@test.sasyavahini.in`,
        phone: `+9195${String(ts).slice(-8)}`,
        passwordHash: pwHash,
        name: 'Phase4 Unauthorized Buyer B',
        role: 'BUYER',
        status: 'ACTIVE',
      },
    });
    createdUserIds.push(bUser.id);
    await prisma.buyerProfile.create({
      data: {
        userId: bUser.id,
        organizationName: 'Other Buyer Co',
        buyerType: 'Wholesaler',
      },
    });
    const loginB = await request(app)
      .post('/api/auth/login')
      .send({ email: bUser.email, password: 'DemoPass1!' });
    buyerBToken = loginB.body.data.accessToken;

    const fUser = await prisma.user.create({
      data: {
        email: `p4-farmer-${ts}@test.sasyavahini.in`,
        phone: `+9194${String(ts).slice(-8)}`,
        passwordHash: pwHash,
        name: 'Phase4 Grower',
        role: 'FARMER',
        status: 'ACTIVE',
      },
    });
    createdUserIds.push(fUser.id);
    farmerUser = fUser;
    farmerProfile = await prisma.farmerProfile.create({
      data: {
        userId: fUser.id,
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Manchar',
        latitude: 18.8226,
        longitude: 73.9233,
        aadhaarVerified: true,
        bankAccountVerified: true,
      },
    });

    listingStandard = await prisma.produceListing.create({
      data: {
        farmerId: farmerProfile.id,
        cropName: 'Phase4 Tomato Lot',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        assumedGrade: 'GRADE_A',
        totalQuantityKg: 2000,
        reservedQty: 0,
        soldQty: 0,
        askingPricePerKg: 30,
        minPricePerKg: 20,
        gradeAPrice: 30,
        gradeBPrice: 25,
        gradeCPrice: 20,
        unit: 'kg',
        harvestDate: new Date(),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Manchar',
        status: 'AVAILABLE',
      },
    });
    createdListingIds.push(listingStandard.id);

    listingMissingTier = await prisma.produceListing.create({
      data: {
        farmerId: farmerProfile.id,
        cropName: 'Phase4 Onion Sparse Tier',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        assumedGrade: 'GRADE_A',
        totalQuantityKg: 1000,
        reservedQty: 0,
        soldQty: 0,
        askingPricePerKg: 24,
        minPricePerKg: 18,
        gradeAPrice: 24,
        gradeBPrice: 21,
        gradeCPrice: null, // Intentionally missing
        unit: 'kg',
        harvestDate: new Date(),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Khed',
        status: 'AVAILABLE',
      },
    });
    createdListingIds.push(listingMissingTier.id);
  });

  afterAll(async () => {
    try {
      if (createdOrderIds.length > 0) {
        await prisma.paymentTransaction.deleteMany({ where: { directOrderId: { in: createdOrderIds } } });
        await prisma.disputeTicket.deleteMany({ where: { directOrderId: { in: createdOrderIds } } });
        await prisma.qualityAssay.deleteMany({ where: { directOrderId: { in: createdOrderIds } } });
        await prisma.directOrder.deleteMany({ where: { id: { in: createdOrderIds } } });
      }
      await prisma.produceListing.deleteMany({ where: { id: { in: createdListingIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.auditLog.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  it('handles quality report retrieval, authorization, missing report, mismatched report, missing readings/photos, and inspector verification (Scenarios 1–7)', async () => {
    const order1 = await createConfirmedDirectOrder(listingStandard, 100, 'GRADE_A');
    const orderOther = await createConfirmedDirectOrder(listingStandard, 50, 'GRADE_A');

    // Scenario 3: Missing quality report -> 404
    const missingRes = await request(app)
      .get(`/api/buyer/order-requests/${order1.id}/quality-report`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(missingRes.status).toBe(404);

    // Submit report with missing readings, empty photos, unverified inspector on order1
    const assay1 = await qualityEscrowService.submitQualityAssayForOrder({
      directOrderId: order1.id,
      assignedGrade: 'GRADE_A',
      moisturePercent: null,
      foreignMatterPercent: null,
      photoUrls: [],
      inspectorName: 'Field Agent Raj',
      isInspectorVerified: false,
    });

    // Submit report on orderOther for mismatch check
    const assayOther = await qualityEscrowService.submitQualityAssayForOrder({
      directOrderId: orderOther.id,
      assignedGrade: 'GRADE_A',
      moisturePercent: 8.2,
      photoUrls: ['https://cdn.example.com/assay.jpg'],
      isInspectorVerified: true,
    });

    // Scenario 1 & 5 & 6 & 7: Buyer A reads valid report; missing readings/photos stay null/empty cleanly
    const getRes = await request(app)
      .get(`/api/buyer/order-requests/${order1.id}/quality-report`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.id).toBe(assay1.id);
    expect(getRes.body.data.readings.moisturePercent).toBeNull();
    expect(getRes.body.data.evidence.photoUrls).toEqual([]);
    expect(getRes.body.data.inspector.isVerified).toBe(false);
    expect(getRes.body.data.inspector.verificationMessage).toMatch(/unavailable/i);

    // Scenario 2: Buyer B attempting to view Buyer A's report -> 403
    const unauthRes = await request(app)
      .get(`/api/buyer/order-requests/${order1.id}/quality-report`)
      .set('Authorization', `Bearer ${buyerBToken}`);
    expect(unauthRes.status).toBe(403);

    // Scenario 4: Report from another order rejected with 409
    const mismatchRes = await request(app)
      .get(`/api/buyer/order-requests/${order1.id}/quality-report?reportId=${assayOther.id}`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(mismatchRes.status).toBe(409);
  });

  it('recalculates verified downgraded grade pricing, blocks missing tier price & conflicts, and blocks stale/early approval (Scenarios 8–15)', async () => {
    // Scenario 12: Attempt quality approval before agreement confirmation -> 409
    const unconfirmedRes = await request(app)
      .post('/api/buyer/order-requests')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        listingId: listingStandard.id,
        quantity: 20,
        unit: 'kg',
        preferredGrade: 'GRADE_A',
        idempotencyKey: `early-p4-${Date.now()}`,
      });
    const unconfirmedOrder = unconfirmedRes.body.data.order;
    createdOrderIds.push(unconfirmedOrder.id);

    const earlyApprove = await request(app)
      .post(`/api/buyer/order-requests/${unconfirmedOrder.id}/quality-approve`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ confirmApproval: true });
    expect(earlyApprove.status).toBe(409);
    await request(app)
      .post(`/api/buyer/order-requests/${unconfirmedOrder.id}/cancel`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({});

    // Scenario 9: Missing grade price (GRADE_C is null on listingMissingTier) -> blocks approval cleanly (422)
    const sparseOrder = await createConfirmedDirectOrder(listingMissingTier, 40, 'GRADE_A');
    await qualityEscrowService.submitQualityAssayForOrder({
      directOrderId: sparseOrder.id,
      assignedGrade: 'GRADE_C',
      moisturePercent: 11.4,
      isInspectorVerified: true,
    });

    const sparseApprove = await request(app)
      .post(`/api/buyer/order-requests/${sparseOrder.id}/quality-approve`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ confirmApproval: true });
    expect(sparseApprove.status).toBe(422);

    // Scenario 8 & 10 & 15: Negotiated GRADE_A (₹30), first report GRADE_B (outdated), second report GRADE_B (verified) -> ₹25 * 100 + 2% (₹50) = ₹2,550
    const diffOrder = await createConfirmedDirectOrder(listingStandard, 100, 'GRADE_A');
    const outdatedAssay = await qualityEscrowService.submitQualityAssayForOrder({
      directOrderId: diffOrder.id,
      assignedGrade: 'GRADE_A',
      moisturePercent: 9.0,
      isInspectorVerified: true,
    });
    const latestAssay = await qualityEscrowService.submitQualityAssayForOrder({
      directOrderId: diffOrder.id,
      assignedGrade: 'GRADE_B',
      moisturePercent: 10.5,
      foreignMatterPercent: 0.8,
      photoUrls: ['https://cdn.example.com/lot-gradeb.jpg'],
      inspectorName: 'Dr. S. Kulkarni (QA Lab)',
      isInspectorVerified: true,
    });

    // Scenario 15: Attempting approval with outdated/superseded report -> 409
    const staleApprove = await request(app)
      .post(`/api/buyer/order-requests/${diffOrder.id}/quality-approve`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ qualityReportId: outdatedAssay.id, confirmApproval: true });
    expect(staleApprove.status).toBe(409);

    // Inspect pricing on active Grade B report
    const reportCheck = await request(app)
      .get(`/api/buyer/order-requests/${diffOrder.id}/quality-report`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(reportCheck.status).toBe(200);
    expect(reportCheck.body.data.gradeComparison.gradeDiffers).toBe(true);
    expect(reportCheck.body.data.pricing.verifiedUnitPrice).toBe(25);
    expect(reportCheck.body.data.pricing.finalProduceAmount).toBe(2500);
    expect(reportCheck.body.data.pricing.platformFeeAmount).toBe(50);
    expect(reportCheck.body.data.pricing.finalPayableAmount).toBe(2550);
    expect(latestAssay.id).toBe(reportCheck.body.data.id);
  });

  it('executes escrow initialization, failure, cancellation, duplicate prevention, HMAC verification, and signed webhooks (Scenarios 11, 13, 16–24)', async () => {
    const order = await createConfirmedDirectOrder(listingStandard, 100, 'GRADE_A');
    const assay = await qualityEscrowService.submitQualityAssayForOrder({
      directOrderId: order.id,
      assignedGrade: 'GRADE_A',
      moisturePercent: 7.5,
      foreignMatterPercent: 0.2,
      photoUrls: ['https://cdn.example.com/tom-1.jpg'],
      inspectorName: 'APMC Inspector Deshmukh',
      isInspectorVerified: true,
    });

    // Scenario 11 & 16 & 17: Approve & init escrow -> stays ESCROW_PAYMENT_PENDING (not yet ESCROW_HELD!)
    const idemKey = `escrow-idem-${Date.now()}`;
    const initRes = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/quality-approve`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ qualityReportId: assay.id, idempotencyKey: idemKey, confirmApproval: true });
    expect(initRes.status).toBe(201);
    const txId = initRes.body.data.transactionId;
    const gwOrderId = initRes.body.data.gatewayOrderId;
    expect(initRes.body.data.amount).toBe(3060); // 30 * 100 + 2% (60)
    expect(initRes.body.data.orderStatus).toBe('ESCROW_PAYMENT_PENDING');
    expect(initRes.body.data.escrowStatus).toBe('PENDING');

    // Scenario 21: Duplicate init with same idempotencyKey replays safely without duplicate tx
    const dupInit = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/quality-approve`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ qualityReportId: assay.id, idempotencyKey: idemKey, confirmApproval: true });
    expect(dupInit.status).toBe(200);
    expect(dupInit.body.data.idempotentReplay).toBe(true);
    expect(dupInit.body.data.transactionId).toBe(txId);

    // Scenario 19: Failed signature leaves escrow UNFUNDED
    const badVerify = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/escrow/verify`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        transactionId: txId,
        gatewayOrderId: gwOrderId,
        gatewayPaymentId: 'pay_bad_001',
        gatewaySignature: 'forged_bad_sig',
      });
    expect(badVerify.status).toBe(422);

    const statusAfterFail = await request(app)
      .get(`/api/buyer/order-requests/${order.id}/escrow`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(statusAfterFail.body.data.escrowStatus).toBe('UNFUNDED');

    // Re-init & test Scenario 20: Buyer cancels payment
    const init2 = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/quality-approve`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ qualityReportId: assay.id, confirmApproval: true });
    expect(init2.status).toBe(201);

    const cancelPay = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/escrow/verify`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ transactionId: init2.body.data.transactionId, outcome: 'CANCEL' });
    expect(cancelPay.status).toBe(200);
    expect(cancelPay.body.data.cancelled).toBe(true);
    expect(cancelPay.body.data.escrowStatus).toBe('UNFUNDED');

    // Scenario 22: Invalid webhook signature rejected 400
    const badWebhook = await request(app)
      .post('/api/payments/webhook')
      .set('x-razorpay-signature', 'bad_webhook_sig')
      .send({ id: `evt_bad_${Date.now()}`, event: 'payment.captured' });
    expect(badWebhook.status).toBe(400);

    // Scenario 18 & 23 & 24: Re-init & confirm via signed Webhook -> funds ESCROW_HELD (not RELEASED)
    const init3 = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/quality-approve`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ qualityReportId: assay.id, confirmApproval: true });
    expect(init3.status).toBe(201);

    const webhookPayload = {
      id: `evt_ok_${Date.now()}`,
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_wh_${Date.now()}`,
            order_id: init3.body.data.gatewayOrderId,
          },
        },
      },
    };
    const whSig = crypto
      .createHmac('sha256', paymentGateway.webhookSecret)
      .update(JSON.stringify(webhookPayload))
      .digest('hex');

    const goodWebhook = await request(app)
      .post('/api/payments/webhook')
      .set('x-razorpay-signature', whSig)
      .send(webhookPayload);
    expect(goodWebhook.status).toBe(200);

    const statusAfterWh = await request(app)
      .get(`/api/buyer/order-requests/${order.id}/escrow`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(statusAfterWh.body.data.orderStatus).toBe('ESCROW_FUNDED');
    expect(statusAfterWh.body.data.escrowStatus).toBe('ESCROW_HELD'); // Not RELEASED prematurely
    expect(statusAfterWh.body.data.escrowAmount).toBe(3060);

    // Scenario 13: Duplicate quality approval after ESCROW_FUNDED blocked (409)
    const dupAfterFunded = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/quality-approve`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ qualityReportId: assay.id, confirmApproval: true });
    expect(dupAfterFunded.status).toBe(409);
  });

  it('validates & creates linked quality disputes, blocks duplicates/unauthorized, and blocks post-dispute approval (Scenarios 14, 25–30)', async () => {
    const order = await createConfirmedDirectOrder(listingStandard, 80, 'GRADE_A');
    const assay = await qualityEscrowService.submitQualityAssayForOrder({
      directOrderId: order.id,
      assignedGrade: 'GRADE_A',
      moisturePercent: 18.5,
      foreignMatterPercent: 4.2,
      visualDefects: 'Excess cracking',
      photoUrls: ['https://cdn.example.com/defect.jpg'],
      isInspectorVerified: true,
    });

    // Scenario 26: Empty/short description rejected 422
    const emptyDesc = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/disputes`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        qualityReportId: assay.id,
        category: 'MOISTURE_LEVEL_CONCERN',
        description: 'bad',
      });
    expect(emptyDesc.status).toBe(422);

    // Scenario 28: Unauthorized buyer blocked 403
    const unauthDispute = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/disputes`)
      .set('Authorization', `Bearer ${buyerBToken}`)
      .send({
        qualityReportId: assay.id,
        category: 'MOISTURE_LEVEL_CONCERN',
        description: 'Attempting to dispute someone else order cleanly blocked.',
      });
    expect(unauthDispute.status).toBe(403);

    // Scenario 25 & 29 & 30: Valid dispute links to order & QualityAssay, protects escrow UNFUNDED
    const disputeRes = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/disputes`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        qualityReportId: assay.id,
        category: 'MOISTURE_LEVEL_CONCERN',
        description: 'Moisture is 18.5% vs permissible <12% threshold with visible cracks.',
        evidenceUrls: ['https://cdn.example.com/buyer-check.jpg'],
      });
    expect(disputeRes.status).toBe(201);
    expect(disputeRes.body.data.directOrderId).toBe(order.id);
    expect(disputeRes.body.data.qualityAssayId).toBe(assay.id);
    expect(disputeRes.body.data.status).toBe('OPEN');
    expect(disputeRes.body.data.escrowSnapshotStatus).toBe('UNFUNDED');

    // Scenario 27: Duplicate dispute blocked 409
    const dupDispute = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/disputes`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        qualityReportId: assay.id,
        category: 'VISIBLE_PRODUCE_DAMAGE',
        description: 'Trying to raise a second duplicate dispute on the same order.',
      });
    expect(dupDispute.status).toBe(409);

    // Scenario 14: Approval attempt after dispute raised blocked 409
    const approveAfterDispute = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/quality-approve`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ qualityReportId: assay.id, confirmApproval: true });
    expect(approveAfterDispute.status).toBe(409);
  });
});
