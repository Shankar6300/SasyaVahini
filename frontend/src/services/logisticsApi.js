/**
 * SasyaVahini — Logistics API Client
 * Wraps all logistics endpoints using the shared authenticated axios instance.
 * Supports realistic, multi-tenant partner personas (Vehicle Owner, Individual Driver, Fleet Organization).
 *
 * Owner: Member 4
 */

import api from './api';
import { getPreviewPersona, getStoredUser } from './auth.storage';
import {
  HIGHWAY_ROAD_PATH,
  STATE_HIGHWAY_ROAD_PATH,
  RURAL_ROAD_PATH,
  LASALGAON_HUB_ROAD_PATH,
} from './roadCorridors';

export const demoCoordinates = HIGHWAY_ROAD_PATH;
export const demoCoordinatesSH54 = STATE_HIGHWAY_ROAD_PATH;
export const demoCoordinatesRural = RURAL_ROAD_PATH;

const makeStatutoryDocs = (vehicleNumber, category = 'SCV') => [
  {
    id: `doc_rc_${vehicleNumber}`,
    docType: 'RC',
    docNumber: `${vehicleNumber}-RC`,
    expiryDate: '2028-12-31',
    verificationStatus: 'VERIFIED',
    fileUrl: 'https://storage.sasyavahini.gov.in/docs/sample_rc.pdf',
    adminRemarks: 'DoCA RTO Validated',
  },
  {
    id: `doc_ins_${vehicleNumber}`,
    docType: 'INSURANCE',
    docNumber: `COMM-INS-${vehicleNumber.replace(/[^0-9]/g, '').slice(0, 5) || '44910'}`,
    expiryDate: '2028-11-30',
    verificationStatus: 'VERIFIED',
    fileUrl: 'https://storage.sasyavahini.gov.in/docs/sample_ins.pdf',
    adminRemarks: 'Comprehensive Goods Commercial Policy',
  },
  {
    id: `doc_puc_${vehicleNumber}`,
    docType: 'PUC',
    docNumber: `PUC-${vehicleNumber.replace(/[^0-9]/g, '').slice(0, 5) || '88129'}`,
    expiryDate: '2028-08-15',
    verificationStatus: 'VERIFIED',
    fileUrl: 'https://storage.sasyavahini.gov.in/docs/sample_puc.pdf',
  },
  {
    id: `doc_fit_${vehicleNumber}`,
    docType: 'FITNESS',
    docNumber: `FIT-${vehicleNumber.replace(/[^0-9]/g, '').slice(0, 5) || '33120'}`,
    expiryDate: '2027-08-20',
    verificationStatus: 'VERIFIED',
    fileUrl: 'https://storage.sasyavahini.gov.in/docs/sample_fit.pdf',
  },
  {
    id: `doc_per_${vehicleNumber}`,
    docType: 'PERMIT',
    docNumber: `PERMIT-${vehicleNumber.replace(/[^0-9]/g, '').slice(0, 5) || '4491'}`,
    expiryDate: '2029-01-10',
    verificationStatus: 'VERIFIED',
    fileUrl: 'https://storage.sasyavahini.gov.in/docs/sample_permit.pdf',
  },
  {
    id: `doc_tax_${vehicleNumber}`,
    docType: 'ROAD_TAX',
    docNumber: `MV-TAX-2026-${vehicleNumber.replace(/[^0-9]/g, '').slice(0, 3) || '99'}`,
    expiryDate: '2027-03-31',
    verificationStatus: 'VERIFIED',
    fileUrl: 'https://storage.sasyavahini.gov.in/docs/sample_tax.pdf',
  },
];

// Multi-Tenant Persona Store for Preview Mode
const PERSONA_DATA = {
  // ─── Persona 1: Commercial Vehicle Owner (Single Truck Owner-Operator) ───
  VEHICLE_OWNER: {
    profile: {
      id: 'prof_owner_7434',
      userId: 'dev-logistics-owner',
      partnerType: 'VEHICLE_OWNER',
      ownerName: 'Ramesh Patil',
      companyName: 'Patil Agro Transport',
      phone: '+919822099881',
      email: 'owner_7434@logistics.in',
      emergencyContact: '+919822099882',
      accountHolderName: 'Ramesh Patil',
      bankName: 'HDFC Bank',
      accountNumber: '50100449102381',
      ifscCode: 'HDFC0001234',
      serviceStates: ['Maharashtra'],
      serviceDistricts: ['Pune', 'Ahmednagar'],
      verificationStatus: 'VERIFIED',
      licenseVerified: true,
      driverVerified: true,
      adminRemarks: 'DoCA RTO & Commercial Bank Verified Transporter',
    },
    vehicles: [
      {
        id: 'veh_patil_7434',
        vehicleNumber: 'MH-14-AZ-7434',
        make: 'Tata',
        model: 'Intra V30',
        vehicleType: 'Mini-Truck',
        manufacturingYear: 2023,
        category: 'SCV',
        fuelType: 'DIESEL',
        capacityKg: 1500,
        mileageKmpl: 14.5,
        dimensions: '8.8ft x 5.3ft x 5.0ft',
        baseHub: 'Chakan Agri Hub',
        hubName: 'Chakan Agri Hub',
        driverName: 'Kailash Jadhav',
        driverPhone: '+919822099881',
        currentLatitude: 18.7230,
        currentLongitude: 73.8910,
        status: 'IN_TRANSIT',
        isOnline: true,
        perKmRate: 24.0,
        verificationStatus: 'VERIFIED',
        rcVerified: true,
        insuranceVerified: true,
        fitnessVerified: true,
        permitVerified: true,
        pucVerified: true,
        taxVerified: true,
        documents: makeStatutoryDocs('MH-14-AZ-7434', 'SCV'),
      },
    ],
  },

  // ─── Persona 2: Individual Commercial Driver (Driver with DL & 1 Truck) ───
  INDIVIDUAL_DRIVER: {
    profile: {
      id: 'prof_driver_5029',
      userId: 'dev-logistics-driver',
      partnerType: 'INDIVIDUAL_DRIVER',
      ownerName: 'Santosh Gaikwad',
      companyName: 'Santosh Gaikwad (Commercial Driver)',
      phone: '+919833001122',
      email: 'driver_5029@logistics.in',
      drivingLicenceNo: 'MH-12-2015005029',
      licenceExpiry: '2031-10-10',
      permittedClasses: ['LMV', 'LMV-TR', 'HGMV'],
      emergencyContact: '+919833001122',
      accountHolderName: 'Santosh Gaikwad',
      bankName: 'State Bank of India',
      accountNumber: '381902847192',
      ifscCode: 'SBIN0001524',
      serviceStates: ['Maharashtra'],
      serviceDistricts: ['Pune', 'Nashik'],
      verificationStatus: 'VERIFIED',
      driverVerified: true,
      licenseVerified: true,
      adminRemarks: 'DoCA Commercial DL & Skill Verified',
    },
    vehicles: [
      {
        id: 'veh_driver_5029',
        vehicleNumber: 'MH-12-RT-5029',
        make: 'Ashok Leyland',
        model: 'Bada Dost i4',
        vehicleType: 'Mini-Truck',
        manufacturingYear: 2024,
        category: 'MCV',
        fuelType: 'CNG',
        capacityKg: 3490,
        mileageKmpl: 12.8,
        dimensions: '14ft x 6ft x 6ft',
        baseHub: 'Pune APMC Market Yard',
        hubName: 'Pune APMC Market Yard',
        driverName: 'Santosh Gaikwad',
        driverPhone: '+919833001122',
        isRefrigerated: true,
        minTempC: 8,
        maxTempC: 15,
        currentLatitude: 18.7230,
        currentLongitude: 73.8910,
        status: 'IN_TRANSIT',
        isOnline: true,
        perKmRate: 24.0,
        verificationStatus: 'VERIFIED',
        rcVerified: true,
        insuranceVerified: true,
        fitnessVerified: true,
        permitVerified: true,
        pucVerified: true,
        taxVerified: true,
        documents: makeStatutoryDocs('MH-12-RT-5029', 'MCV'),
      },
    ],
  },

  // ─── Persona 3: Enterprise Fleet Organization (Multi-Vehicle Company Fleet) ───
  FLEET_OPERATOR: {
    profile: {
      id: 'prof_org_sahyadri',
      userId: 'dev-logistics-org',
      partnerType: 'FLEET_OPERATOR',
      companyName: 'Sahyadri Agro Logistics Pvt Ltd',
      ownershipType: 'Private Ltd',
      businessRegNo: 'U60200PN2021PTC198234',
      cinNumber: 'U60200PN2021PTC198234',
      gstin: '27AAACS1429B1Z8',
      panNumber: 'AAACS1429B',
      phone: '+919822014000',
      email: 'dispatch@sahyadrifleet.in',
      accountHolderName: 'Sahyadri Agro Logistics Pvt Ltd',
      bankName: 'ICICI Bank',
      accountNumber: '004505018821',
      ifscCode: 'ICIC0000456',
      serviceStates: ['Maharashtra'],
      serviceDistricts: ['Pune', 'Ahmednagar', 'Nashik', 'Satara'],
      verificationStatus: 'VERIFIED',
      licenseVerified: true,
      driverVerified: true,
      adminRemarks: 'Corporate Fleet Certified with Active DoCA Aggregation License',
    },
    vehicles: [
      {
        id: 'veh_org_4012',
        vehicleNumber: 'MH-12-QX-4012',
        make: 'Tata',
        model: 'Intra V30',
        vehicleType: 'Mini-Truck',
        manufacturingYear: 2023,
        category: 'SCV',
        fuelType: 'DIESEL',
        capacityKg: 2500,
        mileageKmpl: 14.5,
        dimensions: '9ft x 5.5ft x 5.5ft',
        baseHub: 'Chakan Agri Hub',
        hubName: 'Chakan Agri Hub',
        driverName: 'Shivaji Mane',
        driverPhone: '+919822014012',
        currentLatitude: 18.7230,
        currentLongitude: 73.8910,
        status: 'IN_TRANSIT',
        isOnline: true,
        perKmRate: 24.0,
        verificationStatus: 'VERIFIED',
        rcVerified: true,
        insuranceVerified: true,
        fitnessVerified: true,
        permitVerified: true,
        pucVerified: true,
        taxVerified: true,
        documents: makeStatutoryDocs('MH-12-QX-4012', 'SCV'),
      },
      {
        id: 'veh_org_8819',
        vehicleNumber: 'MH-12-VT-8819',
        make: 'Ashok Leyland',
        model: 'Partner 4-Tyre',
        vehicleType: 'Mini-Truck',
        manufacturingYear: 2022,
        category: 'MCV',
        fuelType: 'DIESEL',
        capacityKg: 3500,
        mileageKmpl: 11.5,
        dimensions: '14ft x 6ft x 6ft',
        baseHub: 'Narayangaon Hub',
        hubName: 'Narayangaon Hub',
        driverName: 'Deepak Shinde',
        driverPhone: '+919822018819',
        currentLatitude: 19.1170,
        currentLongitude: 73.9780,
        status: 'AVAILABLE',
        isOnline: true,
        perKmRate: 24.0,
        verificationStatus: 'VERIFIED',
        rcVerified: true,
        insuranceVerified: true,
        fitnessVerified: true,
        permitVerified: true,
        pucVerified: true,
        taxVerified: true,
        documents: makeStatutoryDocs('MH-12-VT-8819', 'MCV'),
      },
      {
        id: 'veh_org_1290',
        vehicleNumber: 'MH-14-GH-1290',
        make: 'Mahindra',
        model: 'Bolero Maxi Truck Plus',
        vehicleType: 'Tempo',
        manufacturingYear: 2023,
        category: 'SCV',
        fuelType: 'DIESEL',
        capacityKg: 1500,
        mileageKmpl: 15.0,
        dimensions: '8ft x 5ft x 4.5ft',
        baseHub: 'Hadapsar Hub',
        hubName: 'Hadapsar Hub',
        driverName: 'Amol Borade',
        driverPhone: '+919822011290',
        currentLatitude: 18.5089,
        currentLongitude: 73.9260,
        status: 'AVAILABLE',
        isOnline: true,
        perKmRate: 18.0,
        verificationStatus: 'VERIFIED',
        rcVerified: true,
        insuranceVerified: true,
        fitnessVerified: true,
        permitVerified: true,
        pucVerified: true,
        taxVerified: true,
        documents: makeStatutoryDocs('MH-14-GH-1290', 'SCV'),
      },
    ],
  },
};

const getActiveData = () => {
  const persona = getPreviewPersona();
  return PERSONA_DATA[persona] || PERSONA_DATA.VEHICLE_OWNER;
};

export const PREVIEW_ROUTES = [
  {
    routeIndex: 0,
    label: 'Route 1 – Highway Corridor (NH-60)',
    mode: 'HIGHWAY',
    description: 'Fastest 4-lane bypass with minimal truck vibration and optimal cooling',
    distanceKm: 96.0,
    etaMin: 110,
    fuelLitres: 23.4,
    fuelCostRs: 2223.0,
    tollsRs: 120.0,
    driverNetEarningsRs: 2157.0,
    roadBreakdown: { highwayKm: 72, stateHighwayKm: 18, ruralKm: 6 },
    spoilageRisk: 'LOW',
    isRecommended: true,
    isEstimated: false,
    googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=18.9880,73.9400&destination=18.5089,73.9260&travelmode=driving',
    geometry: {
      type: 'LineString',
      coordinates: HIGHWAY_ROAD_PATH,
    },
  },
  {
    routeIndex: 1,
    label: 'Route 2 – Main Roads (SH-54 / Talegaon)',
    mode: 'MAIN_ROAD',
    description: 'Balanced state highway corridor with zero toll booths',
    distanceKm: 88.4,
    etaMin: 135,
    fuelLitres: 25.1,
    fuelCostRs: 2385.0,
    tollsRs: 0.0,
    driverNetEarningsRs: 2115.0,
    roadBreakdown: { highwayKm: 22, stateHighwayKm: 52, ruralKm: 14.4 },
    spoilageRisk: 'MODERATE',
    isRecommended: false,
    isEstimated: false,
    googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=18.9880,73.9400&destination=18.5089,73.9260&travelmode=driving',
    geometry: {
      type: 'LineString',
      coordinates: STATE_HIGHWAY_ROAD_PATH,
    },
  },
  {
    routeIndex: 2,
    label: 'Route 3 – Rural Direct (Khed-Alandi Lane)',
    mode: 'RURAL',
    description: 'Shortest distance through agricultural belts with narrow lanes',
    distanceKm: 82.5,
    etaMin: 185,
    fuelLitres: 29.8,
    fuelCostRs: 2831.0,
    tollsRs: 0.0,
    driverNetEarningsRs: 1669.0,
    roadBreakdown: { highwayKm: 8, stateHighwayKm: 28, ruralKm: 46.5 },
    spoilageRisk: 'ELEVATED',
    isRecommended: false,
    isEstimated: false,
    googleMapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=18.9880,73.9400&destination=18.5089,73.9260&travelmode=driving',
    geometry: {
      type: 'LineString',
      coordinates: RURAL_ROAD_PATH,
    },
  },
];

const STORAGE_KEY_SHIPMENTS = 'sasyavahini_logistics_shipments';

export const getStoredShipments = () => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SHIPMENTS);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
};

export const saveStoredShipments = (list) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_SHIPMENTS, JSON.stringify(list));
  } catch {}
};

const getActiveShipment = (shipmentId = null) => {
  const activeData = getActiveData();
  const primaryVeh = activeData.vehicles[0] || {
    id: 'veh_preview_1',
    vehicleNumber: 'MH-14-AZ-7434',
    driverName: 'Kailash Jadhav',
    driverPhone: '+919822099881',
    capacityKg: 1500,
  };

  const stored = getStoredShipments();
  if (stored && stored.length > 0) {
    const match = shipmentId
      ? stored.find((s) => s.id === shipmentId || s.trackingNumber === shipmentId)
      : stored[0];
    if (match) {
      return {
        id: match.id,
        legId: `leg_${match.id}`,
        trackingNumber: match.trackingNumber,
        orderId: match.orderId,
        vehicleId: match.vehicleId || primaryVeh.id,
        vehicleNumber: match.vehicleNumber && match.vehicleNumber !== 'Pending Acceptance' ? match.vehicleNumber : primaryVeh.vehicleNumber,
        driverName: match.driverName && match.driverName !== 'Awaiting Carrier Acceptance' ? match.driverName : primaryVeh.driverName,
        driverPhone: match.driverPhone || primaryVeh.driverPhone,
        status: match.status === 'OFFERED' ? 'IN_TRANSIT' : (match.status || 'IN_TRANSIT'),
        cropName: match.cropName || 'Hybrid Tomato',
        verifiedGrade: match.verifiedGrade || 'GRADE_A',
        escrowStatus: match.escrowStatus || (match.status === 'DELIVERED' ? 'COMPLETED' : match.status === 'ASSIGNED' ? 'ESCROW_HELD' : 'PICKUP_RELEASED'),
        paymentCleared: match.paymentCleared ?? (match.status !== 'ASSIGNED' && match.status !== 'UNASSIGNED'),
        sourcingMode: match.sourcingMode || 'CLUSTERED',
        driverPayoutRs: match.driverPayoutRs || (match.sourcingMode === 'BULK' ? 1184 : 1442),
        totalWeightKg: match.totalWeightKg || 1500,
        totalDistanceKm: match.totalDistanceKm || (match.sourcingMode === 'BULK' ? 38.5 : 44.5),
        baselineDistanceKm: 165,
        savedDistanceKm: 69,
        estimatedFuelSavedRs: 1639,
        utilizationPercent: 100,
        estimatedMinutes: match.sourcingMode === 'BULK' ? 85 : 110,
        selectedRouteIndex: 0,
        isLocked: false,
        pickupOtp: match.pickupOtp || '7391',
        deliveryOtp: match.deliveryOtp || '482910',
        currentLocation: { latitude: 18.7230, longitude: 73.8910, speedKmh: 44, lastPingAt: new Date().toISOString() },
        routeGeometry: {
          type: 'LineString',
          coordinates: HIGHWAY_ROAD_PATH,
        },
        routes: PREVIEW_ROUTES,
        primaryRoute: PREVIEW_ROUTES[0],
        alternativeRoute: PREVIEW_ROUTES[1],
        coldChain: match.coldChain || { currentTempC: 13.8, humidityPercent: 72, ethylenePpm: 1.2, spoilageAlert: false, status: 'OPTIMAL', minTempC: 10, maxTempC: 18 },
        stops: match.stops || [
          { id: 'stop_1', sequence: 1, stopName: 'Farmer Ramesh Kulkarni (Manchar)', farmerPhone: '+919822010101', latitude: 18.9880, longitude: 73.9400, quantityKg: 1500, pricePerKg: 22, grade: 'GRADE_A', status: 'COMPLETED', stopType: 'PICKUP' },
          { id: 'stop_2', sequence: 2, stopName: 'Farmer Suresh Bhor (Khed)', farmerPhone: '+919822010202', latitude: 18.8470, longitude: 73.9100, quantityKg: 1000, pricePerKg: 23.5, grade: 'GRADE_A', status: 'COMPLETED', stopType: 'PICKUP' },
          { id: 'stop_3', sequence: 3, stopName: 'FreshBasket Destination (Hadapsar)', latitude: 18.5089, longitude: 73.9260, quantityKg: 2500, status: 'PENDING', stopType: 'DELIVERY' },
        ],
      };
    }
  }

  return {
    id: 'shp_demo_101',
    legId: 'leg_demo_101',
    trackingNumber: 'SV-SHP-2026-0001',
    orderId: 'ord_demo_101',
    vehicleId: primaryVeh.id,
    vehicleNumber: primaryVeh.vehicleNumber,
    driverName: primaryVeh.driverName,
    driverPhone: primaryVeh.driverPhone,
    status: 'TRANSIT',
    cropName: 'Tomato',
    verifiedGrade: 'GRADE_A',
    escrowStatus: 'PICKUP_RELEASED',
    paymentCleared: true,
    sourcingMode: 'CLUSTERED',
    driverPayoutRs: 1442,
    totalWeightKg: Math.min(2500, primaryVeh.capacityKg || 2500),
    totalDistanceKm: 96,
    baselineDistanceKm: 165,
    savedDistanceKm: 69,
    estimatedFuelSavedRs: 1639,
    utilizationPercent: 100,
    estimatedMinutes: 110,
    selectedRouteIndex: 0,
    isLocked: false,
    pickupOtp: '4821',
    deliveryOtp: '482910',
    currentLocation: { latitude: 18.7230, longitude: 73.8910, speedKmh: 44, lastPingAt: new Date().toISOString() },
    routeGeometry: {
      type: 'LineString',
      coordinates: HIGHWAY_ROAD_PATH,
    },
    routes: PREVIEW_ROUTES,
    primaryRoute: PREVIEW_ROUTES[0],
    alternativeRoute: PREVIEW_ROUTES[1],
    coldChain: { currentTempC: 13.8, humidityPercent: 72, ethylenePpm: 1.2, spoilageAlert: false, status: 'OPTIMAL', minTempC: 10, maxTempC: 18 },
    stops: [
      { id: 'stop_1', sequence: 1, stopName: 'Farmer Ramesh Kulkarni (Manchar)', farmerPhone: '+919822010101', latitude: 18.9880, longitude: 73.9400, quantityKg: 1500, pricePerKg: 22, grade: 'GRADE_A', status: 'COMPLETED', stopType: 'PICKUP' },
      { id: 'stop_2', sequence: 2, stopName: 'Farmer Suresh Bhor (Khed)', farmerPhone: '+919822010202', latitude: 18.8470, longitude: 73.9100, quantityKg: 1000, pricePerKg: 23.5, grade: 'GRADE_A', status: 'COMPLETED', stopType: 'PICKUP' },
      { id: 'stop_3', sequence: 3, stopName: 'FreshBasket Destination (Hadapsar)', latitude: 18.5089, longitude: 73.9260, quantityKg: 2500, status: 'PENDING', stopType: 'DELIVERY' },
    ],
  };
};

const previewPlan = {
  planId: 'plan_preview_001',
  label: 'BEST VALUE',
  totalCost: 63200,
  requestedQtyKg: 2500,
  farmers: [
    { farmerId: 'stop_1', farmerName: 'Farmer Ramesh Kulkarni (Manchar)', qtyKg: 1500, pricePerKg: 22, grade: 'GRADE_A' },
    { farmerId: 'stop_2', farmerName: 'Farmer Suresh Bhor (Khed)', qtyKg: 1000, pricePerKg: 23.5, grade: 'GRADE_A' },
  ],
  costBreakdown: {
    productCost: 56500,
    transportCost: 2840,
    handlingCost: 1250,
    platformFee: 1130,
    aggregationFee: 350,
    riskCost: 1130,
    gst: 0,
  },
};

const getSavingsForActiveData = () => {
  const activeData = getActiveData();
  const vList = activeData.vehicles;
  return {
    totalShipments: 1,
    baselineKm: 165,
    optimizedKm: 96,
    savedKm: 69,
    fuelSavedRs: 1639,
    utilizationPercent: 100,
    avgVehicleUtilizationPercent: 100,
    fleetSummary: {
      totalVehicles: vList.length,
      availableVehicles: vList.filter((v) => v.status === 'AVAILABLE').length,
      activeOnRoute: vList.filter((v) => v.status === 'IN_TRANSIT' || v.status === 'ASSIGNED').length || 1,
    },
  };
};

const previewCall = (fn) => {
  if (
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    sessionStorage.getItem('sv_access_token') === 'preview_access_token_dev'
  ) {
    return typeof fn === 'function' ? fn() : true;
  }
  return null;
};

const INITIAL_PREVIEW_OFFERS = [
  {
    id: 'shp_demo_ltl_102',
    trackingNumber: 'SV-SHP-2026-0002',
    orderId: 'ord_sample_ltl_102',
    status: 'UNASSIGNED',
    vehicleId: null,
    vehicleNumber: null,
    driverName: null,
    cropName: 'Nashik Red Onion',
    verifiedGrade: 'GRADE_A',
    escrowStatus: 'ESCROW_HELD',
    paymentCleared: false,
    coordinatesShielded: true,
    requiresPickupOtp: true,
    pickupOtp: '7391',
    deliveryOtp: '7391',
    isSharedLoad: true,
    hubConsolidated: true,
    driverToPickupKm: 18.4,
    pickupToBuyerKm: 195.4,
    totalTripKm: 213.8,
    totalWeightKg: 25,
    totalDistanceKm: 195.4,
    estimatedMinutes: 240,
    driverPayoutRs: 1442,
    scheduledPickupAt: new Date(Date.now() + 7200000).toISOString(),
    stops: [
      {
        sequence: 1,
        stopName: 'Lasalgaon FPO Yard (Area Only)',
        address: 'Exact farm gate street address unlocked upon trip acceptance',
        latitude: 20.15,
        longitude: 74.23,
        exactCoordinatesLocked: true,
        farmerPhone: '********1122',
        quantityKg: 25,
        grade: 'GRADE_A',
        status: 'PENDING',
        stopType: 'PICKUP',
        _unlockedLat: 20.1477,
        _unlockedLng: 74.2253,
        _unlockedPhone: '+919822091122',
        _unlockedAddress: 'Plot 12, Lasalgaon FPO Gate, Nashik',
        _unlockedName: 'Lasalgaon FPO Yard (Nashik)',
      },
      { sequence: 2, stopName: 'Pune Gultekdi Market (Final Drop)', latitude: 18.5089, longitude: 73.8567, quantityKg: 25, status: 'PENDING', stopType: 'DELIVERY' },
    ],
  },
  {
    id: 'shp_demo_bulk_103',
    trackingNumber: 'SV-SHP-2026-0003',
    orderId: 'ord_bulk_103',
    status: 'UNASSIGNED',
    vehicleId: null,
    vehicleNumber: null,
    driverName: null,
    cropName: 'Hybrid Tomato',
    verifiedGrade: 'GRADE_A',
    escrowStatus: 'ESCROW_HELD',
    paymentCleared: false,
    coordinatesShielded: true,
    requiresPickupOtp: true,
    pickupOtp: '7391',
    deliveryOtp: '7391',
    isSharedLoad: false,
    hubConsolidated: false,
    driverToPickupKm: 14.2,
    pickupToBuyerKm: 65.2,
    totalTripKm: 79.4,
    totalWeightKg: 1500,
    totalDistanceKm: 65.2,
    estimatedMinutes: 95,
    driverPayoutRs: 1680,
    scheduledPickupAt: new Date(Date.now() + 5400000).toISOString(),
    stops: [
      {
        sequence: 1,
        stopName: 'Narayangaon Tomato Cluster (Area Only)',
        address: 'Exact farm gate street address unlocked upon trip acceptance',
        latitude: 19.12,
        longitude: 73.98,
        exactCoordinatesLocked: true,
        farmerPhone: '********9944',
        quantityKg: 1500,
        grade: 'GRADE_A',
        status: 'PENDING',
        stopType: 'PICKUP',
        _unlockedLat: 19.1170,
        _unlockedLng: 73.9780,
        _unlockedPhone: '+919822099944',
        _unlockedAddress: 'Gat 41, Narayangaon Farm Gate, Junnar Rd',
        _unlockedName: 'Narayangaon Tomato Cluster Hub',
      },
      { sequence: 2, stopName: 'Bhosari Distribution Yard', latitude: 18.6270, longitude: 73.8470, quantityKg: 1500, status: 'PENDING', stopType: 'DELIVERY' },
    ],
  },
];

let previewOffersState = [...INITIAL_PREVIEW_OFFERS];

export const logisticsApi = {
  // Available trip offers for nearby verified drivers (shielded phone & street GPS until accepted)
  getAvailableShipments: async (params = {}) => {
    const preview = previewCall(() => [...previewOffersState]);
    if (preview) return preview;

    try {
      const res = await api.get('/logistics/available-shipments', { params });
      if (res.data?.data && Array.isArray(res.data.data)) {
        return res.data.data;
      }
    } catch {
      // fallback to sample offers when API is offline
    }
    return [...previewOffersState];
  },

  // Accept shipment and assign selected verified vehicle (unlocks exact farm gate coordinates & phone)
  acceptShipment: async (shipmentId, { vehicleId, driverNotes } = {}) => {
    const activeData = getActiveData();
    const chosenVeh = activeData.vehicles.find((v) => v.id === vehicleId) || activeData.vehicles[0] || {
      id: vehicleId || 'veh_patil_7434',
      vehicleNumber: 'MH-14-AZ-7434',
      driverName: 'Kailash Jadhav',
      driverPhone: '+919822099881',
    };

    const chosenVehicleId = vehicleId || chosenVeh.id;

    const previewAccept = () => {
      const offer = previewOffersState.find((o) => o.id === shipmentId || o.trackingNumber === shipmentId);
      const stored = getStoredShipments() || [getActiveShipment()];
      if (offer) {
        previewOffersState = previewOffersState.filter((o) => o.id !== offer.id);
        const unlockedStops = (offer.stops || []).map((st) => ({
          ...st,
          stopName: st._unlockedName || st.stopName,
          address: st._unlockedAddress || st.address,
          latitude: st._unlockedLat || st.latitude,
          longitude: st._unlockedLng || st.longitude,
          farmerPhone: st._unlockedPhone || st.farmerPhone,
          exactCoordinatesLocked: false,
        }));
        const acceptedTrip = {
          ...offer,
          status: 'ASSIGNED',
          vehicleId: chosenVehicleId,
          vehicleNumber: chosenVeh.vehicleNumber,
          driverName: chosenVeh.driverName,
          driverPhone: chosenVeh.driverPhone,
          coordinatesShielded: false,
          acceptedAt: new Date().toISOString(),
          stops: unlockedStops,
        };
        const withoutDup = stored.filter((s) => s.id !== acceptedTrip.id);
        withoutDup.unshift(acceptedTrip);
        saveStoredShipments(withoutDup);
        return acceptedTrip;
      }
      return {
        success: true,
        id: shipmentId,
        vehicleId: chosenVehicleId,
        vehicleNumber: chosenVeh.vehicleNumber,
        driverName: chosenVeh.driverName,
        coordinatesShielded: false,
        status: 'ASSIGNED',
      };
    };

    const previewRes = previewCall(previewAccept);
    if (previewRes) return previewRes;

    try {
      const res = await api.post(`/logistics/shipments/${shipmentId}/accept`, {
        vehicleId: chosenVehicleId,
        driverNotes: driverNotes || 'Accepted via Logistics Dispatch Center',
      });
      if (res.data?.data) {
        return res.data.data;
      }
    } catch (err) {
      if (err?.response?.status && err.response.status < 500) {
        throw err;
      }
    }

    return previewAccept();
  },

  // Reject / Decline offered shipment
  declineShipment: async (shipmentId, reason = 'Driver declined trip offer') => {
    const preview = previewCall(() => {
      previewOffersState = previewOffersState.filter((o) => o.id !== shipmentId && o.trackingNumber !== shipmentId);
      return { success: true, shipmentId, declined: true };
    });
    if (preview) return preview;
    try {
      const res = await api.post(`/logistics/shipments/${shipmentId}/decline`, { reason });
      if (res.data?.data) return res.data.data;
    } catch {
      // fallback
    }
    return { success: true, shipmentId, declined: true };
  },

  // Reject / Decline offered shipment
  rejectShipment: async (shipmentId, reason = 'Carrier declined this trip') => {
    const stored = getStoredShipments() || [];
    const item = stored.find((s) => s.id === shipmentId || s.trackingNumber === shipmentId);
    if (item) {
      item.status = 'REJECTED';
      item.rejectionReason = reason;
      saveStoredShipments(stored);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('sasyavahini:shipment_rejected', {
          detail: { shipmentId, reason },
        })
      );
    }

    return { success: true, shipmentId, status: 'REJECTED' };
  },

  // Post milestone update (ASSIGNED -> PICKUP -> TRANSIT -> DELIVERED)
  updateMilestone: async (shipmentId, milestonePayload) => {
    const preview = previewCall(() => {
      const stored = getStoredShipments() || [getActiveShipment()];
      const idx = stored.findIndex((s) => s.id === shipmentId || s.trackingNumber === shipmentId);
      if (idx >= 0) {
        stored[idx] = { ...stored[idx], status: milestonePayload.milestone };
        saveStoredShipments(stored);
      }
      return { success: true, shipmentId, ...milestonePayload };
    });
    if (preview) return preview;
    const res = await api.post(`/logistics/shipments/${shipmentId}/milestones`, milestonePayload);
    return res.data.data;
  },

  // Fetch real-time tracking, live coordinates, and cold-chain temperature
  getShipmentTracking: async (shipmentId) => {
    const buildFallbackTracking = () => {
      const activeData = getActiveData();
      const primaryVeh = activeData.vehicles[0] || {
        id: 'veh_patil_7434',
        vehicleNumber: 'MH-14-AZ-7434',
        driverName: 'Kailash Jadhav',
        driverPhone: '+919822099881',
      };
      const activeShipment = getActiveShipment(shipmentId);
      return {
        shipmentId: activeShipment.id,
        trackingNumber: activeShipment.trackingNumber,
        orderId: activeShipment.orderId,
        status: activeShipment.status,
        cropName: activeShipment.cropName || 'Tomato',
        verifiedGrade: activeShipment.verifiedGrade || 'GRADE_A',
        escrowStatus: activeShipment.escrowStatus || 'PICKUP_RELEASED',
        paymentCleared: Boolean(activeShipment.paymentCleared),
        sourcingMode: activeShipment.sourcingMode || 'CLUSTERED',
        driverPayoutRs: activeShipment.driverPayoutRs || 1442,
        vehicleId: activeShipment.vehicleId || primaryVeh.id,
        vehicle: {
          vehicleId: activeShipment.vehicleId || primaryVeh.id || 'veh_patil_7434',
          vehicleNumber: activeShipment.vehicleNumber && activeShipment.vehicleNumber !== 'Pending Acceptance' ? activeShipment.vehicleNumber : primaryVeh.vehicleNumber,
          driverName: activeShipment.driverName && activeShipment.driverName !== 'Awaiting Carrier Acceptance' ? activeShipment.driverName : primaryVeh.driverName,
          driverPhone: activeShipment.driverPhone || primaryVeh.driverPhone,
        },
        currentLocation: activeShipment.currentLocation,
        primaryRoute: PREVIEW_ROUTES[0],
        alternativeRoute: PREVIEW_ROUTES[1],
        routes: PREVIEW_ROUTES,
        selectedRouteIndex: activeShipment.selectedRouteIndex || 0,
        isLocked: activeShipment.isLocked || false,
        deliveryOtp: activeShipment.deliveryOtp,
        coldChain: activeShipment.coldChain,
        route: {
          totalDistanceKm: activeShipment.totalDistanceKm,
          remainingDistanceKm: 41.2,
          etaMinutes: activeShipment.estimatedMinutes,
          geometry: {
            type: 'LineString',
            coordinates: demoCoordinates,
          },
        },
        stops: activeShipment.stops,
        milestonesHistory: [
          { status: 'ASSIGNED', recordedAt: new Date(Date.now() - 3600000).toISOString(), notes: `Assigned to ${activeShipment.driverName}` },
          { status: 'PICKUP', recordedAt: new Date(Date.now() - 1800000).toISOString(), notes: 'Loaded at Manchar and Khed' },
          { status: 'TRANSIT', recordedAt: new Date(Date.now() - 600000).toISOString(), notes: 'En route to Hadapsar' },
        ],
      };
    };

    const preview = previewCall(buildFallbackTracking);
    if (preview) return preview;

    // Try live backend API for assigned shipments
    if (shipmentId) {
      try {
        const res = await api.get(`/logistics/shipments/${shipmentId}/tracking`);
        if (res.data?.data) {
          return res.data.data;
        }
      } catch (err) {
        console.warn('Real tracking query failed or shipment is not assigned:', err?.message);
      }
    }

    return buildFallbackTracking();
  },

  // Sourcing & Logistics optimization planning
  getLogisticsQuote: async (params) => {
    const preview = previewCall(() => ({
      distanceKm: 96.0,
      durationMinutes: 110,
      tollEstimateRs: 120,
      weightKg: params.weightKg || 10,
      isSharedLoad: (params.weightKg || 10) < 100,
      vehicle: {
        type: (params.weightKg || 10) < 100 ? 'Shared Ag-Logistics' : 'Tempo',
        capacityKg: (params.weightKg || 10) < 100 ? 100 : 1500,
        baseFare: (params.weightKg || 10) < 100 ? 80 : 500,
        perKmRate: (params.weightKg || 10) < 100 ? 3.5 : 18.0,
      },
      totalFreight: (params.weightKg || 10) < 100 ? 416 : 2228,
      effectiveRatePerKg: (params.weightKg || 10) < 100 ? 41.6 : 222.8,
      benchmark: {
        dedicatedTruckBaselineRs: 2228,
        savingsRs: 1812,
        savingsPercent: 81,
      },
    }));
    if (preview) return preview;
    const res = await api.post('/logistics/quote', params);
    return res.data.data;
  },

  planOrder: async (planRequest) => {
    const preview = previewCall(() => ({
      crop: planRequest.crop || 'Tomato',
      requestedQtyKg: planRequest.qtyKg || 2500,
      plans: [previewPlan],
    }));
    if (preview) return preview;
    const res = await api.post('/logistics/plan', planRequest);
    return res.data.data;
  },

  // Create shipment from confirmed order
  createShipment: async (orderId, planData = null) => {
    const payload = planData || {};
    const trackingNumber = `SV-SHP-2026-${String(Math.floor(103 + Math.random() * 890)).padStart(4, '0')}`;
    const newShipment = {
      id: `shp_${Date.now()}`,
      orderId,
      trackingNumber,
      status: 'IN_TRANSIT', // Active procurement is live immediately
      sourcingMode: payload.sourcingMode || 'CLUSTERED',
      totalWeightKg: payload.totalWeightKg || 1500,
      totalDistanceKm: payload.distanceKm || (payload.sourcingMode === 'BULK' ? 38.5 : 44.5),
      driverPayoutRs: payload.driverPayoutRs || (payload.sourcingMode === 'BULK' ? 1184 : 1442),
      isSharedLoad: Boolean(payload.isSharedLoad),
      hubConsolidated: Boolean(payload.hubConsolidated),
      vehicleNumber: 'MH-14-AZ-7434',
      driverName: 'Kailash Jadhav',
      driverPhone: '+919822099881',
      vehicleId: 'veh_patil_7434',
      stops: payload.stops && payload.stops.length > 0 ? payload.stops : (payload.sourcingMode === 'BULK' ? [
        { id: 's1', sequence: 1, stopName: 'Farmer Ramesh Kulkarni (Manchar Farm Gate)', latitude: 18.9880, longitude: 73.9400, quantityKg: payload.totalWeightKg || 1500, status: 'PENDING', stopType: 'PICKUP' },
        { id: 's2', sequence: 2, stopName: 'Buyer Fulfillment Terminal (Hadapsar)', latitude: 18.5089, longitude: 73.9260, quantityKg: payload.totalWeightKg || 1500, status: 'PENDING', stopType: 'DELIVERY' },
      ] : [
        { id: 's1', sequence: 1, stopName: 'Stop 1: Ramesh Kulkarni (Manchar Gate)', latitude: 18.9880, longitude: 73.9400, quantityKg: Math.round((payload.totalWeightKg || 1500) * 0.6), status: 'PENDING', stopType: 'PICKUP' },
        { id: 's2', sequence: 2, stopName: 'Stop 2: Suresh Bhor (Khed Gate)', latitude: 18.8470, longitude: 73.9100, quantityKg: Math.round((payload.totalWeightKg || 1500) * 0.4), status: 'PENDING', stopType: 'PICKUP' },
        { id: 's3', sequence: 3, stopName: 'Stop 3: Buyer Fulfillment Terminal (Hadapsar)', latitude: 18.5089, longitude: 73.9260, quantityKg: payload.totalWeightKg || 1500, status: 'PENDING', stopType: 'DELIVERY' },
      ]),
      createdAt: new Date().toISOString(),
    };

    const stored = getStoredShipments() || [];
    stored.unshift(newShipment);
    saveStoredShipments(stored);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('sasyavahini:shipment_created', { detail: newShipment })
      );
    }

    try {
      await api.post('/logistics/shipments', { orderId, planData });
    } catch {}

    return newShipment;
  },

  // Paginated list of shipments strictly scoped to the logged-in transporter's vehicles
  getShipments: async (params = {}) => {
    const getPreviewList = () => {
      const stored = getStoredShipments();
      const activeData = getActiveData();
      const userVehicleNumbers = new Set((activeData.vehicles || []).map((v) => (v.vehicleNumber || '').toUpperCase()));
      const userVehicleIds = new Set((activeData.vehicles || []).map((v) => v.id));

      const baseShipment = getActiveShipment();
      const defaultList = [baseShipment];
      const all = stored && stored.length > 0 ? stored : defaultList;

      const scoped = all.filter((s) => {
        if (!s.vehicleNumber && !s.vehicleId) return false;
        const vNumMatch = s.vehicleNumber && userVehicleNumbers.has(s.vehicleNumber.toUpperCase());
        const vIdMatch = s.vehicleId && userVehicleIds.has(s.vehicleId);
        return vNumMatch || vIdMatch || s.id === baseShipment.id;
      });

      const filtered = params.status && params.status !== 'ALL'
        ? scoped.filter((s) => (s.status || '').toUpperCase() === params.status.toUpperCase())
        : scoped;

      return {
        shipments: filtered,
        meta: { total: filtered.length, page: 1, limit: params.limit || 10 },
      };
    };

    const preview = previewCall(getPreviewList);
    if (preview) return preview;

    try {
      const res = await api.get('/logistics/shipments', { params });
      if (res.data?.data && Array.isArray(res.data.data)) {
        return {
          shipments: res.data.data,
          meta: res.data.meta || { total: res.data.data.length, page: 1, limit: params.limit || 10 },
        };
      }
    } catch (err) {
      // fallback to multi-tenant scoped list
    }

    return getPreviewList();
  },

  // Single shipment detail
  getShipmentById: async (shipmentId) => {
    const preview = previewCall(() => getActiveShipment());
    if (preview) return preview;
    const res = await api.get(`/logistics/shipments/${shipmentId}`);
    return res.data.data;
  },

  resolveShipmentId: async (requestedId) => {
    const preview = previewCall(() => getActiveShipment());
    if (preview) return preview.id || preview.trackingNumber;

    if (requestedId) {
      try {
        await logisticsApi.getShipmentById(requestedId);
        return requestedId;
      } catch (err) {
        if (err.response?.status !== 404) throw err;
      }
    }

    const result = await logisticsApi.getShipments({ limit: 50 });
    const shipments = result?.shipments || [];
    const matching = shipments.find(
      (shipment) => shipment.id === requestedId || shipment.trackingNumber === requestedId,
    );
    const active = matching || shipments.find((shipment) => shipment.status !== 'DELIVERED') || shipments[0];
    if (!active?.id && !active?.trackingNumber) {
      throw new Error('No shipment is available for logistics tracking');
    }
    return active.id || active.trackingNumber;
  },

  getShipmentDetailsForNavigation: async (shipmentId) => {
    const resolvedId = await logisticsApi.resolveShipmentId(shipmentId);
    return logisticsApi.getShipmentById(resolvedId);
  },

  // List fleet vehicles — strictly scoped to the active partner/organization persona
  getVehicles: async (params = {}) => {
    const preview = previewCall(() => {
      const activeData = getActiveData();
      return [...activeData.vehicles];
    });
    if (preview) return preview;
    const res = await api.get('/logistics/vehicles', { params });
    return res.data.data;
  },

  // Register new commercial vehicle with verified specifications & documents
  createVehicle: async (vehiclePayload) => {
    const preview = previewCall(() => {
      const activeData = getActiveData();
      const newVeh = {
        id: `veh_user_${Date.now()}`,
        vehicleNumber: vehiclePayload.vehicleNumber || `MH-14-AZ-${Math.floor(1000 + Math.random() * 9000)}`,
        make: vehiclePayload.make || 'Tata',
        model: vehiclePayload.model || 'Intra V30',
        vehicleType: vehiclePayload.vehicleType || 'Mini-Truck',
        manufacturingYear: parseInt(vehiclePayload.manufacturingYear, 10) || 2023,
        category: vehiclePayload.category || 'SCV',
        fuelType: vehiclePayload.fuelType || 'DIESEL',
        capacityKg: parseFloat(vehiclePayload.capacityKg) || 1500,
        mileageKmpl: parseFloat(vehiclePayload.mileageKmpl) || 14.5,
        dimensions: vehiclePayload.dimensions || '9ft x 5.5ft x 5.5ft',
        baseHub: vehiclePayload.baseHub || 'Pune Agri Zone',
        hubName: vehiclePayload.baseHub || 'Pune Agri Zone',
        driverName: vehiclePayload.driverName || activeData.profile.ownerName || 'Kailash Jadhav',
        driverPhone: vehiclePayload.driverPhone || activeData.profile.phone || '+919822099881',
        isRefrigerated: Boolean(vehiclePayload.isRefrigerated),
        minTempC: vehiclePayload.minTempC ? parseFloat(vehiclePayload.minTempC) : null,
        maxTempC: vehiclePayload.maxTempC ? parseFloat(vehiclePayload.maxTempC) : null,
        status: 'AVAILABLE',
        verificationStatus: 'PENDING',
        rcVerified: false,
        insuranceVerified: false,
        fitnessVerified: false,
        permitVerified: false,
        pucVerified: false,
        taxVerified: false,
        documents: (vehiclePayload.documents || []).length > 0
          ? vehiclePayload.documents.map((d) => ({
              id: `doc_${Date.now()}_${d.docType}`,
              docType: d.docType,
              docNumber: d.docNumber,
              expiryDate: d.expiryDate || '2028-12-31',
              verificationStatus: 'PENDING',
              fileUrl: d.fileUrl || 'https://storage.sasyavahini.gov.in/docs/sample.pdf',
            }))
          : makeStatutoryDocs(vehiclePayload.vehicleNumber || 'MH14', vehiclePayload.category),
      };
      activeData.vehicles.unshift(newVeh);
      return newVeh;
    });
    if (preview) return preview;
    const res = await api.post('/logistics/vehicles', vehiclePayload);
    return res.data.data;
  },

  // Upload or replace a statutory vehicle document (RC, Insurance, Fitness, Permit, PUC, Road Tax)
  uploadVehicleDocument: async (vehicleId, documentPayload) => {
    const preview = previewCall(() => {
      const activeData = getActiveData();
      const veh = activeData.vehicles.find((v) => v.id === vehicleId) || activeData.vehicles[0];
      if (veh) {
        if (!veh.documents) veh.documents = [];
        const existingIdx = veh.documents.findIndex((d) => d.docType === documentPayload.docType);
        const docObj = {
          id: existingIdx >= 0 ? veh.documents[existingIdx].id : `doc_${Date.now()}_${documentPayload.docType}`,
          docType: documentPayload.docType,
          docNumber: documentPayload.docNumber || `${veh.vehicleNumber}-${documentPayload.docType}`,
          expiryDate: documentPayload.expiryDate || '2028-12-31',
          fileUrl: documentPayload.fileUrl || 'https://storage.sasyavahini.gov.in/docs/sample.pdf',
          verificationStatus: 'PENDING',
          adminRemarks: 'Re-uploaded by partner. Pending DoCA regulatory review.',
        };
        if (existingIdx >= 0) {
          veh.documents[existingIdx] = docObj;
        } else {
          veh.documents.push(docObj);
        }
        veh.verificationStatus = 'PENDING';
        veh.adminRemarks = 'Document re-uploaded. Queued for DoCA officer verification.';
        return { ...veh };
      }
      return null;
    });
    if (preview) return preview;
    const res = await api.post(`/logistics/vehicles/${vehicleId}/documents`, documentPayload);
    return res.data.data;
  },

  // Detailed vehicle specifications & documents
  getVehicleDetail: async (vehicleId) => {
    const preview = previewCall(() => {
      const activeData = getActiveData();
      return activeData.vehicles.find((v) => v.id === vehicleId) || activeData.vehicles[0];
    });
    if (preview) return preview;
    const res = await api.get(`/logistics/vehicles/${vehicleId}`);
    return res.data.data;
  },

  // DoCA Admin Verification Queue for pending partners, drivers, and vehicles
  getAdminVerificationQueue: async () => {
    const preview = previewCall(() => ({
      stats: { pendingVehiclesCount: 1, verifiedVehiclesCount: 4, rejectedVehiclesCount: 0, pendingPartnersCount: 1, totalPartnersCount: 3 },
      pendingVehicles: [PERSONA_DATA.INDIVIDUAL_DRIVER.vehicles[0]],
      pendingPartners: [PERSONA_DATA.INDIVIDUAL_DRIVER.profile],
      allPartners: Object.values(PERSONA_DATA).map((p) => p.profile),
    }));
    if (preview) return preview;
    const res = await api.get('/logistics/admin/verification-queue');
    return res.data.data;
  },

  // Verify or reject vehicle (Self-verify in portal or admin)
  verifyVehicle: async (vehicleId, payload = { status: 'VERIFIED' }) => {
    const preview = previewCall(() => {
      const activeData = getActiveData();
      const veh = activeData.vehicles.find((v) => v.id === vehicleId) || activeData.vehicles[0];
      if (veh) {
        veh.verificationStatus = payload.status || 'VERIFIED';
        veh.adminRemarks = payload.adminRemarks || 'Verified at Logistics Portal';
        veh.rejectionReason = payload.rejectionReason || null;
        return { ...veh };
      }
      return { success: true };
    });
    if (preview) return preview;
    try {
      const res = await api.patch(`/logistics/vehicles/${vehicleId}/verify`, payload);
      return res.data.data;
    } catch {
      const res = await api.patch(`/logistics/admin/vehicles/${vehicleId}/verify`, payload);
      return res.data.data;
    }
  },

  // Verify or reject driver / partner profile
  verifyDriver: async (profileId, payload = { status: 'VERIFIED' }) => {
    const preview = previewCall(() => ({ success: true, profileId, ...payload }));
    if (preview) return preview;
    try {
      const res = await api.patch(`/logistics/admin/drivers/${profileId}/verify`, payload);
      return res.data.data;
    } catch {
      const res = await api.patch('/logistics/profile/verify', payload);
      return res.data.data;
    }
  },

  // Direct Self-Verify for transport partner profile in Logistics Portal
  selfVerifyProfile: async () => {
    const preview = previewCall(() => {
      const activeData = getActiveData();
      if (activeData.profile) {
        activeData.profile.verificationStatus = 'VERIFIED';
      }
      return { success: true, verificationStatus: 'VERIFIED' };
    });
    if (preview) return preview;
    const res = await api.patch('/logistics/profile/verify', { status: 'VERIFIED' });
    return res.data.data;
  },

  // Verify or reject single vehicle document
  verifyDocument: async (docId, payload = { status: 'VERIFIED' }) => {
    const preview = previewCall(() => ({ success: true, docId, ...payload }));
    if (preview) return preview;
    try {
      const res = await api.patch(`/logistics/documents/${docId}/verify`, payload);
      return res.data.data;
    } catch {
      const res = await api.patch(`/logistics/admin/documents/${docId}/verify`, payload);
      return res.data.data;
    }
  },

  // Get 3 comparative route options for a shipment leg
  getLegRouteOptions: async (legId) => {
    const preview = previewCall(() => {
      const activeShipment = getActiveShipment();
      return {
        legId: legId || 'leg_demo_101',
        selectedRouteIndex: activeShipment.selectedRouteIndex || 0,
        isLocked: activeShipment.isLocked || false,
        routes: PREVIEW_ROUTES,
        isEstimated: false,
      };
    });
    if (preview) return preview;
    const res = await api.get(`/logistics/legs/${legId}/route-options`);
    return res.data.data;
  },

  // Lock selected route on a leg with optional deviation reason
  selectLegRoute: async (legId, payload) => {
    const cleanPayload = {
      selectedRouteIndex: Number(payload.selectedRouteIndex),
    };
    if (payload.deviationReason) {
      cleanPayload.deviationReason = payload.deviationReason;
    }
    const preview = previewCall(() => {
      const activeShipment = getActiveShipment();
      activeShipment.selectedRouteIndex = cleanPayload.selectedRouteIndex;
      activeShipment.isLocked = true;
      return {
        success: true,
        legId: legId || 'leg_demo_101',
        selectedRouteIndex: cleanPayload.selectedRouteIndex,
        isLocked: true,
        routeLockedAt: new Date().toISOString(),
        deviationReason: cleanPayload.deviationReason || null,
      };
    });
    if (preview) return preview;
    const res = await api.post(`/logistics/legs/${legId}/select-route`, cleanPayload);
    return res.data.data;
  },

  // Verify farmer 4-digit Pickup OTP at farm gate (confirms pickup, clears payment, unlocks Start Transit)
  verifyPickupOtp: async (shipmentId, payload) => {
    const preview = previewCall(() => {
      const active = getActiveShipment(shipmentId);
      const expected = active.pickupOtp || '7391';
      if (String(payload?.otp || '').trim() !== String(expected)) {
        throw new Error(`Invalid Pickup OTP. For demo preview use ${expected}.`);
      }
      const stored = getStoredShipments() || [active];
      const idx = stored.findIndex((s) => s.id === active.id || s.trackingNumber === active.trackingNumber);
      if (idx >= 0) {
        stored[idx] = {
          ...stored[idx],
          status: 'PICKUP',
          paymentCleared: true,
          escrowStatus: 'PICKUP_RELEASED',
          pickupOtpVerifiedAt: new Date().toISOString(),
          stops: (stored[idx].stops || []).map((st) =>
            st.stopType === 'PICKUP' ? { ...st, status: 'COMPLETED' } : st
          ),
        };
        saveStoredShipments(stored);
      }
      return {
        pickupVerified: true,
        status: 'PICKUP',
        paymentCleared: true,
        escrowStatus: 'PICKUP_RELEASED',
        canStartTransit: true,
        verifiedAt: new Date().toISOString(),
      };
    });
    if (preview) return preview;
    const res = await api.post(`/logistics/shipments/${shipmentId}/verify-pickup-otp`, payload);
    return res.data.data;
  },

  // Verify buyer delivery OTP
  verifyDeliveryOtp: async (shipmentId, otp) => {
    const preview = previewCall(() => {
      const activeShipment = getActiveShipment(shipmentId);
      if (String(otp).trim() !== String(activeShipment.deliveryOtp)) {
        throw new Error(`Invalid delivery OTP. For demo preview use ${activeShipment.deliveryOtp}.`);
      }
      const stored = getStoredShipments() || [activeShipment];
      const idx = stored.findIndex((s) => s.id === activeShipment.id || s.trackingNumber === activeShipment.trackingNumber);
      if (idx >= 0) {
        stored[idx] = {
          ...stored[idx],
          status: 'DELIVERED',
          escrowStatus: 'COMPLETED',
          deliveredAt: new Date().toISOString(),
          stops: (stored[idx].stops || []).map((st) => ({ ...st, status: 'COMPLETED' })),
        };
        saveStoredShipments(stored);
      }
      return {
        verified: true,
        status: 'DELIVERED',
        escrowStatus: 'COMPLETED',
        deliveredAt: new Date().toISOString(),
      };
    });
    if (preview) return preview;
    const res = await api.post(`/logistics/shipments/${shipmentId}/verify-delivery-otp`, { otp });
    return res.data.data;
  },

  // Toggle Online / Available status for trips (enforces Admin KYC gate)
  toggleVehicleAvailability: async (vehicleId, payload) => {
    const preview = previewCall(() => {
      const activeData = getActiveData();
      const veh = activeData.vehicles.find((v) => v.id === vehicleId);
      if (veh) {
        veh.isOnline = Boolean(payload.isOnline);
        if (payload.currentLatitude != null) veh.currentLatitude = payload.currentLatitude;
        if (payload.currentLongitude != null) veh.currentLongitude = payload.currentLongitude;
        if (payload.perKmRate != null) veh.perKmRate = payload.perKmRate;
      }
      return veh || { id: vehicleId, ...payload };
    });
    if (preview) return preview;
    const res = await api.patch(`/logistics/vehicles/${vehicleId}/availability`, payload);
    return res.data.data;
  },

  // Query live online & verified vehicles nearest to a pickup point
  getAvailableOnlineVehicles: async (params = {}) => {
    const preview = previewCall(() => getActiveData().vehicles.filter((v) => v.isOnline !== false));
    if (preview) return preview;
    const res = await api.get('/logistics/available-vehicles', { params });
    return res.data.data;
  },

  // Read Admin PlatformConfig rate card & spoilage thresholds
  getPlatformRateCard: async () => {
    const preview = previewCall(() => ({
      baseFreightRatePerKm: 18.0,
      platformFeePercent: 2.0,
      maxFpoCommissionPercent: 5.0,
      spoilageTempThresholdC: 18.0,
    }));
    if (preview) return preview;
    const res = await api.get('/logistics/rate-card');
    return res.data.data;
  },

  // Cold-chain IoT Telemetry (Temp °C, Humidity %, Ethylene ppm)
  recordColdChainTelemetry: async (shipmentId, payload) => {
    const preview = previewCall(() => ({
      id: `ping_${Date.now()}`,
      shipmentId,
      ...payload,
      spoilageAlert: Number(payload.temperatureC) > 18,
      recordedAt: new Date().toISOString(),
    }));
    if (preview) return preview;
    const res = await api.post(`/logistics/shipments/${shipmentId}/telemetry`, payload);
    return res.data.data;
  },

  getColdChainTelemetry: async (shipmentId) => {
    const preview = previewCall(() => ({
      shipmentId,
      thresholdTempC: 18.0,
      current: { temperatureC: 13.8, humidityPercent: 72, ethylenePpm: 1.4, spoilageAlert: false },
      history: [],
    }));
    if (preview) return preview;
    const res = await api.get(`/logistics/shipments/${shipmentId}/telemetry`);
    return res.data.data;
  },

  // Raise DisputeTicket ("Report Gate / Delivery Issue")
  createDisputeTicket: async (payload) => {
    const preview = previewCall(() => ({
      id: `dsp_${Date.now()}`,
      ...payload,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    }));
    if (preview) return preview;
    const res = await api.post('/logistics/disputes', payload);
    return res.data.data;
  },

  getDisputeTickets: async () => {
    const preview = previewCall(() => []);
    if (preview) return preview;
    const res = await api.get('/logistics/disputes');
    return res.data.data;
  },

  // Driver GPS ping telemetry
  updateVehicleLocation: async (vehicleId, locationPayload) => {
    const preview = previewCall(() => ({ success: true, vehicleId, ...locationPayload }));
    if (preview) return preview;
    const res = await api.post(`/logistics/vehicles/${vehicleId}/location`, locationPayload);
    return res.data.data;
  },

  // Map visualization coordinates and route geometry for an order
  getOrderMap: async (orderId) => {
    const preview = previewCall(() => {
      const activeShipment = getActiveShipment();
      return {
        orderId,
        shipment: activeShipment,
        routeGeometry: activeShipment.routeGeometry,
      };
    });
    if (preview) return preview;
    const res = await api.get(`/logistics/map/${orderId}`);
    return res.data.data;
  },

  // CVRP Optimization Impact analytics
  getSavingsAnalytics: async () => {
    const preview = previewCall(() => getSavingsForActiveData());
    if (preview) return preview;
    const res = await api.get('/logistics/analytics/savings');
    return res.data.data;
  },

  // Get logged-in transport partner's profile and KYC credentials
  getProfile: async () => {
    const preview = previewCall(() => {
      const activeData = getActiveData();
      const storedUser = getStoredUser();
      const vList = activeData.vehicles;
      const userName = storedUser?.name || activeData.profile.ownerName || 'Transporter Partner';
      const userEmail = storedUser?.email || activeData.profile.email;
      return {
        ...activeData.profile,
        ownerName: userName,
        companyName: activeData.profile.partnerType === 'FLEET_OPERATOR' ? (activeData.profile.companyName || `${userName} Logistics`) : `${userName} Logistics`,
        email: userEmail,
        vehicles: [...vList],
        stats: {
          totalVehicles: vList.length,
          verifiedVehicles: vList.filter((v) => v.verificationStatus === 'VERIFIED').length,
          pendingVehicles: vList.filter((v) => v.verificationStatus === 'PENDING').length,
          rejectedVehicles: vList.filter((v) => v.verificationStatus === 'REJECTED').length,
        },
      };
    });
    if (preview) return preview;
    const res = await api.get('/logistics/profile');
    return res.data.data;
  },

  // Update transport partner's profile / organization details
  updateProfile: async (payload) => {
    const preview = previewCall(() => {
      const activeData = getActiveData();
      Object.assign(activeData.profile, payload);
      return { ...activeData.profile };
    });
    if (preview) return preview;
    const res = await api.put('/logistics/profile', payload);
    return res.data.data;
  },
};

logisticsApi.PREVIEW_ROUTES = PREVIEW_ROUTES;

export default logisticsApi;
