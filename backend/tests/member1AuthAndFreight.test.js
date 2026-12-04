/**
 * SasyaVahini — Unit Tests for Fair Freight Overlay & Email-OTP / Google Onboarding
 */

const prisma = require('../src/lib/prisma');
const authService = require('../src/services/auth.service');
const otpService = require('../src/services/otp.service');
const { registerSchema } = require('../src/schemas/auth.schema');
const {
  estimateDirectOrderFreight,
  resolveLiveShipmentOverlay
} = require('../src/utils/farmerFreight');

describe('Member 1 Freight Estimation, Shipment Overlay & Email-OTP Auth', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('farmerFreight helpers', () => {
    test('uses shared parcel rate card for orders under 100 kg and tempo for bulk orders', () => {
      const smallOrder = {
        quantityKg: 50,
        proposedUnitPrice: 30,
        estimatedProduceAmount: 1500,
        listing: { district: 'Pune', village: 'Manchar' },
        deliveryAddressJson: { district: 'Nashik', city: 'Nashik' }
      };
      const bulkOrder = {
        ...smallOrder,
        quantityKg: 500,
        estimatedProduceAmount: 15000
      };

      const smallEst = estimateDirectOrderFreight(smallOrder, {});
      const bulkEst = estimateDirectOrderFreight(bulkOrder, {});

      expect(smallEst.distanceKm).toBeGreaterThan(0);
      expect(smallEst.vehicleType).toMatch(/Shared/i);
      expect(smallEst.estimatedLogisticsFee).toBeLessThan(bulkEst.estimatedLogisticsFee);
      expect(bulkEst.vehicleType).toMatch(/Tempo/i);
      expect(bulkEst.totalLandedEstimate).toBeGreaterThan(15000);
    });

    test('overlays Shipment TRANSIT milestone and assigned Vehicle driver details onto Farmer order', () => {
      const order = {
        status: 'DELIVERY_PARTNER_REQUESTED',
        deliveryDispatchStatus: 'SEARCHING_DRIVER',
        assignedDriverName: null,
        shipment: {
          id: 'shp-1',
          trackingNumber: 'SHP-DIR-123',
          status: 'TRANSIT',
          vehicleId: 'veh-1',
          driverPayoutRs: 650
        }
      };
      const vehicleMap = new Map([
        ['veh-1', { id: 'veh-1', driverName: 'Raju Patil', driverPhone: '+919900112233', vehicleNumber: 'MH12AB1234', vehicleType: 'Tempo' }]
      ]);

      const overlay = resolveLiveShipmentOverlay(order, vehicleMap);
      expect(overlay.effectiveStatus).toBe('IN_TRANSIT');
      expect(overlay.effectiveDispatchStatus).toBe('IN_TRANSIT');
      expect(overlay.assignedDriverName).toBe('Raju Patil');
      expect(overlay.assignedVehicleNumber).toBe('MH12AB1234');
      expect(overlay.shipment.driverPhone).toBe('+919900112233');
    });
  });

  describe('registerSchema Email OTP & Google OAuth rules', () => {
    test('permits passwordless registration when googleId is present', () => {
      const parsed = registerSchema.safeParse({
        name: 'Sita Kulkarni',
        email: 'sita.google@example.com',
        phone: '+919876543210',
        password: '',
        googleId: 'google-oauth-sub-12345',
        role: 'FPO',
        fpoName: 'Sahyadri Organic FPO',
        registrationNo: 'FPO-MH-2026-99'
      });
      expect(parsed.success).toBe(true);
    });

    test('still rejects weak password when googleId is absent', () => {
      const parsed = registerSchema.safeParse({
        name: 'Ramesh Shinde',
        email: 'ramesh@example.com',
        phone: '+919876543210',
        password: 'weak',
        role: 'FARMER',
        district: 'Pune'
      });
      expect(parsed.success).toBe(false);
    });
  });

  describe('authService.register Email OTP enforcement & Google auto-session', () => {
    test('rejects registration when requireEmailVerification=true and emailOtpCode is invalid or missing', async () => {
      jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(null);
      jest.spyOn(prisma.otpCode, 'findFirst').mockResolvedValue(null);

      await expect(
        authService.register({
          name: 'Kiran Deshmukh',
          email: 'kiran.new@example.com',
          phone: '+919876501234',
          password: 'Password1',
          role: 'FARMER',
          district: 'Pune',
          requireEmailVerification: true,
          emailOtpCode: '123456'
        })
      ).rejects.toThrow(/expired or is missing/i);
    });

    test('creates verified FARMER account when Email OTP matches consumed verification modal code', async () => {
      const code = '482910';
      jest.spyOn(prisma.user, 'findFirst').mockResolvedValue(null);
      jest.spyOn(prisma.otpCode, 'findFirst').mockResolvedValue({
        id: 'otp-rec-1',
        identifier: 'kiran.verified@example.com',
        purpose: 'EMAIL_VERIFY',
        code: otpService.hashOtp(code),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
        usedAt: new Date(Date.now() - 10 * 1000),
        attempts: 0
      });
      const createSpy = jest.spyOn(prisma.user, 'create').mockResolvedValue({
        id: 'u-verified-1',
        name: 'Kiran Deshmukh',
        email: 'kiran.verified@example.com',
        phone: '+919876501234',
        role: 'FARMER',
        status: 'PENDING_VERIFICATION',
        createdAt: new Date()
      });

      const user = await authService.register({
        name: 'Kiran Deshmukh',
        email: 'kiran.verified@example.com',
        phone: '+919876501234',
        password: 'Password1',
        role: 'FARMER',
        district: 'Pune',
        requireEmailVerification: true,
        emailOtpCode: code
      });

      expect(user.id).toBe('u-verified-1');
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            isEmailVerified: true,
            isPhoneVerified: false
          })
        })
      );
    });

    test('rejects EMAIL_VERIFY OTP request if email is already registered', async () => {
      jest.spyOn(prisma.user, 'findFirst').mockResolvedValue({
        id: 'existing-u',
        email: 'already@example.com',
        phone: '+919999999999'
      });

      await expect(authService.requestOtp('already@example.com', 'EMAIL_VERIFY')).rejects.toThrow(
        /already registered/i
      );
    });
  });
});
