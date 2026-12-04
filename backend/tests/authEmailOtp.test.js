jest.mock('../src/lib/prisma', () => {
  const prisma = {
    user: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    otpCode: {
      count: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  };
  prisma.$transaction = jest.fn((callback) => callback(prisma));
  return prisma;
});

jest.mock('../src/services/email.service', () => ({
  sendEmailVerificationCode: jest.fn(),
}));

jest.mock('bcryptjs', () => ({
  compare: jest.fn().mockResolvedValue(true),
}));

const crypto = require('crypto');
const prisma = require('../src/lib/prisma');
const emailService = require('../src/services/email.service');
const authService = require('../src/services/auth.service');

function hashOtp(code) {
  return crypto
    .createHmac('sha256', process.env.OTP_SECRET || process.env.JWT_ACCESS_SECRET)
    .update(code)
    .digest('hex');
}

describe('logistics email verification OTP', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'test-access-secret';
    process.env.OTP_SECRET = '';
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-logistics-1',
      email: 'driver@example.com',
      isEmailVerified: false,
      status: 'PENDING_VERIFICATION',
    });
    prisma.otpCode.count.mockResolvedValue(0);
    prisma.otpCode.updateMany.mockResolvedValue({ count: 1 });
    prisma.otpCode.create.mockResolvedValue({ id: 'otp-1' });
    emailService.sendEmailVerificationCode.mockResolvedValue(false);
  });

  it('sends and persists a hashed email code, exposing a development code only outside production', async () => {
    const result = await authService.requestEmailOtp(' DRIVER@EXAMPLE.COM ');

    expect(result.devCode).toMatch(/^\d{6}$/);
    expect(prisma.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { email: { equals: 'driver@example.com', mode: 'insensitive' } },
    }));
    expect(prisma.otpCode.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        userId: 'user-logistics-1',
        purpose: 'EMAIL_VERIFY',
        code: hashOtp(result.devCode),
      }),
    }));
    expect(emailService.sendEmailVerificationCode).toHaveBeenCalledWith(
      'driver@example.com',
      result.devCode,
      300,
    );
  });

  it('atomically consumes a valid code and activates the verified account', async () => {
    const code = '349821';
    prisma.otpCode.findFirst.mockResolvedValue({
      id: 'otp-1',
      code: hashOtp(code),
      attempts: 0,
      lockedUntil: null,
    });

    const result = await authService.verifyEmailOtp('driver@example.com', code);

    expect(result).toEqual({ verified: true });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.otpCode.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'otp-1', usedAt: null }),
    }));
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-logistics-1' },
      data: { isEmailVerified: true, status: 'ACTIVE' },
    });
  });

  it('tracks invalid code attempts without verifying the account', async () => {
    prisma.otpCode.findFirst.mockResolvedValue({
      id: 'otp-1',
      code: hashOtp('123456'),
      attempts: 1,
      lockedUntil: null,
    });

    await expect(authService.verifyEmailOtp('driver@example.com', '000000'))
      .rejects.toThrow(/Invalid or expired email verification code/);

    expect(prisma.otpCode.update).toHaveBeenCalledWith({
      where: { id: 'otp-1' },
      data: { attempts: 2, lockedUntil: null },
    });
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('prevents logistics password login until email verification completes', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-logistics-1',
      name: 'Test Driver',
      email: 'driver@example.com',
      phone: '+919999999999',
      role: 'LOGISTICS',
      status: 'PENDING_VERIFICATION',
      isEmailVerified: false,
      passwordHash: 'stored-hash',
    });

    await expect(authService.login('driver@example.com', 'Password1'))
      .rejects.toThrow(/Verify your email/);
  });

  it('prevents logistics phone-OTP login from bypassing email verification', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-logistics-1',
      role: 'LOGISTICS',
      status: 'PENDING_VERIFICATION',
      isEmailVerified: false,
    });

    await expect(authService.loginWithOtp('+919999999999', '123456'))
      .rejects.toThrow(/Verify your email/);
    expect(prisma.otpCode.findFirst).not.toHaveBeenCalled();
  });
});
