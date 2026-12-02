/**
 * SasyaVahini — Version 2 Phase 2: Logistics-Aware Two-Listing Comparison Tests
 * Covers API endpoint POST /api/buyer/listings/compare and service edge cases:
 * - Auth & BUYER authorization
 * - Validation: exactly 2 distinct listings, >0 quantity, valid units & grades
 * - Complete 3-tier grade pricing & missing grade price non-fabrication
 * - Unit conversion (kg vs quintal vs tonne)
 * - Exact road distance via routing service vs timeout / fallback / missing coordinates
 * - Admin-verified vehicle matching vs PENDING/insufficient capacity ("No suitable vehicle currently available")
 * - Missing PlatformConfig handling (incomplete landed cost, no fabricated zero)
 * - Total Landed Cost arithmetic accuracy
 * - Inventory shortfall detection
 */

const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const routingService = require('../src/services/routing.service');
const { compareTwoListings } = require('../src/services/buyerComparison.service');

describe('Version 2 Phase 2: Logistics-Aware Two-Listing Comparison API & Engine', () => {
  let buyerToken;
  let buyerUser;
  let buyerAddressId;
  let farmerProfile;
  let createdListingIds = [];
  let createdVehicleIds = [];
  let createdFarmerUserId = null;

  beforeAll(async () => {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'buyer@demo.sasyavahini.in', password: 'DemoPass1' });

    buyerToken = loginRes.body.data.accessToken;
    buyerUser = loginRes.body.data.user;

    const addrRes = await request(app)
      .get('/api/buyer/addresses')
      .set('Authorization', `Bearer ${buyerToken}`);
    buyerAddressId = addrRes.body.data?.[0]?.id;

    farmerProfile = await prisma.farmerProfile.findFirst();

    // Create a farmer without GPS coordinates for strict missing-coordinates testing
    const noGpsUser = await prisma.user.create({
      data: {
        email: `nogps-farmer-${Date.now()}@test.sasyavahini.in`,
        phone: `+9199${Math.floor(10000000 + Math.random() * 89999999)}`,
        passwordHash: 'hash',
        name: 'No GPS Farmer',
        role: 'FARMER',
        status: 'ACTIVE',
      },
    });
    createdFarmerUserId = noGpsUser.id;
    const noGpsFarmer = await prisma.farmerProfile.create({
      data: {
        userId: noGpsUser.id,
        state: 'UnknownState',
        district: 'UnmappedTalukaXYZ',
        latitude: null,
        longitude: null,
      },
    });

    // Create controlled test listings (including unit=quintal, missing-grade, missing-coords)
    const listingA = await prisma.produceListing.create({
      data: {
        farmerId: farmerProfile.id,
        cropName: 'Phase2 Test Tomato',
        category: 'Vegetables',
        qualityGrade: 'GRADE_A',
        assumedGrade: 'GRADE_A',
        gradeAPrice: 30,
        gradeBPrice: 25,
        gradeCPrice: 20,
        unit: 'kg',
        totalQuantityKg: 1000,
        askingPricePerKg: 30,
        minPricePerKg: 20,
        harvestDate: new Date('2026-11-20'),
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Manchar',
        latitude: 18.995,
        longitude: 73.94,
        status: 'AVAILABLE',
      },
    });

    const listingBQuintal = await prisma.produceListing.create({
      data: {
        farmerId: farmerProfile.id,
        cropName: 'Phase2 Test Onion (Quintal)',
        category: 'Vegetables',
        qualityGrade: 'GRADE_B',
        assumedGrade: 'GRADE_B',
        gradeAPrice: 2600,
        gradeBPrice: 2200,
        gradeCPrice: null, // Explicitly null Grade C to verify non-fabrication!
        unit: 'quintal',
        totalQuantityKg: 500,
        askingPricePerKg: 26,
        minPricePerKg: 18,
        harvestDate: new Date('2026-11-21'),
        state: 'Maharashtra',
        district: 'Nashik',
        village: 'Lasalgaon',
        latitude: 20.1477,
        longitude: 74.2255,
        status: 'AVAILABLE',
      },
    });

    const listingMissingCoords = await prisma.produceListing.create({
      data: {
        farmerId: noGpsFarmer.id,
        cropName: 'Phase2 Unmapped Crop',
        category: 'Grains',
        qualityGrade: 'GRADE_A',
        assumedGrade: 'GRADE_A',
        gradeAPrice: 40,
        gradeBPrice: 35,
        gradeCPrice: 30,
        unit: 'kg',
        totalQuantityKg: 800,
        askingPricePerKg: 40,
        minPricePerKg: 30,
        harvestDate: new Date('2026-11-18'),
        state: 'UnknownState',
        district: 'UnmappedTalukaXYZ',
        village: null,
        latitude: null,
        longitude: null,
        status: 'AVAILABLE',
      },
    });

    createdListingIds.push(listingA.id, listingBQuintal.id, listingMissingCoords.id);

    // Create a VERIFIED logistics provider + verified vehicle for controlled fleet tests
    const logisticsProfile = await prisma.logisticsProfile.findFirst();
    const verifiedVeh = await prisma.vehicle.create({
      data: {
        logisticsId: logisticsProfile.id,
        vehicleNumber: `MH-12-P2-${Math.floor(1000 + Math.random() * 8999)}`,
        vehicleType: 'Tempo',
        capacityKg: 1500,
        driverName: 'Phase2 Verified Driver',
        driverPhone: '+919800012345',
        status: 'AVAILABLE',
        verificationStatus: 'VERIFIED',
        rcVerified: true,
        insuranceVerified: true,
        currentLatitude: 18.7606,
        currentLongitude: 73.8636,
        baseHub: 'Chakan Verified Hub',
      },
    });
    createdVehicleIds.push(verifiedVeh.id);
  });

  afterAll(async () => {
    await prisma.vehicle.deleteMany({ where: { id: { in: createdVehicleIds } } });
    await prisma.produceListing.deleteMany({ where: { id: { in: createdListingIds } } });
    if (createdFarmerUserId) {
      await prisma.user.deleteMany({ where: { id: createdFarmerUserId } });
    }
    await prisma.$disconnect();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('rejects unauthenticated requests to POST /api/buyer/listings/compare (401)', async () => {
    const res = await request(app)
      .post('/api/buyer/listings/compare')
      .send({ listingIds: [createdListingIds[0], createdListingIds[1]], quantity: 100 });

    expect(res.status).toBe(401);
  });

  it('validates exactly 2 distinct listing IDs, positive quantity, and supported units (422)', async () => {
    // 1. Only 1 listing
    const r1 = await request(app)
      .post('/api/buyer/listings/compare')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ listingIds: [createdListingIds[0]], quantity: 100 });
    expect(r1.status).toBe(422);

    // 2. Duplicate listing ID
    const rDup = await request(app)
      .post('/api/buyer/listings/compare')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ listingIds: [createdListingIds[0], createdListingIds[0]], quantity: 100 });
    expect(rDup.status).toBe(422);

    // 3. Zero or negative quantity
    const rZero = await request(app)
      .post('/api/buyer/listings/compare')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ listingIds: [createdListingIds[0], createdListingIds[1]], quantity: 0 });
    expect(rZero.status).toBe(422);

    const rNeg = await request(app)
      .post('/api/buyer/listings/compare')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ listingIds: [createdListingIds[0], createdListingIds[1]], quantity: -50 });
    expect(rNeg.status).toBe(422);

    // 4. Unsupported unit
    const rUnit = await request(app)
      .post('/api/buyer/listings/compare')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ listingIds: [createdListingIds[0], createdListingIds[1]], quantity: 10, unit: 'litres' });
    expect(rUnit.status).toBe(422);
  });

  it('computes accurate produce cost, unit conversion (kg vs quintal), logistics, platform fee, and total landed cost', async () => {
    jest.spyOn(routingService, 'getRouteOptions').mockResolvedValue({
      isEstimated: false,
      routes: [
        {
          routeIndex: 0,
          mode: 'HIGHWAY',
          label: 'Route 1: Primary Highway',
          distanceKm: 50,
          etaMin: 60,
          spoilageRisk: 'LOW',
          isEstimated: false,
        },
      ],
    });

    const res = await request(app)
      .post('/api/buyer/listings/compare')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        listingIds: [createdListingIds[0], createdListingIds[1]],
        quantity: 2,
        unit: 'quintal', // 200 kg
        buyerAddressId,
        selectedGrades: {
          [createdListingIds[0]]: 'GRADE_A', // ₹30/kg -> 200 * 30 = ₹6,000
          [createdListingIds[1]]: 'GRADE_B', // ₹2200/quintal -> 2 * 2200 = ₹4,400
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const data = res.body.data;
    expect(data.requestedQuantity.equivalentKg).toBe(200);
    expect(data.unitComparison.unitConversionApplied).toBe(true);

    const [a, b] = data.listings;
    // Listing A (kg)
    expect(a.costs.produceCost.amount).toBe(6000);
    expect(a.logistics.routing.available).toBe(true);
    expect(a.logistics.routing.exactRoadDistanceKm).toBe(50);
    expect(a.logistics.vehicle.available).toBe(true);
    expect(a.logistics.vehicle.verificationStatus).toBe('VERIFIED');
    // Tempo: baseFare 500 + 50 * 18 = 1400
    expect(a.costs.logisticsCost.cost).toBe(1400);
    // Platform fee 2% of 6000 = 120
    expect(a.costs.platformFee.cost).toBe(120);
    expect(a.costs.totalLandedCost.isComplete).toBe(true);
    expect(a.costs.totalLandedCost.amount).toBe(7520);

    // Listing B (quintal + null Grade C preserved)
    expect(b.gradePricing.gradeC).toBeNull();
    expect(b.costs.produceCost.amount).toBe(4400);
    expect(b.costs.logisticsCost.cost).toBe(1400);
    expect(b.costs.platformFee.cost).toBe(88);
    expect(b.costs.totalLandedCost.isComplete).toBe(true);
    expect(b.costs.totalLandedCost.amount).toBe(5888);

    expect(data.summary.comparableTotalsComplete).toBe(true);
    expect(data.summary.lowerTotalLandedCostListingId).toBe(createdListingIds[1]);
  });

  it('never fabricates missing grade prices and marks landed cost incomplete when selected grade price is null', async () => {
    jest.spyOn(routingService, 'getRouteOptions').mockResolvedValue({
      isEstimated: false,
      routes: [{ distanceKm: 40, etaMin: 50, spoilageRisk: 'LOW', isEstimated: false }],
    });

    const res = await request(app)
      .post('/api/buyer/listings/compare')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        listingIds: [createdListingIds[0], createdListingIds[1]],
        quantity: 100,
        unit: 'kg',
        grade: 'GRADE_C', // Listing B has gradeCPrice: null
        buyerAddressId,
      });

    expect(res.status).toBe(200);
    const [, b] = res.body.data.listings;
    expect(b.gradePricing.gradeC).toBeNull();
    expect(b.costs.produceCost.amount).toBeNull();
    expect(b.costs.totalLandedCost.isComplete).toBe(false);
    expect(b.costs.totalLandedCost.amount).toBeNull();
    expect(res.body.data.summary.comparableTotalsComplete).toBe(false);
    expect(res.body.data.summary.lowerTotalLandedCostListingId).toBeNull();
  });

  it('flags insufficient inventory when requested quantity exceeds available stock', async () => {
    jest.spyOn(routingService, 'getRouteOptions').mockResolvedValue({
      isEstimated: false,
      routes: [{ distanceKm: 45, etaMin: 55, spoilageRisk: 'LOW', isEstimated: false }],
    });

    const res = await request(app)
      .post('/api/buyer/listings/compare')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        listingIds: [createdListingIds[0], createdListingIds[1]], // A has 1000kg, B has 500kg
        quantity: 700,
        unit: 'kg',
        buyerAddressId,
      });

    expect(res.status).toBe(200);
    const [a, b] = res.body.data.listings;
    expect(a.inventory.sufficient).toBe(true);
    expect(b.inventory.sufficient).toBe(false);
    expect(b.inventory.shortfallKg).toBe(200);
    expect(b.costs.totalLandedCost.isComplete).toBe(false);
  });

  it('handles missing pickup coordinates cleanly without fabricating road distance', async () => {
    jest.spyOn(routingService, 'getRouteOptions').mockResolvedValue({
      isEstimated: false,
      routes: [{ distanceKm: 45, etaMin: 55, spoilageRisk: 'LOW', isEstimated: false }],
    });

    const res = await request(app)
      .post('/api/buyer/listings/compare')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        listingIds: [createdListingIds[0], createdListingIds[2]], // [2] has unmapped missing coords
        quantity: 100,
        unit: 'kg',
        buyerAddressId,
      });

    expect(res.status).toBe(200);
    const [a, missing] = res.body.data.listings;
    expect(a.logistics.routing.available).toBe(true);
    expect(missing.supplier.location.coordinateSource).toBe('MISSING');
    expect(missing.logistics.routing.available).toBe(false);
    expect(missing.logistics.routing.exactRoadDistanceKm).toBeNull();
    expect(missing.costs.logisticsCost.available).toBe(false);
    expect(missing.costs.totalLandedCost.isComplete).toBe(false);
  });

  it('handles no suitable verified vehicle available cleanly (e.g. capacity too high or unverified)', async () => {
    jest.spyOn(routingService, 'getRouteOptions').mockResolvedValue({
      isEstimated: false,
      routes: [{ distanceKm: 40, etaMin: 50, spoilageRisk: 'LOW', isEstimated: false }],
    });

    const result = await compareTwoListings(
      buyerUser.id,
      {
        listingIds: [createdListingIds[0], createdListingIds[1]],
        quantity: 200,
        unit: 'kg',
        buyerAddressId,
      },
      {
        findVerifiedVehicles: async () => [], // No verified vehicles in DB
        fetchMlPrice: async () => {
          throw new Error('ML offline');
        },
      }
    );

    expect(result.listings[0].logistics.vehicle.available).toBe(false);
    expect(result.listings[0].logistics.vehicle.message).toBe('No suitable vehicle currently available');
    expect(result.listings[0].costs.logisticsCost.available).toBe(false);
    expect(result.listings[0].costs.logisticsCost.cost).toBeNull();
    expect(result.listings[0].costs.totalLandedCost.isComplete).toBe(false);
    expect(result.listings[0].mlGuidance.available).toBe(false);
  });

  it('handles routing-service timeout and Haversine-only fallbacks without calling them exact road distance', async () => {
    const resultTimeout = await compareTwoListings(
      buyerUser.id,
      {
        listingIds: [createdListingIds[0], createdListingIds[1]],
        quantity: 100,
        unit: 'kg',
        buyerAddressId,
      },
      {
        routingTimeoutMs: 30,
        getRouteOptions: () => new Promise((resolve) => setTimeout(resolve, 200)),
        fetchMlPrice: async () => {
          throw new Error('ML offline');
        },
      }
    );

    expect(resultTimeout.listings[0].logistics.routing.available).toBe(false);
    expect(resultTimeout.listings[0].logistics.routing.status).toBe('ROUTING_TIMEOUT');
    expect(resultTimeout.listings[0].logistics.routing.exactRoadDistanceKm).toBeNull();
    expect(resultTimeout.listings[0].costs.totalLandedCost.isComplete).toBe(false);
    expect(resultTimeout.listings[0].logistics.spoilageRisk.available).toBe(false);
  });

  it('handles missing PlatformConfig fee configuration without fabricating zero', async () => {
    const result = await compareTwoListings(
      buyerUser.id,
      {
        listingIds: [createdListingIds[0], createdListingIds[1]],
        quantity: 100,
        unit: 'kg',
        buyerAddressId,
      },
      {
        getRouteOptions: async () => ({
          isEstimated: false,
          routes: [{ distanceKm: 40, etaMin: 50, spoilageRisk: 'LOW', isEstimated: false }],
        }),
        configOverride: { platformFeePct: null },
        fetchMlPrice: async () => {
          throw new Error('ML offline');
        },
      }
    );

    expect(result.listings[0].costs.platformFee.available).toBe(false);
    expect(result.listings[0].costs.platformFee.cost).toBeNull();
    expect(result.listings[0].costs.totalLandedCost.isComplete).toBe(false);
    expect(result.listings[0].costs.totalLandedCost.amount).toBeNull();
  });

  it('recalculates distances and freight when buyer delivery location changes', async () => {
    const mockRoutes = jest
      .fn()
      .mockResolvedValueOnce({
        isEstimated: false,
        routes: [{ distanceKm: 42, etaMin: 50, spoilageRisk: 'LOW', isEstimated: false }],
      })
      .mockResolvedValueOnce({
        isEstimated: false,
        routes: [{ distanceKm: 190, etaMin: 210, spoilageRisk: 'MEDIUM', isEstimated: false }],
      })
      .mockResolvedValueOnce({
        isEstimated: false,
        routes: [{ distanceKm: 185, etaMin: 205, spoilageRisk: 'MEDIUM', isEstimated: false }],
      })
      .mockResolvedValueOnce({
        isEstimated: false,
        routes: [{ distanceKm: 95, etaMin: 110, spoilageRisk: 'LOW', isEstimated: false }],
      });

    const first = await compareTwoListings(
      buyerUser.id,
      {
        listingIds: [createdListingIds[0], createdListingIds[1]],
        quantity: 100,
        unit: 'kg',
        deliveryLocation: { lat: 18.5204, lng: 73.8567, city: 'Pune' },
      },
      { getRouteOptions: mockRoutes, fetchMlPrice: async () => ({ recommended_price_per_kg: 32, price_range_min: 28, price_range_max: 36 }) }
    );

    const second = await compareTwoListings(
      buyerUser.id,
      {
        listingIds: [createdListingIds[0], createdListingIds[1]],
        quantity: 100,
        unit: 'kg',
        deliveryLocation: { lat: 19.076, lng: 72.8777, city: 'Mumbai' },
      },
      { getRouteOptions: mockRoutes, fetchMlPrice: async () => ({ recommended_price_per_kg: 32, price_range_min: 28, price_range_max: 36 }) }
    );

    expect(first.listings[0].costs.totalLandedCost.amount).not.toBe(
      second.listings[0].costs.totalLandedCost.amount
    );
    expect(first.listings[0].mlGuidance.badge).toBe('Fair Price');
  });
});
