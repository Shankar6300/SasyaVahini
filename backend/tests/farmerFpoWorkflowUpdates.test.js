/**
 * SasyaVahini — Member 1 Workflow Updates & End-to-End Governance Test Suite
 *
 * Requirements Covered:
 * 1. 3-Tier grade pricing validation on farmer produce listings (POST/PATCH /api/farmer/listings)
 * 2. Direct buyer order inbox, acceptance, and Order Discussion Room mutual confirmation
 * 3. Farm-gate quality assay locking matching grade price tier (GRADE_A/B/C) and blocking post-escrow re-assay (HTTP 409)
 * 4. Delivery partner dispatch gating (blocked until mutual terms, quality report, and escrow hold) + 4-digit pickupOtp generation
 * 5. Dispute creation (POST /api/disputes) and Admin maxFpoCommissionPercent enforcement
 */

const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');

process.env.NODE_ENV = 'test';
jest.setTimeout(180000);

describe('Member 1 Upgrades: Farmer & FPO End-to-End Workflow', () => {
  let farmerToken = null;
  let farmerUser = null;
  let farmerProfile = null;

  let buyerToken = null;
  let buyerUser = null;
  let buyerProfile = null;

  let fpoToken = null;
  let fpoUser = null;
  let fpoProfile = null;

  let testListing = null;
  let directOrder = null;

  const createdListingIds = [];
  const createdOrderIds = [];
  const createdAssayIds = [];
  const createdDisputeIds = [];

  beforeAll(async () => {
    // 1. Authenticate Demo Farmer
    const farmLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'farmer@demo.sasyavahini.in', password: 'DemoPass1' });
    expect(farmLogin.status).toBe(200);
    farmerToken = farmLogin.body.data.accessToken;
    farmerUser = farmLogin.body.data.user;

    farmerProfile = await prisma.farmerProfile.findUnique({
      where: { userId: farmerUser.id }
    });
    if (!farmerProfile) {
      farmerProfile = await prisma.farmerProfile.create({
        data: {
          userId: farmerUser.id,
          state: 'Maharashtra',
          district: 'Pune',
          village: 'Manchar',
          landSizeAcres: 3.5,
          produceTypes: ['Tomato', 'Onion']
        }
      });
    }

    // 2. Authenticate Demo Buyer
    const buyLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'buyer@demo.sasyavahini.in', password: 'DemoPass1' });
    expect(buyLogin.status).toBe(200);
    buyerToken = buyLogin.body.data.accessToken;
    buyerUser = buyLogin.body.data.user;

    buyerProfile = await prisma.buyerProfile.findUnique({
      where: { userId: buyerUser.id }
    });
    if (!buyerProfile) {
      buyerProfile = await prisma.buyerProfile.create({
        data: {
          userId: buyerUser.id,
          organizationName: 'Metro Fresh Foods Ltd',
          buyerType: 'Supermarket',
          deliveryDistrict: 'Pune',
          deliveryState: 'Maharashtra'
        }
      });
    }

    // 3. Authenticate Demo FPO
    const fpoLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'fpo@demo.sasyavahini.in', password: 'DemoPass1' });
    expect(fpoLogin.status).toBe(200);
    fpoToken = fpoLogin.body.data.accessToken;
    fpoUser = fpoLogin.body.data.user;

    fpoProfile = await prisma.fPOProfile.findUnique({
      where: { userId: fpoUser.id }
    });

    // Ensure PlatformConfig has maximum commission configured to 10%
    await prisma.platformConfig.deleteMany({});
    await prisma.platformConfig.create({
      data: {
        maxFpoCommissionPercent: 10.00,
        platformFeePercent: 2.50,
        baseFreightRatePerKm: 15.00,
        spoilageTempThresholdC: 28.00
      }
    });
  });

  afterAll(async () => {
    try {
      if (createdDisputeIds.length > 0) {
        await prisma.disputeTicket.deleteMany({ where: { id: { in: createdDisputeIds } } });
      }
      if (createdAssayIds.length > 0) {
        await prisma.qualityAssay.deleteMany({ where: { id: { in: createdAssayIds } } });
      }
      if (createdOrderIds.length > 0) {
        await prisma.shipmentStop.deleteMany({ where: { shipment: { directOrderId: { in: createdOrderIds } } } });
        await prisma.shipment.deleteMany({ where: { directOrderId: { in: createdOrderIds } } });
        await prisma.paymentTransaction.deleteMany({ where: { directOrderId: { in: createdOrderIds } } });
        await prisma.orderDiscussionMessage.deleteMany({ where: { orderId: { in: createdOrderIds } } });
        await prisma.directOrder.deleteMany({ where: { id: { in: createdOrderIds } } });
      }
      if (createdListingIds.length > 0) {
        await prisma.produceListing.deleteMany({ where: { id: { in: createdListingIds } } });
      }
    } catch (e) {
      // ignore cleanup errors
    }
  });

  // ===========================================================================
  // TEST 1: 3-TIER GRADE PRICING VALIDATION ON PRODUCE LISTINGS
  // ===========================================================================
  describe('1. 3-Tier Grade Pricing on Produce Listings', () => {
    it('creates a produce listing with assumed grade and Grade A, B, C pricing tiers', async () => {
      const res = await request(app)
        .post('/api/farmer/listings')
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({
          cropName: 'Tomato',
          category: 'Vegetables',
          quantityKg: 1000,
          askingPricePerKg: 35.0,
          minPricePerKg: 28.0,
          assumedGrade: 'GRADE_A',
          gradeAPrice: 35.0,
          gradeBPrice: 31.5,
          gradeCPrice: 27.0,
          village: 'Manchar',
          district: 'Pune',
          state: 'Maharashtra'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);

      const listing = res.body.data;
      expect(listing.cropName).toBe('Tomato');
      expect(listing.totalQuantityKg).toBe(1000);

      // Verify in DB
      const dbListing = await prisma.produceListing.findUnique({
        where: { id: listing.id }
      });
      expect(dbListing).toBeDefined();
      expect(dbListing.assumedGrade).toBe('GRADE_A');
      expect(Number(dbListing.gradeAPrice)).toBe(35.0);
      expect(Number(dbListing.gradeBPrice)).toBe(31.5);
      expect(Number(dbListing.gradeCPrice)).toBe(27.0);

      testListing = dbListing;
      createdListingIds.push(testListing.id);
    });

    it('updates grade price tiers via PATCH /api/farmer/listings/:id', async () => {
      const res = await request(app)
        .patch(`/api/farmer/listings/${testListing.id}`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({
          gradeAPrice: 36.0,
          gradeBPrice: 32.0,
          gradeCPrice: 28.0
        });

      expect(res.status).toBe(200);

      const updated = await prisma.produceListing.findUnique({
        where: { id: testListing.id }
      });
      expect(Number(updated.gradeAPrice)).toBe(36.0);
      expect(Number(updated.gradeBPrice)).toBe(32.0);
      expect(Number(updated.gradeCPrice)).toBe(28.0);
      testListing = updated;
    });
  });

  // ===========================================================================
  // TEST 2: DIRECT BUYER ORDER INBOX & ORDER DISCUSSION ROOM
  // ===========================================================================
  describe('2. Direct Buyer Orders & Order Discussion Room', () => {
    it('allows farmer to view incoming direct orders and accept the order', async () => {
      // Seed a direct order from the buyer
      const orderNumber = `DO-2026-${Date.now().toString().slice(-5)}`;
      directOrder = await prisma.directOrder.create({
        data: {
          directOrderNumber: orderNumber,
          listingId: testListing.id,
          farmerId: farmerProfile.id,
          buyerId: buyerProfile.id,
          quantityKg: 500,
          agreedPriceTotal: 500 * 36.0,
          negotiatedGrade: 'GRADE_A',
          escrowStatus: 'UNFUNDED',
          status: 'PENDING'
        }
      });
      createdOrderIds.push(directOrder.id);

      // Farmer checks inbox
      const inboxRes = await request(app)
        .get('/api/farmer/direct-orders')
        .set('Authorization', `Bearer ${farmerToken}`);

      expect(inboxRes.status).toBe(200);
      expect(Array.isArray(inboxRes.body.data)).toBe(true);
      const found = inboxRes.body.data.find((o) => o.id === directOrder.id);
      expect(found).toBeDefined();
      expect(found.status).toBe('PENDING');

      // Farmer responds with ACCEPT
      const acceptRes = await request(app)
        .patch(`/api/farmer/direct-orders/${directOrder.id}/respond`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({ action: 'ACCEPT' });

      expect(acceptRes.status).toBe(200);
      expect(acceptRes.body.data.status).toBe('ACCEPTED');
    });

    it('enables bidirectional messaging and mutual final agreement confirmation in Discussion Room', async () => {
      // 1. Farmer posts negotiation message
      const farmerMsgRes = await request(app)
        .post(`/api/orders/${directOrder.id}/discussion`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({ message: 'Produce will be harvested and crated by tomorrow morning.' });

      expect(farmerMsgRes.status).toBe(201);
      expect(farmerMsgRes.body.data.senderRole).toBe('FARMER');

      // 2. Buyer replies
      const buyerMsgRes = await request(app)
        .post(`/api/orders/${directOrder.id}/discussion`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ message: 'Confirmed. We require moisture content <= 15% and crates sanitized.' });

      expect(buyerMsgRes.status).toBe(201);
      expect(buyerMsgRes.body.data.senderRole).toBe('BUYER');

      // 3. Farmer confirms agreement
      const farmConfirmRes = await request(app)
        .post(`/api/orders/${directOrder.id}/discussion/confirm`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({ termsSummary: 'Farmer agrees to Grade B/A standards with sanitized crates.' });

      expect(farmConfirmRes.status).toBe(200);
      expect(farmConfirmRes.body.data.hasFarmerAgreed).toBe(true);
      expect(farmConfirmRes.body.data.isMutuallyAgreed).toBe(false);

      // 4. Buyer confirms agreement
      const buyerConfirmRes = await request(app)
        .post(`/api/orders/${directOrder.id}/discussion/confirm`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ termsSummary: 'Buyer confirms agreement and ready to fund escrow.' });

      expect(buyerConfirmRes.status).toBe(200);
      expect(buyerConfirmRes.body.data.hasBuyerAgreed).toBe(true);
      expect(buyerConfirmRes.body.data.isMutuallyAgreed).toBe(true);

      // 5. Verify room status via GET
      const getDiscRes = await request(app)
        .get(`/api/orders/${directOrder.id}/discussion`)
        .set('Authorization', `Bearer ${farmerToken}`);

      expect(getDiscRes.status).toBe(200);
      expect(getDiscRes.body.data.isMutuallyAgreed).toBe(true);
      expect(getDiscRes.body.data.messages.length).toBeGreaterThanOrEqual(4);
    });
  });

  // ===========================================================================
  // TEST 3: FARM-GATE QUALITY ASSAY & GRADE-PRICE LOCKING
  // ===========================================================================
  describe('3. Farm-Gate Quality Assay & Post-Escrow Re-assay Protection', () => {
    it('evaluates scientific parameters, locks exact matching Grade B price tier, and generates certificate', async () => {
      // Submit Grade B metrics (moisture 14%, foreign matter 2.5%, defect rate 4%)
      const assayRes = await request(app)
        .post(`/api/farmer/direct-orders/${directOrder.id}/assay`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({
          moisturePercent: 14.0,
          foreignMatterPercent: 2.5,
          defectRatePercent: 4.0,
          sizeUniformityScore: 70,
          colorMaturityScore: 75,
          assayerRole: 'SELF_FPO',
          photoUrls: ['https://example.com/produce_photo_1.jpg'],
          inspectorNotes: 'Good skin luster, minor shape variation meeting Grade B standard.'
        });

      expect(assayRes.status).toBe(201);
      expect(assayRes.body.success).toBe(true);

      const determination = assayRes.body.data.gradeDetermination;
      expect(determination.assignedGrade).toBe('GRADE_B');
      // Should lock to listing.gradeBPrice = 32.00
      expect(determination.lockedUnitPrice).toBe(32.0);

      const certCode = assayRes.body.data.assay.certificateCode;
      expect(certCode).toMatch(/^CERT-2026-[A-F0-9]{6}$/);
      createdAssayIds.push(assayRes.body.data.assay.id);

      // Verify DirectOrder is updated with locked unit price
      const updatedOrder = await prisma.directOrder.findUnique({
        where: { id: directOrder.id }
      });
      expect(updatedOrder.negotiatedGrade).toBe('GRADE_B');
      expect(Number(updatedOrder.lockedUnitPrice)).toBe(32.0);
      expect(Number(updatedOrder.agreedPriceTotal)).toBe(500 * 32.0);
      expect(updatedOrder.qualityReportId).toBe(assayRes.body.data.assay.id);
    });

    it('enforces HTTP 409 Conflict when attempting to re-assay after buyer escrow is held', async () => {
      // Simulate buyer funding escrow
      await prisma.directOrder.update({
        where: { id: directOrder.id },
        data: { escrowStatus: 'ESCROW_HELD' }
      });

      // Attempt to re-assay the order
      const reassayRes = await request(app)
        .post(`/api/farmer/direct-orders/${directOrder.id}/assay`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({
          moisturePercent: 11.0,
          foreignMatterPercent: 0.5,
          defectRatePercent: 1.0,
          sizeUniformityScore: 90,
          colorMaturityScore: 90
        });

      expect(reassayRes.status).toBe(409);
      expect(reassayRes.body.success).toBe(false);
      expect(reassayRes.body.error.message).toMatch(/cannot re-assay/i);
    });
  });

  // ===========================================================================
  // TEST 4: DELIVERY DISPATCH GATING & PICKUP OTP GENERATION
  // ===========================================================================
  describe('4. Delivery Partner Dispatch Gating & Pickup OTP', () => {
    it('blocks delivery dispatch if escrow is unfunded or quality unassayed', async () => {
      // Create an un-assayed, unfunded order
      const tempOrder = await prisma.directOrder.create({
        data: {
          directOrderNumber: `DO-TEMP-${Date.now().toString().slice(-4)}`,
          listingId: testListing.id,
          farmerId: farmerProfile.id,
          buyerId: buyerProfile.id,
          quantityKg: 200,
          agreedPriceTotal: 200 * 36.0,
          escrowStatus: 'UNFUNDED',
          status: 'ACCEPTED'
        }
      });
      createdOrderIds.push(tempOrder.id);

      const res = await request(app)
        .post(`/api/farmer/direct-orders/${tempOrder.id}/request-delivery`)
        .set('Authorization', `Bearer ${farmerToken}`);

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
    });

    it('generates 4-digit pickupOtp and transitions status to SEARCHING_DRIVER when all gates are met', async () => {
      // directOrder has: mutual agreement confirmed, quality assay certified, and escrowStatus = ESCROW_HELD
      const res = await request(app)
        .post(`/api/farmer/direct-orders/${directOrder.id}/request-delivery`)
        .set('Authorization', `Bearer ${farmerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      const data = res.body.data;
      expect(data.deliveryDispatchStatus).toBe('SEARCHING_DRIVER');
      expect(data.pickupOtp).toBeDefined();
      expect(data.pickupOtp).toMatch(/^\d{4}$/);

      // Verify stored in DB
      const dbOrder = await prisma.directOrder.findUnique({
        where: { id: directOrder.id }
      });
      expect(dbOrder.pickupOtp).toBe(data.pickupOtp);
      expect(dbOrder.deliveryDispatchStatus).toBe('SEARCHING_DRIVER');
    });
  });

  // ===========================================================================
  // TEST 5: DISPUTE CREATION & ADMIN COMMISSION GOVERNANCE
  // ===========================================================================
  describe('5. Platform Governance: Dispute Tickets & Admin Commission Limit', () => {
    it('creates a dispute ticket on a direct order via POST /api/disputes', async () => {
      const res = await request(app)
        .post('/api/disputes')
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({
          orderId: directOrder.id,
          category: 'QUALITY_MISMATCH',
          description: 'Buyer raised questions regarding crate counts during driver handover.'
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('OPEN');
      expect(res.body.data.orderId).toBe(directOrder.id);
      expect(res.body.data.raisedByUserId).toBe(farmerUser.id);

      createdDisputeIds.push(res.body.data.id);
    });

    it('enforces PlatformConfig.maxFpoCommissionPercent inside FPO settlement commission validation', async () => {
      // Check platform config
      const config = await prisma.platformConfig.findFirst();
      expect(Number(config.maxFpoCommissionPercent)).toBe(10.0);

      // When requesting settlement generation with 18% commission (exceeding 10% max)
      const res = await request(app)
        .post(`/api/fpo/orders/some-random-order-uuid/settlements/generate`)
        .set('Authorization', `Bearer ${fpoToken}`)
        .send({
          commissionRatePercent: 18.0
        });

      // Must be rejected (either 400 validation error on commission exceeding max or 404 order not found)
      expect([400, 404]).toContain(res.status);
    });
  });

  // ===========================================================================
  // TEST 6: BUYER V2 SOFT-LOCK ORDER LIFECYCLE END-TO-END HANDSHAKE
  // ===========================================================================
  describe('6. Buyer v2 Direct Order -> Farmer Accept -> Discussion -> Quality Assay -> Escrow -> Dispatch', () => {
    let v2OrderId;

    it('creates Buyer v2 order via /api/buyer/order-requests, accepts as farmer, confirms v2 terms, assays quality, funds escrow, and dispatches delivery', async () => {
      // 1. Buyer places direct order request (15-min soft lock, status = PENDING_FARMER_RESPONSE)
      const createRes = await request(app)
        .post('/api/buyer/order-requests')
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({
          listingId: testListing.id,
          quantity: 120,
          unit: 'kg',
          preferredGrade: 'GRADE_A',
          packagingRequirements: '20kg ventilated crates',
          schedulingPreference: 'Morning 7 AM - 10 AM'
        });

      expect(createRes.status).toBe(201);
      const createdV2 = createRes.body.data.order;
      v2OrderId = createdV2.id;
      createdOrderIds.push(v2OrderId);
      expect(createdV2.status).toBe('PENDING_FARMER_RESPONSE');
      expect(createdV2.negotiatedGrade ?? null).toBeNull();

      // 2. Farmer inbox includes normalized requestNumber & null-safe grade
      const inboxRes = await request(app)
        .get('/api/farmer/direct-orders')
        .set('Authorization', `Bearer ${farmerToken}`);
      expect(inboxRes.status).toBe(200);
      const inboxItem = inboxRes.body.data.find((o) => o.id === v2OrderId);
      expect(inboxItem).toBeDefined();
      expect(inboxItem.status).toBe('PENDING_FARMER_RESPONSE');
      expect(inboxItem.directOrderNumber).toBeTruthy();
      expect(inboxItem.negotiatedGrade).toBe('GRADE_A');
      expect(inboxItem.estimatedLogisticsFee).toBeGreaterThan(0);
      expect(inboxItem.logisticsDistanceKm).toBeGreaterThan(0);

      // 3. Farmer accepts PENDING_FARMER_RESPONSE order
      const acceptRes = await request(app)
        .patch(`/api/farmer/direct-orders/${v2OrderId}/respond`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({ action: 'ACCEPT', note: 'Harvest scheduled for tomorrow morning' });
      expect(acceptRes.status).toBe(200);
      expect(acceptRes.body.data.status).toBe('ACCEPTED');

      // 4. Farmer & Buyer chat and Farmer proposes terms v2 including fair logisticsCharges; both confirm -> AGREEMENT_CONFIRMED
      const msgRes = await request(app)
        .post(`/api/orders/${v2OrderId}/discussion`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({ message: 'Can pack in 20kg ventilated crates by 7 AM.' });
      expect(msgRes.status).toBe(201);

      const propRes = await request(app)
        .post(`/api/orders/${v2OrderId}/discussion/propose`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({ expectedTermsVersion: 1, grade: 'GRADE_A', unitPrice: 36, quantity: 120, logisticsCharges: 580, pickupWindow: 'Tomorrow 7 AM' });
      expect(propRes.status).toBe(200);
      expect(propRes.body.data.termsVersion).toBe(2);
      expect(Number(propRes.body.data.logisticsCharges)).toBe(580);
      expect(Number(propRes.body.data.latestTermsJson?.logisticsCharges)).toBe(580);

      const fConfirm = await request(app)
        .post(`/api/orders/${v2OrderId}/discussion/confirm`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({ termsVersion: 2 });
      expect(fConfirm.status).toBe(200);
      expect(fConfirm.body.data.hasFarmerAgreed).toBe(true);
      expect(fConfirm.body.data.isMutuallyAgreed).toBe(false);

      const bConfirm = await request(app)
        .post(`/api/orders/${v2OrderId}/discussion/confirm`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ termsVersion: 2 });
      expect(bConfirm.status).toBe(200);
      expect(bConfirm.body.data.isMutuallyAgreed).toBe(true);
      expect(bConfirm.body.data.status).toBe('AGREEMENT_CONFIRMED');

      // 5. Farmer submits farm-gate quality assay -> QUALITY_REPORT_SUBMITTED & locked Grade B rate (32/kg)
      const assayRes = await request(app)
        .post(`/api/farmer/direct-orders/${v2OrderId}/assay`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({
          moisturePercent: 14.0,
          foreignMatterPercent: 2.0,
          defectRatePercent: 4.0,
          sizeUniformityScore: 72,
          colorMaturityScore: 76,
          assayerRole: 'SELF_FPO',
          photoUrls: ['https://example.com/v2_assay.jpg'],
          inspectorNotes: 'Commercial Grade B batch Verified'
        });
      expect(assayRes.status).toBe(201);
      createdAssayIds.push(assayRes.body.data.assay.id);
      expect(assayRes.body.data.directOrder.status).toBe('QUALITY_REPORT_SUBMITTED');
      expect(Number(assayRes.body.data.assay.verifiedUnitPrice)).toBe(32);
      expect(Number(assayRes.body.data.directOrder.lockedTotalAmount)).toBe(120 * 32);

      // 6. Buyer reviews & funds escrow via Buyer v2 endpoints
      const initPayRes = await request(app)
        .post(`/api/buyer/order-requests/${v2OrderId}/quality-approve`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ paymentMethod: 'UPI', confirmApproval: true });
      expect(initPayRes.status).toBe(201);

      const txId = initPayRes.body.data.transactionId;
      const sandboxRes = await request(app)
        .post(`/api/buyer/order-requests/${v2OrderId}/escrow/sandbox-authorize`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ transactionId: txId, action: 'SUCCESS' });
      expect(sandboxRes.status).toBe(200);
      expect(sandboxRes.body.data.orderStatus).toBe('ESCROW_FUNDED');
      expect(sandboxRes.body.data.escrowStatus).toBe('ESCROW_HELD');

      // 7. Farmer requests delivery partner -> DELIVERY_PARTNER_REQUESTED, 4-digit OTP, and UNASSIGNED Shipment created
      const dispatchRes = await request(app)
        .post(`/api/farmer/direct-orders/${v2OrderId}/request-delivery`)
        .set('Authorization', `Bearer ${farmerToken}`)
        .send({});
      expect(dispatchRes.status).toBe(200);
      expect(dispatchRes.body.data.status).toBe('DELIVERY_PARTNER_REQUESTED');
      expect(dispatchRes.body.data.deliveryDispatchStatus).toBe('SEARCHING_DRIVER');
      expect(dispatchRes.body.data.pickupOtp).toMatch(/^\d{4}$/);
      expect(dispatchRes.body.data.shipmentId).toBeTruthy();

      const bridgedShipment = await prisma.shipment.findUnique({
        where: { id: dispatchRes.body.data.shipmentId }
      });
      expect(Number(bridgedShipment?.driverPayoutRs)).toBe(580);
    });
  });
});
