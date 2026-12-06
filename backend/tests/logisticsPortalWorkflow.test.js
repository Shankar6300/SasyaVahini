/**
 * SasyaVahini — Logistics Fleet Portal End-to-End Spec Verification Tests
 *
 * Covers Member 3 & Shared Contracts:
 * 1. Admin KYC Gate & Live Vehicle Online/Offline Availability Pool
 * 2. Masked Farmer Phone & Cluster Coordinates on OFFERED/UNASSIGNED trips -> Unlocked on Accept
 * 3. Dual-OTP Handshake: 4-digit Pickup OTP unlocks payment clearance -> Start Transit -> Delivery OTP settles payout
 * 4. Cold-Chain IoT Telemetry & Spoilage Alert against PlatformConfig threshold
 * 5. DisputeTicket creation ("Report Gate / Delivery Issue")
 */

process.env.LOGISTICS_DATA_SOURCE = 'mock';
process.env.NODE_ENV = 'test';

const logisticsService = require('../src/services/logistics.service');
const vehicleService = require('../src/services/vehicle.service');
const { toDriverView, toVehicleView } = require('../src/utils/responseMappers');
const { shipmentRepo } = require('../src/adapters');

describe('Member 3: Logistics Fleet Portal Spec', () => {
  it('toggles vehicle Online/Offline when verified and exposes available-vehicles pool sorted by proximity', async () => {
    const toggled = await vehicleService.toggleVehicleAvailability('veh_mh12_qx_4012', {
      isOnline: true,
      currentLatitude: 18.7606,
      currentLongitude: 73.8636,
      perKmRate: 24,
    });
    expect(toggled.isOnline).toBe(true);
    expect(toggled.perKmRate).toBe(24);

    const pool = await vehicleService.listAvailableOnlineVehicles({
      lat: 18.9880,
      lng: 73.9400,
      capacityKg: 1500,
      radiusKm: 150,
    });
    expect(pool.length).toBeGreaterThan(0);
    expect(pool[0]).toHaveProperty('distanceToPickupKm');
    expect(pool[0]).toHaveProperty('perKmRate');

    const safeView = toVehicleView(pool[0], { role: 'BUYER' });
    expect(safeView.isOnline).toBe(true);
    expect(safeView.documents).toBeUndefined();
  });

  it('blocks unverified vehicles from going online under Admin KYC Gate', async () => {
    const unverifiedVeh = await vehicleService.verifyVehicle('veh_mh12_kp_9901', { status: 'PENDING' });
    expect(unverifiedVeh.verificationStatus).toBe('PENDING');

    await expect(
      vehicleService.toggleVehicleAvailability('veh_mh12_kp_9901', { isOnline: true })
    ).rejects.toThrow(/Admin KYC Gate/i);

    await vehicleService.verifyVehicle('veh_mh12_kp_9901', { status: 'VERIFIED' });
  });

  it('masks exact farm gate street coordinates & farmer phone while OFFERED/UNASSIGNED, then unlocks on acceptShipment', async () => {
    const offers = await logisticsService.listAvailableShipments({ lat: 18.7606, lng: 73.8636 });
    const bulkOffer = offers.find((o) => o.id === 'shp_demo_bulk_103');
    expect(bulkOffer).toBeDefined();
    expect(bulkOffer.coordinatesShielded).toBe(true);
    expect(bulkOffer.driverToPickupKm).toBeGreaterThan(0);
    expect(bulkOffer.driverPayoutRs).toBeGreaterThan(0);

    const pickupStop = bulkOffer.stops.find((s) => s.stopType === 'PICKUP');
    expect(pickupStop.exactCoordinatesLocked).toBe(true);
    expect(pickupStop.farmerPhone).toMatch(/^\*+/);

    const accepted = await logisticsService.acceptShipment('shp_demo_bulk_103', {
      vehicleId: 'veh_mh12_vt_8819',
      driverNotes: 'Accepting tomato pickup',
    });
    expect(accepted.status).toBe('ASSIGNED');
    expect(accepted.totalDistanceKm).toBe(bulkOffer.totalDistanceKm);
    expect(accepted.driverPayoutRs).toBe(bulkOffer.driverPayoutRs);
    expect(accepted.coordinatesShielded).toBe(false);
    const unlockedStop = accepted.stops.find((s) => s.stopType === 'PICKUP');
    expect(unlockedStop.exactCoordinatesLocked).toBe(false);
    expect(unlockedStop.farmerPhone).toBe('+919822091122');
  });

  it('enforces Dual-OTP handshake: Pickup OTP clears payment & unlocks Start Transit, Delivery OTP completes shipment', async () => {
    const shp = await shipmentRepo.findById('shp_demo_bulk_103');
    expect(shp.status).toBe('ASSIGNED');

    // Cannot jump directly to TRANSIT while paymentCleared is false & pickupOtp exists
    await expect(
      logisticsService.updateMilestone('shp_demo_bulk_103', { milestone: 'TRANSIT' })
    ).rejects.toThrow(/Illegal milestone transition/i);

    // Wrong pickup OTP fails
    await expect(
      logisticsService.verifyPickupOtp('shp_demo_bulk_103', { otp: '0000' })
    ).rejects.toThrow(/Invalid/i);

    // Correct 4-digit pickup OTP succeeds and unlocks payment clearance
    const pickupRes = await logisticsService.verifyPickupOtp('shp_demo_bulk_103', {
      otp: '7391',
      temperatureC: 13.5,
      humidityPercent: 70,
      ethylenePpm: 1.1,
    });
    expect(pickupRes.pickupVerified).toBe(true);
    expect(pickupRes.paymentCleared).toBe(true);
    expect(pickupRes.escrowStatus).toBe('PICKUP_RELEASED');
    expect(pickupRes.canStartTransit).toBe(true);

    // Driver can now Start Transit
    const transitRes = await logisticsService.updateMilestone('shp_demo_bulk_103', {
      milestone: 'TRANSIT',
    });
    expect(transitRes.currentStatus).toBe('TRANSIT');

    // Delivery OTP settles shipment
    const deliveryRes = await logisticsService.verifyDeliveryOtp('shp_demo_bulk_103', '7391');
    expect(deliveryRes.verified).toBe(true);
    expect(deliveryRes.currentStatus).toBe('DELIVERED');
    expect(deliveryRes.escrowStatus).toBe('COMPLETED');
  });

  it('records Cold-Chain IoT telemetry with spoilage alert & raises DisputeTicket to Admin', async () => {
    const ping = await logisticsService.recordColdChainTelemetry('shp_demo_101', {
      latitude: 18.723,
      longitude: 73.891,
      temperatureC: 24.5, // above default 18C spoilage threshold
      humidityPercent: 75,
      ethylenePpm: 6.2,
    });
    expect(ping.spoilageAlert).toBe(true);
    expect(ping.spoilageNotes).toMatch(/Temp 24\.5/i);

    const rateCard = await logisticsService.getPlatformRateCard();
    expect(rateCard.baseFreightRatePerKm).toBe(18);

    const ticket = await logisticsService.createDisputeTicket(
      {
        shipmentId: 'shp_demo_101',
        category: 'FARM_GATE_DELAY',
        description: 'Farmer crate loading delayed by 90 minutes at Manchar gate.',
      },
      { id: 'usr_driver_test', role: 'LOGISTICS' }
    );
    expect(ticket.status).toBe('OPEN');
    expect(ticket.category).toBe('FARM_GATE_DELAY');
    expect(ticket.orderId).toBe('ord_demo_101');
  });
});
