/**
 * SasyaVahini — Zod Validation Schemas for Logistics Endpoints
 * Produces 422 VALIDATION_ERROR on validation failure.
 *
 * Owner: Member 4
 */

const { z } = require('zod');

const planOrderSchema = z.object({
  crop: z.string().min(1, 'Crop name is required'),
  qtyKg: z.number().positive('Quantity must be greater than 0'),
  maxBudget: z.number().positive('Max budget must be greater than 0').optional().default(Infinity),
  minGrade: z.enum(['GRADE_C', 'GRADE_B', 'GRADE_A', 'ORGANIC_PREMIUM']).optional().default('GRADE_B'),
  minReliability: z.number().min(0).max(1).optional().default(0.70),
  priority: z.number().min(0).max(1).optional().default(0.50),
  buyerLat: z.number().min(-90).max(90, 'Invalid latitude'),
  buyerLng: z.number().min(-180).max(180, 'Invalid longitude'),
  buyerAddress: z.string().optional(),
});

const acceptShipmentSchema = z.object({
  vehicleId: z.string().optional(),
  driverNotes: z.string().optional(),
});

const updateMilestoneSchema = z.object({
  milestone: z.enum(['ASSIGNED', 'PICKUP', 'TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'], {
    errorMap: () => ({ message: 'Milestone must be ASSIGNED, PICKUP, TRANSIT, OUT_FOR_DELIVERY, or DELIVERED' }),
  }),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  stopId: z.string().optional(),
  temperatureC: z.number().optional(),
  humidityPercent: z.number().min(0).max(100).optional(),
  ethylenePpm: z.number().min(0).optional(),
  notes: z.string().optional(),
  pickupOtp: z.string().regex(/^\d{4,6}$/, 'Pickup OTP must be 4 to 6 digits').optional(),
  deliveryOtp: z.string().regex(/^\d{4,6}$/, 'Delivery OTP must be 4 to 6 digits').optional(),
  geofenceOverrideReason: z.enum(['GPS_INACCURATE', 'ACCESS_ROAD_BLOCKED', 'SECURITY_GATE_DELIVERY', 'OTHER']).optional(),
});

const createShipmentSchema = z.object({
  orderId: z.string().min(1, 'Order ID is required'),
  quoteId: z.string().optional(),
  planId: z.string().optional(),
  planData: z.record(z.any()).optional(),
});

const updateLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).optional().default(0),
  temperatureC: z.number().optional(),
  humidityPercent: z.number().min(0).max(100).optional(),
  ethylenePpm: z.number().min(0).optional(),
  shipmentId: z.string().optional(),
});

const createVehicleSchema = z
  .object({
    vehicleNumber: z.string().min(3, 'Vehicle number must be at least 3 characters'),
    vehicleType: z.string().optional(),
    category: z.string().optional(),
    make: z.string().optional(),
    model: z.string().optional(),
    fuelType: z.string().optional(),
    capacityKg: z.coerce.number().positive('Capacity must be a positive number'),
    mileageKmpl: z.coerce.number().optional(),
    manufacturingYear: z.coerce.number().optional(),
    dimensions: z.string().optional(),
    driverName: z.string().optional(),
    driverPhone: z
      .string()
      .optional()
      .transform((val) => (val ? val.replace(/[\s-]/g, '') : val))
      .refine(
        (val) => !val || /^\+?[0-9]{10,15}$/.test(val),
        'Invalid phone number (must be 10-15 digits)'
      ),
    currentLatitude: z.coerce.number().optional(),
    currentLongitude: z.coerce.number().optional(),
    isRefrigerated: z.boolean().optional(),
    minTempC: z.coerce.number().optional(),
    maxTempC: z.coerce.number().optional(),
    baseHub: z.string().optional(),
    operatingDistricts: z.union([z.array(z.string()), z.string()]).optional(),
    documents: z.array(z.any()).optional(),
  })
  .passthrough();

const patchVehicleSchema = z.object({
  status: z.enum(['AVAILABLE', 'ASSIGNED', 'IN_TRANSIT', 'MAINTENANCE']).optional(),
  driverName: z.string().min(2).optional(),
  driverPhone: z.string().regex(/^\+?[0-9]{10,15}$/).optional(),
  currentLatitude: z.number().optional(),
  currentLongitude: z.number().optional(),
});

const listShipmentsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  status: z.string().optional(),
});

const recordHandoverSchema = z.object({
  shipmentId: z.string().min(1, 'Shipment ID is required'),
  feederDriverId: z.string().min(1, 'Feeder driver ID is required'),
  linehaulDriverId: z.string().min(1, 'Linehaul driver ID is required'),
  feederKg: z.number().positive('Feeder weight in kg must be positive'),
  linehaulKg: z.number().positive('Linehaul weight in kg must be positive'),
  feederOtp: z.string().length(6, 'Feeder OTP must be 6 digits'),
  linehaulOtp: z.string().length(6, 'Linehaul OTP must be 6 digits'),
});

const selectRouteSchema = z.object({
  selectedRouteIndex: z.number().int().min(0).max(2, 'Route index must be 0, 1, or 2'),
  deviationReason: z.enum(['ROAD_CLOSED', 'FLOOD', 'ACCIDENT', 'WEIGHT_LIMIT', 'OTHER']).nullable().optional(),
});

const verifyDeliveryOtpSchema = z.object({
  otp: z.string().regex(/^\d{4,6}$/, 'Delivery OTP must be 4 to 6 digits'),
});

const verifyPickupOtpSchema = z.object({
  otp: z.string().regex(/^\d{4,6}$/, 'Pickup OTP must be 4 to 6 digits'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  temperatureC: z.number().optional(),
  humidityPercent: z.number().min(0).max(100).optional(),
  ethylenePpm: z.number().min(0).optional(),
  notes: z.string().optional(),
});

const toggleAvailabilitySchema = z.object({
  isOnline: z.boolean(),
  currentLatitude: z.coerce.number().min(-90).max(90).optional(),
  currentLongitude: z.coerce.number().min(-180).max(180).optional(),
  perKmRate: z.coerce.number().positive().optional(),
  capacityKg: z.coerce.number().positive().optional(),
});

const createDisputeSchema = z.object({
  shipmentId: z.string().optional(),
  orderId: z.string().optional(),
  lotId: z.string().optional(),
  againstUserId: z.string().optional(),
  category: z.enum([
    'FARM_GATE_DELAY',
    'QUALITY_MISMATCH',
    'QUANTITY_SHORTAGE',
    'BUYER_UNLOADING_DELAY',
    'PAYMENT_DISPUTE',
    'ROAD_INCIDENT',
    'OTHER',
  ]),
  description: z.string().min(10, 'Please describe the issue in at least 10 characters').max(2000),
});

const legPingSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).optional().default(0),
  temperatureC: z.number().optional(),
  humidityPercent: z.number().min(0).max(100).optional(),
  ethylenePpm: z.number().min(0).optional(),
});

const uploadDocumentSchema = z.object({
  documentType: z.enum(['RC', 'INSURANCE', 'FITNESS', 'PERMIT', 'PUC', 'ROAD_TAX']).optional(),
  docType: z.enum(['RC', 'INSURANCE', 'FITNESS', 'PERMIT', 'PUC', 'ROAD_TAX']).optional(),
  documentNumber: z.string().optional(),
  docNumber: z.string().optional(),
  documentUrl: z.string().url('Document URL must be a valid URL').optional(),
  fileUrl: z.string().url('File URL must be a valid URL').optional(),
  validUntil: z.string().optional(),
  expiryDate: z.string().optional(),
}).refine(
  (data) => (data.documentType || data.docType) && (data.documentUrl || data.fileUrl),
  { message: 'Document type and URL are required' }
);

const adminVerifySchema = z.object({
  status: z.enum(['VERIFIED', 'REJECTED']),
  rejectionReason: z.string().optional(),
});

module.exports = {
  planOrderSchema,
  acceptShipmentSchema,
  updateMilestoneSchema,
  createShipmentSchema,
  updateLocationSchema,
  createVehicleSchema,
  patchVehicleSchema,
  listShipmentsQuerySchema,
  recordHandoverSchema,
  selectRouteSchema,
  verifyDeliveryOtpSchema,
  verifyPickupOtpSchema,
  toggleAvailabilitySchema,
  createDisputeSchema,
  legPingSchema,
  uploadDocumentSchema,
  adminVerifySchema,
};
