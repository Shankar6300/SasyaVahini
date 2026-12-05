/**
 * SasyaVahini — Zod Validation Schemas for Buyer Profile & Address Endpoints
 *
 * Owner: Member 3 (Ganga Satish — Buyer & Marketplace Module)
 */
const { z } = require('zod');

// GSTIN format regex: 2 digits (state code), 5 chars (PAN), 4 digits, 1 char, 1 digit/char, 1 'Z', 1 digit/char
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PINCODE_REGEX = /^[1-9][0-9]{5}$/;
const PHONE_REGEX = /^\+?[0-9]{10,15}$/;

const updateBuyerProfileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  preferredLocale: z.enum(['en', 'hi', 'te', 'mr']).optional(),

  // Business profile fields
  organizationName: z.string().min(2).max(150).optional(),
  businessCategory: z.string().max(80).optional(),
  contactPerson: z.string().max(100).optional(),
  gstNumber: z
    .string()
    .trim()
    .refine((val) => !val || GSTIN_REGEX.test(val), {
      message: 'Invalid GSTIN format (e.g. 27AAAAA0000A1Z5)',
    })
    .optional()
    .nullable(),

  // Delivery defaults
  deliveryAddress: z.string().max(250).optional(),
  deliveryDistrict: z.string().max(80).optional(),
  deliveryState: z.string().max(80).optional(),

  // Billing address fields
  billingAddress: z.string().max(250).optional().nullable(),
  billingState: z.string().max(80).optional().nullable(),
  billingDistrict: z.string().max(80).optional().nullable(),
  billingPincode: z
    .string()
    .trim()
    .refine((val) => !val || PINCODE_REGEX.test(val), {
      message: 'Invalid 6-digit postal code',
    })
    .optional()
    .nullable(),
  billingGstin: z
    .string()
    .trim()
    .refine((val) => !val || GSTIN_REGEX.test(val), {
      message: 'Invalid billing GSTIN format',
    })
    .optional()
    .nullable(),

  // Request verification
  requestVerification: z.boolean().optional(),
});

const addressSchema = z.object({
  recipientName: z.string().min(2, 'Recipient name is required').max(100),
  contactNumber: z.string().regex(PHONE_REGEX, 'Enter a valid 10-digit mobile number'),
  addressType: z.enum(['HOME', 'BUSINESS', 'BILLING', 'OTHER']).default('HOME'),
  addressLine1: z.string().min(5, 'Address line 1 is required').max(200),
  addressLine2: z.string().max(200).optional().nullable(),
  locality: z.string().max(100).optional().nullable(),
  city: z.string().min(2, 'City/District is required').max(80),
  state: z.string().min(2, 'State is required').max(80),
  postalCode: z.string().regex(PINCODE_REGEX, 'Enter a valid 6-digit postal code'),
  country: z.string().default('India'),
  deliveryInstructions: z.string().max(300).optional().nullable(),
  isDefault: z.boolean().optional().default(false),
  latitude: z.number().optional().nullable(),
  longitude: z.number().optional().nullable(),
});

const updateAddressSchema = addressSchema.partial();

const updateSettingsSchema = z.object({
  preferredLocale: z.enum(['en', 'hi', 'te', 'mr']).optional(),
  notificationPreferences: z
    .object({
      orderUpdates: z.boolean().optional(),
      deliveryAlerts: z.boolean().optional(),
      priceDrops: z.boolean().optional(),
      securityAlerts: z.boolean().optional(),
      smsEnabled: z.boolean().optional(),
      emailEnabled: z.boolean().optional(),
    })
    .optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Must contain at least one number')
    .regex(/[^A-Za-z0-9]/, 'Must contain at least one special character'),
});

const compareListingsSchema = z.object({
  listingIds: z
    .array(z.string().min(1, 'Listing ID cannot be empty'))
    .length(2, 'Exactly two listings must be provided for comparison')
    .refine((ids) => ids[0] !== ids[1], {
      message: 'Cannot compare the same listing twice',
    }),
  quantity: z
    .number({ invalid_type_error: 'Quantity must be a valid number' })
    .positive('Requested quantity must be greater than 0'),
  unit: z
    .string()
    .trim()
    .optional()
    .default('kg'),
  grade: z.enum(['GRADE_A', 'GRADE_B', 'GRADE_C']).optional(),
  selectedGrades: z
    .record(z.string(), z.enum(['GRADE_A', 'GRADE_B', 'GRADE_C']))
    .optional(),
  buyerAddressId: z.string().optional().nullable(),
  deliveryLocation: z
    .object({
      addressId: z.string().optional().nullable(),
      name: z.string().optional().nullable(),
      line: z.string().optional().nullable(),
      addressLine1: z.string().optional().nullable(),
      city: z.string().optional().nullable(),
      district: z.string().optional().nullable(),
      state: z.string().optional().nullable(),
      postalCode: z.string().optional().nullable(),
      lat: z.number().optional().nullable(),
      lng: z.number().optional().nullable(),
      latitude: z.number().optional().nullable(),
      longitude: z.number().optional().nullable(),
    })
    .optional()
    .nullable(),
});

const createDirectOrderSchema = z.object({
  listingId: z.string().min(1, 'Listing ID is required'),
  quantity: z
    .number({ invalid_type_error: 'Quantity must be a valid number' })
    .positive('Requested quantity must be greater than zero'),
  unit: z.string().trim().min(1).max(20).optional(),
  preferredGrade: z.enum(['GRADE_A', 'GRADE_B', 'GRADE_C', 'ORGANIC_PREMIUM']).optional(),
  deliveryAddressId: z.string().optional().nullable(),
  schedulingPreference: z.string().trim().max(250).optional().nullable(),
  packagingRequirements: z.string().trim().max(400).optional().nullable(),
  loadingExpectations: z.string().trim().max(400).optional().nullable(),
  additionalInstructions: z.string().trim().max(1000).optional().nullable(),
  idempotencyKey: z.string().trim().max(120).optional().nullable(),
});

const cancelDirectOrderSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a cancellation reason').max(400).optional().default('Cancelled by buyer'),
});

const sendDiscussionMessageSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty').max(2000, 'Message cannot exceed 2000 characters'),
  clientMessageId: z.string().trim().max(120).optional().nullable(),
});

const proposeTermsSchema = z.object({
  grade: z.enum(['GRADE_A', 'GRADE_B', 'GRADE_C', 'ORGANIC_PREMIUM']).optional(),
  unitPrice: z
    .number({ invalid_type_error: 'Unit price must be a number' })
    .positive('Unit price must be greater than zero')
    .optional(),
  quantity: z
    .number({ invalid_type_error: 'Quantity must be a number' })
    .positive('Quantity must be greater than zero')
    .optional(),
  packaging: z.string().trim().max(400).optional().nullable(),
  loadingArrangements: z.string().trim().max(400).optional().nullable(),
  pickupWindow: z.string().trim().max(250).optional().nullable(),
  logisticsCoordination: z.string().trim().max(400).optional().nullable(),
  logisticsCharges: z.coerce.number().min(0, 'Logistics fee cannot be negative').optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  summaryNote: z.string().trim().max(500).optional().nullable(),
  expectedTermsVersion: z.number().int().positive().optional(),
});

const confirmAgreementSchema = z.object({
  termsVersion: z.number().int().positive().optional(),
});

const approveQualityEscrowSchema = z.object({
  qualityReportId: z.string().min(1).optional(),
  paymentMethod: z.enum(['UPI', 'CARD', 'NETBANKING', 'ESCROW']).optional().default('ESCROW'),
  idempotencyKey: z.string().trim().max(120).optional().nullable(),
  confirmApproval: z.boolean().default(true),
});

const verifyEscrowPaymentSchema = z.object({
  transactionId: z.string().min(1, 'transactionId is required'),
  gatewayOrderId: z.string().optional().nullable(),
  gatewayPaymentId: z.string().optional().nullable(),
  gatewaySignature: z.string().optional().nullable(),
  outcome: z.enum(['VERIFY', 'CANCEL']).optional().default('VERIFY'),
});

const sandboxEscrowActionSchema = z.object({
  transactionId: z.string().min(1, 'transactionId is required'),
  action: z.enum(['SUCCESS', 'FAIL', 'CANCEL']).optional().default('SUCCESS'),
});

const raiseQualityDisputeSchema = z.object({
  qualityReportId: z.string().optional().nullable(),
  category: z.enum([
    'MOISTURE_LEVEL_CONCERN',
    'FOREIGN_MATTER_CONCERN',
    'INCORRECT_ASSIGNED_GRADE',
    'VISIBLE_PRODUCE_DAMAGE',
    'QUALITY_REPORT_INCONSISTENCY',
    'OTHER_QUALITY_CONCERN',
  ]),
  description: z
    .string()
    .trim()
    .min(10, 'Please describe the quality issue in at least 10 characters')
    .max(2000),
  evidenceUrls: z.array(z.string().trim().min(1).max(1000)).max(10).optional().default([]),
});

const raiseDeliveryIssueSchema = z.object({
  category: z.enum([
    'DELIVERY_DELAYED',
    'WRONG_QUANTITY_DELIVERED',
    'DAMAGED_PRODUCE',
    'MISSING_PRODUCE',
    'DELIVERY_NOT_RECEIVED',
    'OTHER_DELIVERY_ISSUE',
  ]),
  description: z
    .string()
    .trim()
    .min(10, 'Please describe the delivery issue clearly (minimum 10 characters)')
    .max(2000),
  evidenceUrls: z.array(z.string().trim().min(1).max(1000)).max(8).optional().default([]),
});

module.exports = {
  updateBuyerProfileSchema,
  addressSchema,
  updateAddressSchema,
  updateSettingsSchema,
  changePasswordSchema,
  compareListingsSchema,
  createDirectOrderSchema,
  cancelDirectOrderSchema,
  sendDiscussionMessageSchema,
  proposeTermsSchema,
  confirmAgreementSchema,
  approveQualityEscrowSchema,
  verifyEscrowPaymentSchema,
  sandboxEscrowActionSchema,
  raiseQualityDisputeSchema,
  raiseDeliveryIssueSchema,
};
