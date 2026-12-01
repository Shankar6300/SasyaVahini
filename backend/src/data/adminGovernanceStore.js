/**
 * SasyaVahini — Admin Governance Store (Admin-Isolated Persistence)
 *
 * Persists Admin-owned governance configurations, Field Quality Inspector
 * certifications, Quality Assay anomaly audits, and 360° Dispute/Escrow overrides
 * without altering the shared database schema (schema.prisma) used by teammates.
 *
 * All mutations are also mirrored to Prisma's AuditLog table by admin.controller.js.
 *
 * Owner: Member 4 (Admin & Governance Portal)
 */

const fs = require('fs');
const path = require('path');

const STORE_FILE = path.join(__dirname, 'admin-governance-state.json');

const DEFAULT_STATE = {
  platformConfig: {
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
  },

  inspectors: [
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
  ],

  qualityAssays: [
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
      adminAuditNotes: '2-tier drop (Grade A → Grade C) reduced payout by 30%. Moisture 18.4% exceeds 14% cap.',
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
      visualDefectsNotes: 'Firm red maturity, uniform 60–75mm diameter, zero bruising.',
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
      adminAuditNotes: 'Quality assay certified clean; dispute arose from weighbridge weight shortage in transit.',
      auditedBy: 'Dr. Priya Sharma',
      auditedAt: new Date(Date.now() - 3600000 * 20).toISOString(),
      createdAt: new Date(Date.now() - 3600000 * 52).toISOString(),
    },
  ],

  disputeDossiers: {
    ord_disp_1: {
      ticketId: 'TKT-2026-0091',
      ticketOrigin: 'BUYER_DELIVERY_CLAIM',
      raisedByRole: 'BUYER',
      escrowStatus: 'DISPUTED',
      escrowDepositRef: 'RZP-ESC-9921048',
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
    ord_disp_2: {
      ticketId: 'TKT-2026-0094',
      ticketOrigin: 'BUYER_QUALITY_REJECTION',
      raisedByRole: 'BUYER',
      escrowStatus: 'ESCROW_HELD',
      escrowDepositRef: 'RZP-ESC-9921182',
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
          message: 'Confirmed Grade A ₹30/kg, Grade B ₹26/kg, Grade C ₹21/kg. Moisture check pending at farm gate.',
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
  },
};

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function recomputeAssayAnomalies(assay, config) {
  const flags = [];
  const gradeOrder = { GRADE_A: 3, GRADE_B: 2, GRADE_C: 1, ORGANIC_PREMIUM: 4 };
  const diff = (gradeOrder[assay.assumedGrade] || 3) - (gradeOrder[assay.assignedGrade] || 3);
  if (diff >= 2) flags.push('SHARP_2_TIER_DOWNGRADE');
  else if (diff === 1) flags.push('GRADE_DOWNGRADE');

  const maxMoist = config?.maxMoistureTolerancePercent ?? 14.0;
  if (Number(assay.moisturePercent) > maxMoist) flags.push('ABNORMAL_MOISTURE');

  const maxFm = config?.maxForeignMatterPercent ?? 2.5;
  if (Number(assay.foreignMatterPercent) > maxFm) flags.push('EXCESS_FOREIGN_MATTER');

  if (!assay.photoUrls || assay.photoUrls.length === 0) flags.push('MISSING_METER_PHOTO');

  const severity =
    flags.includes('SHARP_2_TIER_DOWNGRADE') || flags.length >= 2
      ? 'HIGH'
      : flags.length === 1
      ? 'MEDIUM'
      : 'NONE';

  return { flags, severity };
}

function loadState() {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      const defaults = cloneDefaults();
      return {
        platformConfig: { ...defaults.platformConfig, ...(parsed.platformConfig || {}) },
        inspectors: Array.isArray(parsed.inspectors) ? parsed.inspectors : defaults.inspectors,
        qualityAssays: Array.isArray(parsed.qualityAssays) ? parsed.qualityAssays : defaults.qualityAssays,
        disputeDossiers: { ...defaults.disputeDossiers, ...(parsed.disputeDossiers || {}) },
      };
    }
  } catch (err) {
    // Fallback cleanly to defaults if corrupt/unreadable
  }
  return cloneDefaults();
}

function saveState(state) {
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    // Keep non-fatal if filesystem is read-only
  }
}

module.exports = {
  loadState,
  saveState,
  recomputeAssayAnomalies,
  cloneDefaults,
};
