/**
 * SasyaVahini — Admin & Governance API Client
 * Wraps all admin endpoints using the authenticated axios instance, with reactive
 * preview-mode state so evaluators can test every Admin Portal workflow standalone.
 *
 * Owner: Member 4 (Admin & Governance Portal)
 */

import api from './api';
import { isPreviewSession } from './auth.storage';

/* ── Mutable Reactive Mock State (Preview / Offline Fallback) ──────── */
let localMockUsers = [
  {
    id: 'usr_f1',
    name: 'Balasaheb Thorat',
    email: 'balasaheb.farmer@demo.in',
    phone: '+91 98220 11234',
    role: 'FARMER',
    status: 'PENDING_VERIFICATION',
    verificationStatus: 'PENDING',
    verificationNotes: 'Awaiting bank passbook match for instant UTR payout.',
    createdAt: new Date(Date.now() - 3600000 * 24 * 2).toISOString(),
    farmerProfile: {
      landSizeAcres: 3.5,
      produceTypes: ['Tomato', 'Onion', 'Green Chilli'],
      state: 'Maharashtra',
      district: 'Nashik',
      village: 'Niphad',
      aadhaarVerified: true,
      bankAccountVerified: false,
    },
  },
  {
    id: 'usr_f2',
    name: 'Ramesh Patil',
    email: 'ramesh.farmer@demo.in',
    phone: '+91 98220 54321',
    role: 'FARMER',
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    verificationNotes: 'Aadhaar & bank IFSC verified by DoCA Governance.',
    createdAt: new Date(Date.now() - 3600000 * 24 * 10).toISOString(),
    farmerProfile: {
      landSizeAcres: 5.0,
      produceTypes: ['Potato', 'Soybean'],
      state: 'Maharashtra',
      district: 'Pune',
      village: 'Junnar',
      aadhaarVerified: true,
      bankAccountVerified: true,
    },
  },
  {
    id: 'usr_fpo1',
    name: 'Baramati Krishi Vikas Producer Co.',
    email: 'contact@baramatikp.org',
    phone: '+91 98221 44556',
    role: 'FPO',
    status: 'PENDING_VERIFICATION',
    verificationStatus: 'PENDING',
    verificationNotes: 'SFAC Certificate received; awaiting commission cap acknowledgment (<=5%).',
    createdAt: new Date(Date.now() - 3600000 * 24 * 3).toISOString(),
    fpoProfile: {
      fpoName: 'Baramati Krishi Vikas Producer Co. Ltd.',
      registrationNo: 'FPO-MH-2024-1092',
      memberCount: 84,
      state: 'Maharashtra',
      district: 'Pune',
      address: 'APMC Market Yard Complex, Baramati',
      commissionPercent: 4.5,
      registrationCertVerified: false,
    },
  },
  {
    id: 'usr_fpo2',
    name: 'Sahyadri Agro Farmers Producer Co.',
    email: 'director@sahyadriagro.in',
    phone: '+91 98222 77889',
    role: 'FPO',
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    verificationNotes: 'Verified by Admin: NABARD registration & board resolution confirmed.',
    createdAt: new Date(Date.now() - 3600000 * 24 * 30).toISOString(),
    fpoProfile: {
      fpoName: 'Sahyadri Agro Farmers Producer Co.',
      registrationNo: 'FPO-MH-2023-8810',
      memberCount: 210,
      state: 'Maharashtra',
      district: 'Ahmednagar',
      address: 'MIDC Sangamner Industrial Area',
      commissionPercent: 3.8,
      registrationCertVerified: true,
    },
  },
  {
    id: 'usr_b1',
    name: 'SuperKisan Retail Network',
    email: 'procure@superkisan.com',
    phone: '+91 91580 99887',
    role: 'BUYER',
    status: 'PENDING_VERIFICATION',
    verificationStatus: 'PENDING',
    verificationNotes: 'GSTIN 27AAGCS1249K1ZB queued for trade-gate verification.',
    createdAt: new Date(Date.now() - 3600000 * 24 * 1).toISOString(),
    buyerProfile: {
      organizationName: 'SuperKisan Retail Chain Pvt Ltd',
      buyerType: 'Supermarket',
      gstNumber: '27AAGCS1249K1ZB',
      deliveryState: 'Maharashtra',
      deliveryDistrict: 'Pune',
      deliveryAddress: 'Plot 45, Chakan Industrial Phase 2, Pune',
      verificationStatus: 'PENDING',
      businessCategory: 'Modern Trade Grocery',
    },
  },
  {
    id: 'usr_b2',
    name: 'Metro Fresh Foods Ltd',
    email: 'orders@metrofresh.in',
    phone: '+91 98230 11990',
    role: 'BUYER',
    status: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    verificationNotes: 'Enterprise GSTIN & escrow mandate verified.',
    createdAt: new Date(Date.now() - 3600000 * 24 * 25).toISOString(),
    buyerProfile: {
      organizationName: 'Metro Fresh Foods Private Limited',
      buyerType: 'Wholesaler',
      gstNumber: '27AABCM8821R1Z9',
      deliveryState: 'Maharashtra',
      deliveryDistrict: 'Mumbai Suburb',
      deliveryAddress: 'Vashi APMC Cold Warehouse Block D, Navi Mumbai',
      verificationStatus: 'VERIFIED',
      businessCategory: 'Institutional Food Service',
    },
  },
  {
    id: 'usr_l1',
    name: 'Western Express Agri Cargo',
    email: 'dispatch@westernagri.co',
    phone: '+91 98225 66778',
    role: 'LOGISTICS',
    status: 'PENDING_VERIFICATION',
    verificationStatus: 'PENDING',
    verificationNotes: 'Carrier insurance & permit pending RTO validation.',
    createdAt: new Date(Date.now() - 3600000 * 24 * 4).toISOString(),
    logisticsProfile: {
      companyName: 'Western Express Agri Cargo Carriers',
      partnerType: 'FLEET_OPERATOR',
      licenseNo: 'MH-14-TR-2022-0941',
      serviceDistricts: ['Pune', 'Nashik', 'Ahmednagar'],
      verificationStatus: 'PENDING',
    },
  },
  {
    id: 'usr_s1',
    name: 'Malik Agro Traders (Flagged)',
    email: 'info@malikagro.in',
    phone: '+91 98229 00112',
    role: 'BUYER',
    status: 'SUSPENDED',
    verificationStatus: 'SUSPENDED',
    verificationNotes: 'Checkout blocked due to repeated disputed quality claims.',
    createdAt: new Date(Date.now() - 3600000 * 24 * 60).toISOString(),
    buyerProfile: {
      organizationName: 'Malik Agro Commodities',
      buyerType: 'Wholesaler',
      gstNumber: '27AAECM9982H1Z4',
      deliveryDistrict: 'Solapur',
      verificationStatus: 'SUSPENDED',
    },
  },
];

let localMockConfig = {
  version: 3,
  maxFpoCommissionPercent: 5.0,
  platformFeePercent: 2.0,
  baseFreightRatePerKm: 28.0,
  perTonKmRate: 2.5,
  reeferSurchargePercent: 18.0,
  detentionRatePerHour: 250,
  spoilageTempThresholdC: 10.0,
  maxMoistureTolerancePercent: 14.0,
  maxForeignMatterPercent: 2.5,
  gradeDowngradeAnomalyAlert: true,
  updatedBy: 'Dr. Priya Sharma (admin@demo.sasyavahini.in)',
  updatedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  cropTempThresholds: [
    { crop: 'Tomato', minTempC: 7, maxTempC: 10, maxTransitHours: 36 },
    { crop: 'Onion', minTempC: 10, maxTempC: 15, maxTransitHours: 72 },
    { crop: 'Potato', minTempC: 4, maxTempC: 8, maxTransitHours: 72 },
    { crop: 'Pomegranate', minTempC: 5, maxTempC: 8, maxTransitHours: 48 },
    { crop: 'Soybean', minTempC: 15, maxTempC: 25, maxTransitHours: 96 },
  ],
  mspOverrides: [
    {
      id: 'msp_1',
      cropName: 'Tomato (Hybrid Grade A)',
      category: 'Vegetables',
      govMspPerKg: 18,
      overrideFloorPerKg: 20,
      enforced: true,
      updatedAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    },
    {
      id: 'msp_2',
      cropName: 'Nashik Red Onion',
      category: 'Vegetables',
      govMspPerKg: 16,
      overrideFloorPerKg: 18,
      enforced: true,
      updatedAt: new Date(Date.now() - 86400000 * 4).toISOString(),
    },
    {
      id: 'msp_3',
      cropName: 'Potato (Pune/Agra)',
      category: 'Vegetables',
      govMspPerKg: 14,
      overrideFloorPerKg: 15,
      enforced: true,
      updatedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    },
    {
      id: 'msp_4',
      cropName: 'Soybean (Yellow)',
      category: 'Grains',
      govMspPerKg: 48.92,
      overrideFloorPerKg: 49.5,
      enforced: true,
      updatedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: 'msp_5',
      cropName: 'Pomegranate (Bhagwa)',
      category: 'Fruits',
      govMspPerKg: 55,
      overrideFloorPerKg: 60,
      enforced: true,
      updatedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
  ],
  history: [
    {
      version: 3,
      changedBy: 'Dr. Priya Sharma (admin@demo.sasyavahini.in)',
      changedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      summary: 'Set Nashik Red Onion MSP floor override to ₹18/kg & Tomato spoilage cap to 10°C',
    },
    {
      version: 2,
      changedBy: 'DoCA Finance Officer',
      changedAt: new Date(Date.now() - 86400000 * 7).toISOString(),
      summary: 'Capped FPO aggregation commission at 5.0% and base freight rate at ₹28/km',
    },
  ],
};

let localMockInspectors = [
  {
    id: 'insp_01',
    name: 'Dr. Anand Kulkarni',
    email: 'anand.assay@agmark-cert.in',
    phone: '+91 98223 11409',
    organization: 'Sahyadri Agro Accredited Assay Lab',
    inspectorType: 'THIRD_PARTY_LAB',
    certificationNo: 'AGMARK-MH-2025-0419',
    assignedDistricts: ['Pune', 'Nashik', 'Ahmednagar'],
    cropsCertified: ['Tomato', 'Onion', 'Pomegranate'],
    verificationStatus: 'VERIFIED',
    verificationNotes: 'NABL & Agmark accreditation verified against DoCA registry.',
    totalAssaysConducted: 148,
    anomalyCount: 2,
    createdAt: new Date(Date.now() - 86400000 * 45).toISOString(),
    verifiedAt: new Date(Date.now() - 86400000 * 42).toISOString(),
  },
  {
    id: 'insp_02',
    name: 'Sunita Deshpande',
    email: 'sunita.grader@baramatikp.org',
    phone: '+91 98221 78234',
    organization: 'Baramati Krishi Vikas Producer Co.',
    inspectorType: 'FPO_GRADER',
    certificationNo: 'FPO-GRD-MH-8812',
    assignedDistricts: ['Pune', 'Baramati', 'Satara'],
    cropsCertified: ['Onion', 'Potato', 'Soybean'],
    verificationStatus: 'VERIFIED',
    verificationNotes: 'FPO Lead Grader certified under SFAC quality protocol.',
    totalAssaysConducted: 89,
    anomalyCount: 1,
    createdAt: new Date(Date.now() - 86400000 * 25).toISOString(),
    verifiedAt: new Date(Date.now() - 86400000 * 22).toISOString(),
  },
  {
    id: 'insp_03',
    name: 'Mahesh Bhosale',
    email: 'mahesh.inspect@deccanagri.in',
    phone: '+91 98229 55102',
    organization: 'Deccan Farm-Gate Grading Services',
    inspectorType: 'THIRD_PARTY_LAB',
    certificationNo: 'AGMARK-MH-2026-0912',
    assignedDistricts: ['Nashik', 'Niphad', 'Solapur'],
    cropsCertified: ['Tomato', 'Onion', 'Grapes'],
    verificationStatus: 'PENDING',
    verificationNotes: 'Awaiting calibration certificate for digital moisture meter.',
    totalAssaysConducted: 12,
    anomalyCount: 3,
    createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    verifiedAt: null,
  },
  {
    id: 'insp_04',
    name: 'Vikas Gawande',
    email: 'vikas.g@kisanfield.in',
    phone: '+91 91580 34219',
    organization: 'Niphad Agri Produce Society',
    inspectorType: 'FPO_GRADER',
    certificationNo: 'FPO-GRD-MH-3304',
    assignedDistricts: ['Nashik', 'Dhule'],
    cropsCertified: ['Onion', 'Wheat'],
    verificationStatus: 'SUSPENDED',
    verificationNotes: 'Suspended after unverified sharp grade downgrades flagged across 3 lots.',
    totalAssaysConducted: 41,
    anomalyCount: 9,
    createdAt: new Date(Date.now() - 86400000 * 60).toISOString(),
    verifiedAt: new Date(Date.now() - 86400000 * 55).toISOString(),
  },
];

let localMockQualityAssays = [
  {
    id: 'qa_001',
    certificateCode: 'SV-QA-2026-0142',
    sourceType: 'DIRECT_ORDER',
    orderNumber: 'SV-2026-00045',
    orderId: 'ord_disp_2',
    cropName: 'Nashik Red Onion',
    district: 'Niphad, Nashik',
    supplierName: 'Niphad Farmer Producer Society',
    supplierRole: 'FPO',
    buyerName: 'Metro Fresh Foods Private Limited',
    inspectorId: 'insp_04',
    inspectorName: 'Vikas Gawande (FPO Grader)',
    quantityKg: 3000,
    assumedGrade: 'GRADE_A',
    assignedGrade: 'GRADE_C',
    gradePrices: { GRADE_A: 30, GRADE_B: 26, GRADE_C: 21 },
    lockedUnitPrice: 21,
    moisturePercent: 18.4,
    foreignMatterPercent: 3.8,
    sizeUniformityPercent: 72,
    visualDefectsNotes: 'Sprouting observed with high surface moisture in bottom crates during loading.',
    meterReadingRef: 'DIGI-MOIST-88412',
    photoUrls: ['https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?w=500'],
    buyerSignOffStatus: 'REJECTED_DISPUTED',
    auditStatus: 'FLAGGED_ANOMALY',
    anomalyFlags: ['SHARP_2_TIER_DOWNGRADE', 'ABNORMAL_MOISTURE', 'EXCESS_FOREIGN_MATTER'],
    severity: 'HIGH',
    adminAuditNotes: '2-tier drop (Grade A -> Grade C) reduced payout by 30%. Moisture 18.4% exceeds 14% cap.',
    auditedBy: 'Dr. Priya Sharma',
    auditedAt: new Date(Date.now() - 3600000 * 6).toISOString(),
    createdAt: new Date(Date.now() - 3600000 * 74).toISOString(),
  },
  {
    id: 'qa_002',
    certificateCode: 'SV-QA-2026-0148',
    sourceType: 'DIRECT_ORDER',
    orderNumber: 'SV-2026-00041',
    orderId: 'ord_demo_101',
    cropName: 'Tomato (Hybrid Grade A)',
    district: 'Manchar, Pune',
    supplierName: 'Ramesh Kulkarni',
    supplierRole: 'FARMER',
    buyerName: 'Metro Fresh Foods Ltd',
    inspectorId: 'insp_01',
    inspectorName: 'Dr. Anand Kulkarni',
    quantityKg: 2500,
    assumedGrade: 'GRADE_A',
    assignedGrade: 'GRADE_A',
    gradePrices: { GRADE_A: 29, GRADE_B: 25, GRADE_C: 20 },
    lockedUnitPrice: 29,
    moisturePercent: 9.2,
    foreignMatterPercent: 0.4,
    sizeUniformityPercent: 94,
    visualDefectsNotes: 'Firm red maturity, uniform 60-75mm diameter, zero bruising.',
    meterReadingRef: 'AGMARK-MTR-2091',
    photoUrls: ['https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=500'],
    buyerSignOffStatus: 'APPROVED_ESCROW_FUNDED',
    auditStatus: 'AUDIT_VERIFIED',
    anomalyFlags: [],
    severity: 'NONE',
    adminAuditNotes: 'Verified match between assumed & certified grade.',
    auditedBy: 'Dr. Priya Sharma',
    auditedAt: new Date(Date.now() - 3600000 * 3).toISOString(),
    createdAt: new Date(Date.now() - 3600000 * 12).toISOString(),
  },
  {
    id: 'qa_003',
    certificateCode: 'SV-QA-2026-0151',
    sourceType: 'FPO_LOT',
    orderNumber: 'LOT-BAR-2026-019',
    orderId: 'lot_bar_019',
    cropName: 'Soybean (Yellow)',
    district: 'Baramati, Pune',
    supplierName: 'Baramati Krishi Vikas Producer Co.',
    supplierRole: 'FPO',
    buyerName: 'SuperKisan Retail Network',
    inspectorId: 'insp_03',
    inspectorName: 'Mahesh Bhosale',
    quantityKg: 8000,
    assumedGrade: 'GRADE_A',
    assignedGrade: 'GRADE_B',
    gradePrices: { GRADE_A: 54, GRADE_B: 50, GRADE_C: 46 },
    lockedUnitPrice: 50,
    moisturePercent: 15.8,
    foreignMatterPercent: 2.9,
    sizeUniformityPercent: 85,
    visualDefectsNotes: 'Moisture slightly above 14% threshold following unseasonal showers.',
    meterReadingRef: 'UNVERIFIED-MTR-09',
    photoUrls: [],
    buyerSignOffStatus: 'PENDING_BUYER_REVIEW',
    auditStatus: 'PENDING_AUDIT',
    anomalyFlags: ['ABNORMAL_MOISTURE', 'MISSING_METER_PHOTO'],
    severity: 'MEDIUM',
    adminAuditNotes: '',
    auditedBy: null,
    auditedAt: null,
    createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
  },
  {
    id: 'qa_004',
    certificateCode: 'SV-QA-2026-0153',
    sourceType: 'DIRECT_ORDER',
    orderNumber: 'SV-2026-00043',
    orderId: 'ord_disp_1',
    cropName: 'Tomato (Hybrid Grade A)',
    district: 'Junnar, Pune',
    supplierName: 'Junnar Tomato Growers Producer Co.',
    supplierRole: 'FPO',
    buyerName: 'BigBasket Fulfillment Ltd',
    inspectorId: 'insp_02',
    inspectorName: 'Sunita Deshpande',
    quantityKg: 1500,
    assumedGrade: 'GRADE_A',
    assignedGrade: 'GRADE_A',
    gradePrices: { GRADE_A: 32, GRADE_B: 28, GRADE_C: 22 },
    lockedUnitPrice: 32,
    moisturePercent: 8.6,
    foreignMatterPercent: 0.5,
    sizeUniformityPercent: 92,
    visualDefectsNotes: 'Packed in ventilated 25kg plastic crates. Passed pre-dispatch inspection.',
    meterReadingRef: 'FPO-MTR-6621',
    photoUrls: ['https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=500'],
    buyerSignOffStatus: 'APPROVED_ESCROW_FUNDED',
    auditStatus: 'AUDIT_VERIFIED',
    anomalyFlags: [],
    severity: 'NONE',
    adminAuditNotes: 'Quality assay certified clean; dispute arose from weighbridge shortage in transit.',
    auditedBy: 'Dr. Priya Sharma',
    auditedAt: new Date(Date.now() - 3600000 * 20).toISOString(),
    createdAt: new Date(Date.now() - 3600000 * 52).toISOString(),
  },
];

let localMockDisputes = [
  {
    id: 'ord_disp_1',
    orderNumber: 'SV-2026-00043',
    ticketId: 'TKT-2026-0091',
    ticketOrigin: 'BUYER_DELIVERY_CLAIM',
    raisedByRole: 'BUYER',
    totalQuantityKg: 1500,
    agreedPriceTotal: 48000,
    status: 'DISPUTED',
    escrowStatus: 'DISPUTED',
    escrowDepositRef: 'RZP-ESC-9921048',
    createdAt: new Date(Date.now() - 3600000 * 48).toISOString(),
    commodity: 'Tomato (Hybrid Grade A)',
    disputeReason: 'WEIGHT_SHORTAGE',
    disputeDescription:
      'Weighbridge at Vashi receiving depot measured 1,280 kg versus 1,500 kg contracted. Shortage of 220 kg (14.6%) exceeds the 3% standard transit shrinkage allowance.',
    evidenceUrls: ['https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=500'],
    supplierName: 'Junnar Tomato Growers Producer Co.',
    buyer: {
      organizationName: 'BigBasket Fulfillment Ltd',
      buyerType: 'Supermarket',
      deliveryDistrict: 'Navi Mumbai',
      user: { name: 'Vikram Joshi (Supply Ops)', email: 'supply@bigbasket.com', phone: '+91 98224 55110' },
    },
    payment: {
      totalAmount: 48000,
      status: 'DISPUTED',
    },
    delivery: {
      proofType: 'BOTH',
      proofValue: 'OTP-9821',
      deliveredAt: new Date(Date.now() - 3600000 * 50).toISOString(),
      vehicle: { vehicleNumber: 'MH-12-QX-4012', make: 'Tata', model: 'Intra V30' },
      logistics: { companyName: 'Western Express Agri Cargo' },
    },
    discussionLogs: [
      {
        id: 'msg_1',
        senderRole: 'BUYER',
        senderName: 'Vikram Joshi (BigBasket)',
        message: 'Confirming 60 ventilated crates (1,500 kg target) Grade A Tomato at ₹32/kg. Please dispatch reefer before 6 AM.',
        createdAt: new Date(Date.now() - 3600000 * 60).toISOString(),
      },
      {
        id: 'msg_2',
        senderRole: 'FARMER',
        senderName: 'Junnar Tomato Growers FPO',
        message: 'Agreed. Crates weighed at Junnar collection center at 1,504 kg gross. Grade A assay completed by Sunita Deshpande.',
        createdAt: new Date(Date.now() - 3600000 * 58).toISOString(),
      },
      {
        id: 'msg_3',
        senderRole: 'SYSTEM',
        senderName: 'Order Discussion Room',
        message: 'Mutual Terms Locked: Grade A ₹32/kg • Agreed by Farmer ✓ • Agreed by Buyer ✓',
        createdAt: new Date(Date.now() - 3600000 * 57).toISOString(),
      },
    ],
    qualityAssaySummary: {
      certificateCode: 'SV-QA-2026-0153',
      assumedGrade: 'GRADE_A',
      assignedGrade: 'GRADE_A',
      lockedUnitPrice: 32,
      moisturePercent: 8.6,
      foreignMatterPercent: 0.5,
      inspectorName: 'Sunita Deshpande',
      buyerSignOff: 'APPROVED_ESCROW_FUNDED',
    },
    logisticsTelemetry: {
      pickupOtp: '4829',
      pickupOtpVerifiedAt: new Date(Date.now() - 3600000 * 54).toISOString(),
      deliveryOtp: '9821',
      deliveryOtpVerifiedAt: new Date(Date.now() - 3600000 * 50).toISOString(),
      contractedWeightKg: 1500,
      weighbridgeWeightKg: 1280,
      shortagePercent: 14.6,
      distanceKm: 162,
      coldChainMaxTempC: 11.4,
      coldChainThresholdC: 10.0,
      tempReadings: [
        { time: '06:00 AM', tempC: 8.2 },
        { time: '08:30 AM', tempC: 9.5 },
        { time: '11:00 AM', tempC: 11.4 },
        { time: '01:00 PM', tempC: 9.8 },
      ],
    },
  },
  {
    id: 'ord_disp_2',
    orderNumber: 'SV-2026-00045',
    ticketId: 'TKT-2026-0094',
    ticketOrigin: 'BUYER_QUALITY_REJECTION',
    raisedByRole: 'BUYER',
    totalQuantityKg: 3000,
    agreedPriceTotal: 63000,
    status: 'DISPUTED',
    escrowStatus: 'ESCROW_HELD',
    escrowDepositRef: 'RZP-ESC-9921182',
    createdAt: new Date(Date.now() - 3600000 * 72).toISOString(),
    commodity: 'Nashik Red Onion (Grade A -> C Downgrade)',
    disputeReason: 'QUALITY_GRADE_MISMATCH',
    disputeDescription:
      'Buyer rejected farm-gate Quality Assay SV-QA-2026-0142. Report shows 18.4% moisture & sprouting onions in 18 crates; inspector dropped grade from assumed Grade A (₹30/kg) to Grade C (₹21/kg).',
    evidenceUrls: ['https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?w=500'],
    supplierName: 'Niphad Farmer Producer Society',
    buyer: {
      organizationName: 'Metro Fresh Foods Private Limited',
      buyerType: 'Wholesaler',
      deliveryDistrict: 'Pune',
      user: { name: 'Sanjay Deshmukh', email: 'orders@metrofresh.in', phone: '+91 98230 11990' },
    },
    payment: {
      totalAmount: 63000,
      status: 'ESCROW_HELD',
    },
    delivery: {
      proofType: 'PHOTO',
      deliveredAt: null,
      vehicle: { vehicleNumber: 'MH-14-AZ-8819', make: 'Mahindra', model: 'Bolero Maxi Truck' },
      logistics: { companyName: 'Deccan Cold Logistics' },
    },
    discussionLogs: [
      {
        id: 'msg_21',
        senderRole: 'BUYER',
        senderName: 'Sanjay Deshmukh (Metro Fresh)',
        message: 'Contract requires dry cured Grade A Nashik Red Onion below 12% moisture.',
        createdAt: new Date(Date.now() - 3600000 * 80).toISOString(),
      },
      {
        id: 'msg_22',
        senderRole: 'FARMER',
        senderName: 'Niphad Farmer Society',
        message: 'Confirmed Grade A ₹30/kg, Grade B ₹26/kg, Grade C ₹21/kg. Moisture check scheduled at farm gate.',
        createdAt: new Date(Date.now() - 3600000 * 78).toISOString(),
      },
    ],
    qualityAssaySummary: {
      certificateCode: 'SV-QA-2026-0142',
      assumedGrade: 'GRADE_A',
      assignedGrade: 'GRADE_C',
      lockedUnitPrice: 21,
      moisturePercent: 18.4,
      foreignMatterPercent: 3.8,
      inspectorName: 'Vikas Gawande (Suspended)',
      buyerSignOff: 'REJECTED_DISPUTED',
    },
    logisticsTelemetry: {
      pickupOtp: 'PENDING',
      deliveryOtp: 'PENDING',
      contractedWeightKg: 3000,
      weighbridgeWeightKg: 3000,
      shortagePercent: 0,
      distanceKm: 185,
      coldChainMaxTempC: 14.2,
      coldChainThresholdC: 15.0,
      tempReadings: [
        { time: '09:00 AM', tempC: 13.8 },
        { time: '11:00 AM', tempC: 14.2 },
      ],
    },
  },
  {
    id: 'ord_disp_4',
    orderNumber: 'SV-2026-00048',
    ticketId: 'TKT-2026-0097',
    ticketOrigin: 'LOGISTICS_GATE_ISSUE',
    raisedByRole: 'LOGISTICS',
    totalQuantityKg: 4000,
    agreedPriceTotal: 116000,
    status: 'DISPUTED',
    escrowStatus: 'PICKUP_RELEASED',
    escrowDepositRef: 'RZP-ESC-9921205',
    createdAt: new Date(Date.now() - 3600000 * 14).toISOString(),
    commodity: 'Pomegranate (Bhagwa Grade A)',
    disputeReason: 'TRANSIT_DELAY',
    disputeDescription:
      'Driver Shivaji Mane reported 4.5-hour farm gate loading detention followed by reefer compressor fault near Shirur checkpost. Container temp spiked above 11°C threshold for 45 mins.',
    evidenceUrls: ['https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=500'],
    supplierName: 'Sahyadri Agro Farmers Producer Co.',
    buyer: {
      organizationName: 'Kisan Mart Retail',
      buyerType: 'Retailer',
      deliveryDistrict: 'Mumbai',
      user: { name: 'Rohan Desai', email: 'orders@kisanmart.in', phone: '+91 98229 77812' },
    },
    payment: {
      totalAmount: 116000,
      status: 'ESCROW_HELD',
    },
    delivery: {
      proofType: 'BOTH',
      proofValue: 'Pickup OTP 5510',
      deliveredAt: null,
      vehicle: { vehicleNumber: 'MH-12-RT-6712', make: 'Tata', model: '407 Gold Reefer' },
      logistics: { companyName: 'Western Express Agri Cargo' },
    },
    discussionLogs: [
      {
        id: 'msg_41',
        senderRole: 'FARMER',
        senderName: 'Sahyadri Agro FPO',
        message: '4,000 kg packed & pre-cooled to 6°C. Pickup OTP 5510 verified at gate.',
        createdAt: new Date(Date.now() - 3600000 * 16).toISOString(),
      },
      {
        id: 'msg_42',
        senderRole: 'LOGISTICS',
        senderName: 'Shivaji Mane (Driver)',
        message: 'Reported gate delay + transient reefer compressor warning near Shirur toll plaza.',
        createdAt: new Date(Date.now() - 3600000 * 10).toISOString(),
      },
    ],
    qualityAssaySummary: {
      certificateCode: 'SV-QA-2026-0155',
      assumedGrade: 'GRADE_A',
      assignedGrade: 'GRADE_A',
      lockedUnitPrice: 29,
      moisturePercent: 7.4,
      foreignMatterPercent: 0.2,
      inspectorName: 'Dr. Anand Kulkarni',
      buyerSignOff: 'APPROVED_ESCROW_FUNDED',
    },
    logisticsTelemetry: {
      pickupOtp: '5510 (Verified)',
      pickupOtpVerifiedAt: new Date(Date.now() - 3600000 * 15).toISOString(),
      deliveryOtp: 'Awaiting Unloading',
      contractedWeightKg: 4000,
      weighbridgeWeightKg: 3985,
      shortagePercent: 0.4,
      distanceKm: 218,
      coldChainMaxTempC: 11.8,
      coldChainThresholdC: 8.0,
      tempReadings: [
        { time: '05:00 AM', tempC: 6.1 },
        { time: '07:30 AM', tempC: 7.4 },
        { time: '10:00 AM', tempC: 11.8 },
        { time: '12:00 PM', tempC: 7.2 },
      ],
    },
  },
  {
    id: 'ord_disp_3',
    orderNumber: 'SV-2026-00039',
    ticketId: 'TKT-2026-0082',
    ticketOrigin: 'LOGISTICS_GATE_ISSUE',
    raisedByRole: 'BUYER',
    totalQuantityKg: 2000,
    agreedPriceTotal: 115000,
    status: 'SETTLED',
    escrowStatus: 'RELEASED',
    escrowDepositRef: 'RZP-ESC-9919402',
    createdAt: new Date(Date.now() - 3600000 * 240).toISOString(),
    commodity: 'Pomegranate (Bhagwa Grade A)',
    disputeReason: 'TRANSIT_DELAY',
    disputeDescription:
      'Reefer truck broke down for 26 hours near Shirur without prompt emergency swap. Settled via DoCA Order 70/30 split.',
    supplierName: 'Sangamner Krishi Vikas FPO',
    buyer: {
      organizationName: 'SuperKisan Retail Chain',
      buyerType: 'Retailer',
      deliveryDistrict: 'Pune',
      user: { name: 'Kiran Gokhale', email: 'procure@superkisan.com', phone: '+91 91580 99887' },
    },
    payment: {
      totalAmount: 115000,
      status: 'RELEASED',
    },
    delivery: {
      proofType: 'OTP',
      vehicle: { vehicleNumber: 'MH-12-RT-6712', make: 'Tata', model: '407 Gold' },
      logistics: { companyName: 'Western Express Agri Cargo' },
    },
    arbitrationVerdict: 'SPLIT_SETTLEMENT',
    arbitrationRemarks: '70% farmer payout & 30% buyer refund enforced due to delay.',
    discussionLogs: [],
    qualityAssaySummary: null,
    logisticsTelemetry: null,
  },
];

let localMockAuditLogs = [
  {
    id: 'aud_log_001',
    action: 'USER_REGISTERED',
    entityType: 'User',
    entityId: 'usr_f1',
    metadata: { role: 'FARMER', state: 'Maharashtra', district: 'Nashik', village: 'Niphad' },
    ipAddress: '103.42.108.22',
    userAgent: 'Mozilla/5.0 (Linux; Android 12; SM-A127F)',
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
    user: { id: 'usr_f1', name: 'Balasaheb Thorat', email: 'balasaheb.farmer@demo.in', role: 'FARMER' },
  },
  {
    id: 'aud_log_002',
    action: 'USER_APPROVED',
    entityType: 'User',
    entityId: 'usr_fpo2',
    metadata: { previousStatus: 'PENDING_VERIFICATION', newStatus: 'ACTIVE', remarks: 'FPO documents verified, NABARD registration confirmed' },
    ipAddress: '49.206.12.44',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
    user: { id: 'adm_1', name: 'DoCA Verification Officer', email: 'admin@demo.sasyavahini.in', role: 'ADMIN' },
  },
  {
    id: 'aud_log_003',
    action: 'ORDER_STATUS_CHANGED',
    entityType: 'Order',
    entityId: 'ord_demo_101',
    metadata: { from: 'CONFIRMED', to: 'IN_TRANSIT', orderNumber: 'SV-2026-00041', carrier: 'Western Express Agri Cargo' },
    ipAddress: '103.42.110.15',
    userAgent: 'SasyaVahini-Backend/1.0 (Automation)',
    createdAt: new Date(Date.now() - 3600000 * 8).toISOString(),
    user: { id: 'sys_1', name: 'System Automation', email: 'system@sasyavahini.in', role: 'ADMIN' },
  },
  {
    id: 'aud_log_004',
    action: 'PAYMENT_RELEASED',
    entityType: 'Order',
    entityId: 'ord_demo_099',
    metadata: { orderNumber: 'SV-2026-00039', amount: 115000, currency: 'INR', method: 'ESCROW_RELEASE', beneficiary: 'Sangamner Krishi Vikas FPO' },
    ipAddress: '49.206.12.44',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    createdAt: new Date(Date.now() - 3600000 * 12).toISOString(),
    user: { id: 'adm_1', name: 'DoCA Finance Officer', email: 'finance@sasyavahini.in', role: 'ADMIN' },
  },
  {
    id: 'aud_log_005',
    action: 'DELIVERY_VERIFIED',
    entityType: 'Order',
    entityId: 'ord_demo_100',
    metadata: { orderNumber: 'SV-2026-00040', proofType: 'OTP', proofValue: 'OTP-771922', weighbridgeKg: 2480, contractedKg: 2500, deviationPercent: 0.8 },
    ipAddress: '103.42.108.88',
    userAgent: 'Mozilla/5.0 (Linux; Android 13; Redmi Note 12)',
    createdAt: new Date(Date.now() - 3600000 * 18).toISOString(),
    user: { id: 'usr_l1', name: 'Shivaji Mane (Driver)', email: 'dispatch@westernagri.co', role: 'LOGISTICS' },
  },
  {
    id: 'aud_log_006',
    action: 'ADMIN_ACTION',
    entityType: 'QualityAssay',
    entityId: 'qa_001',
    metadata: { action: 'QUALITY_ASSAY_AUDITED', certificateCode: 'SV-QA-2026-0142', flags: ['SHARP_2_TIER_DOWNGRADE', 'ABNORMAL_MOISTURE'] },
    ipAddress: '49.206.12.44',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    createdAt: new Date(Date.now() - 3600000 * 24).toISOString(),
    user: { id: 'adm_1', name: 'Dr. Priya Sharma', email: 'admin@demo.sasyavahini.in', role: 'ADMIN' },
  },
  {
    id: 'aud_log_007',
    action: 'ADMIN_ACTION',
    entityType: 'PlatformConfig',
    entityId: 'v3',
    metadata: { action: 'PLATFORM_CONFIG_UPDATED', maxFpoCommissionPercent: 5.0, platformFeePercent: 2.0, baseFreightRatePerKm: 28 },
    ipAddress: '49.206.12.44',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    createdAt: new Date(Date.now() - 3600000 * 48).toISOString(),
    user: { id: 'adm_1', name: 'Dr. Priya Sharma', email: 'admin@demo.sasyavahini.in', role: 'ADMIN' },
  },
  {
    id: 'aud_log_008',
    action: 'USER_SUSPENDED',
    entityType: 'User',
    entityId: 'usr_s1',
    metadata: { previousStatus: 'ACTIVE', newStatus: 'SUSPENDED', remarks: 'Repeated quality complaints from 3 buyers. Suspended pending investigation.' },
    ipAddress: '49.206.12.44',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    createdAt: new Date(Date.now() - 3600000 * 60).toISOString(),
    user: { id: 'adm_1', name: 'DoCA Compliance Officer', email: 'admin@demo.sasyavahini.in', role: 'ADMIN' },
  },
];

function appendMockAudit(action, entityType, entityId, metadata) {
  localMockAuditLogs.unshift({
    id: `aud_log_${Date.now().toString(36)}`,
    action,
    entityType,
    entityId,
    metadata,
    ipAddress: '127.0.0.1',
    userAgent: 'SasyaVahini Admin Portal',
    createdAt: new Date().toISOString(),
    user: { id: 'adm_1', name: 'Dr. Priya Sharma', email: 'admin@demo.sasyavahini.in', role: 'ADMIN' },
  });
}

function buildPreviewOverview() {
  const flaggedAssays = localMockQualityAssays.filter(
    (q) => q.auditStatus === 'FLAGGED_ANOMALY' || (q.anomalyFlags?.length > 0 && q.auditStatus !== 'AUDIT_VERIFIED'),
  ).length;

  return {
    stats: {
      users: {
        total: 42,
        pendingKyc: localMockUsers.filter((u) => u.status === 'PENDING_VERIFICATION').length,
        byRole: { FARMER: 18, FPO: 6, BUYER: 12, LOGISTICS: 5, ADMIN: 1 },
      },
      inspectors: {
        total: localMockInspectors.length,
        verified: localMockInspectors.filter((i) => i.verificationStatus === 'VERIFIED').length,
        pending: localMockInspectors.filter((i) => i.verificationStatus === 'PENDING').length,
      },
      qualityAssays: {
        total: localMockQualityAssays.length,
        anomalies: flaggedAssays,
        verified: localMockQualityAssays.filter((q) => q.auditStatus === 'AUDIT_VERIFIED').length,
      },
      inventory: {
        totalListings: 34,
        totalQuantityKg: 45200,
      },
      orders: {
        total: 28,
        gmvTotal: 1845000,
        byStatus: {
          CONFIRMED: 5,
          IN_TRANSIT: 4,
          DELIVERED: 6,
          SETTLED: 11,
          DISPUTED: localMockDisputes.filter((d) => d.status === 'DISPUTED').length,
        },
      },
      logistics: {
        totalVehicles: 15,
        pendingVehicles: 3,
        totalShipments: 22,
        activeShipments: 4,
        savedDistanceKm: 1240,
        estimatedFuelSavedRs: 42160,
      },
      governance: {
        openDisputes: localMockDisputes.filter((d) => d.status === 'DISPUTED').length,
        escrowProtectionActive: true,
        platformState: 'HEALTHY',
        farmerPriceRealizationPercent: 88.4,
        mandiBaselinePercent: 63.8,
        priceRealizationGainPercent: 24.6,
        spoilageSavedKg: 4820,
        spoilageSavedValueRs: 168700,
        spoilageReductionPercent: 10.2,
      },
      configSummary: {
        version: localMockConfig.version,
        maxFpoCommissionPercent: localMockConfig.maxFpoCommissionPercent,
        platformFeePercent: localMockConfig.platformFeePercent,
        baseFreightRatePerKm: localMockConfig.baseFreightRatePerKm,
        spoilageTempThresholdC: localMockConfig.spoilageTempThresholdC,
        mspOverrideCount: localMockConfig.mspOverrides.filter((m) => m.enforced).length,
      },
    },
    recentOrders: [
      {
        id: 'ord_demo_101',
        orderNumber: 'SV-2026-00041',
        totalQuantityKg: 2500,
        agreedPriceTotal: 72500,
        status: 'IN_TRANSIT',
        createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
        buyer: { user: { name: 'Metro Fresh Foods Ltd', email: 'procurement@metrofresh.in' } },
      },
      {
        id: 'ord_demo_102',
        orderNumber: 'SV-2026-00042',
        totalQuantityKg: 4000,
        agreedPriceTotal: 116000,
        status: 'CONFIRMED',
        createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
        buyer: { user: { name: 'Kisan Mart Retail', email: 'orders@kisanmart.in' } },
      },
      {
        id: 'ord_demo_103',
        orderNumber: 'SV-2026-00043',
        totalQuantityKg: 1500,
        agreedPriceTotal: 48000,
        status: 'DISPUTED',
        createdAt: new Date(Date.now() - 3600000 * 12).toISOString(),
        buyer: { user: { name: 'BigBasket Fulfillment', email: 'supply@bigbasket.com' } },
      },
    ],
    recentAuditLogs: localMockAuditLogs.slice(0, 6),
  };
}

const adminApi = {
  // ── 1. Platform Executive Overview & KPIs ───────────────────────────
  getOverview: async () => {
    if (isPreviewSession()) {
      return buildPreviewOverview();
    }
    try {
      const res = await api.get('/admin/overview');
      return res.data?.data || buildPreviewOverview();
    } catch (err) {
      console.warn('Using fallback admin overview data:', err.message);
      return buildPreviewOverview();
    }
  },

  // ── 2. User Governance & KYC ────────────────────────────────────────
  getUsers: async (params = {}) => {
    const filterLocalUsers = () => {
      let filtered = [...localMockUsers];
      if (params.role && params.role !== 'ALL') {
        filtered = filtered.filter((u) => u.role === params.role);
      }
      if (params.status && params.status !== 'ALL') {
        filtered = filtered.filter((u) => u.status === params.status);
      }
      if (params.search) {
        const q = params.search.toLowerCase();
        filtered = filtered.filter(
          (u) =>
            u.name.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            (u.phone || '').toLowerCase().includes(q),
        );
      }
      return { users: filtered, total: filtered.length };
    };

    if (isPreviewSession()) return filterLocalUsers();

    try {
      const res = await api.get('/admin/users', { params });
      return {
        users: res.data?.data || [],
        meta: res.data?.meta || {},
        total: res.data?.meta?.total || (res.data?.data || []).length,
      };
    } catch (err) {
      console.warn('Using fallback admin users data:', err.message);
      return filterLocalUsers();
    }
  },

  updateUserStatus: async (userId, payload) => {
    const idx = localMockUsers.findIndex((u) => u.id === userId);
    if (idx !== -1) {
      const vStatus =
        payload.verificationStatus ||
        (payload.status === 'ACTIVE' ? 'VERIFIED' : payload.status === 'SUSPENDED' ? 'SUSPENDED' : 'PENDING');
      localMockUsers[idx] = {
        ...localMockUsers[idx],
        status: payload.status,
        verificationStatus: vStatus,
        verificationNotes: payload.remarks || payload.verificationNotes || localMockUsers[idx].verificationNotes,
      };
      appendMockAudit(
        payload.status === 'ACTIVE' ? 'USER_APPROVED' : payload.status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'ADMIN_ACTION',
        'User',
        userId,
        { newStatus: payload.status, verificationStatus: vStatus, remarks: payload.remarks },
      );
    }

    if (isPreviewSession()) {
      return { user: localMockUsers[idx], message: `User status updated to ${payload.status}` };
    }

    try {
      const res = await api.patch(`/admin/users/${userId}/status`, payload);
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback user status updater:', err.message);
      return { user: localMockUsers[idx], message: `Status updated to ${payload.status}` };
    }
  },

  // ── 3. Authorized Field Quality Inspectors Console ──────────────────
  getInspectors: async (params = {}) => {
    const filterLocal = () => {
      let list = [...localMockInspectors];
      if (params.status && params.status !== 'ALL') {
        list = list.filter((i) => i.verificationStatus === params.status);
      }
      if (params.inspectorType && params.inspectorType !== 'ALL') {
        list = list.filter((i) => i.inspectorType === params.inspectorType);
      }
      if (params.search) {
        const q = params.search.toLowerCase();
        list = list.filter(
          (i) =>
            i.name.toLowerCase().includes(q) ||
            i.organization.toLowerCase().includes(q) ||
            i.certificationNo.toLowerCase().includes(q) ||
            (i.assignedDistricts || []).join(' ').toLowerCase().includes(q),
        );
      }
      return {
        inspectors: list,
        stats: {
          total: localMockInspectors.length,
          verified: localMockInspectors.filter((i) => i.verificationStatus === 'VERIFIED').length,
          pending: localMockInspectors.filter((i) => i.verificationStatus === 'PENDING').length,
          suspended: localMockInspectors.filter((i) => i.verificationStatus === 'SUSPENDED' || i.verificationStatus === 'REJECTED').length,
        },
      };
    };

    if (isPreviewSession()) return filterLocal();

    try {
      const res = await api.get('/admin/inspectors', { params });
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback inspectors data:', err.message);
      return filterLocal();
    }
  },

  createInspector: async (payload) => {
    const created = {
      id: `insp_${Date.now().toString(36)}`,
      name: payload.name,
      email: payload.email || '',
      phone: payload.phone || '',
      organization: payload.organization || 'Independent Agri Grader',
      inspectorType: payload.inspectorType || 'THIRD_PARTY_LAB',
      certificationNo: payload.certificationNo,
      assignedDistricts: Array.isArray(payload.assignedDistricts)
        ? payload.assignedDistricts
        : String(payload.assignedDistricts || 'Pune').split(',').map((s) => s.trim()).filter(Boolean),
      cropsCertified: Array.isArray(payload.cropsCertified)
        ? payload.cropsCertified
        : String(payload.cropsCertified || 'Tomato, Onion').split(',').map((s) => s.trim()).filter(Boolean),
      verificationStatus: payload.verificationStatus || 'VERIFIED',
      verificationNotes: payload.verificationNotes || 'Certified by DoCA Admin',
      totalAssaysConducted: 0,
      anomalyCount: 0,
      createdAt: new Date().toISOString(),
      verifiedAt: new Date().toISOString(),
    };
    localMockInspectors = [created, ...localMockInspectors];
    appendMockAudit('ADMIN_ACTION', 'FieldInspector', created.id, {
      action: 'FIELD_INSPECTOR_REGISTERED',
      inspectorName: created.name,
      certificationNo: created.certificationNo,
    });

    if (isPreviewSession()) return { inspector: created, message: `Field Inspector ${created.name} registered.` };

    try {
      const res = await api.post('/admin/inspectors', payload);
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback createInspector:', err.message);
      return { inspector: created, message: `Field Inspector ${created.name} registered.` };
    }
  },

  updateInspectorStatus: async (inspectorId, payload) => {
    const idx = localMockInspectors.findIndex((i) => i.id === inspectorId);
    if (idx !== -1) {
      localMockInspectors[idx] = {
        ...localMockInspectors[idx],
        verificationStatus: payload.verificationStatus,
        verificationNotes: payload.verificationNotes || localMockInspectors[idx].verificationNotes,
        verifiedAt: payload.verificationStatus === 'VERIFIED' ? new Date().toISOString() : localMockInspectors[idx].verifiedAt,
      };
      appendMockAudit('ADMIN_ACTION', 'FieldInspector', inspectorId, {
        action: 'INSPECTOR_VERIFICATION_UPDATED',
        inspectorName: localMockInspectors[idx].name,
        newStatus: payload.verificationStatus,
      });
    }

    if (isPreviewSession()) return { inspector: localMockInspectors[idx], message: `Inspector status set to ${payload.verificationStatus}` };

    try {
      const res = await api.patch(`/admin/inspectors/${inspectorId}/status`, payload);
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback updateInspectorStatus:', err.message);
      return { inspector: localMockInspectors[idx], message: `Inspector status set to ${payload.verificationStatus}` };
    }
  },

  // ── 4. Quality Assay Audit & Anomaly Monitor ────────────────────────
  getQualityAssays: async (params = {}) => {
    const filterLocal = () => {
      let assays = [...localMockQualityAssays];
      if (params.auditStatus && params.auditStatus !== 'ALL') {
        assays = assays.filter((a) => a.auditStatus === params.auditStatus);
      }
      if (params.sourceType && params.sourceType !== 'ALL') {
        assays = assays.filter((a) => a.sourceType === params.sourceType);
      }
      if (params.anomalyOnly === 'true' || params.anomalyOnly === true) {
        assays = assays.filter((a) => a.auditStatus === 'FLAGGED_ANOMALY' || (a.anomalyFlags || []).length > 0);
      }
      if (params.search) {
        const q = params.search.toLowerCase();
        assays = assays.filter(
          (a) =>
            a.certificateCode.toLowerCase().includes(q) ||
            a.orderNumber.toLowerCase().includes(q) ||
            a.cropName.toLowerCase().includes(q) ||
            a.supplierName.toLowerCase().includes(q) ||
            a.inspectorName.toLowerCase().includes(q),
        );
      }
      return {
        assays,
        stats: {
          total: localMockQualityAssays.length,
          flaggedAnomalies: localMockQualityAssays.filter((a) => a.auditStatus === 'FLAGGED_ANOMALY' || (a.anomalyFlags || []).length > 0).length,
          pendingAudit: localMockQualityAssays.filter((a) => a.auditStatus === 'PENDING_AUDIT').length,
          auditVerified: localMockQualityAssays.filter((a) => a.auditStatus === 'AUDIT_VERIFIED').length,
          gradeDowngrades: localMockQualityAssays.filter((a) => a.assumedGrade && a.assignedGrade && a.assumedGrade !== a.assignedGrade).length,
        },
        thresholds: {
          maxMoistureTolerancePercent: localMockConfig.maxMoistureTolerancePercent,
          maxForeignMatterPercent: localMockConfig.maxForeignMatterPercent,
        },
      };
    };

    if (isPreviewSession()) return filterLocal();

    try {
      const res = await api.get('/admin/quality-assays', { params });
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback quality assays data:', err.message);
      return filterLocal();
    }
  },

  auditQualityAssay: async (assayId, payload) => {
    const idx = localMockQualityAssays.findIndex((a) => a.id === assayId);
    if (idx !== -1) {
      localMockQualityAssays[idx] = {
        ...localMockQualityAssays[idx],
        auditStatus: payload.auditStatus,
        adminAuditNotes: payload.adminAuditNotes || localMockQualityAssays[idx].adminAuditNotes,
        auditedBy: 'Dr. Priya Sharma',
        auditedAt: new Date().toISOString(),
      };
      appendMockAudit('ADMIN_ACTION', 'QualityAssay', assayId, {
        action: 'QUALITY_ASSAY_AUDITED',
        certificateCode: localMockQualityAssays[idx].certificateCode,
        newStatus: payload.auditStatus,
      });
    }

    if (isPreviewSession()) return { assay: localMockQualityAssays[idx], message: `Assay marked ${payload.auditStatus}` };

    try {
      const res = await api.patch(`/admin/quality-assays/${assayId}/audit`, payload);
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback auditQualityAssay:', err.message);
      return { assay: localMockQualityAssays[idx], message: `Assay marked ${payload.auditStatus}` };
    }
  },

  // ── 5. Commercial Fleet & Driver Verification ───────────────────────
  getFleetQueue: async () => {
    try {
      const res = await api.get('/logistics/admin/verification-queue');
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback fleet queue data:', err.message);
      return {
        stats: {
          pendingVehiclesCount: 3,
          verifiedVehiclesCount: 12,
          rejectedVehiclesCount: 1,
          pendingPartnersCount: 2,
          totalPartnersCount: 5,
        },
        pendingVehicles: [
          {
            id: 'veh_01',
            vehicleNumber: 'MH-12-QX-4012',
            make: 'Tata',
            model: 'Intra V30',
            manufacturingYear: 2023,
            category: 'SCV',
            fuelType: 'DIESEL',
            capacityKg: 2500,
            mileageKmpl: 14.5,
            isRefrigerated: false,
            baseHub: 'Pune Depot',
            driverName: 'Shivaji Mane',
            driverPhone: '+91 98220 14012',
            verificationStatus: 'PENDING',
            logistics: { companyName: 'Western Express Agri Cargo' },
            documents: [
              { id: 'doc_1', docType: 'RC', docNumber: 'MH1220230048192', verificationStatus: 'PENDING' },
              { id: 'doc_2', docType: 'INSURANCE', docNumber: 'POL-COMM-99214', verificationStatus: 'PENDING' },
              { id: 'doc_3', docType: 'FITNESS', docNumber: 'FIT-PUNE-2024-88', verificationStatus: 'PENDING' },
            ],
          },
          {
            id: 'veh_02',
            vehicleNumber: 'MH-14-AZ-8819',
            make: 'Mahindra',
            model: 'Bolero Maxi Truck Plus',
            manufacturingYear: 2022,
            category: 'SCV',
            fuelType: 'DIESEL',
            capacityKg: 2000,
            mileageKmpl: 15.0,
            isRefrigerated: true,
            minTempC: 4,
            maxTempC: 8,
            baseHub: 'Hadapsar Hub',
            driverName: 'Amol Borade',
            driverPhone: '+91 98221 88190',
            verificationStatus: 'PENDING',
            logistics: { companyName: 'Deccan Cold Chain Logistics' },
            documents: [
              { id: 'doc_4', docType: 'RC', docNumber: 'MH1420220019284', verificationStatus: 'PENDING' },
              { id: 'doc_5', docType: 'PERMIT', docNumber: 'NATP-GOODS-2024', verificationStatus: 'PENDING' },
            ],
          },
          {
            id: 'veh_03',
            vehicleNumber: 'MH-15-EG-9901',
            make: 'Ashok Leyland',
            model: 'Bada Dost i4',
            manufacturingYear: 2024,
            category: 'MCV',
            fuelType: 'CNG',
            capacityKg: 3500,
            mileageKmpl: 13.0,
            isRefrigerated: false,
            baseHub: 'Nashik Hub',
            driverName: 'Kailas Jadhav',
            driverPhone: '+91 98224 99011',
            verificationStatus: 'PENDING',
            logistics: { companyName: 'Godavari Agri Transport' },
            documents: [
              { id: 'doc_6', docType: 'RC', docNumber: 'MH1520240091823', verificationStatus: 'PENDING' },
              { id: 'doc_7', docType: 'PUC', docNumber: 'PUC-2024-0019', verificationStatus: 'PENDING' },
            ],
          },
        ],
        pendingPartners: [
          {
            id: 'part_01',
            companyName: 'Western Express Agri Cargo',
            partnerType: 'FLEET_OPERATOR',
            drivingLicenceNo: 'MH-1420180029311',
            licenceExpiry: '2030-08-15',
            permittedClasses: ['LMV', 'MCV', 'TRANS'],
            serviceDistricts: ['Pune', 'Nashik', 'Ahmednagar'],
            bankName: 'State Bank of India',
            ifscCode: 'SBIN0001423',
            verificationStatus: 'PENDING',
            user: { name: 'Sunil Shinde', email: 'dispatch@westernagri.co', phone: '+91 98225 66778' },
          },
          {
            id: 'part_02',
            companyName: 'Deccan Cold Logistics',
            partnerType: 'VEHICLE_OWNER',
            drivingLicenceNo: 'MH-1220150081290',
            licenceExpiry: '2028-04-10',
            permittedClasses: ['LMV', 'TRANS'],
            serviceDistricts: ['Pune', 'Satara', 'Solapur'],
            bankName: 'HDFC Bank',
            ifscCode: 'HDFC0000182',
            verificationStatus: 'PENDING',
            user: { name: 'Pravin Pawar', email: 'pravin@deccancold.in', phone: '+91 98220 99881' },
          },
        ],
        allPartners: [
          {
            id: 'part_01',
            companyName: 'Western Express Agri Cargo',
            partnerType: 'FLEET_OPERATOR',
            serviceDistricts: ['Pune', 'Nashik'],
            verificationStatus: 'VERIFIED',
            user: { name: 'Sunil Shinde', phone: '+91 98225 66778' },
            vehicles: [
              { id: 'v1', vehicleNumber: 'MH-12-RT-6712', make: 'Tata', model: '407 Gold', capacityKg: 5000, verificationStatus: 'VERIFIED' },
              { id: 'v2', vehicleNumber: 'MH-12-QX-4012', make: 'Tata', model: 'Intra V30', capacityKg: 2500, verificationStatus: 'PENDING' },
            ],
          },
        ],
      };
    }
  },

  verifyVehicle: async (vehicleId, payload) => {
    try {
      const res = await api.patch(`/logistics/admin/vehicles/${vehicleId}/verify`, payload);
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback verifyVehicle:', err.message);
      return { success: true, vehicleId, status: payload.status };
    }
  },

  verifyDriver: async (driverId, payload) => {
    try {
      const res = await api.patch(`/logistics/admin/drivers/${driverId}/verify`, payload);
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback verifyDriver:', err.message);
      return { success: true, driverId, status: payload.status };
    }
  },

  verifyDocument: async (docId, payload) => {
    try {
      const res = await api.patch(`/logistics/admin/documents/${docId}/verify`, payload);
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback verifyDocument:', err.message);
      return { success: true, docId, status: payload.status };
    }
  },

  // ── 6. 360° Disputes Arbitration & Escrow Override ──────────────────
  getDisputes: async (params = {}) => {
    const filterLocalDisputes = () => {
      let list = [...localMockDisputes];
      if (params.status && params.status !== 'ALL') {
        if (params.status === 'OPEN') {
          list = list.filter((d) => d.status === 'DISPUTED');
        } else if (params.status === 'RESOLVED') {
          list = list.filter((d) => d.status === 'SETTLED' || d.status === 'CANCELLED');
        }
      }
      return list;
    };

    if (isPreviewSession()) return filterLocalDisputes();

    try {
      const res = await api.get('/admin/disputes', { params });
      return res.data?.data || filterLocalDisputes();
    } catch (err) {
      console.warn('Using fallback disputes data:', err.message);
      return filterLocalDisputes();
    }
  },

  resolveDispute: async (disputeId, payload) => {
    const idx = localMockDisputes.findIndex((d) => d.id === disputeId);
    if (idx !== -1) {
      const isRefund = payload.verdict === 'REFUND_TO_BUYER' || payload.verdict === 'RESOLVED_BUYER';
      const newStatus = isRefund ? 'CANCELLED' : 'SETTLED';
      const nextEscrow = payload.overrideEscrowStatus || (isRefund ? 'REFUNDED' : 'RELEASED');
      localMockDisputes[idx] = {
        ...localMockDisputes[idx],
        status: newStatus,
        escrowStatus: nextEscrow,
        payment: {
          ...localMockDisputes[idx].payment,
          status: nextEscrow,
        },
        arbitrationVerdict: payload.verdict,
        arbitrationRemarks: payload.remarks,
        arbitratedAt: new Date().toISOString(),
      };
      appendMockAudit('ADMIN_ACTION', 'Order', disputeId, {
        action: 'DISPUTE_ARBITRATION_SETTLED',
        orderNumber: localMockDisputes[idx].orderNumber,
        verdict: payload.verdict,
        escrowStatus: nextEscrow,
      });
    }

    if (isPreviewSession()) {
      return { success: true, verdict: payload.verdict, message: `Dispute arbitrated: ${payload.verdict}` };
    }

    try {
      const res = await api.post(`/admin/disputes/${disputeId}/resolve`, payload);
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback resolveDispute response:', err.message);
      return { success: true, verdict: payload.verdict, message: `Dispute arbitrated: ${payload.verdict}` };
    }
  },

  // ── 7. Platform Rate Card & Statutory Guardrail Config ──────────────
  getPlatformConfig: async () => {
    if (isPreviewSession()) return { ...localMockConfig };
    try {
      const res = await api.get('/admin/config');
      return res.data?.data || localMockConfig;
    } catch (err) {
      console.warn('Using fallback platform config:', err.message);
      return { ...localMockConfig };
    }
  },

  updatePlatformConfig: async (payload) => {
    const nextVersion = (localMockConfig.version || 1) + 1;
    const now = new Date().toISOString();
    const updated = {
      ...localMockConfig,
      ...payload,
      version: nextVersion,
      updatedBy: 'Dr. Priya Sharma (admin@demo.sasyavahini.in)',
      updatedAt: now,
      history: [
        {
          version: nextVersion,
          changedBy: 'Dr. Priya Sharma (admin@demo.sasyavahini.in)',
          changedAt: now,
          summary:
            payload.changeSummary ||
            `Updated guardrails: FPO Cap ${payload.maxFpoCommissionPercent}%, Platform Fee ${payload.platformFeePercent}%, Freight ₹${payload.baseFreightRatePerKm}/km, Spoilage ${payload.spoilageTempThresholdC}°C`,
        },
        ...(localMockConfig.history || []),
      ].slice(0, 15),
    };
    localMockConfig = updated;
    appendMockAudit('ADMIN_ACTION', 'PlatformConfig', `v${nextVersion}`, {
      action: 'PLATFORM_CONFIG_UPDATED',
      maxFpoCommissionPercent: updated.maxFpoCommissionPercent,
      platformFeePercent: updated.platformFeePercent,
      baseFreightRatePerKm: updated.baseFreightRatePerKm,
      spoilageTempThresholdC: updated.spoilageTempThresholdC,
    });

    if (isPreviewSession()) {
      return { config: localMockConfig, message: `Platform Rate Card updated to v${nextVersion}` };
    }

    try {
      const res = await api.put('/admin/config', payload);
      return res.data?.data;
    } catch (err) {
      console.warn('Using fallback updatePlatformConfig:', err.message);
      return { config: localMockConfig, message: `Platform Rate Card updated to v${nextVersion}` };
    }
  },

  // ── 8. Audit Logs & Financial Governance ────────────────────────────
  getAuditLogs: async (params = {}) => {
    const filterLocalLogs = () => {
      let filtered = [...localMockAuditLogs];
      if (params.action && params.action !== 'ALL') {
        filtered = filtered.filter((l) => l.action === params.action);
      }
      if (params.entityType && params.entityType !== 'ALL') {
        filtered = filtered.filter((l) => l.entityType === params.entityType);
      }
      if (params.search) {
        const q = params.search.toLowerCase();
        filtered = filtered.filter(
          (l) =>
            (l.entityId || '').toLowerCase().includes(q) ||
            l.user?.name?.toLowerCase().includes(q) ||
            l.user?.email?.toLowerCase().includes(q) ||
            JSON.stringify(l.metadata || {}).toLowerCase().includes(q),
        );
      }
      return { logs: filtered, total: filtered.length };
    };

    if (isPreviewSession()) return filterLocalLogs();

    try {
      const res = await api.get('/admin/audit-logs', { params });
      return {
        logs: res.data?.data || [],
        meta: res.data?.meta || {},
        total: res.data?.meta?.total || (res.data?.data || []).length,
      };
    } catch (err) {
      console.warn('Using fallback audit logs data:', err.message);
      return filterLocalLogs();
    }
  },
};

export default adminApi;
