/**
 * SasyaVahini — Logistics-Aware Two-Listing Comparison Service (Version 2, Phase 2)
 *
 * Orchestrates institutional side-by-side comparison of exactly two agricultural
 * commodity listings with:
 * - Authoritative server-side grade pricing & unit conversion (kg / quintal / tonne)
 * - Exact road distance, transit time & spoilage risk via routing-service (OSRM / OR-Tools)
 * - Nearest active, admin-verified vehicle availability with sufficient payload capacity
 * - Authoritative freight & platform fee calculation (no hardcoded/fabricated estimates)
 * - ML fair-price guidance integration (Port 8000, non-fabricated)
 *
 * Owner: Member 3 (Buyer Portal)
 */

const prisma = require('../lib/prisma');
const logisticsConfig = require('../config/logistics.config');
const routingService = require('./routing.service');
const vehicleService = require('./vehicle.service');
const {
  AGRICULTURAL_COORDINATES,
  PINCODE_PREFIX_MAP,
} = require('../utils/locationResolver');
const { haversineKm } = require('../utils/geo');
const {
  ValidationError,
  NotFoundError,
} = require('../utils/errors');
const logger = require('../utils/logger');

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000';

const UNIT_ALIASES = {
  kg: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  quintal: 'quintal',
  quintals: 'quintal',
  qtl: 'quintal',
  tonne: 'tonne',
  tonnes: 'tonne',
  ton: 'tonne',
  tons: 'tonne',
  mt: 'tonne',
};

const UNIT_TO_KG = {
  kg: 1,
  quintal: 100,
  tonne: 1000,
};

function normalizeUnit(unit) {
  if (!unit || typeof unit !== 'string') return null;
  return UNIT_ALIASES[unit.trim().toLowerCase()] || null;
}

function normalizeText(text) {
  if (!text || typeof text !== 'string') return '';
  return text.toLowerCase().replace(/[^\w\s]/gi, ' ').trim();
}

function isValidLatLng(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  return (
    lat !== null &&
    lat !== undefined &&
    lng !== null &&
    lng !== undefined &&
    !Number.isNaN(nLat) &&
    !Number.isNaN(nLng) &&
    Number.isFinite(nLat) &&
    Number.isFinite(nLng) &&
    !(nLat === 0 && nLng === 0) &&
    nLat >= -90 &&
    nLat <= 90 &&
    nLng >= -180 &&
    nLng <= 180
  );
}

/**
 * Resolves geographic coordinates strictly without inventing a default fallback.
 * Returns null if coordinates cannot be resolved from GPS or known agricultural hub/pincode.
 */
function resolveStrictLocation(locationObj) {
  if (!locationObj || typeof locationObj !== 'object') return null;

  const directLat = locationObj.latitude ?? locationObj.lat;
  const directLng = locationObj.longitude ?? locationObj.lng;
  if (isValidLatLng(directLat, directLng)) {
    return {
      lat: Number(directLat),
      lng: Number(directLng),
      name: locationObj.village
        ? `${locationObj.village}, ${locationObj.district || locationObj.city || ''}`.trim()
        : locationObj.name || locationObj.city || locationObj.district || 'GPS Coordinates',
      district: locationObj.district || locationObj.city || null,
      source: 'EXACT_GPS',
      isEstimated: false,
    };
  }

  // Check farmer / FPO profile GPS coordinates if present on a ProduceListing
  if (locationObj.farmer && isValidLatLng(locationObj.farmer.latitude, locationObj.farmer.longitude)) {
    return {
      lat: Number(locationObj.farmer.latitude),
      lng: Number(locationObj.farmer.longitude),
      name: locationObj.village
        ? `${locationObj.village}, ${locationObj.district}`
        : locationObj.district,
      district: locationObj.district || locationObj.farmer.district || null,
      source: 'FARMER_PROFILE_GPS',
      isEstimated: false,
    };
  }
  if (locationObj.fpo && isValidLatLng(locationObj.fpo.latitude, locationObj.fpo.longitude)) {
    return {
      lat: Number(locationObj.fpo.latitude),
      lng: Number(locationObj.fpo.longitude),
      name: locationObj.fpo.fpoName || locationObj.district,
      district: locationObj.district || locationObj.fpo.district || null,
      source: 'FPO_HUB_GPS',
      isEstimated: false,
    };
  }

  // Try strict match against known agricultural hubs or PIN prefix (no blind fallback!)
  const candidates = [
    locationObj.village,
    locationObj.locality,
    locationObj.city,
    locationObj.district,
  ].filter(Boolean);

  for (const field of candidates) {
    const norm = normalizeText(field);
    if (!norm) continue;
    if (AGRICULTURAL_COORDINATES[norm]) {
      const m = AGRICULTURAL_COORDINATES[norm];
      return {
        lat: m.lat,
        lng: m.lng,
        name: m.name,
        district: m.district,
        source: 'AGRICULTURAL_HUB_CENTROID',
        isEstimated: true,
      };
    }
    const tokens = norm.split(/\s+/);
    for (const token of tokens) {
      if (token.length >= 3 && AGRICULTURAL_COORDINATES[token]) {
        const m = AGRICULTURAL_COORDINATES[token];
        return {
          lat: m.lat,
          lng: m.lng,
          name: m.name,
          district: m.district,
          source: 'AGRICULTURAL_HUB_CENTROID',
          isEstimated: true,
        };
      }
    }
  }

  const pin = String(locationObj.postalCode || locationObj.pincode || '').trim();
  if (/^[1-9][0-9]{5}$/.test(pin)) {
    const matchKey = PINCODE_PREFIX_MAP[pin.substring(0, 3)];
    if (matchKey && AGRICULTURAL_COORDINATES[matchKey]) {
      const m = AGRICULTURAL_COORDINATES[matchKey];
      return {
        lat: m.lat,
        lng: m.lng,
        name: `${m.name} (PIN ${pin})`,
        district: m.district,
        source: 'PINCODE_CENTROID',
        isEstimated: true,
      };
    }
  }

  return null;
}

function formatTransitDuration(etaMinutes) {
  if (etaMinutes == null || Number.isNaN(Number(etaMinutes)) || etaMinutes < 0) return null;
  const totalMins = Math.round(Number(etaMinutes));
  if (totalMins < 60) {
    return `${totalMins} min${totalMins === 1 ? '' : 's'}`;
  }
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours} hr${hours > 1 ? 's' : ''} ${mins} min` : `${hours} hr${hours > 1 ? 's' : ''}`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0
    ? `${days} day${days > 1 ? 's' : ''} ${remHours} hr${remHours > 1 ? 's' : ''}`
    : `${days} day${days > 1 ? 's' : ''}`;
}

/**
 * Resolves the Admin Rate Card for a given vehicle type from VehicleSpec DB or logisticsConfig.
 */
async function resolveVehicleRateCard(vehicleType, configOverride = null) {
  if (configOverride && configOverride.vehicleTypes === null) {
    return null;
  }

  const normalizedType = String(vehicleType || '').toLowerCase();

  // Check database VehicleSpec table first if available
  if (prisma.vehicleSpec && typeof prisma.vehicleSpec.findMany === 'function') {
    try {
      const specs = await prisma.vehicleSpec.findMany();
      if (Array.isArray(specs) && specs.length > 0) {
        const matched = specs.find((s) => {
          const cls = String(s.vehicleClass || '').toLowerCase();
          if (normalizedType.includes('refrigerated') && cls.includes('refrigerated')) return true;
          if (normalizedType.includes('mini') && cls.includes('mini')) return true;
          if (normalizedType.includes('tempo') && cls.includes('tempo')) return true;
          if (normalizedType.includes('truck') && (cls.includes('medium') || cls === 'truck')) return true;
          return false;
        });
        if (matched && matched.baseFare != null && matched.perKmRate != null) {
          return {
            type: matched.vehicleClass,
            baseFare: Number(matched.baseFare),
            perKmRate: Number(matched.perKmRate),
            avgSpeedKmh: Number(matched.avgSpeedKmh || 40),
            source: 'DB_VEHICLE_SPEC',
          };
        }
      }
    } catch (err) {
      logger.warn('Failed to query VehicleSpec table', { error: err.message });
    }
  }

  const vt = configOverride?.vehicleTypes || logisticsConfig?.vehicleTypes;
  if (!vt) return null;

  let card = null;
  if (normalizedType.includes('refrigerated')) card = vt.REFRIGERATED;
  else if (normalizedType.includes('mini')) card = vt.MINI_TRUCK;
  else if (normalizedType.includes('tempo')) card = vt.TEMPO;
  else if (normalizedType.includes('truck')) card = vt.MEDIUM_TRUCK || vt.TRUCK;

  if (!card || card.baseFare == null || card.perKmRate == null) {
    return null;
  }

  return {
    type: card.type || vehicleType,
    baseFare: Number(card.baseFare),
    perKmRate: Number(card.perKmRate),
    avgSpeedKmh: Number(card.avgSpeedKmh || 40),
    source: 'ADMIN_LOGISTICS_CONFIG',
  };
}

/**
 * Resolves the authoritative Platform Fee percentage from Admin PlatformConfig (if present)
 * or logisticsConfig. Returns unavailable if configuration is missing.
 */
async function resolvePlatformFeeConfig(configOverride = null) {
  if (configOverride && Object.prototype.hasOwnProperty.call(configOverride, 'platformFeePct')) {
    const pct = configOverride.platformFeePct;
    if (pct === null || pct === undefined || Number.isNaN(Number(pct))) {
      return { available: false, reason: 'PLATFORM_CONFIG_MISSING', feePct: null };
    }
    return { available: true, feePct: Number(pct), source: 'PLATFORM_CONFIG_OVERRIDE' };
  }

  // Future-compatible check if Admin adds PlatformConfig Prisma model
  if (prisma.platformConfig && typeof prisma.platformConfig.findFirst === 'function') {
    try {
      const cfg = await prisma.platformConfig.findFirst({ orderBy: { updatedAt: 'desc' } });
      if (cfg && cfg.platformFeePct != null) {
        return {
          available: true,
          feePct: Number(cfg.platformFeePct),
          source: 'ADMIN_PLATFORM_CONFIG_DB',
        };
      }
    } catch (err) {
      logger.warn('Failed to query PlatformConfig table', { error: err.message });
    }
  }

  const pct = logisticsConfig?.costing?.platformFeePct;
  if (pct === null || pct === undefined || Number.isNaN(Number(pct))) {
    return { available: false, reason: 'PLATFORM_CONFIG_MISSING', feePct: null };
  }

  return {
    available: true,
    feePct: Number(pct),
    source: 'BACKEND_PLATFORM_CONFIG',
  };
}

/**
 * Selects the nearest active, admin-verified vehicle in DB with payload capacity >= requestedQuantityKg.
 * Never fabricates vehicles or falls back to unverified/in-memory mock vehicles.
 */
async function findNearestVerifiedVehicle(requiredCapacityKg, pickupCoords, deps = {}) {
  const vehicleFinder = deps.findVerifiedVehicles || (async () => {
    if (!prisma.vehicle || typeof prisma.vehicle.findMany !== 'function') return [];
    return prisma.vehicle.findMany({
      where: {
        status: 'AVAILABLE',
        verificationStatus: 'VERIFIED',
        capacityKg: { gte: requiredCapacityKg },
      },
      include: {
        documents: true,
        logistics: {
          select: {
            id: true,
            companyName: true,
            verificationStatus: true,
          },
        },
      },
    });
  });

  const candidates = await vehicleFinder(requiredCapacityKg);
  const now = new Date();

  const eligible = (candidates || []).filter((v) => {
    if (v.status !== 'AVAILABLE') return false;
    if (v.verificationStatus !== 'VERIFIED') return false;
    if (Number(v.capacityKg) < Number(requiredCapacityKg)) return false;
    if (v.logistics && v.logistics.verificationStatus === 'REJECTED') return false;
    if (Array.isArray(v.documents) && v.documents.length > 0) {
      const hasExpired = v.documents.some((d) => d.expiryDate && new Date(d.expiryDate) < now);
      if (hasExpired) return false;
    }
    return true;
  });

  if (eligible.length === 0) {
    return {
      available: false,
      status: 'NO_SUITABLE_VEHICLE',
      message: 'No suitable vehicle currently available',
    };
  }

  const best = await vehicleService.selectBestVehicle({
    requiredCapacityKg,
    firstPickupLat: pickupCoords.lat,
    firstPickupLng: pickupCoords.lng,
    availableVehicles: eligible,
  });

  if (!best) {
    return {
      available: false,
      status: 'NO_SUITABLE_VEHICLE',
      message: 'No suitable vehicle currently available',
    };
  }

  const vehLat = best.currentLatitude ?? pickupCoords.lat;
  const vehLng = best.currentLongitude ?? pickupCoords.lng;
  let distanceToPickupKm = best.distanceToFirstPickupKm ?? null;
  if (distanceToPickupKm == null && isValidLatLng(vehLat, vehLng)) {
    distanceToPickupKm = Math.round(haversineKm(vehLat, vehLng, pickupCoords.lat, pickupCoords.lng) * 10) / 10;
  }

  return {
    available: true,
    status: 'VERIFIED_AVAILABLE',
    id: best.id,
    vehicleNumber: best.vehicleNumber,
    vehicleType: best.vehicleType,
    capacityKg: best.capacityKg,
    utilizationPercent: best.targetUtilizationPercent || Math.round((requiredCapacityKg / best.capacityKg) * 1000) / 10,
    hubName: best.hubName || best.baseHub || best.logistics?.companyName || 'Verified Fleet Hub',
    verificationStatus: best.verificationStatus,
    availabilityStatus: best.status,
    distanceToPickupKm,
  };
}

/**
 * Fetches exact road distance, transit time, and spoilage risk from the routing service.
 * Never labels straight-line estimates as exact road distance.
 */
async function resolveRoutingMetrics(originCoords, destCoords, deps = {}) {
  if (!originCoords) {
    return {
      available: false,
      status: 'MISSING_COORDINATES',
      exactRoadDistanceKm: null,
      etaMinutes: null,
      transitTimeHours: null,
      transitTimeDisplay: null,
      spoilageRisk: null,
      message: 'Pickup coordinates unavailable — cannot calculate road route',
    };
  }

  const timeoutMs = deps.routingTimeoutMs || 4500;
  const getRoutes = deps.getRouteOptions || ((wp) => routingService.getRouteOptions(wp));

  let timer;
  try {
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('ROUTING_TIMEOUT')), timeoutMs);
    });

    const routeRes = await Promise.race([
      getRoutes([
        { lat: originCoords.lat, lng: originCoords.lng },
        { lat: destCoords.lat, lng: destCoords.lng },
      ]),
      timeoutPromise,
    ]);

    const primary = routeRes?.routes?.[0];
    if (!primary || routeRes?.isEstimated === true || primary.isEstimated === true) {
      return {
        available: false,
        status: 'ROUTE_UNAVAILABLE',
        exactRoadDistanceKm: null,
        etaMinutes: null,
        transitTimeHours: null,
        transitTimeDisplay: null,
        spoilageRisk: null,
        message: 'Exact routing calculation unavailable from routing service',
      };
    }

    const distanceKm = Number(primary.distanceKm);
    const etaMin = Number(primary.etaMin);

    if (Number.isNaN(distanceKm) || distanceKm < 0) {
      return {
        available: false,
        status: 'ROUTE_UNAVAILABLE',
        exactRoadDistanceKm: null,
        etaMinutes: null,
        transitTimeHours: null,
        transitTimeDisplay: null,
        spoilageRisk: null,
        message: 'Routing service returned invalid distance',
      };
    }

    return {
      available: true,
      status: 'EXACT_ROAD_ROUTE',
      exactRoadDistanceKm: Math.round(distanceKm * 10) / 10,
      etaMinutes: Number.isNaN(etaMin) ? null : etaMin,
      transitTimeHours: Number.isNaN(etaMin) ? null : Math.round((etaMin / 60) * 10) / 10,
      transitTimeDisplay: Number.isNaN(etaMin) ? null : formatTransitDuration(etaMin),
      spoilageRisk: primary.spoilageRisk || null,
      routeMode: primary.mode || 'HIGHWAY',
      routeLabel: primary.label || 'Primary Driving Corridor',
      source: 'ROUTING_SERVICE_OSRM',
    };
  } catch (err) {
    const isTimeout = err.message === 'ROUTING_TIMEOUT' || err.name === 'AbortError';
    logger.warn('Buyer comparison routing lookup failed', { error: err.message, isTimeout });
    return {
      available: false,
      status: isTimeout ? 'ROUTING_TIMEOUT' : 'ROUTING_ERROR',
      exactRoadDistanceKm: null,
      etaMinutes: null,
      transitTimeHours: null,
      transitTimeDisplay: null,
      spoilageRisk: null,
      message: isTimeout
        ? 'Routing service timed out before returning exact road distance'
        : 'Routing service unavailable',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Fetches live ML fair-price guidance from the FastAPI ML service (port 8000).
 * Returns unavailable if ML service is offline rather than inventing predictions.
 */
async function resolveMlFairPrice(listing, selectedGradePricePerKg, requestedQuantityKg, transitDays, deps = {}) {
  const fetcher = deps.fetchMlPrice || (async (payload) => {
    const res = await fetch(`${ML_SERVICE_URL}/recommend-price`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      throw new Error(`ML service returned HTTP ${res.status}`);
    }
    return await res.json();
  });

  try {
    const mlRes = await fetcher({
      crop: listing.cropName,
      district: listing.district,
      state: listing.state,
      quantity_kg: requestedQuantityKg,
      transit_days: transitDays || 1.0,
    });

    if (!mlRes || mlRes.recommended_price_per_kg == null) {
      return {
        available: false,
        status: 'UNAVAILABLE',
        badge: null,
        message: 'ML fair-price prediction unavailable',
      };
    }

    const recommended = Number(mlRes.recommended_price_per_kg);
    const minRange = mlRes.price_range_min != null ? Number(mlRes.price_range_min) : null;
    const maxRange = mlRes.price_range_max != null ? Number(mlRes.price_range_max) : null;
    const spotPriceUsed = mlRes.spot_price_used != null ? Number(mlRes.spot_price_used) : null;

    let badge = null;
    if (selectedGradePricePerKg != null) {
      if (minRange != null && selectedGradePricePerKg < minRange) {
        badge = 'Below Mandi Forecast';
      } else if (spotPriceUsed != null && selectedGradePricePerKg < spotPriceUsed * 0.92 && selectedGradePricePerKg <= recommended) {
        badge = 'Below Mandi Forecast';
      } else if (maxRange != null && selectedGradePricePerKg <= maxRange) {
        badge = 'Fair Price';
      } else if (selectedGradePricePerKg <= recommended * 1.08) {
        badge = 'Fair Price';
      } else {
        badge = 'Above Mandi Forecast';
      }
    }

    return {
      available: true,
      status: 'ML_SUPPLIED',
      badge,
      recommendedPricePerKg: Math.round(recommended * 100) / 100,
      priceRangeMin: minRange != null ? Math.round(minRange * 100) / 100 : null,
      priceRangeMax: maxRange != null ? Math.round(maxRange * 100) / 100 : null,
      spotPriceUsed: spotPriceUsed != null ? Math.round(spotPriceUsed * 100) / 100 : null,
      currency: mlRes.currency || 'INR',
      modelVersion: mlRes.model_version || null,
    };
  } catch (err) {
    logger.warn('ML fair-price guidance unavailable during comparison', {
      crop: listing.cropName,
      error: err.message,
    });
    return {
      available: false,
      status: 'UNAVAILABLE',
      badge: null,
      message: 'ML fair-price service unavailable',
    };
  }
}

/**
 * Resolves the buyer's active delivery destination with strict validation.
 */
async function resolveBuyerDeliveryLocation(userId, { buyerAddressId, deliveryLocation } = {}) {
  if (buyerAddressId) {
    const addr = await prisma.buyerAddress.findFirst({
      where: {
        id: buyerAddressId,
        buyer: { userId },
      },
    });
    if (!addr) {
      throw new NotFoundError('Selected buyer delivery address not found');
    }
    const resolved = resolveStrictLocation(addr);
    if (!resolved) {
      throw new ValidationError(
        'The selected delivery address is missing coordinates or recognizable district/PIN information.'
      );
    }
    return {
      addressId: addr.id,
      recipientName: addr.recipientName,
      formattedAddress: `${addr.addressLine1}${addr.locality ? `, ${addr.locality}` : ''}, ${addr.city}, ${addr.state} - ${addr.postalCode}`,
      ...resolved,
    };
  }

  if (deliveryLocation) {
    const resolved = resolveStrictLocation(deliveryLocation);
    if (!resolved) {
      throw new ValidationError(
        'Provided delivery location is missing valid coordinates or recognizable district/PIN information.'
      );
    }
    return {
      addressId: deliveryLocation.addressId || null,
      recipientName: deliveryLocation.name || 'Buyer Delivery Reference',
      formattedAddress: deliveryLocation.line || deliveryLocation.addressLine1 || resolved.name,
      ...resolved,
    };
  }

  // Fallback to buyer's default saved BuyerAddress or BuyerProfile
  const bp = await prisma.buyerProfile.findUnique({
    where: { userId },
    include: {
      addresses: {
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      },
    },
  });

  if (bp?.addresses?.length > 0) {
    const defaultAddr = bp.addresses.find((a) => a.isDefault) || bp.addresses[0];
    const resolved = resolveStrictLocation(defaultAddr);
    if (resolved) {
      return {
        addressId: defaultAddr.id,
        recipientName: defaultAddr.recipientName,
        formattedAddress: `${defaultAddr.addressLine1}${defaultAddr.locality ? `, ${defaultAddr.locality}` : ''}, ${defaultAddr.city}, ${defaultAddr.state} - ${defaultAddr.postalCode}`,
        ...resolved,
      };
    }
  }

  if (bp && (isValidLatLng(bp.latitude, bp.longitude) || bp.deliveryDistrict)) {
    const resolved = resolveStrictLocation({
      latitude: bp.latitude,
      longitude: bp.longitude,
      district: bp.deliveryDistrict,
      state: bp.deliveryState,
    });
    if (resolved) {
      return {
        addressId: null,
        recipientName: bp.organizationName,
        formattedAddress: bp.deliveryAddress || `${bp.deliveryDistrict}, ${bp.deliveryState}`,
        ...resolved,
      };
    }
  }

  throw new ValidationError(
    'Buyer delivery location is required. Please select or save a delivery address with valid location details.'
  );
}

/**
 * Main entrypoint for POST /api/buyer/listings/compare
 */
async function compareTwoListings(userId, payload = {}, deps = {}) {
  const {
    listingIds,
    quantity,
    unit = 'kg',
    grade,
    selectedGrades = {},
    buyerAddressId,
    deliveryLocation,
  } = payload;

  // 1. Validate exactly two distinct listing IDs
  if (!Array.isArray(listingIds) || listingIds.length !== 2) {
    throw new ValidationError('Exactly two listing IDs are required for comparison.');
  }
  const [idA, idB] = listingIds.map((id) => String(id || '').trim());
  if (!idA || !idB) {
    throw new ValidationError('Both listing IDs must be valid non-empty strings.');
  }
  if (idA === idB) {
    throw new ValidationError('Cannot compare the same listing with itself. Select two distinct listings.');
  }

  // 2. Validate requested quantity & unit
  const normalizedRequestedUnit = normalizeUnit(unit);
  if (!normalizedRequestedUnit) {
    throw new ValidationError(`Unsupported quantity unit "${unit}". Supported units: kg, quintal, tonne.`);
  }

  const parsedQty = Number(quantity);
  if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
    throw new ValidationError('Requested quantity must be a positive number greater than 0.');
  }
  const requestedQuantityKg = Math.round(parsedQty * UNIT_TO_KG[normalizedRequestedUnit] * 1000) / 1000;

  // 3. Resolve Buyer Delivery Location
  const buyerDest = await resolveBuyerDeliveryLocation(userId, { buyerAddressId, deliveryLocation });

  // 4. Fetch both listings and validate active status
  const rawListings = await prisma.produceListing.findMany({
    where: { id: { in: [idA, idB] } },
    include: {
      farmer: {
        include: {
          user: { select: { id: true, name: true, status: true } },
        },
      },
      fpo: {
        include: {
          user: { select: { id: true, name: true, status: true } },
        },
      },
    },
  });

  const orderedRaw = [idA, idB].map((id) => rawListings.find((l) => l.id === id));
  if (!orderedRaw[0] || !orderedRaw[1]) {
    const missing = !orderedRaw[0] ? idA : idB;
    throw new NotFoundError(`Produce listing "${missing}" not found`);
  }

  for (const listing of orderedRaw) {
    if (!['AVAILABLE', 'PARTIALLY_RESERVED'].includes(listing.status)) {
      throw new ValidationError(
        `Listing "${listing.cropName}" (${listing.id}) is currently ${listing.status} and unavailable for procurement comparison.`
      );
    }
  }

  // 5. Resolve platform fee configuration once
  const platformFeeCfg = await resolvePlatformFeeConfig(deps.configOverride);

  // Check if listings use different native units
  const listingUnits = orderedRaw.map((l) => normalizeUnit(l.unit || 'kg'));
  const unitConversionApplied = Boolean(
    listingUnits[0] && listingUnits[1] && listingUnits[0] !== listingUnits[1]
  );

  // 6. Process each listing in parallel
  const comparedListings = await Promise.all(
    orderedRaw.map(async (listing) => {
      const listingUnit = normalizeUnit(listing.unit || 'kg');
      const unitFactor = listingUnit ? UNIT_TO_KG[listingUnit] : null;
      const availableQtyKg = Math.max(
        0,
        Number(listing.totalQuantityKg || 0) - Number(listing.reservedQty || 0) - Number(listing.soldQty || 0)
      );
      const availableInListingUnit = unitFactor
        ? Math.round((availableQtyKg / unitFactor) * 1000) / 1000
        : null;

      const inventorySufficient = Boolean(
        listingUnit && availableQtyKg > 0 && requestedQuantityKg <= availableQtyKg
      );
      const shortfallKg = inventorySufficient
        ? 0
        : Math.round(Math.max(0, requestedQuantityKg - availableQtyKg) * 1000) / 1000;

      // Assumed grade & actual grade prices (no invented prices!)
      const assumedGrade = listing.assumedGrade || listing.qualityGrade || 'GRADE_A';
      const requestedGrade =
        selectedGrades?.[listing.id] ||
        grade ||
        (assumedGrade === 'ORGANIC_PREMIUM' ? 'GRADE_A' : assumedGrade);

      if (!['GRADE_A', 'GRADE_B', 'GRADE_C'].includes(requestedGrade)) {
        throw new ValidationError(`Invalid grade "${requestedGrade}". Supported grades: GRADE_A, GRADE_B, GRADE_C.`);
      }

      const gradePricing = {
        unit: listingUnit || listing.unit || 'kg',
        currency: 'INR',
        assumedGrade,
        assumedGradeNote: 'Producer-declared assumed grade prior to physical dispatch quality assay.',
        selectedGrade: requestedGrade,
        gradeA: listing.gradeAPrice != null ? Number(listing.gradeAPrice) : null,
        gradeB: listing.gradeBPrice != null ? Number(listing.gradeBPrice) : null,
        gradeC: listing.gradeCPrice != null ? Number(listing.gradeCPrice) : null,
      };

      const selectedUnitPrice =
        requestedGrade === 'GRADE_A'
          ? gradePricing.gradeA
          : requestedGrade === 'GRADE_B'
          ? gradePricing.gradeB
          : gradePricing.gradeC;

      const selectedPricePerKg =
        selectedUnitPrice != null && unitFactor
          ? Math.round((selectedUnitPrice / unitFactor) * 10000) / 10000
          : null;

      const qtyInListingUnit = unitFactor ? requestedQuantityKg / unitFactor : null;
      const produceCostAvailable = Boolean(
        listingUnit && selectedUnitPrice != null && qtyInListingUnit != null
      );
      const produceCostAmount = produceCostAvailable
        ? Math.round(selectedUnitPrice * qtyInListingUnit * 100) / 100
        : null;

      // Supplier attribution & verification
      const isFarmerVerified = Boolean(
        (listing.farmer?.aadhaarVerified && listing.farmer?.bankAccountVerified) ||
        listing.farmer?.user?.status === 'ACTIVE'
      );
      const isFpoVerified = Boolean(
        listing.fpo?.registrationCertVerified ||
        listing.fpo?.user?.status === 'ACTIVE'
      );
      const isSupplierVerified = Boolean(listing.fpo ? isFpoVerified : isFarmerVerified);

      // Coordinates, Routing & Vehicle lookup
      const originCoords = resolveStrictLocation(listing);
      const [routing, vehicle] = await Promise.all([
        resolveRoutingMetrics(originCoords, buyerDest, deps),
        originCoords
          ? findNearestVerifiedVehicle(requestedQuantityKg, originCoords, deps)
          : Promise.resolve({
              available: false,
              status: 'MISSING_COORDINATES',
              message: 'Pickup coordinates required to match nearest vehicle',
            }),
      ]);

      // Freight Cost calculation using Admin Rate Card
      let freight = {
        available: false,
        cost: null,
        status: 'UNAVAILABLE',
        isEstimated: true,
        message: 'Freight estimate unavailable',
      };

      if (!vehicle.available) {
        freight = {
          available: false,
          cost: null,
          status: vehicle.status,
          isEstimated: true,
          message: vehicle.message,
        };
      } else if (!routing.available || routing.exactRoadDistanceKm == null) {
        freight = {
          available: false,
          cost: null,
          status: routing.status,
          isEstimated: true,
          message: routing.message || 'Exact road route unavailable for freight estimation',
        };
      } else {
        const rateCard = await resolveVehicleRateCard(vehicle.vehicleType, deps.configOverride);
        if (!rateCard) {
          freight = {
            available: false,
            cost: null,
            status: 'RATE_CARD_MISSING',
            isEstimated: true,
            message: 'Admin freight rate card unavailable for matched vehicle type',
          };
        } else {
          const freightCost = Math.round((rateCard.baseFare + routing.exactRoadDistanceKm * rateCard.perKmRate) * 100) / 100;
          freight = {
            available: true,
            cost: freightCost,
            status: 'ESTIMATED',
            isEstimated: true,
            currency: 'INR',
            rateCard,
          };
        }
      }

      // Platform Fee
      let platformFee = {
        available: false,
        cost: null,
        feePct: null,
        status: 'UNAVAILABLE',
        message: 'Platform fee unavailable',
      };
      if (!platformFeeCfg.available) {
        platformFee = {
          available: false,
          cost: null,
          feePct: null,
          status: 'PLATFORM_CONFIG_MISSING',
          message: 'Platform fee configuration unavailable',
        };
      } else if (!produceCostAvailable) {
        platformFee = {
          available: false,
          cost: null,
          feePct: Math.round(platformFeeCfg.feePct * 10000) / 100,
          status: 'PRODUCE_COST_UNAVAILABLE',
          message: 'Platform fee cannot be calculated without selected grade price',
        };
      } else {
        platformFee = {
          available: true,
          cost: Math.round(produceCostAmount * platformFeeCfg.feePct * 100) / 100,
          feePct: Math.round(platformFeeCfg.feePct * 10000) / 100,
          status: 'ESTIMATED',
          source: platformFeeCfg.source,
          currency: 'INR',
        };
      }

      // Total Landed Cost = Produce Cost + Logistics Cost + Platform Fee
      const incompleteReasons = [];
      if (!listingUnit) incompleteReasons.push(`Unsupported listing unit: ${listing.unit}`);
      if (!inventorySufficient) {
        incompleteReasons.push(
          availableQtyKg <= 0
            ? 'Listing is out of stock'
            : `Requested ${requestedQuantityKg} kg exceeds available ${availableQtyKg} kg (shortfall: ${shortfallKg} kg)`
        );
      }
      if (!produceCostAvailable) incompleteReasons.push(`Pricing unavailable for selected grade (${requestedGrade})`);
      if (!routing.available) incompleteReasons.push(routing.message || 'Exact road route unavailable');
      if (!vehicle.available) incompleteReasons.push(vehicle.message || 'No suitable vehicle currently available');
      if (vehicle.available && routing.available && !freight.available) {
        incompleteReasons.push(freight.message || 'Freight estimate unavailable');
      }
      if (!platformFee.available) incompleteReasons.push(platformFee.message || 'Platform fee configuration missing');

      const totalLandedComplete = incompleteReasons.length === 0;
      const totalLandedAmount = totalLandedComplete
        ? Math.round((produceCostAmount + freight.cost + platformFee.cost) * 100) / 100
        : null;

      // ML Fair-Price Guidance
      const transitDays = routing.transitTimeHours != null ? Math.max(0.2, routing.transitTimeHours / 24) : 1.0;
      const mlGuidance = await resolveMlFairPrice(
        listing,
        selectedPricePerKg,
        requestedQuantityKg,
        transitDays,
        deps
      );

      return {
        id: listing.id,
        cropName: listing.cropName,
        category: listing.category,
        imageUrl: listing.imageUrl || null,
        isOrganic: !!listing.isOrganic,
        harvestDate: listing.harvestDate ? listing.harvestDate.toISOString().split('T')[0] : null,
        status: listing.status,
        supplier: {
          id: listing.fpo?.id || listing.farmer?.id || null,
          name: listing.fpo?.fpoName || listing.farmer?.user?.name || 'Registered Producer',
          type: listing.fpo ? 'FPO' : 'FARMER',
          isVerified: isSupplierVerified,
          verificationStatus: isSupplierVerified ? 'VERIFIED' : 'PENDING',
          location: {
            village: listing.village || null,
            district: listing.district,
            state: listing.state,
            hasExactCoordinates: Boolean(originCoords && originCoords.source !== 'AGRICULTURAL_HUB_CENTROID' && originCoords.source !== 'PINCODE_CENTROID'),
            coordinateSource: originCoords?.source || 'MISSING',
            coordinates: originCoords ? { lat: originCoords.lat, lng: originCoords.lng } : null,
          },
        },
        inventory: {
          unit: listingUnit || listing.unit || 'kg',
          totalQuantityKg: Number(listing.totalQuantityKg || 0),
          availableQtyKg,
          availableInListingUnit,
          requestedQty: parsedQty,
          requestedUnit: normalizedRequestedUnit,
          requestedQuantityKg,
          qtyInListingUnit: qtyInListingUnit != null ? Math.round(qtyInListingUnit * 1000) / 1000 : null,
          sufficient: inventorySufficient,
          shortfallKg,
        },
        gradePricing: {
          ...gradePricing,
          selectedUnitPrice,
          selectedPricePerKg,
        },
        costs: {
          currency: 'INR',
          produceCost: {
            available: produceCostAvailable && inventorySufficient,
            amount: produceCostAvailable ? produceCostAmount : null,
            formula: produceCostAvailable
              ? `₹${selectedUnitPrice.toLocaleString('en-IN')}/${listingUnit} × ${Math.round(qtyInListingUnit * 1000) / 1000} ${listingUnit}`
              : null,
          },
          logisticsCost: freight,
          platformFee,
          totalLandedCost: {
            isComplete: totalLandedComplete,
            amount: totalLandedAmount,
            effectivePerKg: totalLandedComplete
              ? Math.round((totalLandedAmount / requestedQuantityKg) * 100) / 100
              : null,
            status: totalLandedComplete ? 'ESTIMATED_COMPLETE' : 'INCOMPLETE',
            incompleteReasons,
            isEstimated: true,
          },
        },
        logistics: {
          routing,
          vehicle,
          spoilageRisk: {
            available: Boolean(routing.available && routing.spoilageRisk),
            category: routing.available ? routing.spoilageRisk : null,
            message: routing.available && routing.spoilageRisk
              ? `Assessed along ${routing.routeMode || 'HIGHWAY'} route corridor`
              : 'Risk information unavailable',
          },
        },
        mlGuidance,
      };
    })
  );

  const [listingA, listingB] = comparedListings;

  // Neutral lower total landed cost indicator ONLY when both totals are complete and comparable
  const totalA = listingA.costs.totalLandedCost.isComplete ? listingA.costs.totalLandedCost.amount : null;
  const totalB = listingB.costs.totalLandedCost.isComplete ? listingB.costs.totalLandedCost.amount : null;

  let lowerTotalLandedCostListingId = null;
  let totalCostDifference = null;
  if (totalA != null && totalB != null) {
    totalCostDifference = Math.round(Math.abs(totalA - totalB) * 100) / 100;
    if (totalA < totalB) lowerTotalLandedCostListingId = listingA.id;
    else if (totalB < totalA) lowerTotalLandedCostListingId = listingB.id;
  }

  return {
    deliveryLocation: {
      addressId: buyerDest.addressId,
      recipientName: buyerDest.recipientName,
      formattedAddress: buyerDest.formattedAddress,
      district: buyerDest.district,
      lat: buyerDest.lat,
      lng: buyerDest.lng,
      source: buyerDest.source,
    },
    requestedQuantity: {
      value: parsedQty,
      unit: normalizedRequestedUnit,
      equivalentKg: requestedQuantityKg,
    },
    unitComparison: {
      unitConversionApplied,
      listingAUnit: listingA.inventory.unit,
      listingBUnit: listingB.inventory.unit,
      note: unitConversionApplied
        ? `Listings are priced in different native units (${listingA.inventory.unit} vs ${listingB.inventory.unit}). Standardized conversion applied (1 quintal = 100 kg, 1 tonne = 1,000 kg) before calculating produce cost and landed total.`
        : null,
    },
    listings: [listingA, listingB],
    summary: {
      comparableTotalsComplete: totalA != null && totalB != null,
      lowerTotalLandedCostListingId,
      totalCostDifference,
      neutralNote:
        'Total Landed Cost = Produce Cost + Estimated Freight + Platform Fee. Values are procurement estimates until final quality inspection and logistics dispatch.',
    },
  };
}

module.exports = {
  compareTwoListings,
  normalizeUnit,
  UNIT_TO_KG,
  resolveStrictLocation,
  resolveVehicleRateCard,
  resolvePlatformFeeConfig,
};
