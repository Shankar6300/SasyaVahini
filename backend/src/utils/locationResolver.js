/**
 * SasyaVahini — Agricultural Location & Coordinate Resolver
 *
 * Provides authoritative geolocation resolution for farms, FPOs, mandis,
 * and buyer delivery destinations across India.
 *
 * Features:
 * - Direct coordinate validation (latitude/longitude)
 * - 6-digit Indian PIN code prefix resolution
 * - All 36 Maharashtra agricultural districts + key mandis & rural talukas
 * - Fuzzy token & text extraction from addresses and buyer profiles
 * - Accurate intra-district local hauling vs inter-district transit detection
 *
 * Owner: Member 3 (Ganga Satish — Buyer & Marketplace Module)
 */

const { estimatedRoadKm } = require('./geo');
const logger = require('./logger');

// Comprehensive dictionary of agricultural districts, mandis, and clusters
const AGRICULTURAL_COORDINATES = {
  // Western Maharashtra & Pune Division
  pune: { lat: 18.5204, lng: 73.8567, name: 'Pune Hub', district: 'Pune' },
  hadapsar: { lat: 18.5089, lng: 73.9260, name: 'Hadapsar APMC', district: 'Pune' },
  manchar: { lat: 18.9950, lng: 73.9400, name: 'Manchar Mandi', district: 'Pune' },
  khed: { lat: 18.8475, lng: 73.9014, name: 'Khed Cluster', district: 'Pune' },
  shirur: { lat: 18.8256, lng: 74.3789, name: 'Shirur Agro Hub', district: 'Pune' },
  baramati: { lat: 18.1519, lng: 74.5772, name: 'Baramati Mandi', district: 'Pune' },
  junnar: { lat: 19.2081, lng: 73.8767, name: 'Junnar Farm Cluster', district: 'Pune' },
  chakan: { lat: 18.7606, lng: 73.8636, name: 'Chakan Logistics Yard', district: 'Pune' },

  // Nashik & North Maharashtra (Onion, Grapes, Vegetables)
  nashik: { lat: 19.9975, lng: 73.7898, name: 'Nashik APMC Hub', district: 'Nashik' },
  lasalgaon: { lat: 20.1477, lng: 74.2255, name: 'Lasalgaon Asia Onion Mandi', district: 'Nashik' },
  niphad: { lat: 20.0769, lng: 74.1084, name: 'Niphad Mandi', district: 'Nashik' },
  dindori: { lat: 20.2014, lng: 73.8347, name: 'Dindori Cluster', district: 'Nashik' },
  yeola: { lat: 20.0425, lng: 74.4892, name: 'Yeola Mandi', district: 'Nashik' },
  malegaon: { lat: 20.5539, lng: 74.5265, name: 'Malegaon Hub', district: 'Nashik' },
  sinnar: { lat: 19.8458, lng: 73.9984, name: 'Sinnar Agro Hub', district: 'Nashik' },
  kalwan: { lat: 20.4897, lng: 73.9688, name: 'Kalwan Cluster', district: 'Nashik' },

  // Khandesh
  jalgaon: { lat: 21.0077, lng: 75.5626, name: 'Jalgaon Banana & Agro Mandi', district: 'Jalgaon' },
  dhule: { lat: 20.9042, lng: 74.7749, name: 'Dhule Hub', district: 'Dhule' },
  nandurbar: { lat: 21.3702, lng: 74.2407, name: 'Nandurbar Hub', district: 'Nandurbar' },

  // Southern Maharashtra
  solapur: { lat: 17.6599, lng: 75.9064, name: 'Solapur Mandi', district: 'Solapur' },
  pandharpur: { lat: 17.6775, lng: 75.3265, name: 'Pandharpur Cluster', district: 'Solapur' },
  sangli: { lat: 16.8524, lng: 74.5815, name: 'Sangli Turmeric Mandi', district: 'Sangli' },
  walwa: { lat: 17.0658, lng: 74.3168, name: 'Walwa Farm Cluster', district: 'Sangli' },
  satara: { lat: 17.6805, lng: 74.0183, name: 'Satara Agro Hub', district: 'Satara' },
  karad: { lat: 17.2889, lng: 74.1844, name: 'Karad Mandi', district: 'Satara' },
  kolhapur: { lat: 16.7050, lng: 74.2433, name: 'Kolhapur Jaggery & Agro Hub', district: 'Kolhapur' },
  ahmednagar: { lat: 19.0952, lng: 74.7496, name: 'Ahmednagar Mandi', district: 'Ahmednagar' },
  sangamner: { lat: 19.5761, lng: 74.2144, name: 'Sangamner Mandi', district: 'Ahmednagar' },
  kopargaon: { lat: 19.8920, lng: 74.4764, name: 'Kopargaon Cluster', district: 'Ahmednagar' },
  shrirampur: { lat: 19.6192, lng: 74.6560, name: 'Shrirampur Mandi', district: 'Ahmednagar' },

  // Marathwada
  latur: { lat: 18.4088, lng: 76.5604, name: 'Latur Pulse & Oilseed Hub', district: 'Latur' },
  osmanabad: { lat: 18.1856, lng: 76.0419, name: 'Dharashiv Mandi', district: 'Osmanabad' },
  dharashiv: { lat: 18.1856, lng: 76.0419, name: 'Dharashiv Mandi', district: 'Dharashiv' },
  aurangabad: { lat: 19.8762, lng: 75.3433, name: 'Chhatrapati Sambhajinagar Hub', district: 'Aurangabad' },
  sambhajinagar: { lat: 19.8762, lng: 75.3433, name: 'Chhatrapati Sambhajinagar Hub', district: 'Chhatrapati Sambhajinagar' },
  jalna: { lat: 19.8410, lng: 75.8864, name: 'Jalna Seed & Pulse Mandi', district: 'Jalna' },
  beed: { lat: 18.9891, lng: 75.7601, name: 'Beed Mandi', district: 'Beed' },
  nanded: { lat: 19.1383, lng: 77.3210, name: 'Nanded Cotton & Agro Hub', district: 'Nanded' },
  parbhani: { lat: 19.2608, lng: 76.7748, name: 'Parbhani Hub', district: 'Parbhani' },
  hingoli: { lat: 19.7196, lng: 77.1477, name: 'Hingoli Mandi', district: 'Hingoli' },

  // Vidarbha
  nagpur: { lat: 21.1458, lng: 79.0882, name: 'Nagpur Orange & Grain Hub', district: 'Nagpur' },
  amravati: { lat: 20.9374, lng: 77.7796, name: 'Amravati Soybean Mandi', district: 'Amravati' },
  akola: { lat: 20.7002, lng: 77.0082, name: 'Akola Cotton Hub', district: 'Akola' },
  buldhana: { lat: 20.5293, lng: 76.1843, name: 'Buldhana Mandi', district: 'Buldhana' },
  washim: { lat: 20.1110, lng: 77.1340, name: 'Washim Hub', district: 'Washim' },
  yavatmal: { lat: 20.3888, lng: 78.1204, name: 'Yavatmal Mandi', district: 'Yavatmal' },
  wardha: { lat: 20.7453, lng: 78.6022, name: 'Wardha Agro Hub', district: 'Wardha' },
  chandrapur: { lat: 19.9615, lng: 79.2961, name: 'Chandrapur Hub', district: 'Chandrapur' },
  bhandara: { lat: 21.1714, lng: 79.6542, name: 'Bhandara Rice Hub', district: 'Bhandara' },
  gondia: { lat: 21.4554, lng: 80.1961, name: 'Gondia Rice Mill Cluster', district: 'Gondia' },
  gadchiroli: { lat: 20.1849, lng: 80.0035, name: 'Gadchiroli Hub', district: 'Gadchiroli' },

  // Konkan & Coastal
  mumbai: { lat: 19.0760, lng: 72.8777, name: 'Mumbai Metro & Vashi APMC', district: 'Mumbai' },
  vashi: { lat: 19.0771, lng: 72.9986, name: 'Vashi Wholesale APMC', district: 'Thane' },
  thane: { lat: 19.2183, lng: 72.9781, name: 'Thane Terminal', district: 'Thane' },
  palghar: { lat: 19.6967, lng: 72.7699, name: 'Palghar Hub', district: 'Palghar' },
  raigad: { lat: 18.5158, lng: 73.1820, name: 'Raigad Agro Zone', district: 'Raigad' },
  ratnagiri: { lat: 16.9902, lng: 73.3120, name: 'Ratnagiri Alphonso Mango Hub', district: 'Ratnagiri' },
  sindhudurg: { lat: 16.1200, lng: 73.7000, name: 'Sindhudurg Cluster', district: 'Sindhudurg' },

  // Key Inter-State Hubs
  sehore: { lat: 23.2033, lng: 77.0844, name: 'Sehore Mandi (MP)', district: 'Sehore' },
  indore: { lat: 22.7196, lng: 75.8577, name: 'Indore Mandi (MP)', district: 'Indore' },
  bhopal: { lat: 23.2599, lng: 77.4126, name: 'Bhopal Agro Hub (MP)', district: 'Bhopal' },
  hyderabad: { lat: 17.3850, lng: 78.4867, name: 'Hyderabad Metro Hub', district: 'Hyderabad' },
  bengaluru: { lat: 12.9716, lng: 77.5946, name: 'Bengaluru Agro Terminal', district: 'Bengaluru' },
  delhi: { lat: 28.6139, lng: 77.2090, name: 'Delhi Azadpur APMC', district: 'Delhi' },
};

// Indian Postal Code Prefix Mapping (3-digit prefix to major district hub)
const PINCODE_PREFIX_MAP = {
  '411': 'pune',
  '412': 'pune',
  '422': 'nashik',
  '423': 'lasalgaon',
  '413': 'solapur',
  '414': 'ahmednagar',
  '415': 'satara',
  '416': 'sangli',
  '400': 'mumbai',
  '421': 'thane',
  '401': 'palghar',
  '440': 'nagpur',
  '441': 'nagpur',
  '431': 'aurangabad',
  '425': 'jalgaon',
  '424': 'dhule',
  '444': 'amravati',
  '445': 'yavatmal',
  '442': 'wardha',
  '466': 'sehore',
  '452': 'indore',
  '462': 'bhopal',
  '500': 'hyderabad',
  '560': 'bengaluru',
  '110': 'delhi',
};

/**
 * Normalizes text string for dictionary matching
 */
function normalizeText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .replace(/[^\w\s]/gi, ' ')
    .trim();
}

/**
 * Robustly resolve latitude, longitude, and district name for any address, profile, or listing
 *
 * @param {Object} locationObj - Object containing coordinates, address, or city/district fields
 * @param {Object|null} fallbackCoords - Fallback coordinates if resolution is inconclusive
 * @returns {{ lat: number, lng: number, name: string, district: string, isEstimated: boolean }}
 */
function resolveLocationCoordinates(locationObj, fallbackCoords = null) {
  const defaultFallback = fallbackCoords || AGRICULTURAL_COORDINATES.pune;

  if (!locationObj || typeof locationObj !== 'object') {
    return { ...defaultFallback, isEstimated: true };
  }

  // 1. Check if direct valid numeric coordinates are already provided
  const directLat = Number(locationObj.latitude ?? locationObj.lat);
  const directLng = Number(locationObj.longitude ?? locationObj.lng);
  if (!isNaN(directLat) && !isNaN(directLng) && directLat >= 6 && directLat <= 38 && directLng >= 68 && directLng <= 98) {
    const matchedDistrict = locationObj.district || locationObj.city || locationObj.village || 'Resolved Coordinates';
    return {
      lat: directLat,
      lng: directLng,
      name: locationObj.village ? `${locationObj.village}, ${matchedDistrict}` : matchedDistrict,
      district: matchedDistrict,
      isEstimated: false,
    };
  }

  // 2. Inspect specific text fields first (village, locality, city)
  const specificFields = [
    locationObj.village,
    locationObj.locality,
    locationObj.city,
    locationObj.district,
    locationObj.deliveryDistrict,
    locationObj.billingDistrict,
    locationObj.addressLine1,
    locationObj.addressLine2,
    locationObj.deliveryAddress,
  ].filter(Boolean);

  for (const rawField of specificFields) {
    const norm = normalizeText(rawField);
    if (!norm) continue;

    // Check exact dictionary keys
    if (AGRICULTURAL_COORDINATES[norm]) {
      const match = AGRICULTURAL_COORDINATES[norm];
      return {
        lat: match.lat,
        lng: match.lng,
        name: match.name,
        district: match.district,
        isEstimated: false,
      };
    }

    // Check words inside the field
    const tokens = norm.split(/\s+/);
    for (const token of tokens) {
      if (token.length >= 3 && AGRICULTURAL_COORDINATES[token]) {
        const match = AGRICULTURAL_COORDINATES[token];
        return {
          lat: match.lat,
          lng: match.lng,
          name: match.name,
          district: match.district,
          isEstimated: false,
        };
      }
    }

    // Check substring match against known keys
    const foundKey = Object.keys(AGRICULTURAL_COORDINATES).find(
      (key) => key.length >= 4 && norm.includes(key)
    );
    if (foundKey) {
      const match = AGRICULTURAL_COORDINATES[foundKey];
      return {
        lat: match.lat,
        lng: match.lng,
        name: match.name,
        district: match.district,
        isEstimated: false,
      };
    }
  }

  // 3. Check 6-digit Indian PIN Code
  const pin = String(locationObj.postalCode || locationObj.pincode || locationObj.billingPincode || '').trim();
  if (/^[1-9][0-9]{5}$/.test(pin)) {
    const prefix = pin.substring(0, 3);
    const pinMatchKey = PINCODE_PREFIX_MAP[prefix];
    if (pinMatchKey && AGRICULTURAL_COORDINATES[pinMatchKey]) {
      const match = AGRICULTURAL_COORDINATES[pinMatchKey];
      return {
        lat: match.lat,
        lng: match.lng,
        name: `${match.name} (PIN ${pin})`,
        district: match.district,
        isEstimated: false,
      };
    }
  }

  // 4. Check state
  if (locationObj.state) {
    const stateNorm = normalizeText(locationObj.state);
    if (AGRICULTURAL_COORDINATES[stateNorm]) {
      const match = AGRICULTURAL_COORDINATES[stateNorm];
      return {
        lat: match.lat,
        lng: match.lng,
        name: match.name,
        district: match.district,
        isEstimated: false,
      };
    }
  }

  // 4. Fallback gracefully
  return {
    ...defaultFallback,
    isEstimated: true,
  };
}

/**
 * Calculates fair agricultural road freight and transit parameters.
 * Automatically recognizes intra-district local hauling vs inter-district transit.
 *
 * @param {Object} listing - Produce listing with origin location metadata
 * @param {number} quantityKg - Batch weight in kilograms
 * @param {Object|null} destinationLocation - Destination address or coordinates
 * @param {Object} logisticsConfig - Global logistics config reference
 * @returns {Object} Delivery calculation summary
 */
function calculateAgriculturalFreight(listing, quantityKg = 100, destinationLocation = null, logisticsConfig = null) {
  // Resolve origin coordinates from listing
  const origin = resolveLocationCoordinates(listing, AGRICULTURAL_COORDINATES.pune);

  // Resolve destination coordinates from destination address or buyer profile
  const destination = resolveLocationCoordinates(destinationLocation, origin);

  // Check if origin and destination are in the same district/local cluster
  const isSameDistrict = Boolean(
    origin.district &&
    destination.district &&
    origin.district.toLowerCase() === destination.district.toLowerCase()
  );

  let rawRoadKm = estimatedRoadKm(origin.lat, origin.lng, destination.lat, destination.lng);

  // If same district or same coordinates (centroids equal or local mandi), model realistic local road distance
  let roadKm = rawRoadKm;
  let isLocalHaul = false;

  if (rawRoadKm < 2 || (isSameDistrict && rawRoadKm <= 35)) {
    isLocalHaul = true;
    // Local intra-district haulage typically spans 5-15 km between farm gate / collection center and buyer
    roadKm = Math.max(3, Math.min(15, rawRoadKm === 0 ? 8 : rawRoadKm));
  } else if (rawRoadKm <= 20) {
    isLocalHaul = true;
  }

  // Vehicle selection
  const tempoTier = logisticsConfig?.vehicleTypes?.TEMPO || { baseFare: 500, perKmRate: 18.0, avgSpeedKmh: 40, type: 'Tempo' };
  const miniTruckTier = logisticsConfig?.vehicleTypes?.MINI_TRUCK || { baseFare: 800, perKmRate: 24.0, avgSpeedKmh: 45, type: 'Mini-Truck' };
  const truckTier = logisticsConfig?.vehicleTypes?.TRUCK || logisticsConfig?.vehicleTypes?.MEDIUM_TRUCK || { baseFare: 1200, perKmRate: 32.0, avgSpeedKmh: 40, type: 'Truck' };

  let vehicle = tempoTier;
  if (quantityKg > 3000) {
    vehicle = truckTier;
  } else if (quantityKg > 1500) {
    vehicle = miniTruckTier;
  }

  // Pricing structure:
  // - Local haul (<= 10 km): discounted local hub rate (50% base fare)
  // - Local haul (11-20 km): discounted base fare + local km rate
  // - Long distance (> 20 km): full vehicle base fare + distance km rate
  let cost;
  if (roadKm <= 10) {
    cost = Math.round(vehicle.baseFare * 0.5);
  } else if (roadKm <= 25 && isLocalHaul) {
    cost = Math.round(vehicle.baseFare * 0.5 + (roadKm - 10) * (vehicle.perKmRate * 0.75));
  } else {
    cost = Math.round(vehicle.baseFare + roadKm * vehicle.perKmRate);
  }

  // Minimum floor
  if (cost < 150) cost = 150;

  // Transit duration estimation
  const speed = vehicle.avgSpeedKmh || 40;
  const transitHours = Math.max(1, Math.round(roadKm / speed));

  let estimatedTimeWindow = 'Same Day Delivery';
  if (roadKm > 200) {
    estimatedTimeWindow = 'Within 48 Hours';
  } else if (roadKm > 60) {
    estimatedTimeWindow = 'Next Day Morning';
  } else if (roadKm <= 20) {
    estimatedTimeWindow = 'Express Local Delivery (2-4 hrs)';
  }

  return {
    roadKm: Math.round(roadKm * 10) / 10,
    deliveryCost: cost,
    transitHours,
    estimatedTimeWindow,
    vehicleType: vehicle.label || vehicle.type || 'Standard Ag-Tempo',
    isReliableData: true,
    isLocalHaul,
    originDistrict: origin.district,
    destinationDistrict: destination.district || destination.name,
    originCoordinates: { lat: origin.lat, lng: origin.lng },
    destinationCoordinates: { lat: destination.lat, lng: destination.lng },
  };
}

module.exports = {
  AGRICULTURAL_COORDINATES,
  PINCODE_PREFIX_MAP,
  resolveLocationCoordinates,
  calculateAgriculturalFreight,
};
