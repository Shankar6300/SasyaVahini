/**
 * SasyaVahini — Buyer Portal Version 2 Phase 5 Integration Tests
 * Pickup, Transit Tracking, Protected 4-Digit Delivery OTP, Settlement & Delivery Issues
 *
 * Covers mandatory Test Groups A–E cleanly against real PostgreSQL + Prisma + Express.
 */

const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const directOrderService = require('../src/services/directOrder.service');
const qualityEscrowService = require('../src/services/qualityEscrow.service');
const directDeliveryService = require('../src/services/directDelivery.service');
const logisticsEvents = require('../src/events/logisticsEvents');

async function createPhase4FundedOrder({ buyerUserId, listingId, suffix, quantity = 60 }) {
  const createdRes = await directOrderService.createDirectOrderRequest(buyerUserId, {
    listingId,
    quantity,
    unit: 'kg',
    preferredGrade: 'GRADE_A',
    additionalInstructions: `Phase 5 test order ${suffix}`,
  });
  const ord = createdRes.order;

  const listing = await prisma.produceListing.findUnique({
    where: { id: listingId },
    include: { farmer: { include: { user: true } } },
  });

  await directOrderService.respondToDirectOrderAsFarmer(listing.farmer.userId, ord.id, {
    decision: 'ACCEPT',
    note: 'Accepted for phase 5 test',
  });
  await directOrderService.confirmFinalAgreement(
    { id: listing.farmer.userId, role: listing.farmer.user.role },
    ord.id,
    {}
  );
  await directOrderService.confirmFinalAgreement({ id: buyerUserId, role: 'BUYER' }, ord.id, {});

  const assay = await qualityEscrowService.submitQualityAssayForOrder({
    directOrderId: ord.id,
    certificateCode: `QA-P5-${suffix}`,
    moisturePercent: 12.1,
    foreignMatterPercent: 0.5,
    sizeUniformity: '92% uniform',
    visualDefects: 'None significant',
    assignedGrade: 'GRADE_A',
    photoUrls: [],
    inspectorName: 'Inspectors Panel',
    inspectorRole: 'QUALITY_INSPECTOR',
    isInspectorVerified: true,
  });

  const init = await qualityEscrowService.approveQualityAndInitiateEscrow(buyerUserId, ord.id, {
    qualityReportId: assay.id,
    paymentMethod: 'ESCROW',
    confirmApproval: true,
    idempotencyKey: `p5_escrow_${suffix}_${Date.now()}`,
  });

  await qualityEscrowService.sandboxAuthorizeEscrowPayment(buyerUserId, ord.id, {
    transactionId: init.transactionId,
    action: 'SUCCESS',
  });

  return { orderId: ord.id, requestNumber: ord.requestNumber, listing, farmerUserId: listing.farmer.userId };
}

describe('Version 2 Phase 5: Pickup, Transit Tracking, Protected Delivery OTP & Settlement', () => {
  const uniqueSuffix = Date.now();
  let buyerAToken;
  let buyerAUserId;
  let buyerAProfileId;
  let buyerBToken;
  let buyerBUserId;
  let farmerUserId;
  let farmerProfileId;
  let listingId;
  let vehicleId;
  let logisticsUserId;
  let logisticsProfileId;
  const createdOrderIds = [];
  const createdShipmentIds = [];

  beforeAll(async () => {
    const hash = await bcrypt.hash('TestPass123!', 10);

    // Farmer
    const farmerUser = await prisma.user.create({
      data: {
        name: 'Phase5 Farmer',
        email: `p5_farmer_${uniqueSuffix}@test.local`,
        phone: `+919800${String(uniqueSuffix).slice(-6)}`,
        passwordHash: hash,
        role: 'FARMER',
        status: 'ACTIVE',
      },
    });
    farmerUserId = farmerUser.id;
    const farmerProfile = await prisma.farmerProfile.create({
      data: {
        userId: farmerUser.id,
        district: 'Nashik',
        state: 'Maharashtra',
        village: 'Lasalgaon',
        latitude: 20.145,
        longitude: 74.233,
      },
    });
    farmerProfileId = farmerProfile.id;

    // Listing
    const listing = await prisma.produceListing.create({
      data: {
        farmerId: farmerProfile.id,
        cropName: 'Onion',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        assumedGrade: 'GRADE_A',
        askingPricePerKg: 30,
        minPricePerKg: 20,
        gradeAPrice: 30,
        gradeBPrice: 26,
        gradeCPrice: 22,
        totalQuantityKg: 5000,
        unit: 'kg',
        harvestDate: new Date(),
        district: 'Nashik',
        state: 'Maharashtra',
        village: 'Lasalgaon',
        latitude: 20.145,
        longitude: 74.233,
      },
    });
    listingId = listing.id;

    // Logistics partner + vehicle
    const logUser = await prisma.user.create({
      data: {
        name: 'Phase5 Logistics',
        email: `p5_logistics_${uniqueSuffix}@test.local`,
        phone: `+919700${String(uniqueSuffix).slice(-6)}`,
        passwordHash: hash,
        role: 'LOGISTICS',
        status: 'ACTIVE',
      },
    });
    logisticsUserId = logUser.id;
    const logProfile = await prisma.logisticsProfile.create({
      data: {
        userId: logUser.id,
        companyName: 'Sahyadri Agro Carriers',
        licenseNo: `DL-P5-${uniqueSuffix}`,
        serviceStates: ['Maharashtra'],
        serviceDistricts: ['Nashik', 'Pune'],
        verificationStatus: 'VERIFIED',
      },
    });
    logisticsProfileId = logProfile.id;
    const vehicle = await prisma.vehicle.create({
      data: {
        logisticsId: logProfile.id,
        vehicleNumber: `MH-15-P5-${String(uniqueSuffix).slice(-4)}`,
        vehicleType: 'Eicher 4T Carrier',
        capacityKg: 4000,
        driverName: 'Suresh Deshmukh',
        driverPhone: '9988776655',
        verificationStatus: 'VERIFIED',
        status: 'AVAILABLE',
      },
    });
    vehicleId = vehicle.id;

    // Buyer A
    const buyerA = await prisma.user.create({
      data: {
        name: 'Phase5 Buyer A',
        email: `p5_buyera_${uniqueSuffix}@test.local`,
        phone: `+919600${String(uniqueSuffix).slice(-6)}`,
        passwordHash: hash,
        role: 'BUYER',
        status: 'ACTIVE',
      },
    });
    buyerAUserId = buyerA.id;
    const profA = await prisma.buyerProfile.create({
      data: {
        userId: buyerA.id,
        organizationName: 'Metro Agro Foods',
        buyerType: 'RETAILER',
        deliveryDistrict: 'Pune',
        deliveryState: 'Maharashtra',
        deliveryAddress: 'Plot 18, Chakan MIDC, Pune',
        latitude: 18.76,
        longitude: 73.86,
      },
    });
    buyerAProfileId = profA.id;
    await prisma.buyerAddress.create({
      data: {
        buyerId: profA.id,
        recipientName: 'Metro Receiving Desk',
        contactNumber: '+919600112233',
        addressType: 'BUSINESS',
        addressLine1: 'Plot 18, Chakan MIDC',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '410501',
        latitude: 18.76,
        longitude: 73.86,
        isDefault: true,
      },
    });

    // Buyer B
    const buyerB = await prisma.user.create({
      data: {
        name: 'Phase5 Buyer B',
        email: `p5_buyerb_${uniqueSuffix}@test.local`,
        phone: `+919500${String(uniqueSuffix).slice(-6)}`,
        passwordHash: hash,
        role: 'BUYER',
        status: 'ACTIVE',
      },
    });
    buyerBUserId = buyerB.id;
    await prisma.buyerProfile.create({
      data: {
        userId: buyerB.id,
        organizationName: 'Rival Supermarket',
        buyerType: 'RETAILER',
        deliveryDistrict: 'Pune',
        deliveryState: 'Maharashtra',
      },
    });

    const resA = await request(app)
      .post('/api/auth/login')
      .send({ email: buyerA.email, password: 'TestPass123!' });
    buyerAToken = resA.body.data.accessToken;

    const resB = await request(app)
      .post('/api/auth/login')
      .send({ email: buyerB.email, password: 'TestPass123!' });
    buyerBToken = resB.body.data.accessToken;
  });

  afterAll(async () => {
    try {
      await prisma.notification.deleteMany({ where: { userId: { in: [buyerAUserId, buyerBUserId, farmerUserId].filter(Boolean) } } });
      await prisma.auditLog.deleteMany({ where: { entityId: { in: createdOrderIds } } });
      await prisma.disputeTicket.deleteMany({ where: { directOrderId: { in: createdOrderIds } } });
      await prisma.paymentTransaction.deleteMany({ where: { directOrderId: { in: createdOrderIds } } });
      await prisma.qualityAssay.deleteMany({ where: { directOrderId: { in: createdOrderIds } } });
      await prisma.orderDiscussionMessage.deleteMany({ where: { orderId: { in: createdOrderIds } } });
      if (createdShipmentIds.length > 0) {
        await prisma.shipmentMilestoneEvent.deleteMany({ where: { shipmentId: { in: createdShipmentIds } } });
        await prisma.shipment.deleteMany({ where: { id: { in: createdShipmentIds } } });
      }
      await prisma.directOrder.deleteMany({ where: { id: { in: createdOrderIds } } });
      await prisma.produceListing.deleteMany({ where: { id: listingId } });
      await prisma.vehicle.deleteMany({ where: { id: vehicleId } });
      await prisma.logisticsProfile.deleteMany({ where: { id: logisticsProfileId } });
      await prisma.buyerAddress.deleteMany({ where: { buyerId: buyerAProfileId } });
      await prisma.buyerProfile.deleteMany({ where: { userId: { in: [buyerAUserId, buyerBUserId].filter(Boolean) } } });
      await prisma.farmerProfile.deleteMany({ where: { id: farmerProfileId } });
      await prisma.user.deleteMany({ where: { id: { in: [buyerAUserId, buyerBUserId, farmerUserId, logisticsUserId].filter(Boolean) } } });
    } catch {
      // Ignore cleanup errors
    } finally {
      await prisma.$disconnect();
    }
  });

  test('Groups A, B & C: enforces access control, hides sensitive fields & pickupOtp, activates 4-digit OTP, syncs logistics events without dupes, and completes OTP delivery', async () => {
    const { orderId, requestNumber } = await createPhase4FundedOrder({
      buyerUserId: buyerAUserId,
      listingId,
      suffix: 'FULL1',
    });
    createdOrderIds.push(orderId);

    // 1. Pre-assignment state: eligible in Phase 5 list, OTP NOT active yet
    const listBefore = await request(app)
      .get('/api/buyer/deliveries')
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(listBefore.status).toBe(200);
    expect(listBefore.body.data.deliveries.some((d) => d.id === orderId)).toBe(true);
    // Ensure raw deliveryOtp & pickupOtp never leak into list responses
    expect(JSON.stringify(listBefore.body)).not.toContain('pickupOtp');
    expect(JSON.stringify(listBefore.body)).not.toContain('deliveryOtpEncrypted');

    const preOtp = await request(app)
      .get(`/api/buyer/order-requests/${orderId}/delivery-otp`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(preOtp.status).toBe(200);
    expect(preOtp.body.data.available).toBe(false);
    expect(preOtp.body.data.otpState).toBe('NOT_ELIGIBLE_YET');

    // 2. Access control checks: Buyer B gets 403; nonexistent ID gets 404; short malformed ID gets 422
    const unauth = await request(app).get(`/api/buyer/order-requests/${orderId}/delivery`);
    expect(unauth.status).toBe(401);

    const wrongBuyerDel = await request(app)
      .get(`/api/buyer/order-requests/${orderId}/delivery`)
      .set('Authorization', `Bearer ${buyerBToken}`);
    expect(wrongBuyerDel.status).toBe(403);

    const wrongBuyerOtp = await request(app)
      .get(`/api/buyer/order-requests/${orderId}/delivery-otp`)
      .set('Authorization', `Bearer ${buyerBToken}`);
    expect(wrongBuyerOtp.status).toBe(403);

    const notFound = await request(app)
      .get('/api/buyer/order-requests/00000000-0000-0000-0000-000000000000/delivery')
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(notFound.status).toBe(404);

    const badId = await request(app)
      .get('/api/buyer/order-requests/abc/delivery')
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(badId.status).toBe(422);

    // 3. Farmer requests delivery & Logistics assigns vehicle/driver
    await directDeliveryService.markDeliveryPartnerRequested(orderId, farmerUserId, {
      estimatedLogisticsCharges: 450,
    });
    const scheduledPickupAt = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
    const estimatedDeliveryAt = new Date(Date.now() + 8 * 3600 * 1000).toISOString();
    await directDeliveryService.assignLogisticsDriverToDirectOrder(orderId, {
      vehicleId,
      scheduledPickupAt,
      estimatedDeliveryAt,
      logisticsCharges: 450,
    });

    // Duplicate driver assignment or pickup event does not duplicate buyer notifications
    const notifCountBefore = await prisma.notification.count({
      where: { userId: buyerAUserId },
    });

    // Attach linked shipment & emit duplicate logisticsEvents.emit('shipment.milestone')
    const linkedShipment = await prisma.shipment.create({
      data: {
        trackingNumber: `SV-P5-TRK-${uniqueSuffix}`,
        directOrderId: orderId,
        vehicleId,
        logisticsId: logisticsProfileId,
        status: 'ASSIGNED',
        totalWeightKg: 60,
        estimatedMinutes: 240,
      },
    });
    createdShipmentIds.push(linkedShipment.id);

    logisticsEvents.emit('shipment.milestone', {
      shipmentId: linkedShipment.id,
      milestone: 'PICKUP',
      timestamp: new Date().toISOString(),
    });
    logisticsEvents.emit('shipment.milestone', {
      shipmentId: linkedShipment.id,
      milestone: 'PICKUP',
      timestamp: new Date().toISOString(),
    });
    await new Promise((r) => setTimeout(r, 350));

    const notifCountAfterPickup = await prisma.notification.count({
      where: { userId: buyerAUserId },
    });
    expect(notifCountAfterPickup).toBe(notifCountBefore + 1);

    // Progress transit milestone cleanly
    await directDeliveryService.recordDirectOrderMilestone(orderId, {
      status: 'IN_TRANSIT',
      message: 'Vehicle departed Chakan hub via NH-60',
    });

    // 4. Inspect tracking & privacy guarantees (GPS unavailable + zero farmer phone/pickupOtp leaked)
    const trkRes = await request(app)
      .get(`/api/buyer/order-requests/${orderId}/tracking`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(trkRes.status).toBe(200);
    expect(trkRes.body.data.gpsAvailable).toBe(false);
    expect(trkRes.body.data.trackingMode).toBe('MILESTONE_ONLY');
    expect(trkRes.body.data.trackingMessage).toContain('Live GPS tracking is unavailable');
    const serialized = JSON.stringify(trkRes.body);
    expect(serialized).not.toContain('9800'); // Farmer protected phone withheld
    expect(serialized).not.toContain('driverPhone'); // Driver personal phone withheld
    expect(serialized).not.toContain('pickupOtp');

    // 5. Buyer retrieves protected 4-digit Delivery OTP while active
    const activeOtpRes = await request(app)
      .get(`/api/buyer/order-requests/${orderId}/delivery-otp`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(activeOtpRes.status).toBe(200);
    expect(activeOtpRes.headers['cache-control']).toContain('no-store');
    expect(activeOtpRes.body.data.available).toBe(true);
    expect(activeOtpRes.body.data.otpState).toBe('ACTIVE');
    expect(activeOtpRes.body.data.deliveryOtp).toMatch(/^\d{4}$/);
    const validPin = activeOtpRes.body.data.deliveryOtp;

    // 6. Wrong OTP fails verification; correct OTP marks DELIVERED & consumes OTP
    await expect(
      directDeliveryService.verifyDirectOrderDeliveryOtp(orderId, '0000')
    ).rejects.toThrow();

    await directDeliveryService.verifyDirectOrderDeliveryOtp(orderId, validPin, {
      deliveredQuantityKg: 60,
    });

    const consumedOtpRes = await request(app)
      .get(`/api/buyer/order-requests/${orderId}/delivery-otp`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(consumedOtpRes.status).toBe(200);
    expect(consumedOtpRes.body.data.available).toBe(false);
    expect(consumedOtpRes.body.data.otpState).toBe('CONSUMED');
    expect(consumedOtpRes.body.data.deliveryOtp).toBeNull();

    // 7. Settlement check before & after authoritative settlement completion
    const preSettle = await request(app)
      .get(`/api/buyer/order-requests/${orderId}/settlement`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(preSettle.status).toBe(200);
    expect(preSettle.body.data.canReleaseFromFrontend).toBe(false);
    expect(preSettle.body.data.escrowStatus).toBe('ESCROW_HELD');
    expect(preSettle.body.data.settlementStatus).toBe('PENDING');

    await directDeliveryService.recordDirectOrderSettlement(orderId, {});

    const postSettle = await request(app)
      .get(`/api/buyer/order-requests/${orderId}/delivery`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(postSettle.status).toBe(200);
    expect(postSettle.body.data.deliveryCompleted).toBe(true);
    expect(postSettle.body.data.orderInfo.escrowStatus).toBe('COMPLETED');
    expect(postSettle.body.data.orderInfo.settlementStatus).toBe('COMPLETED');
    expect(postSettle.body.data.milestones).toHaveLength(12);
    expect(postSettle.body.data.milestones[11].state).toBe('COMPLETED');
    expect(postSettle.body.data.requestNumber).toBe(requestNumber);
  });

  test('Groups C & D: handles EXPIRED OTP cleanly, blocks settlement while DISPUTED, and validates & safeguards Delivery Issue submissions', async () => {
    const { orderId } = await createPhase4FundedOrder({
      buyerUserId: buyerAUserId,
      listingId,
      suffix: 'EXPDISP2',
      quantity: 40,
    });
    createdOrderIds.push(orderId);

    await directDeliveryService.assignLogisticsDriverToDirectOrder(orderId, {
      vehicleId,
      otpTtlHours: -1, // Already expired TTL
    });

    // Expired OTP must NEVER be leaked
    const expRes = await request(app)
      .get(`/api/buyer/order-requests/${orderId}/delivery-otp`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(expRes.status).toBe(200);
    expect(expRes.body.data.available).toBe(false);
    expect(expRes.body.data.otpState).toBe('EXPIRED');
    expect(expRes.body.data.deliveryOtp).toBeNull();

    // Validation blocks short delivery issue description
    const shortIssue = await request(app)
      .post(`/api/buyer/order-requests/${orderId}/delivery-issues`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        category: 'DAMAGED_PRODUCE',
        description: 'bad',
      });
    expect(shortIssue.status).toBe(422);

    // Buyer raises delivery issue -> DISPUTED + DISPUTE_FROZEN escrow safeguard
    const issueRes = await request(app)
      .post(`/api/buyer/order-requests/${orderId}/delivery-issues`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        category: 'WRONG_QUANTITY_DELIVERED',
        description: 'Only 32 kg crates delivered instead of confirmed 40 kg load.',
        evidenceUrls: [],
      });
    expect(issueRes.status).toBe(201);
    expect(issueRes.body.data.ticketNumber).toMatch(/^SV-DSP-/);

    // Duplicate delivery issue rejected cleanly
    const dupIssue = await request(app)
      .post(`/api/buyer/order-requests/${orderId}/delivery-issues`)
      .set('Authorization', `Bearer ${buyerAToken}`)
      .send({
        category: 'DAMAGED_PRODUCE',
        description: 'Duplicate issue attempt should be rejected with 409.',
      });
    expect(dupIssue.status).toBe(409);

    // Settlement cannot complete while disputed; disputed order blocks OTP
    await expect(
      directDeliveryService.recordDirectOrderSettlement(orderId, {})
    ).rejects.toThrow();

    const settleRes = await request(app)
      .get(`/api/buyer/order-requests/${orderId}/settlement`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(settleRes.status).toBe(200);
    expect(settleRes.body.data.escrowStatus).toBe('DISPUTE_FROZEN');
    expect(settleRes.body.data.settlementStatus).toBe('DISPUTED');

    const blockedOtp = await request(app)
      .get(`/api/buyer/order-requests/${orderId}/delivery-otp`)
      .set('Authorization', `Bearer ${buyerAToken}`);
    expect(blockedOtp.status).toBe(200);
    expect(blockedOtp.body.data.available).toBe(false);
    expect(blockedOtp.body.data.otpState).toBe('BLOCKED');
  });
});
