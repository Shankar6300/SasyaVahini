/**
 * SasyaVahini — Logistics Subsystem Optimization Tests
 *
 * Covers:
 * Step 1: Shared-Load / Less-Than-Truckload (LTL) Vehicle Tier & Threshold
 * Step 2: Instant Fast Quote Calculation & Microservice Integration
 * Step 3: Two-Tier Regional Hub Consolidation (Lasalgaon, Vashi, Sangli, Chakan)
 * Step 4: Dynamic Capacity Utilization Discounting & Corridor Freight Splitting
 *
 * Owner: Member 4
 */

const config = require('../src/config/logistics.config');
const logisticsService = require('../src/services/logistics.service');
const routingService = require('../src/services/routing.service');
const sourcingService = require('../src/services/sourcing.service');

describe('Step 1: Shared-Load / Less-Than-Truckload (LTL) Vehicle Tier', () => {
  it('defines PARCEL_SHARED tier with specified capacity, fares, and rates', () => {
    const { vehicleTypes } = config;
    expect(vehicleTypes).toHaveProperty('PARCEL_SHARED');
    const parcel = vehicleTypes.PARCEL_SHARED;

    expect(parcel.type).toBe('Shared Ag-Logistics');
    expect(parcel.capacityKg).toBe(100);
    expect(parcel.baseFare).toBe(80);
    expect(parcel.perKmRate).toBe(3.5);
    expect(parcel.perKgPerKmRate).toBe(0.05);
    expect(parcel.avgSpeedKmh).toBe(45);
  });

  it('defines order-weight threshold of 100 kg for pooled shared freight', () => {
    expect(config.sharedLoadThresholdKg).toBe(100);
    expect(config.costing.sharedLoadThresholdKg).toBe(100);
  });

  it('selectVehicleType picks PARCEL_SHARED for small sample orders < 100 kg', () => {
    const v10 = sourcingService.selectVehicleType(10);
    expect(v10.type).toBe('Shared Ag-Logistics');
    expect(v10.capacityKg).toBe(100);

    const v50 = sourcingService.selectVehicleType(50);
    expect(v50.type).toBe('Shared Ag-Logistics');
    expect(v50.capacityKg).toBe(100);
  });

  it('selectVehicleType picks dedicated commercial vehicles for orders >= 100 kg', () => {
    const v100 = sourcingService.selectVehicleType(100);
    expect(v100.type).toBe('Tempo');
    expect(v100.capacityKg).toBe(1500);

    const v2000 = sourcingService.selectVehicleType(2000);
    expect(v2000.type).toBe('Mini-Truck');
    expect(v2000.capacityKg).toBe(3000);

    const v4500 = sourcingService.selectVehicleType(4500);
    expect(v4500.type).toBe('Truck');
    expect(v4500.capacityKg).toBe(5000);
  });
});

describe('Step 2: Instant Fast Quote Endpoint & Helper', () => {
  it('getLogisticsQuote produces instant quote with distance, duration, and toll estimate', async () => {
    const quote = await logisticsService.getLogisticsQuote({
      origin: { lat: 18.7606, lng: 73.8636, address: 'Chakan Hub' },
      destination: { lat: 18.5089, lng: 73.9260, address: 'Hadapsar Terminal' },
      weightKg: 10,
      isPerishable: false,
    });

    expect(quote).toHaveProperty('quoteId');
    expect(quote).toHaveProperty('distanceKm');
    expect(quote.distanceKm).toBeGreaterThan(0);
    expect(quote).toHaveProperty('durationMinutes');
    expect(quote).toHaveProperty('tollEstimateRs');
    expect(quote.isSharedLoad).toBe(true);
    expect(quote.vehicle.type).toBe('Shared Ag-Logistics');
    expect(quote.totalFreight).toBeLessThan(500); // Not charged for dedicated 1.5-ton Tempo!
  });

  it('charges dedicated vehicle rates only when order >= 100 kg', async () => {
    const quote = await logisticsService.getLogisticsQuote({
      origin: { lat: 18.7606, lng: 73.8636 },
      destination: { lat: 18.5089, lng: 73.9260 },
      weightKg: 500,
      isPerishable: false,
    });

    expect(quote.isSharedLoad).toBe(false);
    expect(quote.vehicle.type).toBe('Tempo');
    expect(quote.vehicle.baseFare).toBe(500);
    expect(quote.totalFreight).toBeGreaterThan(500);
  });
});

describe('Step 3: Two-Tier Regional Hub Consolidation', () => {
  it('configures regional agricultural aggregation yards beyond Chakan', () => {
    const hubIds = config.transferPoints.map((tp) => tp.id);
    expect(hubIds).toContain('tp_chakan');
    expect(hubIds).toContain('tp_lasalgaon');
    expect(hubIds).toContain('tp_vashi');
    expect(hubIds).toContain('tp_sangli');

    const lasalgaon = config.transferPoints.find((tp) => tp.id === 'tp_lasalgaon');
    expect(lasalgaon.name).toMatch(/Lasalgaon/i);
    expect(lasalgaon.zone).toBe('NASHIK_NORTH');

    const vashi = config.transferPoints.find((tp) => tp.id === 'tp_vashi');
    expect(vashi.name).toMatch(/Vashi/i);
    expect(vashi.zone).toBe('MUMBAI_TERMINAL');

    const sangli = config.transferPoints.find((tp) => tp.id === 'tp_sangli');
    expect(sangli.name).toMatch(/Sangli/i);
    expect(sangli.zone).toBe('SANGLI_SOUTH');
  });

  it('triggers Hub-and-Spoke routing when distance exceeds 60 km', async () => {
    // Lasalgaon Onion Yard (20.1477, 74.2253) to Pune Hadapsar (18.5089, 73.9260) ~ 200 km
    const quote = await logisticsService.getLogisticsQuote({
      origin: { lat: 20.1477, lng: 74.2253, address: 'Lasalgaon APMC' },
      destination: { lat: 18.5089, lng: 73.9260, address: 'Pune Hadapsar' },
      weightKg: 20, // Small sample order
      isPerishable: false,
    });

    expect(quote.distanceKm).toBeGreaterThan(60);
    expect(quote.hubConsolidated).toBe(true);
    expect(quote.hubPlan).toBeDefined();
    expect(quote.hubPlan.legs).toHaveLength(3); // Feeder, Transfer Handling, Linehaul

    // Brings freight down from ₹4,300+ dedicated truck to under ₹500
    expect(quote.totalFreight).toBeLessThan(500);
    expect(quote.benchmark.dedicatedTruckBaselineRs).toBeGreaterThan(3500);
    expect(quote.benchmark.savingsRs).toBeGreaterThan(3000);
  });
});

describe('Step 4: Dynamic Capacity Utilization Discounting & Shared Freight Splitting', () => {
  it('splits base trip fare across multiple orders sharing the same route', () => {
    const shipments = [
      { id: 'shp_1', orderId: 'ord_1', weightKg: 300 },
      { id: 'shp_2', orderId: 'ord_2', weightKg: 500 },
      { id: 'shp_3', orderId: 'ord_3', weightKg: 400 },
    ];

    const result = routingService.calculateSharedFreightSplit({
      shipments,
      routeDistanceKm: 60,
      vehicle: config.vehicleTypes.TEMPO, // baseFare: 500
      targetUtilizationMin: 0.75,
      targetUtilizationMax: 0.95,
    });

    expect(result.shipments).toHaveLength(3);
    // Base fare (₹500) is split rather than charging full ₹500 to each buyer
    const sumAllocatedBaseFare = result.shipments.reduce((sum, s) => sum + s.allocatedBaseFare, 0);
    expect(Math.round(sumAllocatedBaseFare)).toBe(500);

    result.shipments.forEach((s) => {
      expect(s.allocatedBaseFare).toBeLessThan(500);
      expect(s.baseFareSaved).toBeGreaterThan(0);
    });
  });

  it('applies dynamic capacity utilization discount when load utilization >= 75%', () => {
    // 1200 kg on a 1500 kg Tempo = 80% utilization (between 75% and 95%)
    const shipments = [
      { id: 'shp_1', weightKg: 600 },
      { id: 'shp_2', weightKg: 600 },
    ];

    const result = routingService.calculateSharedFreightSplit({
      shipments,
      routeDistanceKm: 80,
      vehicle: config.vehicleTypes.TEMPO,
      targetUtilizationMin: 0.75,
      targetUtilizationMax: 0.95,
    });

    expect(result.utilizationPercent).toBe(80);
    expect(result.dynamicDiscountPct).toBeGreaterThan(0);
    expect(result.shipments[0].dynamicDiscountPct).toBeGreaterThan(0);
  });
});
