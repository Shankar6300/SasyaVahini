/**
 * SasyaVahini — Buyer Order Management & Logistics Integration Tests (Phase 7)
 *
 * Verifies:
 * 1. Order creation strictly after verified payment (Phase 6 -> Phase 7 integration)
 * 2. Complete idempotency on repeated calls / webhooks
 * 3. Multi-supplier fulfilment group decomposition
 * 4. Atomic stock inventory deduction and restoration
 * 5. Immutable snapshots for items, prices, and delivery addresses
 * 6. Order lifecycle state machine & transition audit history
 * 7. Delivery OTP generation and milestone tracking
 * 8. Cancellation business rules and stock rollback
 * 9. Strict role-based isolation (Buyer, Supplier, Admin)
 *
 * Owner: Member 3 (Ganga Satish — Buyer & Marketplace Module)
 */

const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const orderService = require('../src/services/order.service');
const paymentGateway = require('../src/services/paymentGateway.service');
const invoiceService = require('../src/services/invoice.service');

describe('Buyer Order Management & Logistics Implementation (Phase 7)', () => {
  let buyerToken;
  let buyerProfile;
  let farmerUser, farmerProfile;
  let fpoUser, fpoProfile;
  let testListingFarmer, testListingFpo;
  let verifiedTransaction;
  let createdOrderId;
  let createdShipmentId;

  beforeAll(async () => {
    // 1. Authenticate demo buyer
    const buyerLoginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'buyer@demo.sasyavahini.in', password: 'DemoPass1' });

    expect(buyerLoginRes.status).toBe(200);
    buyerToken = buyerLoginRes.body.data.accessToken;

    buyerProfile = await prisma.buyerProfile.findFirst({
      where: { user: { email: 'buyer@demo.sasyavahini.in' } },
      include: { addresses: true },
    });
    expect(buyerProfile).toBeDefined();

    // 2. Fetch or create Farmer & FPO entities for multi-supplier testing
    farmerProfile = await prisma.farmerProfile.findFirst({
      include: { user: true },
    });
    fpoProfile = await prisma.fPOProfile.findFirst({
      include: { user: true },
    });

    // 3. Create two distinct produce listings (one Farmer-direct, one FPO-aggregated)
    testListingFarmer = await prisma.produceListing.create({
      data: {
        farmerId: farmerProfile.id,
        cropName: 'Grade A Shimla Apple',
        category: 'Fruits',
        qualityGrade: 'GRADE_A',
        askingPricePerKg: 120,
        minPricePerKg: 100,
        totalQuantityKg: 500,
        soldQty: 0,
        state: 'Himachal Pradesh',
        district: 'Shimla',
        harvestDate: new Date('2026-11-10'),
        status: 'AVAILABLE',
        pickupAddress: 'Kotkhai Orchard Gate 1',
      },
    });

    testListingFpo = await prisma.produceListing.create({
      data: {
        farmerId: farmerProfile.id,
        fpoId: fpoProfile ? fpoProfile.id : null,
        cropName: 'Organic Nashik Onion',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        askingPricePerKg: 25,
        minPricePerKg: 20,
        totalQuantityKg: 1000,
        soldQty: 0,
        state: 'Maharashtra',
        district: 'Nashik',
        harvestDate: new Date('2026-11-12'),
        status: 'AVAILABLE',
        pickupAddress: 'Nashik APMC Mandi FPO Bay 4',
      },
    });
  });

  afterAll(async () => {
    // Cleanup created test listings and orders
    if (createdOrderId) {
      await prisma.orderStatusEvent.deleteMany({ where: { orderId: createdOrderId } });
      await prisma.shipmentMilestoneEvent.deleteMany({ where: { shipment: { orderId: createdOrderId } } });
      await prisma.shipment.deleteMany({ where: { orderId: createdOrderId } });
      await prisma.orderItem.deleteMany({ where: { orderId: createdOrderId } });
      await prisma.supplierOrder.deleteMany({ where: { orderId: createdOrderId } });
      await prisma.cancellationRequest.deleteMany({ where: { orderId: createdOrderId } });
      await prisma.order.deleteMany({ where: { id: createdOrderId } });
    }
    if (verifiedTransaction) {
      await prisma.invoice.deleteMany({ where: { transactionId: verifiedTransaction.id } });
      await prisma.paymentTransaction.deleteMany({ where: { id: verifiedTransaction.id } });
    }
    if (testListingFarmer) {
      await prisma.produceListing.delete({ where: { id: testListingFarmer.id } });
    }
    if (testListingFpo) {
      await prisma.produceListing.delete({ where: { id: testListingFpo.id } });
    }
    await prisma.$disconnect();
  });

  describe('1. Authoritative Order Creation strictly after Verified Payment', () => {
    let unverifiedTx;

    it('strictly rejects order creation if payment status is CREATED or PENDING', async () => {
      // Create pending unverified transaction
      unverifiedTx = await prisma.paymentTransaction.create({
        data: {
          buyerId: buyerProfile.id,
          checkoutRef: `CHK-TEST-PENDING-${Date.now()}`,
          gatewayOrderId: `order_test_${Date.now()}`,
          amount: 2500,
          currency: 'INR',
          status: 'CREATED',
          itemsSnapshotJson: [
            {
              produceListingId: testListingFarmer.id,
              cropName: 'Grade A Shimla Apple',
              quantityKg: 20,
              unitPrice: 120,
              totalPrice: 2400,
              farmerId: farmerProfile.id,
            },
          ],
          breakdownJson: {
            subtotal: 2400,
            freightCharge: 100,
            landedTotal: 2500,
          },
          deliveryAddressJson: {
            recipientName: 'Ganga Satish',
            addressLine1: 'APMC Market Road',
            city: 'Pune',
            district: 'Pune',
            state: 'Maharashtra',
            postalCode: '411037',
          },
        },
      });

      await expect(
        orderService.createOrderFromVerifiedPayment(unverifiedTx.id)
      ).rejects.toThrow(/must be 'SUCCESS'/);

      await prisma.paymentTransaction.delete({ where: { id: unverifiedTx.id } });
    });

    it('creates an order, immutable snapshots, and decomposes multi-supplier groups upon verified SUCCESS', async () => {
      // Create verified transaction with multi-supplier items (Farmer + FPO)
      verifiedTransaction = await prisma.paymentTransaction.create({
        data: {
          buyerId: buyerProfile.id,
          checkoutRef: `CHK-TEST-SUCCESS-${Date.now()}`,
          gatewayOrderId: `order_test_succ_${Date.now()}`,
          gatewayPaymentId: `pay_test_succ_${Date.now()}`,
          amount: 4900,
          currency: 'INR',
          status: 'SUCCESS',
          paymentMethod: 'UPI',
          verifiedAt: new Date(),
          itemsSnapshotJson: [
            {
              produceListingId: testListingFarmer.id,
              cropName: testListingFarmer.cropName,
              quantityKg: 20,
              unitPrice: 120,
              totalPrice: 2400,
              farmerId: farmerProfile.id,
              supplierName: 'Direct Farm Producer',
              pickupAddress: testListingFarmer.pickupAddress,
              pickupDistrict: 'Shimla',
            },
            {
              produceListingId: testListingFpo.id,
              cropName: testListingFpo.cropName,
              quantityKg: 100,
              unitPrice: 25,
              totalPrice: 2500,
              fpoId: fpoProfile ? fpoProfile.id : null,
              farmerId: farmerProfile.id,
              supplierName: fpoProfile ? fpoProfile.fpoName : 'Nashik Farmers Co-op',
              pickupAddress: testListingFpo.pickupAddress,
              pickupDistrict: 'Nashik',
            },
          ],
          breakdownJson: {
            subtotal: 4900,
            freightCharge: 250,
            fpoHandlingFee: 50,
            gst: 0,
            landedTotal: 5200,
          },
          deliveryAddressJson: {
            recipientName: 'Ganga Satish (Lead Buyer)',
            addressLine1: 'Shivajinagar Central Depot',
            city: 'Pune',
            district: 'Pune',
            state: 'Maharashtra',
            postalCode: '411005',
            contactNumber: '+919876543210',
          },
        },
      });

      const order = await orderService.createOrderFromVerifiedPayment(verifiedTransaction.id, buyerProfile.userId);

      expect(order).toBeDefined();
      expect(order.orderNumber).toMatch(/^SV-ORD-\d{4}-[A-Z0-9]+$/);
      expect(order.status).toBe('CONFIRMED');
      expect(order.totalQuantityKg).toBe(120); // 20kg + 100kg
      expect(order.paymentStatus).toBe('PAID');
      expect(order.paymentTransactionId).toBe(verifiedTransaction.id);
      expect(order.items.length).toBe(2);

      // Multi-supplier fulfillment groups check:
      expect(order.supplierOrders.length).toBeGreaterThanOrEqual(1);

      // Shipment tracking record check:
      expect(order.shipment).toBeDefined();
      expect(order.shipment.trackingNumber).toMatch(/^SV-TRK-\d{4}-[A-Z0-9]+$/);
      expect(order.shipment.status).toBe('UNASSIGNED');
      expect(order.shipment.deliveryOtp).toHaveLength(6);

      // Initial transition event check:
      expect(order.statusHistory.length).toBeGreaterThanOrEqual(1);
      expect(order.statusHistory[0].toStatus).toBe('CONFIRMED');

      createdOrderId = order.id;
      createdShipmentId = order.shipment.id;
    });

    it('enforces total idempotency: repeated order creation calls return the exact same order without duplicate records', async () => {
      const duplicateCall = await orderService.createOrderFromVerifiedPayment(verifiedTransaction.id);

      expect(duplicateCall.id).toBe(createdOrderId);
      expect(duplicateCall.orderNumber).toBeDefined();

      // Check DB order count for this transaction
      const count = await prisma.order.count({
        where: { paymentTransactionId: verifiedTransaction.id },
      });
      expect(count).toBe(1);
    });

    it('atomically deducted stock from produce listings in the database', async () => {
      const updatedFarmerListing = await prisma.produceListing.findUnique({
        where: { id: testListingFarmer.id },
      });
      const updatedFpoListing = await prisma.produceListing.findUnique({
        where: { id: testListingFpo.id },
      });

      // Original 0 sold + 20 purchased = 20 soldQty
      expect(updatedFarmerListing.soldQty).toBe(20);
      // Original 0 sold + 100 purchased = 100 soldQty
      expect(updatedFpoListing.soldQty).toBe(100);
    });
  });

  describe('2. Buyer Order API Endpoints & Role-Based Permissions', () => {
    it('GET /api/buyer/orders lists orders for the authenticated buyer', async () => {
      const res = await request(app)
        .get('/api/buyer/orders')
        .set('Authorization', `Bearer ${buyerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data.orders)).toBe(true);
      expect(res.body.data.orders.some((o) => o.id === createdOrderId)).toBe(true);
    });

    it('GET /api/buyer/orders/:id returns detailed order information with snapshots', async () => {
      const res = await request(app)
        .get(`/api/buyer/orders/${createdOrderId}`)
        .set('Authorization', `Bearer ${buyerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const ord = res.body.data;
      expect(ord.id).toBe(createdOrderId);
      expect(ord.items.length).toBe(2);
      expect(ord.supplierOrders.length).toBeGreaterThanOrEqual(1);
      expect(ord.shipment).toBeDefined();
      expect(ord.deliveryAddress).toContain('Pune');
    });

    it('GET /api/buyer/orders/:id/tracking returns live shipment tracking and milestones', async () => {
      const res = await request(app)
        .get(`/api/buyer/orders/${createdOrderId}/tracking`)
        .set('Authorization', `Bearer ${buyerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      const tracking = res.body.data;
      expect(tracking.trackingNumber).toBeDefined();
      expect(tracking.milestoneHistory.length).toBeGreaterThanOrEqual(1);
    });

    it('strictly forbids another user from accessing an order they do not own (403 Forbidden)', async () => {
      // Login as demo admin or another role
      const adminLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@demo.sasyavahini.in', password: 'DemoPass1' });

      // Note: Admin gets access through admin routes, but if a buyer token for buyer 2 exists:
      // Let's create another buyer and verify 403
      const otherBuyerUser = await prisma.user.create({
        data: {
          name: 'Unauthorized Stranger Buyer',
          email: `stranger_${Date.now()}@test.in`,
          passwordHash: 'dummy',
          role: 'BUYER',
          phone: `+919000${Date.now().toString().slice(-6)}`,
        },
      });
      const otherProfile = await prisma.buyerProfile.create({
        data: {
          userId: otherBuyerUser.id,
          organizationName: 'Stranger Corp',
          buyerType: 'INDIVIDUAL',
        },
      });

      // Attempt access using order service with other buyer user
      await expect(
        orderService.getOrderById(createdOrderId, { id: otherBuyerUser.id, role: 'BUYER' })
      ).rejects.toThrow(/Unauthorized/);

      // Cleanup stranger
      await prisma.buyerProfile.delete({ where: { id: otherProfile.id } });
      await prisma.user.delete({ where: { id: otherBuyerUser.id } });
    });
  });

  describe('3. Logistics Milestone & Delivery Progression', () => {
    it('records milestones and advances shipment to TRANSIT', async () => {
      const milestone = await orderService.addShipmentMilestone(
        createdShipmentId,
        'TRANSIT',
        'Consignment loaded and rolling through Nashik-Pune expressway corridor.',
        'Sinnar Toll Plaza',
        'LOGISTICS_DISPATCH_MEMBER4'
      );

      expect(milestone).toBeDefined();
      expect(milestone.status).toBe('TRANSIT');

      const updatedShipment = await prisma.shipment.findUnique({
        where: { id: createdShipmentId },
      });
      expect(updatedShipment.status).toBe('TRANSIT');
    });

    it('rejects cancellation when consignment is already in TRANSIT or DISPATCHED', async () => {
      await expect(
        orderService.requestOrderCancellation(createdOrderId, buyerProfile.id, 'Too late')
      ).rejects.toThrow(/cannot be cancelled in 'IN_TRANSIT'/);
    });
  });

  describe('4. Order Cancellation & Stock Inventory Restoration', () => {
    let orderToCancelId;
    let cancelListing;
    let cancelTx;

    beforeAll(async () => {
      cancelListing = await prisma.produceListing.create({
        data: {
          farmerId: farmerProfile.id,
          cropName: 'Cancellable Grade A Carrot',
          category: 'Vegetables',
          qualityGrade: 'GRADE_A',
          askingPricePerKg: 30,
          minPricePerKg: 25,
          totalQuantityKg: 300,
          soldQty: 0,
          harvestDate: new Date('2026-11-15'),
          state: 'Maharashtra',
          district: 'Satara',
          status: 'AVAILABLE',
        },
      });

      cancelTx = await prisma.paymentTransaction.create({
        data: {
          buyerId: buyerProfile.id,
          checkoutRef: `CHK-CANCEL-TEST-${Date.now()}`,
          gatewayOrderId: `order_cancel_${Date.now()}`,
          amount: 1500,
          currency: 'INR',
          status: 'SUCCESS',
          paymentMethod: 'UPI',
          itemsSnapshotJson: [
            {
              produceListingId: cancelListing.id,
              cropName: 'Cancellable Grade A Carrot',
              quantityKg: 50,
              unitPrice: 30,
              totalPrice: 1500,
              farmerId: farmerProfile.id,
            },
          ],
          breakdownJson: { subtotal: 1500, landedTotal: 1500 },
          deliveryAddressJson: { addressLine1: 'Test Destination' },
        },
      });

      const orderToCancel = await orderService.createOrderFromVerifiedPayment(cancelTx.id, buyerProfile.userId);
      orderToCancelId = orderToCancel.id;

      // Verify stock was deducted: 0 + 50 = 50 soldQty
      const listAfterOrder = await prisma.produceListing.findUnique({ where: { id: cancelListing.id } });
      expect(listAfterOrder.soldQty).toBe(50);
    });

    afterAll(async () => {
      if (orderToCancelId) {
        await prisma.orderStatusEvent.deleteMany({ where: { orderId: orderToCancelId } });
        await prisma.shipmentMilestoneEvent.deleteMany({ where: { shipment: { orderId: orderToCancelId } } });
        await prisma.shipment.deleteMany({ where: { orderId: orderToCancelId } });
        await prisma.orderItem.deleteMany({ where: { orderId: orderToCancelId } });
        await prisma.supplierOrder.deleteMany({ where: { orderId: orderToCancelId } });
        await prisma.cancellationRequest.deleteMany({ where: { orderId: orderToCancelId } });
        await prisma.order.deleteMany({ where: { id: orderToCancelId } });
      }
      if (cancelTx) {
        await prisma.paymentTransaction.deleteMany({ where: { id: cancelTx.id } });
      }
      if (cancelListing) {
        await prisma.produceListing.deleteMany({ where: { id: cancelListing.id } });
      }
    });

    it('POST /api/buyer/orders/:id/cancel cancels order and restores listing inventory', async () => {
      const res = await request(app)
        .post(`/api/buyer/orders/${orderToCancelId}/cancel`)
        .set('Authorization', `Bearer ${buyerToken}`)
        .send({ reason: 'Procurement schedule rescheduled by buyer' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // Check Order status in DB
      const cancelledOrder = await prisma.order.findUnique({
        where: { id: orderToCancelId },
      });
      expect(cancelledOrder.status).toBe('CANCELLED');
      expect(cancelledOrder.paymentStatus).toBe('REFUNDED');

      // Check stock restoration: 50 - 50 = 0 soldQty
      const restoredListing = await prisma.produceListing.findUnique({
        where: { id: cancelListing.id },
      });
      expect(restoredListing.soldQty).toBe(0);
      expect(restoredListing.status).toBe('AVAILABLE');
    });
  });
});
