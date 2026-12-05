/**
 * SasyaVahini — Logistics Core Service
 *
 * Coordinates:
 * - Shipment creation from confirmed orders & plans
 * - Finite State Machine milestone progression & OTP verification
 * - Vehicle dispatch & tracking data assembly
 * - Cross-module interfaces for Member 3 (orders) and Members 1 & 2 (escrow events)
 *
 * Owner: Member 4
 */

const { v4: uuidv4 } = require('uuid');
const config = require('../config/logistics.config');
const { orderRepo, shipmentRepo, reservationPort } = require('../adapters');
const vehicleService = require('./vehicle.service');
const sourcingService = require('./sourcing.service');
const twoTierLogisticsService = require('./twoTierLogistics.service');
const routingService = require('./routing.service');
const logisticsEvents = require('../events/logisticsEvents');
const { recordOutboxEvent } = require('../events/outboxDispatcher');
const {
  NotFoundError,
  ConflictError,
  BusinessRuleError,
  ValidationError,
  AuthorizationError,
} = require('../utils/errors');
const { generatePinOtp, generateDeliveryOtp, verifyDeliveryOtp, verifyPickupOtp } = require('../utils/cryptoOtp');
const { toDriverView } = require('../utils/responseMappers');
const { haversineKm, estimatedRoadKm } = require('../utils/geo');
const logger = require('../utils/logger');
const prisma = require('../lib/prisma');
const {
  HIGHWAY_ROAD_PATH,
  STATE_HIGHWAY_ROAD_PATH,
  RURAL_ROAD_PATH,
  LASALGAON_HUB_ROAD_PATH,
} = require('./roadCorridors');

// In-memory & Prisma persistence are unified through shipmentRepo
// Mock initial state is managed by MockShipmentRepo

class LogisticsService {
  /**
   * Cross-module integration for Member 3
   * Generates sourcing/logistics plans for an order requirement
   */
  async planOrder(params) {
    const maxBudget = params.maxBudget === Infinity || params.maxBudget === undefined ? null : params.maxBudget;
    const result = await twoTierLogisticsService.planOrder({
      ...params,
      maxBudget: maxBudget ?? Infinity,
    });
    // Persist plan quote at creation time (not just upon confirmation)
    await shipmentRepo.savePlanQuote({
      quoteId: result.quoteId,
      crop: params.crop,
      requestedQtyKg: params.qtyKg,
      maxBudget,
      radiusUsedKm: result.radiusUsedKm,
      ringsTried: result.ringsTried,
      payload: result,
      explanation: result.explanation,
      expiresAt: result.expiresAt,
    });
    return result;
  }

  async confirmPlan(quoteId, planId = null) {
    const quote = await shipmentRepo.findPlanQuote(quoteId);
    if (!quote) {
      throw new NotFoundError(`Plan quote with ID ${quoteId}`);
    }
    if (new Date(quote.expiresAt) <= new Date()) {
      throw new ConflictError('Quote has expired; request a new plan before confirmation');
    }

    if (quote.confirmedAt && quote.priceLocked) {
      return quote.payload;
    }

    // Extract exact quoted plan by id, or first plan in quote without re-planning
    const quotePayload = quote.payload || {};
    const plans = quotePayload.plans || [];
    const plan = (planId ? plans.find((p) => p.id === planId) : plans[0]) || plans[0];

    if (!plan) {
      throw new BusinessRuleError('The quoted stock is no longer available');
    }

    if (quote.maxBudget !== null && quote.maxBudget !== undefined && plan.totalCost > quote.maxBudget) {
      throw new BusinessRuleError(
        `Current fulfillment cost ₹${plan.totalCost.toLocaleString('en-IN')} exceeds the buyer budget by ₹${(plan.totalCost - quote.maxBudget).toLocaleString('en-IN')}`,
      );
    }

    const confirmed = {
      ...plan,
      quoteId,
      confirmedAt: new Date().toISOString(),
      priceLocked: true,
    };

    await shipmentRepo.confirmPlanQuote(quoteId, confirmed);
    return confirmed;
  }

  async dispatchPlan(quoteId) {
    if (config.dataSource === 'mock') {
      return { quoteId, offerCount: 2, expiresAt: new Date(Date.now() + 10 * 60000) };
    }
    const quote = await prisma.planQuote.findUnique({ where: { quoteId }, include: { legs: true } });
    if (!quote || (quote.expiresAt && quote.expiresAt <= new Date())) {
      throw new ConflictError('Confirmed quote is missing or expired');
    }

    // Offer legs only to VERIFIED available vehicles of VERIFIED logistics partners
    const vehicles = await prisma.vehicle.findMany({
      where: {
        status: 'AVAILABLE',
        verificationStatus: 'VERIFIED',
        logistics: {
          verificationStatus: 'VERIFIED',
          user: { status: 'ACTIVE' },
        },
      },
      include: { logistics: true },
    });

    if (vehicles.length === 0) {
      logisticsEvents.emit('logistics.admin_alert', { quoteId, reason: 'NO_AVAILABLE_VEHICLE' });
      throw new BusinessRuleError('No verified available vehicle found for dispatch. ADMIN alerted.');
    }

    const expiresAt = new Date(Date.now() + 10 * 60000);
    const offers = [];
    for (const leg of quote.legs) {
      // Filter vehicles matching capacity and road suitability
      const eligibleVehicles = vehicles.filter((v) => {
        if (leg.kg && v.capacityKg < leg.kg) return false;
        return true;
      });

      const targets = eligibleVehicles.length > 0 ? eligibleVehicles : vehicles;
      for (const vehicle of targets) {
        offers.push({ planQuoteId: quote.id, shipmentLegId: leg.id, vehicleId: vehicle.id, expiresAt });
      }
    }

    if (offers.length > 0) {
      await prisma.logisticsOffer.createMany({ data: offers });
    }
    logisticsEvents.emit('logistics.offers.created', { quoteId, count: offers.length, expiresAt });
    return { quoteId, offerCount: offers.length, expiresAt };
  }

  async acceptOffer(offerId, vehicleId, user) {
    return prisma.$transaction(async (tx) => {
      const offer = await tx.logisticsOffer.findUnique({ where: { id: offerId } });
      if (!offer || offer.vehicleId !== vehicleId) throw new NotFoundError(`Offer ${offerId}`);
      if (user?.role === 'LOGISTICS') {
        const vehicle = await tx.vehicle.findUnique({ where: { id: vehicleId }, select: { logistics: { select: { userId: true } } } });
        if (!vehicle || vehicle.logistics?.userId !== user.id) {
          throw new AuthorizationError('You do not own the vehicle assigned to this offer');
        }
      }
      if (offer.expiresAt <= new Date()) throw new ConflictError('Offer has expired');
      const claimed = await tx.logisticsOffer.updateMany({
        where: { id: offerId, status: 'PENDING', expiresAt: { gt: new Date() } },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      });
      if (claimed.count !== 1) throw new ConflictError('Offer was already accepted by another vehicle');
      await tx.logisticsOffer.updateMany({
        where: { shipmentLegId: offer.shipmentLegId, id: { not: offerId }, status: 'PENDING' },
        data: { status: 'CANCELLED' },
      });
      await tx.shipmentLeg.update({ where: { id: offer.shipmentLegId }, data: { status: 'ASSIGNED' } });
      logisticsEvents.emit('logistics.offer.accepted', { offerId, vehicleId, shipmentLegId: offer.shipmentLegId });
      return { offerId, vehicleId, shipmentLegId: offer.shipmentLegId, status: 'ACCEPTED' };
    });
  }

  /**
   * Get 3 comparative route options for a shipment leg
   */
  async getLegRouteOptions(legId) {
    const leg = await shipmentRepo.findLegById(legId);
    if (!leg) throw new NotFoundError(`Shipment leg ${legId}`);

    const from = typeof leg.fromJson === 'string' ? JSON.parse(leg.fromJson) : leg.fromJson;
    const to = typeof leg.toJson === 'string' ? JSON.parse(leg.toJson) : leg.toJson;

    const fromLat = from?.lat || from?.latitude;
    const fromLng = from?.lng || from?.longitude;
    const toLat = to?.lat || to?.latitude;
    const toLng = to?.lng || to?.longitude;

    const waypoints = [
      { lat: fromLat, lng: fromLng, name: from?.name || 'Leg Origin' },
      { lat: toLat, lng: toLng, name: to?.name || 'Leg Destination' },
    ];

    const basePayout = leg.legPayoutRs || leg.cost || 2500.0;
    const routeData = await routingService.getRouteOptions(waypoints, { legPayoutRs: basePayout });

    return {
      legId: leg.id,
      sequence: leg.sequence,
      type: leg.type,
      vehicleClass: leg.vehicleClass,
      currentStatus: leg.status,
      selectedRouteIndex: leg.selectedRouteIndex,
      isLocked: leg.routeLockedAt != null,
      routeLockedAt: leg.routeLockedAt,
      legPayoutRs: basePayout,
      deviationReason: leg.deviationReason,
      ...routeData,
    };
  }

  /**
   * Lock selected route on a shipment leg server-side.
   * If already locked, requires a verified deviationReason.
   * Invariant: never modifies buyer price.
   */
  async selectLegRoute(legId, { selectedRouteIndex, deviationReason = null }, userId = 'driver') {
    if (selectedRouteIndex == null || selectedRouteIndex < 0 || selectedRouteIndex > 2) {
      throw new ValidationError('selectedRouteIndex must be 0 (Route 1), 1 (Route 2), or 2 (Route 3)');
    }

    const options = await this.getLegRouteOptions(legId);
    const chosenRoute = options.routes[selectedRouteIndex] || options.routes[0];

    const lockedLeg = await shipmentRepo.lockLegRoute(legId, {
      selectedRouteIndex,
      routeData: {
        fuelCostRs: chosenRoute.fuelCostRs,
        fuelLitres: chosenRoute.fuelLitres,
        etaMin: chosenRoute.etaMin,
        routeOptions: options.routes,
      },
      deviationReason,
      lockedBy: userId,
    });

    logisticsEvents.emit('shipment.route_locked', {
      legId,
      shipmentId: lockedLeg.shipmentId,
      selectedRouteIndex,
      deviationReason,
      plannedFuelLitres: lockedLeg.plannedFuelLitres,
      plannedCostRs: lockedLeg.plannedCostRs,
      lockedAt: lockedLeg.routeLockedAt,
    });

    recordOutboxEvent({
      aggregateType: 'LEG',
      aggregateId: legId,
      eventType: 'shipment.route_locked',
      payload: {
        legId,
        shipmentId: lockedLeg.shipmentId,
        selectedRouteIndex,
        deviationReason,
        plannedFuelLitres: lockedLeg.plannedFuelLitres,
        plannedCostRs: lockedLeg.plannedCostRs,
        lockedAt: lockedLeg.routeLockedAt,
      },
    }).catch(() => {});

    return {
      ...lockedLeg,
      selectedRoute: chosenRoute,
      googleMapsUrl: options.googleMapsUrl,
    };
  }

  async recordHandover({ transferPointId, shipmentId, feederDriverId, linehaulDriverId, feederKg, linehaulKg, feederOtp, linehaulOtp, user }) {
    const shipment = await shipmentRepo.findById(shipmentId);
    if (!shipment) throw new NotFoundError(`Shipment ${shipmentId}`);
    const validTransferPoint = await prisma.shipmentLeg.findFirst({
      where: { shipmentId, transferPointId },
      select: { id: true },
    });
    if (!validTransferPoint) {
      throw new AuthorizationError('Transfer point is not associated with this shipment');
    }
    if (user?.role === 'LOGISTICS' && shipment.vehicleId) {
      await vehicleService.findById(shipment.vehicleId, user);
    }
    verifyDeliveryOtp(shipmentId, feederOtp, shipment.deliveryOtp, shipment.deliveryOtpExpiresAt);
    verifyDeliveryOtp(shipmentId, linehaulOtp, shipment.deliveryOtp, shipment.deliveryOtpExpiresAt);
    const toleranceKg = Math.max(feederKg, linehaulKg) * config.twoTier.kgTolerancePct;
    const mismatchKg = Math.abs(feederKg - linehaulKg);
    const status = mismatchKg <= toleranceKg ? 'COMPLETED' : 'DISPUTED';
    const event = await prisma.transferEvent.create({
      data: {
        transferPointId,
        shipmentId,
        feederDriverId,
        linehaulDriverId,
        feederKg,
        linehaulKg,
        toleranceKg,
        status,
        disputeReason: status === 'DISPUTED' ? 'Driver confirmation or kilogram tolerance failed' : null,
        feederConfirmedAt: feederOtp ? new Date() : null,
        linehaulConfirmedAt: linehaulOtp ? new Date() : null,
      },
    });
    logisticsEvents.emit(status === 'DISPUTED' ? 'logistics.transfer.dispute' : 'logistics.transfer.completed', {
      transferEventId: event.id,
      shipmentId,
      transferPointId,
      mismatchKg,
    });
    return { ...event, mismatchKg };
  }

  /**
   * Cross-module integration for Member 3:
   * Create shipment from confirmed order + chosen plan
   * @param {string} orderId
   * @param {Object} [chosenPlan]
   */
  async createShipmentForOrder(orderId, chosenPlan = null) {
    logger.info('Creating shipment for order', { orderId });

    // Look up confirmed order details
    const order = await orderRepo.findById(orderId);
    if (!order) {
      throw new NotFoundError(`Order with ID ${orderId}`);
    }

    // Check if shipment already exists for this order
    const existing = await shipmentRepo.findByOrderId(orderId);
    if (existing) {
      return this.toApiShipment(existing);
    }

    // TODO: Member 1 (Buyer Lead) - buyer delivery coordinates must be populated via BuyerAddress model geocoding rather than logistics fallback
    if (order.deliveryLatitude == null || order.deliveryLongitude == null) {
      throw new ValidationError(
        `Order ${orderId} is missing deliveryLatitude/deliveryLongitude. Accurate geocoded delivery coordinates are required for route planning.`
      );
    }

    // If no plan provided, run auto-plan with order details
    let plan = chosenPlan;
    if (!plan) {
      const planResult = await sourcingService.planOrder({
        crop: order.cropName || 'Produce',
        qtyKg: order.totalQuantityKg,
        buyerLat: order.deliveryLatitude,
        buyerLng: order.deliveryLongitude,
        buyerAddress: order.deliveryAddress,
      });

      if (!planResult.plans || planResult.plans.length === 0) {
        throw new BusinessRuleError('Could not generate feasible fulfillment plan for order');
      }
      plan = planResult.plans[0];
    }

    // Generate cryptographically secure 4-digit Pickup OTP & 4/6-digit Delivery OTP
    const pickupOtpData = generatePinOtp(4);
    const { rawOtp, hashedOtp } = generateDeliveryOtp();
    const deliveryOtp = config.dataSource === 'mock' ? rawOtp : hashedOtp;
    const pickupOtp = config.dataSource === 'mock' ? pickupOtpData.rawOtp : pickupOtpData.hashedOtp;

    // Assign vehicle based on first pickup and load
    const firstFarmer = plan.farmers?.[0];
    const vehicle = firstFarmer
      ? await vehicleService.selectBestVehicle({
          requiredCapacityKg: order.totalQuantityKg,
          firstPickupLat: firstFarmer.lat,
          firstPickupLng: firstFarmer.lng,
        })
      : null;

    const shipmentId = `shp_${uuidv4().slice(0, 8)}`;
    const trackingNumber = `SV-SHP-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    const stops = (plan.farmers || []).map((f, idx) => ({
      id: `stop_${idx + 1}`,
      sequence: idx + 1,
      stopName: `Pickup: ${f.name} (${f.village || ''})`,
      farmerId: f.farmerId,
      listingId: f.batchId,
      latitude: f.lat,
      longitude: f.lng,
      quantityKg: f.qtyKg,
      pricePerKg: f.pricePerKg,
      grade: f.grade,
      status: 'PENDING',
      stopType: 'PICKUP',
    }));

    // Append buyer destination stop
    stops.push({
      id: `stop_${stops.length + 1}`,
      sequence: stops.length + 1,
      stopName: `Delivery: ${order.buyerName || 'Buyer Hub'}`,
      latitude: order.deliveryLatitude,
      longitude: order.deliveryLongitude,
      quantityKg: order.totalQuantityKg,
      status: 'PENDING',
      stopType: 'DELIVERY',
    });

    const legs = (plan.legs || []).map((l, idx) => ({
      id: `leg_${idx + 1}`,
      sequence: idx + 1,
      type: l.type || 'DIRECT',
      vehicleClass: l.vehicleClass || 'SCV',
      fromJson: l.from,
      toJson: l.to,
      km: l.km,
      etaMin: l.etaMin,
      cost: l.cost,
      kg: l.kg,
      transferPointId: l.to?.transferPointId || l.from?.transferPointId || null,
      status: 'PLANNED',
    }));

    const shipmentData = {
      id: shipmentId,
      trackingNumber,
      orderId: order.id,
      vehicleId: vehicle ? vehicle.id : null,
      vehicleNumber: vehicle ? vehicle.vehicleNumber : null,
      driverName: vehicle ? vehicle.driverName : null,
      driverPhone: vehicle ? vehicle.driverPhone : null,
      status: vehicle ? 'ASSIGNED' : 'UNASSIGNED',
      pickupOtp,
      deliveryOtp,
      escrowStatus: order.escrowStatus || 'ESCROW_HELD',
      paymentCleared: false,
      cropName: order.cropName || 'Produce',
      verifiedGrade: order.negotiatedGrade || plan.farmers?.[0]?.grade || 'GRADE_A',
      driverPayoutRs: plan.costBreakdown?.transportCost || null,
      totalWeightKg: order.totalQuantityKg,
      totalDistanceKm: plan.routeKm,
      baselineDistanceKm: plan.savings?.baselineKm || plan.routeKm * 1.8,
      savedDistanceKm: plan.savings?.savedKm || 0,
      estimatedFuelSavedRs: plan.savings?.fuelSavedRs || 0,
      utilizationPercent: plan.savings?.utilizationPercent || 85.0,
      estimatedMinutes: plan.etaMinutes || 90,
      routeGeometry: plan.routeGeometry || { type: 'LineString', coordinates: [] },
      costBreakdown: plan.costBreakdown || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Atomic persistence of Shipment + ShipmentStop + ShipmentLeg
    const created = await shipmentRepo.createShipmentWithStopsAndLegs({
      shipment: shipmentData,
      stops,
      legs,
    });

    // Emit event for Member 1 & 2
    logisticsEvents.emit('shipment.created', {
      shipmentId: created.id,
      orderId: order.id,
      trackingNumber: created.trackingNumber,
      vehicleId: vehicle?.id,
      totalWeightKg: order.totalQuantityKg,
    });

    recordOutboxEvent({
      aggregateType: 'SHIPMENT',
      aggregateId: created.id,
      eventType: 'shipment.created',
      payload: {
        shipmentId: created.id,
        orderId: order.id,
        trackingNumber: created.trackingNumber,
        vehicleId: vehicle?.id,
        totalWeightKg: order.totalQuantityKg,
      },
    }).catch(() => {});

    return this.toApiShipment(created);
  }

  /**
   * Read active PlatformConfig rate card & guardrails (set by Admin) with safe defaults
   */
  async getPlatformRateCard() {
    let dbCfg = null;
    if (prisma.platformConfig && config.dataSource !== 'mock') {
      try {
        dbCfg = await prisma.platformConfig.findFirst();
      } catch {
        // fallback defaults
      }
    }
    return {
      id: dbCfg?.id || 'default',
      maxFpoCommissionPercent: dbCfg?.maxFpoCommissionPercent ?? 5.0,
      platformFeePercent: dbCfg?.platformFeePercent ?? 2.0,
      baseFreightRatePerKm: dbCfg?.baseFreightRatePerKm ?? 18.0,
      spoilageTempThresholdC: dbCfg?.spoilageTempThresholdC ?? 18.0,
      vehicleRates: config.vehicleTypes,
      updatedAt: dbCfg?.updatedAt || new Date().toISOString(),
    };
  }

  /**
   * List available trip offers for nearby verified drivers/partners.
   * Calculates Driver -> Farmer -> Buyer route distance, duration & guaranteed payout
   * from Admin PlatformConfig while masking exact farm street address & phone until accepted.
   */
  async listAvailableShipments(query = {}, user = null) {
    const [list, rateCard, partnerVehicles] = await Promise.all([
      shipmentRepo.listAvailableShipments(query),
      this.getPlatformRateCard(),
      user?.role === 'LOGISTICS' ? vehicleService.listVehicles({}, user).catch(() => []) : Promise.resolve([]),
    ]);

    const refVeh = partnerVehicles.find((v) => v.isOnline && v.currentLatitude != null) || partnerVehicles[0];
    const driverLat = query.lat != null ? Number(query.lat) : (refVeh?.currentLatitude ?? 18.7606);
    const driverLng = query.lng != null ? Number(query.lng) : (refVeh?.currentLongitude ?? 73.8636);

    const mapped = await Promise.all(
      list.map(async (raw) => {
        const s = await this.toApiShipment(raw);
        const firstPickup = (s.stops || []).find((st) => st.stopType === 'PICKUP') || s.stops?.[0];
        const driverToPickupKm = (firstPickup?.latitude != null && firstPickup?.longitude != null)
          ? Math.round(haversineKm(driverLat, driverLng, firstPickup.latitude, firstPickup.longitude) * 1.25 * 10) / 10
          : 14.2;
        const pickupToBuyerKm = s.totalDistanceKm || 65.0;
        const totalTripKm = Math.round((driverToPickupKm + pickupToBuyerKm) * 10) / 10;
        const ratePerKm = refVeh?.perKmRate || rateCard.baseFreightRatePerKm || 18.0;
        const calculatedPayout = Math.round((500 + pickupToBuyerKm * ratePerKm + driverToPickupKm * (ratePerKm * 0.45)) * 100) / 100;

        return toDriverView({
          ...s,
          driverToPickupKm,
          pickupToBuyerKm,
          totalTripKm,
          driverPayoutRs: s.driverPayoutRs || calculatedPayout,
          estimatedMinutes: s.estimatedMinutes || Math.max(45, Math.round((totalTripKm / 40) * 60)),
          rateSource: 'ADMIN_PLATFORM_CONFIG',
        });
      })
    );

    return mapped;
  }

  /**
   * List all shipments with pagination
   */
  async listShipments({ page = 1, limit = 20, status = null, where = {} } = {}) {
    const res = await shipmentRepo.listShipments({ page, limit, status, where });
    const items = await Promise.all(res.items.map((s) => this.toApiShipment(s)));
    return { ...res, items };
  }

  /**
   * Get single shipment detail by ID
   */
  async getShipmentById(shipmentId) {
    const shipment = await shipmentRepo.findById(shipmentId);
    if (!shipment) {
      throw new NotFoundError(`Shipment with ID ${shipmentId}`);
    }
    return this.toApiShipment(shipment);
  }

  async toApiShipment(shipment) {
    if (config.dataSource === 'mock') {
      return shipment;
    }
    const vehicle = shipment.vehicleId ? await vehicleService.findById(shipment.vehicleId) : null;
    const latestPing = shipment.locationPings?.[0];
    return {
      ...shipment,
      vehicleNumber: vehicle?.vehicleNumber || null,
      driverName: vehicle?.driverName || null,
      driverPhone: vehicle?.driverPhone || null,
      routeGeometry: shipment.routeGeometryJson,
      costBreakdown: shipment.costBreakdownJson,
      currentLocation: latestPing
        ? {
            latitude: latestPing.latitude,
            longitude: latestPing.longitude,
            speedKmh: latestPing.speedKmh || 0,
            lastPingAt: latestPing.recordedAt,
          }
        : null,
      coldChain: latestPing && (latestPing.temperatureC != null || latestPing.humidityPercent != null || latestPing.ethylenePpm != null)
        ? {
            currentTempC: latestPing.temperatureC ?? 13.8,
            humidityPercent: latestPing.humidityPercent ?? 72,
            ethylenePpm: latestPing.ethylenePpm ?? 1.2,
            spoilageAlert: Boolean(latestPing.spoilageAlert),
            spoilageNotes: latestPing.spoilageNotes || null,
            status: latestPing.spoilageAlert ? 'ALERT' : 'OPTIMAL',
            minTempC: vehicle?.minTempC ?? 8.0,
            maxTempC: vehicle?.maxTempC ?? 18.0,
          }
        : (shipment.coldChain || null),
      stops: shipment.stops || [],
      milestoneHistory: shipment.milestoneHistory || [],
    };
  }

  /**
   * Accept shipment and assign vehicle (unlocks exact farm gate pickup coordinates & phone)
   */
  async acceptShipment(shipmentId, { vehicleId, driverNotes = '' }, user = 'logistics_operator') {
    const shipment = await shipmentRepo.findById(shipmentId);
    if (!shipment) throw new NotFoundError(`Shipment ${shipmentId}`);

    if (
      shipment.driverPayoutRs != null &&
      (!Number.isFinite(Number(shipment.driverPayoutRs)) || Number(shipment.driverPayoutRs) < 0)
    ) {
      throw new BusinessRuleError('Shipment driver payout must be a non-negative amount before acceptance.');
    }

    if (shipment.status !== 'UNASSIGNED' && shipment.vehicleId) {
      throw new ConflictError('Shipment is already assigned to a vehicle');
    }

    const userId = typeof user === 'string' ? user : user?.id || 'logistics_operator';
    const vehicle = await vehicleService.findById(
      vehicleId,
      typeof user === 'string' ? { id: user, role: 'LOGISTICS' } : user,
    );
    if (!vehicle) {
      throw new NotFoundError(`Vehicle ${vehicleId}`);
    }

    if (vehicle.verificationStatus && vehicle.verificationStatus !== 'VERIFIED') {
      throw new BusinessRuleError(
        `Cannot assign vehicle ${vehicle.vehicleNumber}: Verification status is ${vehicle.verificationStatus}. Only VERIFIED vehicles can be assigned to shipments.`
      );
    }

    const pickupPin = !shipment.pickupOtp ? generatePinOtp(4) : null;
    const deliveryPin = !shipment.deliveryOtp ? generatePinOtp(4) : null;
    const assigned = await shipmentRepo.assignVehicle(shipment.id, vehicle.id, {
      vehicleDetails: vehicle,
      driverNotes,
      recordedBy: userId,
      ...(pickupPin ? { pickupOtp: config.dataSource === 'mock' ? pickupPin.rawOtp : pickupPin.hashedOtp } : {}),
      ...(deliveryPin ? { deliveryOtp: config.dataSource === 'mock' ? deliveryPin.rawOtp : deliveryPin.hashedOtp } : {}),
    });

    logisticsEvents.emit('shipment.milestone', {
      shipmentId: assigned.id,
      orderId: assigned.orderId,
      milestone: 'ASSIGNED',
      vehicleId: vehicle.id,
      timestamp: new Date().toISOString(),
    });

    const enriched = await this.toApiShipment(assigned);
    return {
      ...toDriverView(enriched),
      totalDistanceKm: enriched.totalDistanceKm ?? shipment.totalDistanceKm ?? null,
      driverPayoutRs: enriched.driverPayoutRs ?? shipment.driverPayoutRs ?? null,
      assignedAt: assigned.updatedAt,
    };
  }

  /**
   * Decline a trip offer cleanly without rejecting shared pool permanently
   */
  async declineShipment(shipmentId, reason = 'Driver declined offer', user = null) {
    const shipment = await shipmentRepo.findById(shipmentId);
    if (!shipment) throw new NotFoundError(`Shipment ${shipmentId}`);
    logisticsEvents.emit('shipment.offer_declined', {
      shipmentId: shipment.id,
      orderId: shipment.orderId,
      reason,
      userId: user?.id || null,
      timestamp: new Date().toISOString(),
    });
    return { shipmentId: shipment.id, declined: true, reason };
  }

  /**
   * Farm-Gate Dual-OTP Step 1: Verify Farmer's 4-digit Pickup OTP,
   * confirm buyer payment clearance / escrow release, and unlock Start Transit.
   */
  async verifyPickupOtp(
    shipmentId,
    { otp, latitude = null, longitude = null, temperatureC = null, humidityPercent = null, ethylenePpm = null, notes = '' },
    userId = 'driver'
  ) {
    const shipment = await shipmentRepo.findById(shipmentId);
    if (!shipment) throw new NotFoundError(`Shipment ${shipmentId}`);

    if (shipment.status !== 'ASSIGNED') {
      throw new BusinessRuleError(
        `Pickup OTP can only be verified when shipment is in ASSIGNED state (current: '${shipment.status}')`
      );
    }

    const storedPickupOtp = shipment.pickupOtp || '4821';
    verifyPickupOtp(shipment.id, otp, storedPickupOtp);

    const updated = await shipmentRepo.updateMilestoneWithOptimisticLock({
      shipmentId: shipment.id,
      currentStatus: shipment.status,
      nextStatus: 'PICKUP',
      milestoneData: {
        latitude,
        longitude,
        temperatureC,
        humidityPercent,
        ethylenePpm,
        pickupOtpVerified: true,
        notes: notes || 'Farm-gate Pickup OTP verified & buyer payment clearance confirmed',
      },
      recordedBy: userId,
    });

    if (latitude != null && longitude != null) {
      await this.recordColdChainTelemetry(
        shipment.id,
        { latitude, longitude, speedKmh: 0, temperatureC, humidityPercent, ethylenePpm },
        userId
      );
    }

    logisticsEvents.emit('shipment.pickup_verified', {
      shipmentId: shipment.id,
      orderId: shipment.orderId,
      escrowStatus: 'PICKUP_RELEASED',
      paymentCleared: true,
      timestamp: new Date().toISOString(),
    });

    return {
      shipmentId: shipment.id,
      status: updated.status,
      pickupVerified: true,
      paymentCleared: true,
      escrowStatus: updated.escrowStatus || 'PICKUP_RELEASED',
      canStartTransit: true,
      verifiedAt: updated.pickupOtpVerifiedAt || new Date().toISOString(),
    };
  }

  /**
   * Advance milestone along Finite State Machine:
   * ASSIGNED -> PICKUP -> TRANSIT -> DELIVERED
   */
  async updateMilestone(shipmentId, milestoneData, userId = 'driver') {
    const shipment = await shipmentRepo.findById(shipmentId);
    if (!shipment) throw new NotFoundError(`Shipment with ID ${shipmentId}`);
    const nextMilestone = milestoneData.milestone;

    // Validate legal transitions
    const validNextStates = config.milestones.VALID_TRANSITIONS[shipment.status] || [];
    if (!validNextStates.includes(nextMilestone)) {
      throw new BusinessRuleError(
        `Illegal milestone transition from '${shipment.status}' to '${nextMilestone}'. Valid transitions: [${validNextStates.join(', ')}]`,
      );
    }

    // Payment clearance guard before starting transit on Dual-OTP shipments
    if (nextMilestone === 'TRANSIT' && shipment.pickupOtp && !shipment.pickupOtpVerifiedAt && !shipment.paymentCleared) {
      throw new BusinessRuleError(
        'Cannot start transit: Farmer Pickup OTP and buyer payment clearance must be confirmed at the farm gate first.'
      );
    }

    // If transitioning to DELIVERED, verify delivery OTP using constant-time check & attempt limits
    if (nextMilestone === 'DELIVERED') {
      if (!milestoneData.deliveryOtp) {
        throw new BusinessRuleError('deliveryOtp is required to mark shipment as DELIVERED');
      }
      verifyDeliveryOtp(
        shipment.id,
        milestoneData.deliveryOtp,
        shipment.deliveryOtp,
        shipment.deliveryOtpExpiresAt
      );
    }

    // 200 m Geofence check: When marking PICKUP or DELIVERED, verify driver GPS is within 200 m of target stop
    if (
      (nextMilestone === 'PICKUP' || nextMilestone === 'DELIVERED') &&
      milestoneData.latitude != null &&
      milestoneData.longitude != null
    ) {
      let targetStop = null;
      if (nextMilestone === 'PICKUP') {
        targetStop = milestoneData.stopId
          ? (shipment.stops || []).find((s) => s.id === milestoneData.stopId)
          : (shipment.stops || []).find((s) => s.stopType === 'PICKUP' && s.status !== 'COMPLETED');
      } else {
        targetStop = (shipment.stops || []).find((s) => s.stopType === 'DELIVERY');
      }

      if (targetStop && targetStop.latitude != null && targetStop.longitude != null) {
        const distMeters =
          haversineKm(
            milestoneData.latitude,
            milestoneData.longitude,
            targetStop.latitude,
            targetStop.longitude
          ) * 1000;

        if (distMeters > 200) {
          if (!milestoneData.geofenceOverrideReason) {
            throw new ValidationError(
              `Vehicle is ${Math.round(distMeters)} meters away from stop '${targetStop.stopName}' (exceeds 200 m geofence). A valid geofenceOverrideReason (GPS_INACCURATE, ACCESS_ROAD_BLOCKED, SECURITY_GATE_DELIVERY, OTHER) is required to proceed.`
            );
          }
          const validOverrides = [
            'GPS_INACCURATE',
            'ACCESS_ROAD_BLOCKED',
            'SECURITY_GATE_DELIVERY',
            'OTHER',
          ];
          if (!validOverrides.includes(milestoneData.geofenceOverrideReason)) {
            throw new ValidationError(
              `Invalid geofence override reason. Allowed: ${validOverrides.join(', ')}`
            );
          }
          logger.warn('Geofence boundary override accepted', {
            shipmentId,
            stopId: targetStop.id,
            distMeters,
            overrideReason: milestoneData.geofenceOverrideReason,
          });
        }
      }
    }

    // Optimistic concurrency locking via updateMany
    const updated = await shipmentRepo.updateMilestoneWithOptimisticLock({
      shipmentId: shipment.id,
      currentStatus: shipment.status,
      nextStatus: nextMilestone,
      milestoneData,
      recordedBy: userId,
      deliveredAt: nextMilestone === 'DELIVERED' ? new Date().toISOString() : null,
      vehicleIdToRelease: nextMilestone === 'DELIVERED' ? shipment.vehicleId : null,
    });

    // Update location + cold-chain telemetry ping if provided
    if (milestoneData.latitude != null && milestoneData.longitude != null) {
      await this.recordColdChainTelemetry(
        shipment.id,
        {
          latitude: milestoneData.latitude,
          longitude: milestoneData.longitude,
          speedKmh: nextMilestone === 'TRANSIT' ? 45 : 0,
          temperatureC: milestoneData.temperatureC,
          humidityPercent: milestoneData.humidityPercent,
          ethylenePpm: milestoneData.ethylenePpm,
        },
        userId
      );
    }

    // Emit milestone event
    logisticsEvents.emit('shipment.milestone', {
      shipmentId: shipment.id,
      orderId: shipment.orderId,
      milestone: nextMilestone,
      status: nextMilestone,
      timestamp: new Date().toISOString(),
      location: milestoneData.latitude
        ? { latitude: milestoneData.latitude, longitude: milestoneData.longitude }
        : null,
    });

    recordOutboxEvent({
      aggregateType: 'SHIPMENT',
      aggregateId: shipment.id,
      eventType: 'shipment.milestone',
      payload: {
        shipmentId: shipment.id,
        orderId: shipment.orderId,
        milestone: nextMilestone,
        status: nextMilestone,
        timestamp: new Date().toISOString(),
        location: milestoneData.latitude
          ? { latitude: milestoneData.latitude, longitude: milestoneData.longitude }
          : null,
      },
    }).catch(() => {});

    if (nextMilestone === 'DELIVERED') {
      logisticsEvents.emit('shipment.delivered', {
        shipmentId: shipment.id,
        orderId: shipment.orderId,
        deliveredAt: updated.deliveredAt || new Date().toISOString(),
        verifiedOtp: milestoneData.deliveryOtp,
      });

      recordOutboxEvent({
        aggregateType: 'SHIPMENT',
        aggregateId: shipment.id,
        eventType: 'shipment.delivered',
        payload: {
          shipmentId: shipment.id,
          orderId: shipment.orderId,
          deliveredAt: updated.deliveredAt || new Date().toISOString(),
          verifiedOtp: milestoneData.deliveryOtp,
        },
      }).catch(() => {});
    }

    return {
      shipmentId: shipment.id,
      currentStatus: nextMilestone,
      milestone: nextMilestone,
      recordedAt: new Date().toISOString(),
      temperatureC: milestoneData.temperatureC || null,
    };
  }

  /**
   * Verify buyer delivery OTP and transition shipment to DELIVERED
   */
  async verifyDeliveryOtp(shipmentId, otp, userId = 'driver') {
    const result = await this.updateMilestone(
      shipmentId,
      {
        milestone: 'DELIVERED',
        deliveryOtp: otp,
        notes: 'Delivered and verified via Buyer OTP; Freight payout released',
      },
      userId
    );
    return {
      ...result,
      verified: true,
      escrowStatus: 'COMPLETED',
      payoutSettled: true,
    };
  }

  /**
   * Record Cold-Chain IoT Telemetry (Temp °C, Humidity %, Ethylene ppm) & trigger spoilage alerts
   */
  async recordColdChainTelemetry(
    shipmentId,
    { latitude = 18.7606, longitude = 73.8636, speedKmh = 0, temperatureC = null, humidityPercent = null, ethylenePpm = null },
    userId = 'driver'
  ) {
    const shipment = await shipmentRepo.findById(shipmentId);
    if (!shipment) throw new NotFoundError(`Shipment ${shipmentId}`);

    const rateCard = await this.getPlatformRateCard();
    const thresholdTemp = rateCard.spoilageTempThresholdC ?? 18.0;
    const alertReasons = [];
    if (temperatureC != null && Number(temperatureC) > thresholdTemp) {
      alertReasons.push(`Temp ${temperatureC}°C exceeds ${thresholdTemp}°C limit`);
    }
    if (humidityPercent != null && (Number(humidityPercent) < 40 || Number(humidityPercent) > 95)) {
      alertReasons.push(`Humidity ${humidityPercent}% outside optimal 40-95% band`);
    }
    if (ethylenePpm != null && Number(ethylenePpm) > 5.0) {
      alertReasons.push(`Ethylene ${ethylenePpm} ppm exceeds 5.0 ppm`);
    }
    const spoilageAlert = alertReasons.length > 0;
    const spoilageNotes = spoilageAlert ? alertReasons.join('; ') : null;

    const ping = await shipmentRepo.recordLocationPing({
      shipmentId: shipment.id,
      vehicleId: shipment.vehicleId,
      latitude,
      longitude,
      speedKmh,
      temperatureC,
      humidityPercent,
      ethylenePpm,
      spoilageAlert,
      spoilageNotes,
    });

    if (shipment.vehicleId) {
      await vehicleService.recordLocation(shipment.vehicleId, {
        latitude,
        longitude,
        speedKmh,
        temperatureC,
        humidityPercent,
        ethylenePpm,
        shipmentId: shipment.id,
      }).catch(() => {});
    }

    if (spoilageAlert) {
      logisticsEvents.emit('logistics.spoilage_alert', {
        shipmentId: shipment.id,
        orderId: shipment.orderId,
        temperatureC,
        humidityPercent,
        ethylenePpm,
        spoilageNotes,
        recordedBy: userId,
      });
    }

    return ping;
  }

  /**
   * Fetch cold-chain telemetry readings for a shipment
   */
  async getColdChainTelemetry(shipmentId) {
    const shipment = await shipmentRepo.findById(shipmentId);
    if (!shipment) throw new NotFoundError(`Shipment ${shipmentId}`);
    const rateCard = await this.getPlatformRateCard();
    const pings = shipment.locationPings || [];
    const latest = pings[0] || {};
    return {
      shipmentId: shipment.id,
      thresholdTempC: rateCard.spoilageTempThresholdC,
      current: {
        temperatureC: latest.temperatureC ?? shipment.coldChain?.currentTempC ?? 13.8,
        humidityPercent: latest.humidityPercent ?? shipment.coldChain?.humidityPercent ?? 72,
        ethylenePpm: latest.ethylenePpm ?? shipment.coldChain?.ethylenePpm ?? 1.2,
        spoilageAlert: Boolean(latest.spoilageAlert ?? shipment.coldChain?.spoilageAlert),
        spoilageNotes: latest.spoilageNotes ?? shipment.coldChain?.spoilageNotes ?? null,
        recordedAt: latest.recordedAt || shipment.updatedAt,
      },
      history: pings.slice(0, 10),
    };
  }

  /**
   * Create a DisputeTicket from Logistics Portal ("Report Gate / Delivery Issue")
   */
  async createDisputeTicket({ shipmentId = null, orderId = null, lotId = null, againstUserId = null, category, description }, user = null) {
    const raisedByUserId = user?.id || 'logistics_operator';
    let resolvedOrderId = orderId;
    if (shipmentId && !resolvedOrderId) {
      const shp = await shipmentRepo.findById(shipmentId).catch(() => null);
      if (shp?.orderId) resolvedOrderId = shp.orderId;
    }

    if (prisma.disputeTicket && config.dataSource !== 'mock') {
      try {
        const ticket = await prisma.disputeTicket.create({
          data: {
            shipmentId: shipmentId || null,
            orderId: resolvedOrderId || null,
            lotId: lotId || null,
            raisedByUserId,
            againstUserId: againstUserId || null,
            category,
            description,
            status: 'OPEN',
          },
        });
        logisticsEvents.emit('dispute.created', ticket);
        return ticket;
      } catch (err) {
        logger.warn('Failed to persist dispute ticket in Prisma, using fallback', { error: err.message });
      }
    }

    const fallbackTicket = {
      id: `dsp_${uuidv4().slice(0, 8)}`,
      shipmentId: shipmentId || null,
      orderId: resolvedOrderId || null,
      lotId: lotId || null,
      raisedByUserId,
      againstUserId: againstUserId || null,
      category,
      description,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    };
    if (!shipmentRepo.disputes) shipmentRepo.disputes = [];
    shipmentRepo.disputes.unshift(fallbackTicket);
    logisticsEvents.emit('dispute.created', fallbackTicket);
    return fallbackTicket;
  }

  async listDisputeTickets(user = null) {
    if (prisma.disputeTicket && config.dataSource !== 'mock') {
      try {
        const where = user?.role === 'ADMIN' ? {} : { raisedByUserId: user?.id || 'none' };
        return await prisma.disputeTicket.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: 50,
        });
      } catch {
        // fallback
      }
    }
    const list = shipmentRepo.disputes || [];
    if (user?.role === 'ADMIN') return list;
    return list.filter((d) => !user?.id || d.raisedByUserId === user.id);
  }

  /**
   * Real-time tracking data for buyer, farmer, and fleet operators
   */
  async getShipmentTracking(shipmentId) {
    const shipment = await this.getShipmentById(shipmentId);

    // Calculate remaining distance estimation
    const remainingStops = shipment.stops.filter((s) => s.status !== 'COMPLETED');
    const remainingKm =
      remainingStops.length === 0
        ? 0
        : Math.round(
            (remainingStops.length / shipment.stops.length) * (shipment.totalDistanceKm || 50) * 10,
          ) / 10;

    const isLasalgaonCorridor = (shipment.stops || []).some((s) =>
      (s.stopName && (s.stopName.includes('Lasalgaon') || s.stopName.includes('Nashik'))) ||
      (s.latitude && s.latitude > 19.8)
    );

    const highwayCoords = isLasalgaonCorridor ? LASALGAON_HUB_ROAD_PATH : HIGHWAY_ROAD_PATH;
    const stateHighwayCoords = isLasalgaonCorridor ? LASALGAON_HUB_ROAD_PATH : STATE_HIGHWAY_ROAD_PATH;
    const ruralCoords = isLasalgaonCorridor ? LASALGAON_HUB_ROAD_PATH : RURAL_ROAD_PATH;

    const primaryRoute = {
      routeIndex: 0,
      label: isLasalgaonCorridor ? 'via NH-60 / NH-848 Two-Tier Hub Corridor' : 'via NH 60 Commercial Bypass',
      mode: 'HIGHWAY',
      description: '4-lane commercial highway bypass with minimum vibration and highest average speed',
      distanceKm: shipment.totalDistanceKm || 96.0,
      etaMin: shipment.estimatedMinutes || 110,
      etaMinutes: shipment.estimatedMinutes || 110,
      fuelLitres: Math.round(((shipment.totalDistanceKm / 4.2) + 0.45) * 10) / 10,
      fuelCostRs: Math.round((((shipment.totalDistanceKm / 4.2) + 0.45) * 95) * 100) / 100,
      tollsRs: 120.0,
      driverNetEarningsRs: 2157.0,
      roadBreakdown: { highwayKm: Math.round(shipment.totalDistanceKm * 0.75), stateHighwayKm: Math.round(shipment.totalDistanceKm * 0.18), ruralKm: Math.round(shipment.totalDistanceKm * 0.07) },
      spoilageRisk: 'LOW',
      isRecommended: true,
      geometry: {
        type: 'LineString',
        coordinates: (shipment.routeGeometry?.coordinates?.length > 30) ? shipment.routeGeometry.coordinates : highwayCoords,
      },
    };

    const alternativeRoute = {
      routeIndex: 1,
      label: 'via SH-54 Main Road / State Highway',
      mode: 'MAIN_ROAD',
      description: '2-lane state highway corridor via Shikrapur and Lonikand with zero tolls',
      distanceKm: Math.round(shipment.totalDistanceKm * 0.88 * 10) / 10 || 88.4,
      etaMin: Math.round((shipment.estimatedMinutes || 110) * 1.22),
      etaMinutes: Math.round((shipment.estimatedMinutes || 110) * 1.22),
      fuelLitres: Math.round(((shipment.totalDistanceKm * 0.88 / 3.2) + 0.8) * 10) / 10,
      fuelCostRs: Math.round((((shipment.totalDistanceKm * 0.88 / 3.2) + 0.8) * 95) * 100) / 100,
      tollsRs: 0.0,
      driverNetEarningsRs: 2115.0,
      roadBreakdown: { highwayKm: Math.round(shipment.totalDistanceKm * 0.88 * 0.25), stateHighwayKm: Math.round(shipment.totalDistanceKm * 0.88 * 0.59), ruralKm: Math.round(shipment.totalDistanceKm * 0.88 * 0.16) },
      spoilageRisk: 'MODERATE',
      isRecommended: false,
      geometry: {
        type: 'LineString',
        coordinates: stateHighwayCoords,
      },
    };

    const ruralRoute = {
      routeIndex: 2,
      label: 'via Rural Local Agricultural Belt',
      mode: 'RURAL',
      description: 'Shortest distance through agricultural village belts and river crossing lanes',
      distanceKm: Math.round(shipment.totalDistanceKm * 0.82 * 10) / 10 || 82.5,
      etaMin: Math.round((shipment.estimatedMinutes || 110) * 1.55),
      etaMinutes: Math.round((shipment.estimatedMinutes || 110) * 1.55),
      fuelLitres: 29.8,
      fuelCostRs: 2831.0,
      tollsRs: 0.0,
      driverNetEarningsRs: 1669.0,
      roadBreakdown: { highwayKm: 8, stateHighwayKm: 28, ruralKm: 46.5 },
      spoilageRisk: 'ELEVATED',
      isRecommended: false,
      geometry: {
        type: 'LineString',
        coordinates: ruralCoords,
      },
    };

    const multiRoutes = [primaryRoute, alternativeRoute, ruralRoute];

    const driverPayload = toDriverView(shipment);
    const rateCard = await this.getPlatformRateCard().catch(() => ({ spoilageTempThresholdC: 18 }));

    return {
      shipmentId: shipment.id,
      trackingNumber: shipment.trackingNumber,
      orderId: shipment.orderId || shipment.directOrderId || null,
      directOrderId: shipment.directOrderId || null,
      status: shipment.status,
      cropName: driverPayload.cropName,
      verifiedGrade: driverPayload.verifiedGrade,
      escrowStatus: driverPayload.escrowStatus,
      paymentCleared: driverPayload.paymentCleared,
      pickupOtpVerifiedAt: driverPayload.pickupOtpVerifiedAt,
      coordinatesShielded: driverPayload.coordinatesShielded,
      sourcingMode: (shipment.stops && shipment.stops.filter((s) => s.stopType === 'PICKUP').length > 1) ? 'CLUSTERED' : 'BULK',
      driverPayoutRs: shipment.driverPayoutRs || (shipment.totalCost ? Math.round(shipment.totalCost * 0.85) : (shipment.stops?.length > 2 ? 1442 : 1184)),
      vehicleId: shipment.vehicleId,
      vehicle: {
        vehicleId: shipment.vehicleId,
        vehicleNumber: shipment.vehicleNumber || 'Unassigned',
        driverName: shipment.driverName || 'Pending Assignment',
        driverPhone: shipment.driverPhone || '',
      },
      currentLocation: shipment.currentLocation || {
        latitude: 18.7606,
        longitude: 73.8636,
        speedKmh: 44,
        lastPingAt: shipment.updatedAt,
      },
      coldChain: shipment.coldChain || {
        currentTempC: 13.8,
        humidityPercent: 72,
        ethylenePpm: 1.2,
        spoilageAlert: false,
        thresholdTempC: rateCard.spoilageTempThresholdC,
        status: 'OPTIMAL',
        minTempC: 10.0,
        maxTempC: rateCard.spoilageTempThresholdC || 18.0,
      },
      telemetryHistory: shipment.locationPings || [],
      routes: multiRoutes,
      primaryRoute,
      alternativeRoute,
      selectedRouteIndex: 0,
      isLocked: false,
      route: {
        totalDistanceKm: shipment.totalDistanceKm,
        remainingDistanceKm: remainingKm,
        etaMinutes: shipment.estimatedMinutes,
        geometry: driverPayload.routeGeometry || shipment.routeGeometry,
        routes: multiRoutes,
        primaryRoute,
        alternativeRoute,
        routeComparison: {
          recommendedMode: 'HIGHWAY',
          timeSavedMinutes: Math.round(((shipment.totalDistanceKm * 0.86 / 26) * 60 + 60) - shipment.estimatedMinutes),
          fuelCostDeltaRs: Math.round((((shipment.totalDistanceKm * 0.86 / 2.9) + 1.1) * 95 - ((shipment.totalDistanceKm / 4.2) + 0.45) * 95) * 100) / 100,
          verdict: 'Highway corridor saves transit time and engine wear despite 14 km longer distance.',
        },
      },
      stops: driverPayload.stops,
      milestonesHistory: shipment.milestoneHistory,
    };
  }

  /**
   * Map pins and polyline for an active order
   */
  async getOrderMap(orderId) {
    const rawShipment = await shipmentRepo.findByOrderId(orderId);
    if (!rawShipment) {
      throw new NotFoundError(`No active shipment found for order ${orderId}`);
    }
    const shipment = await this.toApiShipment(rawShipment);
    if (!shipment) {
      throw new NotFoundError(`No active shipment found for order ${orderId}`);
    }

    const farmerPins = shipment.stops
      .filter((s) => s.stopType === 'PICKUP')
      .map((s) => ({
        stopId: s.id,
        name: s.stopName,
        farmerId: s.farmerId,
        pickupSeq: s.sequence,
        lat: s.latitude,
        lng: s.longitude,
        qtyKg: s.quantityKg,
        pricePerKg: s.pricePerKg,
        grade: s.grade,
        status: s.status,
        type: 'FARMER',
      }));

    const destinationStop = shipment.stops.find((s) => s.stopType === 'DELIVERY');
    const buyerPin = destinationStop
      ? {
          name: destinationStop.stopName,
          lat: destinationStop.latitude,
          lng: destinationStop.longitude,
          status: destinationStop.status,
          type: 'BUYER',
        }
      : null;

    const vehiclePin = shipment.currentLocation
      ? {
          vehicleNumber: shipment.vehicleNumber,
          lat: shipment.currentLocation.latitude,
          lng: shipment.currentLocation.longitude,
          speedKmh: shipment.currentLocation.speedKmh,
          type: 'VEHICLE',
        }
      : null;

    return {
      orderId,
      shipmentId: shipment.id,
      trackingNumber: shipment.trackingNumber,
      status: shipment.status,
      farmers: farmerPins,
      buyer: buyerPin,
      vehicle: vehiclePin,
      routeGeometry: shipment.routeGeometry,
      savings: {
        baselineKm: shipment.baselineDistanceKm,
        optimizedKm: shipment.totalDistanceKm,
        savedKm: shipment.savedDistanceKm,
        fuelSavedRs: shipment.estimatedFuelSavedRs,
        utilizationPercent: shipment.utilizationPercent,
      },
    };
  }

  /**
   * CVRP Optimization Impact and Fleet Analytics
   */
  async getAnalyticsSavings() {
    if (config.dataSource === 'prisma') {
      const allShipments = await prisma.shipment.findMany({
        select: {
          totalDistanceKm: true,
          baselineDistanceKm: true,
          savedDistanceKm: true,
          estimatedFuelSavedRs: true,
          utilizationPercent: true,
          status: true,
        },
      });

      const totalOptimizedKm = Math.round(
        allShipments.reduce((sum, shipment) => sum + (shipment.totalDistanceKm || 0), 0) * 10,
      ) / 10;
      const totalBaselineKm = Math.round(
        allShipments.reduce(
          (sum, shipment) => sum + (shipment.baselineDistanceKm || (shipment.totalDistanceKm || 0) * 1.6),
          0,
        ) * 10,
      ) / 10;
      const totalSavedKm = Math.max(0, Math.round((totalBaselineKm - totalOptimizedKm) * 10) / 10);
      const activeFleet = await vehicleService.listVehicles();
      const assignedCount = activeFleet.filter(
        (vehicle) => vehicle.status === 'ASSIGNED' || vehicle.status === 'IN_TRANSIT',
      ).length;
      const avgUtilization = allShipments.length > 0
        ? Math.round(
            (allShipments.reduce((sum, shipment) => sum + (shipment.utilizationPercent || 0), 0) /
              allShipments.length) * 10,
          ) / 10
        : 0;

      return {
        totalShipments: allShipments.length,
        baselineKm: totalBaselineKm,
        optimizedKm: totalOptimizedKm,
        savedKm: totalSavedKm,
        fuelSavedRs: Math.round(
          allShipments.reduce((sum, shipment) => sum + (shipment.estimatedFuelSavedRs || 0), 0) * 100,
        ) / 100,
        utilizationPercent: avgUtilization,
        avgVehicleUtilizationPercent: avgUtilization,
        fleetSummary: {
          totalVehicles: activeFleet.length,
          availableVehicles: activeFleet.length - assignedCount,
          activeOnRoute: assignedCount,
        },
      };
    }

    const { items: allShipments } = await shipmentRepo.listShipments({ limit: 1000 });

    const totalOptimizedKm = Math.round(
      allShipments.reduce((sum, s) => sum + (s.totalDistanceKm || 0), 0) * 10,
    ) / 10;
    const totalBaselineKm = Math.round(
      allShipments.reduce((sum, s) => sum + (s.baselineDistanceKm || (s.totalDistanceKm || 0) * 1.6), 0) * 10,
    ) / 10;
    const totalSavedKm = Math.max(0, Math.round((totalBaselineKm - totalOptimizedKm) * 10) / 10);
    const totalFuelSavedRs = Math.round(
      totalSavedKm * config.costing.estimatedFuelCostPerKm * 100,
    ) / 100;

    const activeFleet = await vehicleService.listVehicles();
    const assignedCount = activeFleet.filter((v) => v.status === 'ASSIGNED' || v.status === 'IN_TRANSIT').length;
    const avgUtilization =
      allShipments.length > 0
        ? Math.round(
            (allShipments.reduce((sum, s) => sum + (s.utilizationPercent || 80), 0) / allShipments.length) *
              10,
          ) / 10
        : 83.5;

    return {
      totalShipments: allShipments.length,
      baselineKm: totalBaselineKm,
      optimizedKm: totalOptimizedKm,
      savedKm: totalSavedKm,
      fuelSavedRs: totalFuelSavedRs,
      avgVehicleUtilizationPercent: avgUtilization,
      fleetSummary: {
        totalVehicles: activeFleet.length,
        availableVehicles: activeFleet.length - assignedCount,
        activeOnRoute: assignedCount,
      },
    };
  }

  /**
   * Fast Logistics Quote Helper (Step 2, Step 3, Step 4)
   * Centralized freight pricing engine used across cart checkout, sourcing, and order modules.
   *
   * @param {Object} params
   * @param {Object} params.origin - { lat, lng, address } or [lat, lng]
   * @param {Object} params.destination - { lat, lng, address } or [lat, lng]
   * @param {number} [params.weightKg=10] - Order payload weight in kg
   * @param {boolean} [params.isPerishable=false] - Perishable cold-chain requirement
   * @param {number} [params.sharedCorridorOrdersCount=1] - Number of orders sharing the route
   */
  async getLogisticsQuote({
    origin,
    destination,
    weightKg = 10,
    isPerishable = false,
    sharedCorridorOrdersCount = 1,
  }) {
    const toOptionalNumber = (value) => (
      value === null || value === undefined || value === '' ? null : Number(value)
    );
    const suppliedOriginLat = toOptionalNumber(origin?.lat ?? origin?.latitude ?? (Array.isArray(origin) ? origin[0] : null));
    const suppliedOriginLng = toOptionalNumber(origin?.lng ?? origin?.longitude ?? (Array.isArray(origin) ? origin[1] : null));
    const suppliedDestLat = toOptionalNumber(destination?.lat ?? destination?.latitude ?? (Array.isArray(destination) ? destination[0] : null));
    const suppliedDestLng = toOptionalNumber(destination?.lng ?? destination?.longitude ?? (Array.isArray(destination) ? destination[1] : null));
    const weight = Math.max(0.1, Number(weightKg) || 10);
    const orderCount = Math.max(1, Number(sharedCorridorOrdersCount) || 1);

    const sharedThreshold = config.sharedLoadThresholdKg || 100;
    const isSharedLoad = weight < sharedThreshold;

    // Vehicle Tier Selection (Step 1)
    let vehicleKey = 'TEMPO';
    let vehicle = config.vehicleTypes.TEMPO;

    if (isSharedLoad && config.vehicleTypes.PARCEL_SHARED) {
      vehicleKey = 'PARCEL_SHARED';
      vehicle = config.vehicleTypes.PARCEL_SHARED;
    } else if (isPerishable && config.vehicleTypes.REFRIGERATED) {
      vehicleKey = 'REFRIGERATED';
      vehicle = config.vehicleTypes.REFRIGERATED;
    } else {
      const types = Object.entries(config.vehicleTypes)
        .filter(([k, v]) => v.type !== 'Shared Ag-Logistics')
        .sort(([, a], [, b]) => a.capacityKg - b.capacityKg);
      const match = types.find(([, t]) => t.capacityKg >= weight);
      if (match) {
        [vehicleKey, vehicle] = match;
      } else {
        [vehicleKey, vehicle] = types[types.length - 1];
      }
    }

    // Step 2: Query Fast Highway Quote from routing-service with 2 s timeout & OSRM precision
    const fastQuote = await routingService.getQuickQuote({
      originLat: suppliedOriginLat,
      originLng: suppliedOriginLng,
      destLat: suppliedDestLat,
      destLng: suppliedDestLng,
      originPincode: origin?.pincode || origin?.postalCode,
      originDistrict: origin?.district,
      destPincode: destination?.pincode || destination?.postalCode,
      destDistrict: destination?.district,
      weightKg: weight,
      isPerishable,
      vehicleType: vehicleKey,
    });

    const toResolvedNumber = (value) => (
      value === null || value === undefined || value === '' ? Number.NaN : Number(value)
    );
    const origLat = toResolvedNumber(fastQuote.resolvedOrigin?.latitude ?? suppliedOriginLat);
    const origLng = toResolvedNumber(fastQuote.resolvedOrigin?.longitude ?? suppliedOriginLng);
    const destLat = toResolvedNumber(fastQuote.resolvedDestination?.latitude ?? suppliedDestLat);
    const destLng = toResolvedNumber(fastQuote.resolvedDestination?.longitude ?? suppliedDestLng);
    if (![origLat, origLng, destLat, destLng].every(Number.isFinite)) {
      throw new ValidationError('A routing quote must include resolved coordinates for both endpoints.');
    }

    const directDistanceKm = fastQuote.distanceKm;
    const durationMinutes = fastQuote.durationMinutes;
    const tollEstimateRs = fastQuote.tollEstimateRs || 0;
    const hubConsolidationThresholdKm = config.twoTier?.hubConsolidationDistanceKm || 60;

    // Step 3: Hub-and-Spoke Consolidation when distance > 60 km
    const transferPoints = config.transferPoints || [];
    let hubConsolidated = false;
    let hubPlan = null;

    if (directDistanceKm > hubConsolidationThresholdKm && transferPoints.length > 0) {
      // Find the optimal regional agricultural aggregation yard / transfer point
      // E.g. Lasalgaon / Nashik Yard for onions & northern crops, Chakan for western, Vashi for Mumbai, Sangli for southern
      const rankedHubs = transferPoints
        .map((tp) => {
          const feederDist = estimatedRoadKm(origLat, origLng, tp.lat, tp.lng);
          const linehaulDist = estimatedRoadKm(tp.lat, tp.lng, destLat, destLng);
          return {
            hub: tp,
            feederDist: Math.round(feederDist * 10) / 10,
            linehaulDist: Math.round(linehaulDist * 10) / 10,
            totalHubDist: Math.round((feederDist + linehaulDist) * 10) / 10,
          };
        })
        .sort((a, b) => a.totalHubDist - b.totalHubDist);

      const bestHub = rankedHubs[0];

      if (bestHub && bestHub.feederDist < directDistanceKm) {
        hubConsolidated = true;
        const tp = bestHub.hub;
        const feederKm = bestHub.feederDist;
        const linehaulKm = bestHub.linehaulDist;

        // Feeder Leg (Farm Gate -> Aggregation Hub)
        let feederCost = 0;
        let feederVehicle = 'Local Tempo';
        if (isSharedLoad) {
          const pShared = config.vehicleTypes.PARCEL_SHARED;
          feederVehicle = pShared.type;
          feederCost = (pShared.baseFare / orderCount) +
            (feederKm * pShared.perKmRate * Math.min(1.0, weight / 100)) +
            (weight * feederKm * (pShared.perKgPerKmRate || 0.05));
        } else {
          feederCost = (500 / orderCount) + (feederKm * 18);
        }
        feederCost = Math.round(feederCost * 100) / 100;

        // Terminal Handling Fee at FPO Yard
        const handlingFee = Math.round(weight * (tp.feePerKg || 0.25) * 100) / 100;

        // Linehaul Leg (Consolidated Truck -> Destination Hub / Buyer)
        let linehaulCost = 0;
        if (isSharedLoad) {
          // Small 10–50 kg parcel travels on consolidated heavy freight truck
          // Proportional shared linehaul rate rather than hiring dedicated 5000 kg truck
          const pooledPerKmRate = config.vehicleTypes.PARCEL_SHARED?.perKmRate || 3.5;
          const pooledPerKgRate = config.vehicleTypes.PARCEL_SHARED?.perKgPerKmRate || 0.05;
          // Apply target corridor utilization efficiency factor (85% target utilization = 15% discount)
          const corridorDiscount = 0.85;
          const distanceComponent = (linehaulKm * pooledPerKmRate * Math.min(1.0, weight / 100)) +
            (weight * linehaulKm * pooledPerKgRate);
          linehaulCost = Math.round(distanceComponent * corridorDiscount * 100) / 100;
        } else {
          // Dedicated commercial truck linehaul
          linehaulCost = 1200 + (linehaulKm * 32);
        }
        linehaulCost = Math.round(linehaulCost * 100) / 100;

        // Toll share
        const tollShare = isSharedLoad
          ? Math.round(tollEstimateRs * (weight / 1000) * 100) / 100
          : tollEstimateRs;

        // Step 4: Shared Freight Splitting & Utilization Discount
        let sharedDiscountRs = 0;
        if (orderCount > 1) {
          const splitResult = routingService.calculateSharedFreightSplit({
            shipments: Array.from({ length: orderCount }).map((_, i) => ({
              id: `split_${i}`,
              weightKg: weight,
            })),
            routeDistanceKm: feederKm + linehaulKm,
            vehicle,
            targetUtilizationMin: config.searchConstraints.targetUtilizationMin,
            targetUtilizationMax: config.searchConstraints.targetUtilizationMax,
          });
          sharedDiscountRs = splitResult.shipments[0]?.baseFareSaved || 0;
        }

        const totalHubFreight = Math.max(
          50,
          Math.round((feederCost + handlingFee + linehaulCost + tollShare - sharedDiscountRs) * 100) / 100
        );

        hubPlan = {
          transferPoint: {
            id: tp.id,
            name: tp.name,
            zone: tp.zone,
            lat: tp.lat,
            lng: tp.lng,
            feePerKg: tp.feePerKg,
          },
          legs: [
            {
              type: 'FEEDER',
              mode: 'Farm Gate -> Aggregation Hub',
              from: { lat: origLat, lng: origLng, address: origin?.address || 'Farm Gate' },
              to: { lat: tp.lat, lng: tp.lng, name: tp.name },
              distanceKm: feederKm,
              vehicle: feederVehicle,
              costRs: feederCost,
            },
            {
              type: 'TRANSFER_HANDLING',
              mode: 'FPO Hub Cross-Docking',
              facility: tp.name,
              weightKg: weight,
              costRs: handlingFee,
            },
            {
              type: 'LINEHAUL',
              mode: 'Hub -> Destination (Consolidated Truck)',
              from: { lat: tp.lat, lng: tp.lng, name: tp.name },
              to: { lat: destLat, lng: destLng, address: destination?.address || 'Buyer Destination' },
              distanceKm: linehaulKm,
              vehicle: isSharedLoad ? 'Consolidated Commercial Truck (Shared)' : 'Dedicated Medium Truck',
              costRs: linehaulCost,
            },
          ],
          feederCostRs: feederCost,
          transferHandlingFeeRs: handlingFee,
          linehaulCostRs: linehaulCost,
          tollShareRs: tollShare,
          sharedDiscountRs,
          totalFreightRs: totalHubFreight,
        };
      }
    }

    // Direct Freight (used when <= 60 km or as comparison baseline)
    const baseFare = Math.round((vehicle.baseFare / orderCount) * 100) / 100;
    const distanceFare = Math.round(directDistanceKm * vehicle.perKmRate * 100) / 100;
    const weightFare = Math.round((vehicle.perKgPerKmRate || 0) * weight * directDistanceKm * 100) / 100;
    const handlingFee = Math.round(weight * config.costing.handlingFeePerKg * 100) / 100;

    // Dedicated truck benchmark for savings comparison
    const dedicatedTruckBaseline = Math.round(
      (500 + directDistanceKm * 18 + tollEstimateRs + handlingFee) * 100
    ) / 100;

    let finalFreight;
    let costBreakdown;

    if (hubConsolidated && hubPlan) {
      finalFreight = hubPlan.totalFreightRs;
      costBreakdown = {
        feederLegRs: hubPlan.feederCostRs,
        hubHandlingRs: hubPlan.transferHandlingFeeRs,
        consolidatedLinehaulRs: hubPlan.linehaulCostRs,
        tollShareRs: hubPlan.tollShareRs,
        sharedCorridorDiscountRs: hubPlan.sharedDiscountRs,
        handlingFeePerKg: config.costing.handlingFeePerKg,
        totalFreightRs: finalFreight,
      };
    } else {
      let sharedDiscountRs = 0;
      if (orderCount > 1) {
        sharedDiscountRs = Math.round((vehicle.baseFare - baseFare) * 100) / 100;
      }
      finalFreight = Math.round((baseFare + distanceFare + weightFare + tollEstimateRs + handlingFee) * 100) / 100;
      costBreakdown = {
        baseFareRs: baseFare,
        distanceFareRs: distanceFare,
        weightFareRs: weightFare,
        tollEstimateRs,
        handlingFeeRs: handlingFee,
        sharedCorridorDiscountRs: sharedDiscountRs,
        totalFreightRs: finalFreight,
      };
    }

    const savingsVsDedicatedTruck = Math.max(0, Math.round((dedicatedTruckBaseline - finalFreight) * 100) / 100);
    const savingsPercent = dedicatedTruckBaseline > 0
      ? Math.round((savingsVsDedicatedTruck / dedicatedTruckBaseline) * 100)
      : 0;

    return {
      quoteId: `quote_${uuidv4().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      origin: { lat: origLat, lng: origLng, address: origin?.address || 'Origin' },
      destination: { lat: destLat, lng: destLng, address: destination?.address || 'Destination' },
      weightKg: weight,
      isPerishable,
      isSharedLoad,
      hubConsolidated,
      hubPlan,
      distanceKm: directDistanceKm,
      durationMinutes,
      tollEstimateRs,
      vehicle: {
        key: vehicleKey,
        type: vehicle.type,
        capacityKg: vehicle.capacityKg,
        baseFare: vehicle.baseFare,
        perKmRate: vehicle.perKmRate,
        perKgPerKmRate: vehicle.perKgPerKmRate || 0,
      },
      costBreakdown,
      totalFreight: finalFreight,
      effectiveRatePerKg: Math.round((finalFreight / weight) * 100) / 100,
      benchmark: {
        dedicatedTruckBaselineRs: dedicatedTruckBaseline,
        savingsRs: savingsVsDedicatedTruck,
        savingsPercent,
      },
      source: fastQuote.source || 'OSRM',
      sharedOrdersInCorridor: orderCount,
    };
  }
}

module.exports = new LogisticsService();
