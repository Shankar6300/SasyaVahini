/**
 * SasyaVahini — Version 2 Phase 3: Direct Order Request, 15-Min Lock, Discussion Room & Final Agreement Tests
 *
 * Covers required test scenarios 1–22 against PostgreSQL & Express API:
 * - Order request creation, validation (invalid qty, over-stock), and idempotency/duplicate protection
 * - Concurrent multi-buyer reservation race condition protection (SELECT ... FOR UPDATE)
 * - Authoritative 15-minute server reservation countdown & expiration release
 * - Farmer acceptance, farmer rejection (releasing soft reservation), and buyer cancellation
 * - Order-scoped Discussion Room message persistence & participant authorization (403 checks)
 * - Versioned terms proposals, counterproposals, invalidation of prior confirmations, and mutual AGREEMENT_CONFIRMED
 */

const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const directOrderService = require('../src/services/directOrder.service');

describe('Version 2 Phase 3: Direct Order Request, 15-Min Soft Lock, Discussion & Agreement', () => {
  let buyerAToken;
  let buyerAUser;
  let buyerBToken;
  let buyerBUser;
  let farmerUser;
  let farmerProfile;
  let otherFarmerUser;
  let testListingA;
  let testListingB;
  let buyerAAddressId;

  const createdUserIds = [];
  const createdListingIds = [];
  const createdOrderIds = [];

  beforeAll(async () => {
    const pwHash = await bcrypt.hash('DemoPass1!', 6);
    const ts = Date.now();

    // Buyer A (demo buyer with addresses)
    const loginA = await request(app)
      .post('/api/auth/login')
      .send({ email: 'buyer@demo.sasyavahini.in', password: 'DemoPass1' });
    buyerAToken = loginA.body.data.accessToken;
    buyerAUser = loginA.body.data.user;

    const addrRes = await request(app)
      .get('/api/buyer/addresses')
      .set('Authorization', `Bearer ${buyerAToken}`);
    buyerAAddressId = addrRes.body.data?.[0]?.id || null;

    // Buyer B (second concurrent buyer)
    const bUser = await prisma.user.create({
      data: {
        email: `phase3-buyer-b-${ts}@test.sasyavahini.in`,
        phone: `+9198${String(ts).slice(-8)}`,
        passwordHash: pwHash,
        name: 'Concurrent Buyer B',
        role: 'BUYER',
        status: 'ACTIVE',
      },
    });
    createdUserIds.push(bUser.id);
    buyerBUser = bUser;
    await prisma.buyerProfile.create({
      data: {
        userId: bUser.id,
        organizationName: 'Deccan Agro Mart',
        buyerType: 'Wholesaler',
        deliveryState: 'Maharashtra',
        deliveryDistrict: 'Pune',
        deliveryAddress: 'Market Yard Gate 2, Pune',
      },
    });
    const loginB = await request(app)
      .post('/api/auth/login')
      .send({ email: bUser.email, password: 'DemoPass1!' });
    buyerBToken = loginB.body.data.accessToken;

    // Associated Farmer
    const fUser = await prisma.user.create({
      data: {
        email: `phase3-farmer-${ts}@test.sasyavahini.in`,
        phone: `+9197${String(ts).slice(-8)}`,
        passwordHash: pwHash,
        name: 'Kisan Phase3 Grower',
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

    // Unrelated Farmer (for negative 403 tests)
    const ofUser = await prisma.user.create({
      data: {
        email: `phase3-other-farmer-${ts}@test.sasyavahini.in`,
        phone: `+9196${String(ts).slice(-8)}`,
        passwordHash: pwHash,
        name: 'Unrelated Farmer',
        role: 'FARMER',
        status: 'ACTIVE',
      },
    });
    createdUserIds.push(ofUser.id);
    otherFarmerUser = ofUser;
    await prisma.farmerProfile.create({
      data: {
        userId: ofUser.id,
        state: 'Maharashtra',
        district: 'Nashik',
        village: 'Niphad',
      },
    });

    // Dedicated test listings owned by farmerProfile
    testListingA = await prisma.produceListing.create({
      data: {
        farmerId: farmerProfile.id,
        cropName: 'Phase3 Vine Tomato',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        assumedGrade: 'GRADE_A',
        totalQuantityKg: 100,
        reservedQty: 0,
        soldQty: 0,
        askingPricePerKg: 30,
        minPricePerKg: 24,
        gradeAPrice: 30,
        gradeBPrice: 26,
        gradeCPrice: 20,
        unit: 'kg',
        harvestDate: new Date(),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Manchar',
        latitude: 18.8226,
        longitude: 73.9233,
        status: 'AVAILABLE',
      },
    });
    createdListingIds.push(testListingA.id);

    testListingB = await prisma.produceListing.create({
      data: {
        farmerId: farmerProfile.id,
        cropName: 'Phase3 Red Onion',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        assumedGrade: 'GRADE_A',
        totalQuantityKg: 200,
        reservedQty: 0,
        soldQty: 0,
        askingPricePerKg: 25,
        minPricePerKg: 20,
        gradeAPrice: 25,
        gradeBPrice: 22,
        gradeCPrice: 18,
        unit: 'kg',
        harvestDate: new Date(),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Junnar',
        latitude: 19.2089,
        longitude: 73.8745,
        status: 'AVAILABLE',
      },
    });
    createdListingIds.push(testListingB.id);
  });

  afterAll(async () => {
    try {
      if (createdOrderIds.length > 0) {
        await prisma.directOrder.deleteMany({ where: { id: { in: createdOrderIds } } });
      }
      await prisma.directOrder.deleteMany({ where: { listingId: { in: createdListingIds } } });
      await prisma.produceListing.deleteMany({ where: { id: { in: createdListingIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.auditLog.deleteMany({ where: { userId: { in: createdUserIds } } });
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  it('validates quantity, rejects invalid or over-stock requests cleanly', async () => {
    // 1. Invalid quantity <= 0
    const badQty = await request(app)
      .post('/api/buyer/order-requests')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        listingId: testListingA.id,
        quantity: 0,
        unit: 'kg',
        preferredGrade: 'GRADE_A',
      });
    expect(badQty.status).toBe(422);

    // 2. Exceeds available stock (100 kg)
    const overStock = await request(app)
      .post('/api/buyer/order-requests')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        listingId: testListingA.id,
        quantity: 150,
        unit: 'kg',
        preferredGrade: 'GRADE_A',
      });
    expect(overStock.status).toBe(409);

    const listing = await prisma.produceListing.findUnique({ where: { id: testListingA.id } });
    expect(listing.reservedQty).toBe(0);
  });

  it('handles concurrent multi-buyer reservation race without over-allocating inventory (Scenarios 4 & 21)', async () => {
    // 100 kg total: Buyer A and Buyer B simultaneously request 60 kg each
    const [resA, resB] = await Promise.all([
      request(app)
        .post('/api/buyer/order-requests')
        .set('Authorization', `Bearer ${buyerAToken}`)
        .send({
          listingId: testListingA.id,
          quantity: 60,
          unit: 'kg',
          preferredGrade: 'GRADE_A',
          deliveryAddressId: buyerAAddressId,
          idempotencyKey: `race-a-${Date.now()}`,
        }),
      request(app)
        .post('/api/buyer/order-requests')
        .set('Authorization', `Bearer ${buyerBToken}`)
        .send({
          listingId: testListingA.id,
          quantity: 60,
          unit: 'kg',
          preferredGrade: 'GRADE_A',
          idempotencyKey: `race-b-${Date.now()}`,
        }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winner = resA.status === 201 ? resA.body.data.order : resB.body.data.order;
    createdOrderIds.push(winner.id);

    expect(winner.status).toBe('PENDING_FARMER_RESPONSE');
    expect(winner.reservation.durationMinutes).toBe(15);
    expect(winner.reservation.remainingSeconds).toBeGreaterThan(800);
    expect(winner.reservation.remainingSeconds).toBeLessThanOrEqual(900);

    // Stock reserved strictly equals 60 kg (never 120 kg)
    const afterRace = await prisma.produceListing.findUnique({ where: { id: testListingA.id } });
    expect(afterRace.reservedQty).toBe(60);
    expect(afterRace.status).toBe('PARTIALLY_RESERVED');

    // Duplicate idempotencyKey returns existing request without reserving twice
    const dupKey = `idem-${Date.now()}`;
    const first = await request(app)
      .post('/api/buyer/order-requests')
      .set('Authorization', `Bearer ${buyerBToken}`)
      .send({
        listingId: testListingA.id,
        quantity: 10,
        unit: 'kg',
        preferredGrade: 'GRADE_B',
        idempotencyKey: dupKey,
      });
    expect(first.status).toBe(201);
    createdOrderIds.push(first.body.data.order.id);

    const second = await request(app)
      .post('/api/buyer/order-requests')
      .set('Authorization', `Bearer ${buyerBToken}`)
      .send({
        listingId: testListingA.id,
        quantity: 10,
        unit: 'kg',
        preferredGrade: 'GRADE_B',
        idempotencyKey: dupKey,
      });
    expect(second.status).toBe(200);
    expect(second.body.data.duplicateSuppressed).toBe(true);

    const afterDup = await prisma.produceListing.findUnique({ where: { id: testListingA.id } });
    expect(afterDup.reservedQty).toBe(70); // 60 + 10 once
  });

  it('releases reserved inventory on farmer rejection and disables discussion/confirmation (Scenarios 8 & 9)', async () => {
    const reqRes = await request(app)
      .post('/api/buyer/order-requests')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        listingId: testListingB.id,
        quantity: 50,
        unit: 'kg',
        preferredGrade: 'GRADE_A',
        idempotencyKey: `reject-flow-${Date.now()}`,
      });
    expect(reqRes.status).toBe(201);
    const order = reqRes.body.data.order;
    createdOrderIds.push(order.id);

    let listing = await prisma.produceListing.findUnique({ where: { id: testListingB.id } });
    expect(listing.reservedQty).toBe(50);

    // Unrelated farmer blocked from responding
    await expect(
      directOrderService.respondToDirectOrderAsFarmer(otherFarmerUser.id, order.id, {
        decision: 'REJECT',
        rejectionReason: 'Spoof attempt',
      }),
    ).rejects.toThrow(/Only the associated farmer/);

    // Associated farmer rejects
    const rejected = await directOrderService.respondToDirectOrderAsFarmer(farmerUser.id, order.id, {
      decision: 'REJECT',
      rejectionReason: 'Minimum lot threshold for Pune route is 80 kg',
    });
    expect(rejected.status).toBe('REJECTED');
    expect(rejected.rejectionReason).toContain('Minimum lot threshold');
    expect(rejected.reservation.status).toBe('RELEASED');

    // Listing inventory released back to 0
    listing = await prisma.produceListing.findUnique({ where: { id: testListingB.id } });
    expect(listing.reservedQty).toBe(0);
    expect(listing.status).toBe('AVAILABLE');

    // Sending message to rejected order blocked
    const msgAttempt = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/messages`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ message: 'Can we still talk?' });
    expect(msgAttempt.status).toBe(409);
  });

  it('expires reservations after 15 minutes, releases stock, and blocks late confirmation (Scenarios 6 & 22)', async () => {
    const reqRes = await request(app)
      .post('/api/buyer/order-requests')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        listingId: testListingB.id,
        quantity: 40,
        unit: 'kg',
        preferredGrade: 'GRADE_A',
        idempotencyKey: `expiry-flow-${Date.now()}`,
      });
    expect(reqRes.status).toBe(201);
    const order = reqRes.body.data.order;
    createdOrderIds.push(order.id);

    // Fast-forward reservationExpiresAt into the past (> 15 mins)
    await prisma.directOrder.update({
      where: { id: order.id },
      data: { reservationExpiresAt: new Date(Date.now() - 5000) },
    });

    // Attempting to confirm expired request is blocked and releases stock
    const confirmAttempt = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/confirm`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ termsVersion: 1 });
    expect(confirmAttempt.status).toBe(409);

    const detail = await request(app)
      .get(`/api/buyer/order-requests/${order.id}`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.status).toBe('RESERVATION_EXPIRED');
    expect(detail.body.data.reservation.isExpired).toBe(true);

    const listing = await prisma.produceListing.findUnique({ where: { id: testListingB.id } });
    expect(listing.reservedQty).toBe(0);
    expect(listing.status).toBe('AVAILABLE');
  });

  it('runs complete Discussion Room, Terms Revision Reset & Mutual Confirmation flow + auth checks (Scenarios 7, 10–20)', async () => {
    const reqRes = await request(app)
      .post('/api/buyer/order-requests')
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        listingId: testListingB.id,
        quantity: 100,
        unit: 'kg',
        preferredGrade: 'GRADE_A',
        packagingRequirements: '25 kg crates',
        loadingExpectations: 'Farmer loading crew',
        idempotencyKey: `full-flow-${Date.now()}`,
      });
    expect(reqRes.status).toBe(201);
    const order = reqRes.body.data.order;
    createdOrderIds.push(order.id);

    // Farmer accepts request -> enables discussion
    const accepted = await directOrderService.respondToDirectOrderAsFarmer(farmerUser.id, order.id, {
      decision: 'ACCEPT',
      note: 'Stock graded and ready for pickup discussion.',
    });
    expect(accepted.status).toBe('ACCEPTED');
    expect(accepted.discussion.enabled).toBe(true);

    // Scenario 19 & 20: Buyer B cannot view messages or confirm Buyer A's order
    const unauthMsg = await request(app)
      .get(`/api/buyer/order-requests/${order.id}/messages`)
      .set('Authorization', `Bearer ${buyerBToken}`);
    expect(unauthMsg.status).toBe(403);

    const unauthConfirm = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/confirm`)
      .set('Authorization', `Bearer ${buyerBToken}`)
      .send({ termsVersion: 1 });
    expect(unauthConfirm.status).toBe(403);

    // Scenario 11 & 12: Buyer & Farmer exchange persistent messages
    const buyerMsgRes = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/messages`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        message: 'Can you confirm morning 8 AM loading in 25 kg crates?',
        clientMessageId: 'cli-msg-1',
      });
    expect(buyerMsgRes.status).toBe(201);

    // Anti-duplicate message check with same clientMessageId
    const dupMsg = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/messages`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        message: 'Can you confirm morning 8 AM loading in 25 kg crates?',
        clientMessageId: 'cli-msg-1',
      });
    expect(dupMsg.status).toBe(200);
    expect(dupMsg.body.data.duplicateSuppressed).toBe(true);

    // Farmer sends message through shared backend contract
    await directOrderService.sendDiscussionMessage(farmerUser, order.id, {
      message: 'Yes, morning 8 AM is fine. Rate is ₹23/kg for Grade A.',
    });

    const threadRes = await request(app)
      .get(`/api/buyer/order-requests/${order.id}/messages`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(threadRes.status).toBe(200);
    expect(threadRes.body.data.messages.some((m) => m.senderRole === 'FARMER' && m.message.includes('₹23/kg'))).toBe(true);

    // Scenario 17: Buyer confirms v1 -> stays AWAITING_FARMER_CONFIRMATION (not confirmed yet!)
    const partialConfirm = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/confirm`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ termsVersion: 1 });
    expect(partialConfirm.status).toBe(200);
    expect(partialConfirm.body.data.status).toBe('AWAITING_FARMER_CONFIRMATION');
    expect(partialConfirm.body.data.negotiation.isAgreedByBuyer).toBe(true);
    expect(partialConfirm.body.data.negotiation.isAgreedByFarmer).toBe(false);

    // Scenario 15 & 18: Farmer proposes revised terms (v2) -> MUST reset Buyer's prior v1 confirmation!
    const farmerRev = await directOrderService.proposeNegotiatedTerms(farmerUser, order.id, {
      grade: 'GRADE_A',
      unitPrice: 23,
      quantity: 110,
      pickupWindow: 'Tomorrow 8:00 AM - 10:00 AM',
      expectedTermsVersion: 1,
    });
    expect(farmerRev.status).toBe('AWAITING_BUYER_CONFIRMATION');
    expect(farmerRev.negotiation.termsVersion).toBe(2);
    expect(farmerRev.negotiation.isAgreedByBuyer).toBe(false);
    expect(farmerRev.negotiation.isAgreedByFarmer).toBe(false);
    expect(farmerRev.negotiation.previousTerms.unitPrice).toBe(25);
    expect(farmerRev.negotiation.latestTerms.unitPrice).toBe(23);

    // Confirming outdated termsVersion (v1 when current is v2) rejected cleanly
    const staleConfirm = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/confirm`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ termsVersion: 1 });
    expect(staleConfirm.status).toBe(409);

    // Scenario 14: Buyer counter-proposes v3 (120 kg @ ₹22.5/kg Grade A)
    const buyerCounter = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/terms`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        grade: 'GRADE_A',
        unitPrice: 22.5,
        quantity: 120,
        packaging: '25 kg crates',
        loadingArrangements: 'Farmer loading crew at gate',
        pickupWindow: 'Tomorrow 8:00 AM',
        expectedTermsVersion: 2,
      });
    expect(buyerCounter.status).toBe(200);
    expect(buyerCounter.body.data.negotiation.termsVersion).toBe(3);
    expect(buyerCounter.body.data.status).toBe('AWAITING_FARMER_CONFIRMATION');

    // Scenario 16: Buyer confirms v3 (still pending), then Farmer confirms v3 -> AGREEMENT_CONFIRMED!
    const buyerAck = await request(app)
      .post(`/api/buyer/order-requests/${order.id}/confirm`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({ termsVersion: 3 });
    expect(buyerAck.status).toBe(200);
    expect(buyerAck.body.data.status).toBe('AWAITING_FARMER_CONFIRMATION');

    const mutualConfirm = await directOrderService.confirmFinalAgreement(farmerUser, order.id, {
      termsVersion: 3,
    });
    expect(mutualConfirm.status).toBe('AGREEMENT_CONFIRMED');
    expect(mutualConfirm.negotiation.isAgreedByBuyer).toBe(true);
    expect(mutualConfirm.negotiation.isAgreedByFarmer).toBe(true);
    expect(mutualConfirm.negotiation.negotiatedGrade).toBe('GRADE_A');
    expect(mutualConfirm.negotiation.lockedUnitPrice).toBe(22.5);
    expect(mutualConfirm.negotiation.agreedQuantityKg).toBe(120);
    expect(mutualConfirm.negotiation.lockedTotalAmount).toBe(2700);
    expect(mutualConfirm.reservation.status).toBe('CONFIRMED');
  });
});
