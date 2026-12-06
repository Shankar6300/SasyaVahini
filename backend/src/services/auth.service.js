/**
 * SasyaVahini — Auth Service
 *
 * Business logic for registration, login, token refresh, and OTP.
 * No HTTP objects here — pure functions that throw AppError subclasses.
 *
 * Owner: Member 1
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const prisma = require('../lib/prisma');
const logger = require('../utils/logger');
const otpService = require('./otp.service');
const googleAuthService = require('./googleAuth.service');
const emailService = require('./email.service');
const {
  ConflictError,
  AuthenticationError,
  NotFoundError,
  BusinessRuleError,
  RateLimitError,
  ValidationError,
} = require('../utils/errors');

const BCRYPT_ROUNDS = 12;
const MAX_OTP_ATTEMPTS = 5;

function normalizePhone(phone) {
  return (phone || '').trim();
}

function hashOtp(code) {
  const secret = process.env.OTP_SECRET || process.env.JWT_ACCESS_SECRET;
  return crypto.createHmac('sha256', secret).update(code).digest('hex');
}

function codesMatch(input, stored) {
  const inputHash = Buffer.from(hashOtp(input), 'hex');
  const storedHash = Buffer.from(stored, 'hex');
  return inputHash.length === storedHash.length && crypto.timingSafeEqual(inputHash, storedHash);
}

// ─── Token helpers ────────────────────────────────────────────────────────────

function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, status: user.status },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m' },
  );
}

function signRefreshToken(user) {
  return jwt.sign(
    { sub: user.id, jti: uuidv4() },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d' },
  );
}

function calcRefreshExpiry() {
  const days = parseInt((process.env.JWT_REFRESH_EXPIRES_IN || '7d').replace('d', ''), 10);
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

async function issueTokens(user, meta = {}) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const tokenHash = await bcrypt.hash(refreshToken, 10);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: calcRefreshExpiry(),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    },
  });

  const { passwordHash: _ph, ...safeUser } = user;
  return { user: safeUser, accessToken, refreshToken };
}

// ─── Registration ─────────────────────────────────────────────────────────────

async function register(data, meta = {}) {
  const {
    name,
    email,
    phone,
    password,
    role,
    preferredLocale,
    googleId,
    avatarUrl,
    emailOtpCode,
    requireEmailVerification,
    // Farmer-specific fields
    landSizeAcres,
    state,
    district,
    village,
    produceTypes,
    // Buyer-specific fields
    organizationName,
    buyerType,
    gstNumber,
    deliveryState,
    deliveryDistrict,
    deliveryAddress,
    // FPO-specific fields
    fpoName,
    registrationNo,
    memberCount,
    // Logistics & Transport Partner enriched fields
    companyName,
    licenseNo,
    serviceStates,
    serviceDistricts,
    partnerType,
    ownerName,
    dob,
    emergencyContact,
    profilePhotoUrl,
    drivingLicenceNo,
    licenceExpiry,
    permittedClasses,
    licenceFrontUrl,
    licenceBackUrl,
    panNumber,
    gstin,
    businessRegNo,
    businessCertUrl,
    ownershipType,
    accountHolderName,
    bankName,
    accountNumber,
    ifscCode,
    // Primary vehicle inputs
    vehicleNumber,
    vehicleType,
    capacityKg,
    driverName,
    driverPhone,
    make,
    model,
    manufacturingYear,
    category,
    fuelType,
    gvwKg,
    mileageKmpl,
    dimensions,
    isRefrigerated,
    minTempC,
    maxTempC,
    baseHub,
    photoUrls,
    // Document uploads
    rcNumber,
    rcDocUrl,
    rcExpiry,
    insuranceNumber,
    insuranceDocUrl,
    insuranceExpiry,
    fitnessNumber,
    fitnessDocUrl,
    fitnessExpiry,
    permitNumber,
    permitDocUrl,
    permitExpiry,
    pucNumber,
    pucDocUrl,
    pucExpiry,
    taxNumber,
    taxDocUrl,
    taxExpiry,
    documents,
  } = data;

  // Unique checks
  const normalizedEmail = (email || '').trim().toLowerCase();
  const normalizedPhone = (phone || '').trim();

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { equals: normalizedEmail, mode: 'insensitive' } },
        { phone: normalizedPhone },
        ...(googleId ? [{ googleId }] : []),
      ],
    },
    select: { email: true, phone: true, googleId: true },
  });

  if (existing) {
    if (existing.email.toLowerCase() === normalizedEmail) throw new ConflictError('Email is already registered');
    if (googleId && existing.googleId === googleId) throw new ConflictError('Google account is already registered');
    throw new ConflictError('Phone number is already registered');
  }

  let emailVerifiedViaOtp = false;
  if ((requireEmailVerification || emailOtpCode) && !googleId) {
    const cleanCode = String(emailOtpCode || '').trim();
    if (!cleanCode) {
      throw new ValidationError('Email OTP verification is required before creating an account.');
    }
    const cleanIdentifier = otpService.normalizeIdentifier(normalizedEmail);
    const otpRecord = await prisma.otpCode.findFirst({
      where: {
        identifier: cleanIdentifier,
        purpose: 'EMAIL_VERIFY',
      },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    const withinVerifiedGrace =
      otpRecord?.usedAt && now.getTime() - new Date(otpRecord.usedAt).getTime() <= 15 * 60 * 1000;
    const isFresh = Boolean(otpRecord && !otpRecord.usedAt);

    if (!otpRecord || (!isFresh && !withinVerifiedGrace)) {
      throw new AuthenticationError('Email verification OTP has expired or is missing. Please request a new code.');
    }
    if (new Date(otpRecord.expiresAt) < now) {
      throw new AuthenticationError('Email verification OTP has expired. Please request a new code.');
    }
    if ((otpRecord.attempts || 0) >= MAX_OTP_ATTEMPTS) {
      throw new AuthenticationError('Maximum OTP verification attempts exceeded. Please request a new code.');
    }
    if (otpService.hashOtp(cleanCode) !== otpRecord.code) {
      await prisma.otpCode.update({
        where: { id: otpRecord.id },
        data: { attempts: (otpRecord.attempts || 0) + 1 },
      }).catch(() => {});
      throw new AuthenticationError('Invalid email verification OTP.');
    }
    if (!otpRecord.usedAt) {
      await prisma.otpCode.update({
        where: { id: otpRecord.id },
        data: { usedAt: now },
      }).catch(() => {});
    }
    emailVerifiedViaOtp = true;
  }

  if (vehicleNumber && prisma.vehicle) {
    const existingVehicle = await prisma.vehicle.findUnique({
      where: { vehicleNumber: vehicleNumber.trim().toUpperCase() },
      select: { id: true },
    });
    if (existingVehicle) {
      throw new ConflictError(
        `Vehicle number ${vehicleNumber.trim().toUpperCase()} is already registered in the system. Please enter your unique vehicle number.`
      );
    }
  }

  if (!password && !googleId) {
    throw new ValidationError('Password is required.');
  }
  const rawPassword = password && String(password).length > 0 ? password : crypto.randomBytes(24).toString('hex');
  const passwordHash = await bcrypt.hash(rawPassword, BCRYPT_ROUNDS);

  // Normalize array fields
  const parsedProduce = Array.isArray(produceTypes)
    ? produceTypes
    : typeof produceTypes === 'string' && produceTypes.trim()
    ? produceTypes.split(',').map((s) => s.trim())
    : [];

  const parsedStates = Array.isArray(serviceStates)
    ? serviceStates
    : typeof serviceStates === 'string' && serviceStates.trim()
    ? serviceStates.split(',').map((s) => s.trim())
    : state ? [state] : [];

  const parsedDistricts = Array.isArray(serviceDistricts)
    ? serviceDistricts
    : typeof serviceDistricts === 'string' && serviceDistricts.trim()
    ? serviceDistricts.split(',').map((s) => s.trim())
    : district ? [district] : [];

  const parsedPermittedClasses = Array.isArray(permittedClasses)
    ? permittedClasses
    : typeof permittedClasses === 'string' && permittedClasses.trim()
    ? permittedClasses.split(',').map((s) => s.trim())
    : ['LMV'];

  // Construct vehicle documents list if documents or individual uploads provided
  const vehicleDocs = [];
  if (Array.isArray(documents) && documents.length > 0) {
    for (const d of documents) {
      if (d.docType && (d.fileUrl || d.frontUrl)) {
        vehicleDocs.push({
          docType: d.docType,
          docNumber: d.docNumber || null,
          fileUrl: d.fileUrl || d.frontUrl || '',
          frontUrl: d.frontUrl || null,
          backUrl: d.backUrl || null,
          issueDate: d.issueDate ? new Date(d.issueDate) : null,
          expiryDate: d.expiryDate ? new Date(d.expiryDate) : null,
          verificationStatus: 'PENDING',
        });
      }
    }
  } else {
    if (rcDocUrl || rcNumber) {
      vehicleDocs.push({
        docType: 'RC',
        docNumber: rcNumber || null,
        fileUrl: rcDocUrl || 'https://storage.sasyavahini.gov.in/docs/rc_sample.pdf',
        expiryDate: rcExpiry ? new Date(rcExpiry) : null,
        verificationStatus: 'PENDING',
      });
    }
    if (insuranceDocUrl || insuranceNumber) {
      vehicleDocs.push({
        docType: 'INSURANCE',
        docNumber: insuranceNumber || null,
        fileUrl: insuranceDocUrl || 'https://storage.sasyavahini.gov.in/docs/insurance_sample.pdf',
        expiryDate: insuranceExpiry ? new Date(insuranceExpiry) : null,
        verificationStatus: 'PENDING',
      });
    }
    if (fitnessDocUrl || fitnessNumber) {
      vehicleDocs.push({
        docType: 'FITNESS',
        docNumber: fitnessNumber || null,
        fileUrl: fitnessDocUrl || 'https://storage.sasyavahini.gov.in/docs/fitness_sample.pdf',
        expiryDate: fitnessExpiry ? new Date(fitnessExpiry) : null,
        verificationStatus: 'PENDING',
      });
    }
    if (permitDocUrl || permitNumber) {
      vehicleDocs.push({
        docType: 'PERMIT',
        docNumber: permitNumber || null,
        fileUrl: permitDocUrl || 'https://storage.sasyavahini.gov.in/docs/permit_sample.pdf',
        expiryDate: permitExpiry ? new Date(permitExpiry) : null,
        verificationStatus: 'PENDING',
      });
    }
    if (pucDocUrl || pucNumber) {
      vehicleDocs.push({
        docType: 'PUC',
        docNumber: pucNumber || null,
        fileUrl: pucDocUrl || 'https://storage.sasyavahini.gov.in/docs/puc_sample.pdf',
        expiryDate: pucExpiry ? new Date(pucExpiry) : null,
        verificationStatus: 'PENDING',
      });
    }
    if (taxDocUrl || taxNumber) {
      vehicleDocs.push({
        docType: 'ROAD_TAX',
        docNumber: taxNumber || null,
        fileUrl: taxDocUrl || 'https://storage.sasyavahini.gov.in/docs/tax_sample.pdf',
        expiryDate: taxExpiry ? new Date(taxExpiry) : null,
        verificationStatus: 'PENDING',
      });
    }
  }

  const user = await prisma.user.create({
    data: {
      name: (name || '').trim(),
      email: normalizedEmail,
      phone: normalizedPhone,
      passwordHash,
      role,
      preferredLocale: preferredLocale || 'en',
      status: 'PENDING_VERIFICATION',
      googleId: googleId || undefined,
      avatarUrl: avatarUrl || undefined,
      isEmailVerified: Boolean(googleId || emailVerifiedViaOtp),
      isPhoneVerified: false,
      // Create role profile with provided attributes
      farmerProfile:
        role === 'FARMER'
          ? {
              create: {
                state: state || 'Maharashtra',
                district: district || 'Pune',
                village: village || '',
                landSizeAcres: landSizeAcres ? Number(landSizeAcres) : 1.0,
                produceTypes: parsedProduce,
              },
            }
          : undefined,
      fpoProfile:
        role === 'FPO'
          ? {
              create: {
                fpoName: fpoName || `${name} Producer Co.`,
                registrationNo: registrationNo || `FPO-${Date.now().toString().slice(-6)}`,
                memberCount: memberCount ? Number(memberCount) : 10,
                state: state || 'Maharashtra',
                district: district || 'Pune',
                address: village || district || '',
              },
            }
          : undefined,
      buyerProfile:
        role === 'BUYER'
          ? {
              create: {
                organizationName: organizationName || `${name} Enterprise`,
                buyerType: buyerType || 'Wholesaler',
                gstNumber: gstNumber || null,
                deliveryState: deliveryState || state || 'Maharashtra',
                deliveryDistrict: deliveryDistrict || district || 'Pune',
                deliveryAddress: deliveryAddress || '',
              },
            }
          : undefined,
      logisticsProfile:
        role === 'LOGISTICS'
          ? {
              create: {
                partnerType: partnerType || 'VEHICLE_OWNER',
                companyName: companyName || (partnerType === 'DRIVER' ? `${name} (Driver)` : `${name} Transport & Logistics`),
                licenseNo: licenseNo || drivingLicenceNo || `LOG-${Date.now().toString().slice(-6)}`,
                serviceStates: parsedStates.length ? parsedStates : ['Maharashtra'],
                serviceDistricts: parsedDistricts.length ? parsedDistricts : ['Pune', 'Nashik'],
                ownerName: ownerName || name,
                dob: dob ? new Date(dob) : null,
                emergencyContact: emergencyContact || null,
                profilePhotoUrl: profilePhotoUrl || null,
                drivingLicenceNo: drivingLicenceNo || null,
                licenceExpiry: licenceExpiry ? new Date(licenceExpiry) : null,
                permittedClasses: parsedPermittedClasses,
                licenceFrontUrl: licenceFrontUrl || null,
                licenceBackUrl: licenceBackUrl || null,
                driverVerified: false,
                panNumber: panNumber || null,
                gstin: gstin || null,
                businessRegNo: businessRegNo || null,
                businessCertUrl: businessCertUrl || null,
                ownershipType: ownershipType || 'Individual',
                accountHolderName: accountHolderName || name,
                bankName: bankName || null,
                accountNumber: accountNumber || null,
                ifscCode: ifscCode || null,
                verificationStatus: 'PENDING',
                vehicles: vehicleNumber
                  ? {
                      create: {
                        vehicleNumber: vehicleNumber.trim().toUpperCase(),
                        vehicleType:
                          vehicleType ||
                          (category === 'HCV' ? 'Truck' : category === 'SCV' ? 'Tempo' : 'Mini-Truck'),
                        capacityKg: capacityKg ? Number(capacityKg) : 2500,
                        driverName: driverName || ownerName || name,
                        driverPhone: driverPhone || phone,
                        make: make || 'Tata',
                        model: model || 'Intra V30',
                        manufacturingYear: manufacturingYear ? Number(manufacturingYear) : 2023,
                        category: category || 'MCV',
                        fuelType: fuelType || 'DIESEL',
                        gvwKg: gvwKg ? Number(gvwKg) : null,
                        mileageKmpl: mileageKmpl ? Number(mileageKmpl) : 14.5,
                        dimensions: dimensions || '10ft x 5.5ft x 5ft',
                        isRefrigerated: !!isRefrigerated,
                        minTempC: minTempC !== undefined && minTempC !== '' ? Number(minTempC) : null,
                        maxTempC: maxTempC !== undefined && maxTempC !== '' ? Number(maxTempC) : null,
                        baseHub: baseHub || 'Pune Agri Hub',
                        operatingDistricts: parsedDistricts.length ? parsedDistricts : ['Pune', 'Nashik'],
                        photoUrls: photoUrls ? (Array.isArray(photoUrls) ? photoUrls : [photoUrls]) : [],
                        documents: vehicleDocs.length > 0 ? { create: vehicleDocs } : undefined,
                      },
                    }
                  : undefined,
              },
            }
          : undefined,
    },
    select: { id: true, name: true, email: true, phone: true, role: true, status: true, createdAt: true },
  });

  logger.info('User registered with enriched profile', { userId: user.id, role });
  if (googleId) {
    return issueTokens(user, meta);
  }
  return user;
}

// ─── Login ────────────────────────────────────────────────────────────────────

async function login(email, password, meta = {}) {
  const normalizedEmail = (email || '').trim().toLowerCase();

  const user = await prisma.user.findFirst({
    where: {
      email: { equals: normalizedEmail, mode: 'insensitive' },
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      status: true,
      isEmailVerified: true,
      passwordHash: true,
    },
  });

  if (!user) throw new AuthenticationError('Invalid email or password');

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw new AuthenticationError('Invalid email or password');

  if (user.status === 'SUSPENDED') {
    throw new AuthenticationError('Your account has been suspended. Contact support.');
  }
  if (user.role === 'LOGISTICS' && !user.isEmailVerified) {
    throw new AuthenticationError('Verify your email before signing in to the logistics portal.');
  }

  logger.info('User logged in', { userId: user.id, role: user.role });
  return issueTokens(user, meta);
}

// ─── Refresh Token ────────────────────────────────────────────────────────────

async function refreshAccessToken(rawRefreshToken) {
  let payload;
  try {
    payload = jwt.verify(rawRefreshToken, process.env.JWT_REFRESH_SECRET);
  } catch {
    throw new AuthenticationError('Invalid or expired refresh token');
  }

  // Find all active tokens for this user and check hashes
  const dbTokens = await prisma.refreshToken.findMany({
    where: { userId: payload.sub, revokedAt: null, expiresAt: { gt: new Date() } },
  });

  let matchedToken = null;
  for (const t of dbTokens) {
    const match = await bcrypt.compare(rawRefreshToken, t.tokenHash);
    if (match) { matchedToken = t; break; }
  }

  if (!matchedToken) {
    // Possible token reuse — revoke ALL tokens for this user (security measure)
    await prisma.refreshToken.updateMany({
      where: { userId: payload.sub },
      data: { revokedAt: new Date() },
    });
    logger.warn('Refresh token reuse detected — all tokens revoked', { userId: payload.sub });
    throw new AuthenticationError('Refresh token is invalid or already used');
  }

  // Revoke old token (rotation)
  await prisma.refreshToken.update({
    where: { id: matchedToken.id },
    data: { revokedAt: new Date() },
  });

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, role: true, status: true, isEmailVerified: true },
  });

  if (!user || user.status === 'SUSPENDED') {
    throw new AuthenticationError('Account is not active');
  }
  if (user.role === 'LOGISTICS' && !user.isEmailVerified) {
    throw new AuthenticationError('Verify your email before signing in to the logistics portal.');
  }

  const newAccessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);
  const newHash = await bcrypt.hash(newRefreshToken, 10);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: newHash,
      expiresAt: calcRefreshExpiry(),
    },
  });

  logger.info('Token refreshed', { userId: user.id });
  return { accessToken: newAccessToken, refreshToken: newRefreshToken };
}

// ─── OTP (Production Ready: Email + SMS) ──────────────────────────────────────

async function requestOtp(identifierOrPhone, purpose = 'LOGIN') {
  const identifier = identifierOrPhone?.phone || identifierOrPhone?.email || identifierOrPhone?.identifier || identifierOrPhone;
  if (!identifier) {
    throw new BusinessRuleError('Phone number or email is required to request OTP');
  }

  // Look up user if exists to personalize
  const isEmail = identifier.includes('@');
  const user = await prisma.user.findFirst({
    where: isEmail
      ? { email: { equals: identifier.trim().toLowerCase(), mode: 'insensitive' } }
      : { phone: identifier.trim() },
    select: { id: true, name: true, email: true, phone: true }
  });

  if (purpose === 'EMAIL_VERIFY' && isEmail && user) {
    throw new ConflictError('Email is already registered. Please sign in instead.');
  }
  if (purpose === 'LOGIN' && isEmail && !user) {
    throw new NotFoundError('No account found with this email address. Please create an account first.');
  }

  return await otpService.sendOtp({
    identifier,
    purpose,
    userId: user?.id || null,
    userName: user?.name || null
  });
}

async function requestEmailOtp(email) {
  const normalizedEmail = (email || '').trim().toLowerCase();
  const user = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
    select: { id: true, email: true, isEmailVerified: true },
  });
  if (!user) throw new NotFoundError('User with this email address');
  if (user.isEmailVerified) return { verified: true, message: 'Email is already verified.' };

  const purpose = 'EMAIL_VERIFY';
  const recentRequestCount = await prisma.otpCode.count({
    where: {
      userId: user.id,
      purpose,
      createdAt: { gte: new Date(Date.now() - 60 * 1000) },
    },
  });
  if (recentRequestCount >= 3) {
    throw new RateLimitError('Too many email verification requests. Please wait one minute.');
  }

  await prisma.otpCode.updateMany({
    where: { userId: user.id, purpose, usedAt: null },
    data: { usedAt: new Date() },
  });

  const code = crypto.randomInt(100000, 1000000).toString();
  const expirySeconds = parseInt(process.env.OTP_EXPIRY_SECONDS || '300', 10);
  const otp = await prisma.otpCode.create({
    data: {
      userId: user.id,
      code: hashOtp(code),
      purpose,
      expiresAt: new Date(Date.now() + expirySeconds * 1000),
    },
  });

  try {
    const emailSent = await emailService.sendEmailVerificationCode(user.email, code, expirySeconds);
    return {
      message: emailSent ? 'Email verification code sent.' : 'Email verification code generated for development.',
      expiresIn: expirySeconds,
      ...(process.env.NODE_ENV !== 'production' ? { devCode: code } : {}),
    };
  } catch (err) {
    await prisma.otpCode.update({
      where: { id: otp.id },
      data: { usedAt: new Date() },
    });
    throw err;
  }
}

async function verifyOtp(identifierOrPhone, code, purpose = 'LOGIN') {
  const identifier = identifierOrPhone?.phone || identifierOrPhone?.email || identifierOrPhone?.identifier || identifierOrPhone;
  const rawCode = code || identifierOrPhone?.code;

  const result = await otpService.verifyOtp({
    identifier,
    otp: rawCode,
    purpose
  });

  if (!result.success) {
    throw new AuthenticationError(result.message);
  }

  // If this was a login OTP, generate tokens
  if (purpose === 'LOGIN') {
    const isEmail = identifier.includes('@');
    const user = await prisma.user.findFirst({
      where: isEmail
        ? { email: { equals: identifier.trim().toLowerCase(), mode: 'insensitive' } }
        : { phone: identifier.trim() },
      select: { id: true, name: true, email: true, phone: true, role: true, status: true }
    });

    if (user) {
      if (user.status === 'SUSPENDED') {
        throw new AuthenticationError('Your account has been suspended. Contact support.');
      }
      const accessToken = signAccessToken(user);
      const refreshToken = signRefreshToken(user);
      const tokenHash = await bcrypt.hash(refreshToken, 10);

      await prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: calcRefreshExpiry()
        }
      });

      return { verified: true, user, accessToken, refreshToken };
    }
  }

  return { verified: true, message: result.message };
}

// ─── Google OAuth Login / Registration ─────────────────────────────────────────

async function googleLogin(idToken, intendedRole = null, meta = {}) {
  const googleData = await googleAuthService.verifyIdToken(idToken);
  const { googleId, email, name, picture, emailVerified } = googleData;

  // Security Check: Google email MUST be verified to allow authentication or account linking
  if (!emailVerified) {
    throw new AuthenticationError('Google account email is not verified. Please verify your email with Google first.');
  }

  // 1. Try to find user by googleId
  let user = await prisma.user.findUnique({
    where: { googleId },
    select: { id: true, name: true, email: true, phone: true, role: true, status: true, avatarUrl: true, googleId: true }
  });

  // 2. If not found by googleId, check by email
  if (!user && email) {
    const existingByEmail = await prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true, name: true, email: true, phone: true, role: true, status: true, avatarUrl: true, googleId: true }
    });

    if (existingByEmail) {
      // Prevent account takeover on administrative accounts
      if (existingByEmail.role === 'ADMIN') {
        throw new AuthenticationError('Administrator accounts cannot be accessed via Google sign-in. Please use administrator credentials.');
      }

      // Prevent re-linking if already linked to a different Google account
      if (existingByEmail.googleId && existingByEmail.googleId !== googleId) {
        throw new ConflictError('This account is already linked to a different Google profile.');
      }

      // Link Google account to existing user
      user = await prisma.user.update({
        where: { id: existingByEmail.id },
        data: {
          googleId,
          isEmailVerified: true,
          avatarUrl: existingByEmail.avatarUrl || picture || undefined
        },
        select: { id: true, name: true, email: true, phone: true, role: true, status: true, avatarUrl: true, googleId: true }
      });
      logger.info('Linked Google account to existing user', { userId: user.id, email });
    }
  }

  // 3. If still not found, return registration intent (prevents bypass of registration / mobile validation)
  if (!user) {
    // Prohibit registering as ADMIN via Google OAuth
    const safeRole = intendedRole === 'ADMIN' ? 'FARMER' : (intendedRole || 'FARMER');
    return {
      requiresRegistration: true,
      googleId,
      email,
      name,
      avatarUrl: picture,
      role: safeRole
    };
  }

  if (user.status === 'SUSPENDED') {
    throw new AuthenticationError('Your account has been suspended. Contact support.');
  }

  // Issue session tokens
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  const tokenHash = await bcrypt.hash(refreshToken, 10);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: calcRefreshExpiry(),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress
    }
  });

  logger.info('User logged in via Google OAuth', { userId: user.id, role: user.role });
  return { user, accessToken, refreshToken };
}

async function verifyEmailOtp(email, code) {
  const normalizedEmail = (email || '').trim().toLowerCase();
  const user = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
    select: { id: true, status: true },
  });
  if (!user) throw new AuthenticationError('Invalid or expired email verification code');

  const otp = await prisma.otpCode.findFirst({
    where: {
      userId: user.id,
      purpose: 'EMAIL_VERIFY',
      usedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });
  if (!otp) throw new AuthenticationError('Invalid or expired email verification code');
  if (otp.lockedUntil && otp.lockedUntil > new Date()) {
    throw new AuthenticationError('Too many invalid attempts. Request a new email verification code.', 'OTP_LOCKED');
  }

  if (!codesMatch(code, otp.code)) {
    const attempts = otp.attempts + 1;
    const lockedUntil = attempts >= MAX_OTP_ATTEMPTS
      ? new Date(Date.now() + 15 * 60 * 1000)
      : null;
    await prisma.otpCode.update({
      where: { id: otp.id },
      data: { attempts, lockedUntil },
    });
    throw new AuthenticationError(
      lockedUntil
        ? 'Too many invalid attempts. Request a new email verification code.'
        : 'Invalid or expired email verification code',
      lockedUntil ? 'OTP_LOCKED' : 'AUTHENTICATION_ERROR',
    );
  }

  await prisma.$transaction(async (tx) => {
    const consumed = await tx.otpCode.updateMany({
      where: { id: otp.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (consumed.count !== 1) {
      throw new AuthenticationError('Invalid or expired email verification code');
    }
    await tx.user.update({
      where: { id: user.id },
      data: user.status === 'PENDING_VERIFICATION'
        ? { isEmailVerified: true, status: 'ACTIVE' }
        : { isEmailVerified: true },
    });
  });

  logger.info('Email OTP verified', { userId: user.id });
  return { verified: true };
}

async function loginWithOtp(identifierOrPhone, code, meta = {}) {
  const rawId = String(identifierOrPhone || '').trim();
  const isEmail = rawId.includes('@');
  const cleanId = isEmail ? rawId.toLowerCase() : normalizePhone(rawId);

  const userSelect = {
    id: true,
    name: true,
    email: true,
    phone: true,
    role: true,
    status: true,
    isEmailVerified: true,
    passwordHash: true,
  };

  const user = isEmail
    ? await prisma.user.findFirst({
        where: { email: { equals: cleanId, mode: 'insensitive' } },
        select: userSelect,
      })
    : await prisma.user.findUnique({
        where: { phone: cleanId },
        select: userSelect,
      });
  if (!user) throw new AuthenticationError('Invalid OTP');
  if (user.status === 'SUSPENDED') {
    throw new AuthenticationError('Your account has been suspended. Contact support.');
  }
  if (user.role === 'LOGISTICS' && !user.isEmailVerified) {
    throw new AuthenticationError('Verify your email before signing in to the logistics portal.');
  }

  const verifyResult = await otpService.verifyOtp({
    identifier: cleanId,
    otp: code,
    purpose: 'LOGIN',
  });
  if (!verifyResult.success) {
    throw new AuthenticationError(verifyResult.message || 'Invalid OTP');
  }
  logger.info('User logged in with OTP', { userId: user.id, role: user.role });
  return issueTokens(user, meta);
}

// ─── Logout ───────────────────────────────────────────────────────────────────

async function logout(userId, rawRefreshToken) {
  if (!rawRefreshToken) return;
  const dbTokens = await prisma.refreshToken.findMany({
    where: { userId, revokedAt: null },
  });
  for (const t of dbTokens) {
    const match = await bcrypt.compare(rawRefreshToken, t.tokenHash);
    if (match) {
      await prisma.refreshToken.update({ where: { id: t.id }, data: { revokedAt: new Date() } });
      break;
    }
  }
  logger.info('User logged out', { userId });
}

module.exports = {
  register,
  login,
  refreshAccessToken,
  requestOtp,
  verifyOtp,
  requestEmailOtp,
  verifyEmailOtp,
  loginWithOtp,
  logout,
  googleLogin,
};
