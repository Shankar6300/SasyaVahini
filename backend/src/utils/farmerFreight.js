/**
 * SasyaVahini — Farmer Direct-Order Freight & Live Shipment Merge Helpers
 *
 * Computes transparent, distance- and vehicle-tier-based fair freight estimates
 * aligned with Admin VehicleSpec / PlatformConfig and central logisticsConfig,
 * and merges live Logistics Shipment & Vehicle driver assignments onto Farmer orders.
 */

const prisma = require('../lib/prisma');
const logisticsConfig = require('../config/logistics.config');
const { resolveLocationCoordinates, AGRICULTURAL_COORDINATES, calculateAgriculturalFreight } = require('./locationResolver');

const SHIPMENT_TO_DISPATCH_STATUS = {
  UNASSIGNED: 'SEARCHING_DRIVER',
  ASSIGNED: 'DRIVER_ASSIGNED',
  PICKUP: 'PICKED_UP',
  TRANSIT: 'IN_TRANSIT',
  OUT_FOR_DELIVERY: 'REACHED_DELIVERY_LOCATION',
  DELIVERED: 'DELIVERED'
};

const DISPATCH_PROGRESS_RANK = {
  NOT_REQUESTED: 0,
  SEARCHING_DRIVER: 1,
  DRIVER_ASSIGNED: 2,
  PICKUP_SCHEDULED: 3,
  PICKED_UP: 4,
  IN_TRANSIT: 5,
  REACHED_DELIVERY_LOCATION: 6,
  DELIVERED: 7,
  COMPLETED: 8
};

const ORDER_STATUS_PROGRESS_RANK = {
  PENDING_FARMER_RESPONSE: 0,
  ACCEPTED: 1,
  DISCUSSION_IN_PROGRESS: 2,
  AWAITING_BUYER_CONFIRMATION: 3,
  AWAITING_FARMER_CONFIRMATION: 3,
  AGREEMENT_CONFIRMED: 4,
  QUALITY_REPORT_SUBMITTED: 5,
  QUALITY_UNDER_REVIEW: 6,
  ESCROW_PAYMENT_PENDING: 7,
  ESCROW_FUNDED: 8,
  DELIVERY_PARTNER_REQUESTED: 9,
  DRIVER_ASSIGNED: 10,
  PICKUP_SCHEDULED: 11,
  PICKED_UP: 12,
  IN_TRANSIT: 13,
  REACHED_DELIVERY_LOCATION: 14,
  DELIVERED: 15,
  COMPLETED: 16
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Safely loads Admin VehicleSpec & PlatformConfig rows (tolerates partial Prisma mocks in tests).
 */
async function loadFreightRateContext() {
  let platformConfig = null;
  let vehicleSpecs = [];

  if (prisma.platformConfig && typeof prisma.platformConfig.findFirst === 'function') {
    try {
      platformConfig = await prisma.platformConfig.findFirst({ orderBy: { updatedAt: 'desc' } });
    } catch {
      platformConfig = null;
    }
  }

  if (prisma.vehicleSpec && typeof prisma.vehicleSpec.findMany === 'function') {
    try {
      const rows = await prisma.vehicleSpec.findMany();
      if (Array.isArray(rows)) vehicleSpecs = rows;
    } catch {
      vehicleSpecs = [];
    }
  }

  return { platformConfig, vehicleSpecs };
}

/**
 * Builds an effective logisticsConfig object merging DB VehicleSpec / PlatformConfig rates.
 */
function buildMergedLogisticsConfig(rateContext = {}) {
  const baseTypes = { ...(logisticsConfig.vehicleTypes || {}) };
  const specs = Array.isArray(rateContext.vehicleSpecs) ? rateContext.vehicleSpecs : [];

  const applySpec = (tierKey, matchFn) => {
    const found = specs.find(matchFn);
    if (found && found.baseFare != null && found.perKmRate != null) {
      baseTypes[tierKey] = {
        ...(baseTypes[tierKey] || {}),
        type: found.vehicleClass,
        baseFare: Number(found.baseFare),
        perKmRate: Number(found.perKmRate),
        avgSpeedKmh: Number(found.avgSpeedKmh || baseTypes[tierKey]?.avgSpeedKmh || 40)
      };
    }
  };

  applySpec('TEMPO', (s) => /tempo/i.test(s.vehicleClass || ''));
  applySpec('MINI_TRUCK', (s) => /mini/i.test(s.vehicleClass || ''));
  applySpec('MEDIUM_TRUCK', (s) => /medium|^truck$/i.test(s.vehicleClass || ''));
  baseTypes.TRUCK = baseTypes.MEDIUM_TRUCK;

  if (specs.length === 0 && rateContext.platformConfig?.baseFreightRatePerKm != null) {
    const adminPerKm = Number(rateContext.platformConfig.baseFreightRatePerKm);
    if (Number.isFinite(adminPerKm) && adminPerKm > 0 && baseTypes.TEMPO) {
      baseTypes.TEMPO = { ...baseTypes.TEMPO, perKmRate: adminPerKm };
    }
  }

  return {
    ...logisticsConfig,
    vehicleTypes: baseTypes
  };
}

/**
 * Computes transparent distance- and vehicle-tier-based fair freight & landed cost estimate.
 */
function estimateDirectOrderFreight(order, rateContext = {}) {
  if (!order) {
    return {
      distanceKm: 0,
      estimatedLogisticsFee: 0,
      logisticsCharges: null,
      effectiveLogisticsFee: 0,
      vehicleType: 'Standard Ag-Tempo',
      estimatedTimeWindow: 'Same Day Delivery',
      isLocalHaul: true,
      platformFeePct: 0.02,
      platformFeeAmount: 0,
      produceAmount: 0,
      totalLandedEstimate: 0,
      rateSource: 'FALLBACK'
    };
  }

  const mergedConfig = buildMergedLogisticsConfig(rateContext);
  const qtyKg = Number(
    order.agreedQuantityKg ??
      order.latestTermsJson?.quantityKg ??
      order.quantityKg ??
      order.requestedQtyKg ??
      order.requestedQty ??
      100
  );

  const originListing = {
    ...(order.listing || {}),
    farmer: order.farmer || order.listing?.farmer || null,
    district: order.listing?.district || order.farmer?.district || null,
    village: order.listing?.village || order.farmer?.village || null
  };

  const deliveryJson =
    order.deliveryAddressJson && typeof order.deliveryAddressJson === 'object'
      ? order.deliveryAddressJson
      : {};

  const destinationLocation = {
    ...deliveryJson,
    city: deliveryJson.city || deliveryJson.locality || order.deliveryAddressText || order.deliveryAddress || null,
    district: deliveryJson.district || order.buyer?.district || null,
    postalCode: deliveryJson.postalCode || deliveryJson.pincode || null,
    latitude: deliveryJson.latitude ?? deliveryJson.lat ?? order.buyer?.latitude ?? null,
    longitude: deliveryJson.longitude ?? deliveryJson.lng ?? order.buyer?.longitude ?? null
  };

  const safeOrigin = resolveLocationCoordinates(originListing, AGRICULTURAL_COORDINATES.pune);
  const calc = calculateAgriculturalFreight(
    { ...originListing, latitude: safeOrigin.lat, longitude: safeOrigin.lng, district: safeOrigin.district },
    qtyKg > 0 ? qtyKg : 100,
    destinationLocation,
    mergedConfig
  );

  const authoritativeRoadKm =
    order.shipment?.totalDistanceKm != null && Number(order.shipment.totalDistanceKm) > 0
      ? round2(order.shipment.totalDistanceKm)
      : calc.roadKm;

  let estimatedLogisticsFee = calc.deliveryCost;
  let vehicleType = calc.vehicleType;

  // Use Shared Ag-Logistics pricing for small parcel orders (< 100 kg)
  const sharedThreshold = Number(logisticsConfig.sharedLoadThresholdKg || 100);
  if (qtyKg > 0 && qtyKg < sharedThreshold && mergedConfig.vehicleTypes?.PARCEL_SHARED) {
    const parcel = mergedConfig.vehicleTypes.PARCEL_SHARED;
    estimatedLogisticsFee = Math.max(120, Math.round(Number(parcel.baseFare || 80) + authoritativeRoadKm * Number(parcel.perKmRate || 3.5)));
    vehicleType = parcel.type || 'Shared Ag-Logistics';
  }

  const confirmedLogisticsFee =
    order.logisticsCharges != null
      ? round2(order.logisticsCharges)
      : order.latestTermsJson?.logisticsCharges != null
      ? round2(order.latestTermsJson.logisticsCharges)
      : order.shipment?.driverPayoutRs != null
      ? round2(order.shipment.driverPayoutRs)
      : null;

  const effectiveLogisticsFee = confirmedLogisticsFee != null ? confirmedLogisticsFee : estimatedLogisticsFee;

  const unitPrice =
    order.lockedUnitPrice ??
    order.latestTermsJson?.unitPrice ??
    order.proposedUnitPrice ??
    null;
  const produceAmount =
    order.lockedTotalAmount != null
      ? round2(order.lockedTotalAmount)
      : order.agreedPriceTotal != null
      ? round2(order.agreedPriceTotal)
      : unitPrice != null && qtyKg > 0
      ? round2(Number(unitPrice) * qtyKg)
      : round2(order.estimatedProduceAmount ?? 0);

  const platformFeePct = Number(
    rateContext.platformConfig?.platformFeePct ??
      logisticsConfig?.costing?.platformFeePct ??
      0.02
  );
  const platformFeeAmount = round2(produceAmount * platformFeePct);
  const totalLandedEstimate = round2(produceAmount + effectiveLogisticsFee + platformFeeAmount);

  return {
    distanceKm: authoritativeRoadKm,
    estimatedLogisticsFee,
    logisticsCharges: confirmedLogisticsFee,
    effectiveLogisticsFee,
    vehicleType,
    estimatedTimeWindow: calc.estimatedTimeWindow,
    isLocalHaul: calc.isLocalHaul,
    platformFeePct,
    platformFeeAmount,
    produceAmount,
    totalLandedEstimate,
    rateSource: Array.isArray(rateContext.vehicleSpecs) && rateContext.vehicleSpecs.length > 0
      ? 'ADMIN_VEHICLE_SPEC'
      : 'PLATFORM_RATE_CARD'
  };
}

/**
 * Batch loads Vehicle driver metadata referenced by Shipments or DirectOrders.
 */
async function loadVehicleLookupMap(orders = []) {
  const vehicleIds = Array.from(
    new Set(
      orders
        .flatMap((o) => [o?.shipment?.vehicleId, o?.assignedVehicleId])
        .filter(Boolean)
    )
  );

  const map = new Map();
  if (vehicleIds.length === 0 || !prisma.vehicle || typeof prisma.vehicle.findMany !== 'function') {
    return map;
  }

  try {
    const vehicles = await prisma.vehicle.findMany({
      where: { id: { in: vehicleIds } },
      select: {
        id: true,
        driverName: true,
        driverPhone: true,
        vehicleNumber: true,
        vehicleType: true
      }
    });
    for (const v of vehicles || []) {
      map.set(v.id, v);
    }
  } catch {
    // Non-blocking fallback when test doubles omit prisma.vehicle
  }

  return map;
}

/**
 * Resolves live Shipment milestone & assigned Vehicle fields for Farmer order responses.
 */
function resolveLiveShipmentOverlay(order, vehicleMap = new Map()) {
  const shipment = order?.shipment || null;
  const shipmentStatus = shipment?.status || null;
  const mappedDispatch = shipmentStatus ? SHIPMENT_TO_DISPATCH_STATUS[shipmentStatus] : null;

  const rawDispatch = order?.deliveryDispatchStatus || 'NOT_REQUESTED';
  const effectiveDispatchStatus =
    mappedDispatch &&
    (DISPATCH_PROGRESS_RANK[mappedDispatch] || 0) > (DISPATCH_PROGRESS_RANK[rawDispatch] || 0)
      ? mappedDispatch
      : rawDispatch;

  const rawStatus = order?.status || 'PENDING_FARMER_RESPONSE';
  const effectiveStatus =
    mappedDispatch &&
    (ORDER_STATUS_PROGRESS_RANK[mappedDispatch] || 0) > (ORDER_STATUS_PROGRESS_RANK[rawStatus] || 0)
      ? mappedDispatch
      : rawStatus;

  const vehicle =
    (shipment?.vehicleId && vehicleMap.get(shipment.vehicleId)) ||
    (order?.assignedVehicleId && vehicleMap.get(order.assignedVehicleId)) ||
    null;

  return {
    effectiveStatus,
    effectiveDispatchStatus,
    assignedDriverName: order?.assignedDriverName || vehicle?.driverName || null,
    assignedDriverPhone: vehicle?.driverPhone || null,
    assignedVehicleNumber: order?.assignedVehicleNumber || vehicle?.vehicleNumber || null,
    assignedVehicleType: order?.assignedVehicleType || vehicle?.vehicleType || null,
    shipment: shipment
      ? {
          ...shipment,
          driverName: vehicle?.driverName || order?.assignedDriverName || null,
          driverPhone: vehicle?.driverPhone || null,
          vehicleNumber: vehicle?.vehicleNumber || order?.assignedVehicleNumber || null,
          vehicleType: vehicle?.vehicleType || order?.assignedVehicleType || null
        }
      : null
  };
}

module.exports = {
  loadFreightRateContext,
  estimateDirectOrderFreight,
  loadVehicleLookupMap,
  resolveLiveShipmentOverlay
};
