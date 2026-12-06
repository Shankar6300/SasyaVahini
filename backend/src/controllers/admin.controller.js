/**
 * SasyaVahini — Admin & Governance Controller (100% Live PostgreSQL / Prisma)
 *
 * Scoped strictly to 4 core Admin modules:
 *   1. System Security & Access Management (Health, Admin Roles, Financial Override Logs)
 *   2. Onboarding & KYC Verification (Farmer, FPO, Buyer, Logistics)
 *   3. Basic Fleet & Driver Eligibility (Commercial Permits & Driver Licences)
 *   4. Payment & Escrow Resolution (Held Buyer Funds & Quality/Weight Disputes)
 */

const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const { sendSuccess, sendError, buildPaginationMeta, parsePagination } = require('../utils/apiResponse');
const logger = require('../utils/logger');

/* ═══════════════════════════════════════════════════════════════════════════
 * 1. SYSTEM SECURITY, PLATFORM HEALTH & ADMIN ROLE MANAGEMENT
 * ═══════════════════════════════════════════════════════════════════════════ */

/**
 * GET /api/admin/overview
 * Live Platform Health, Role/Onboarding counts, Fleet Eligibility, Escrow Summary & Override Feed.
 */
const getOverview = async (req, res) => {
  try {
    const dbCheckStart = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - dbCheckStart;

    const [
      totalStakeholders,
      stakeholdersByRole,
      unverifiedFarmers,
      unverifiedFpos,
      pendingBuyers,
      pendingDrivers,
      unverifiedTotal,
      pendingVehicles,
      verifiedVehicles,
      totalVehicles,
      heldEscrowAgg,
      releasedEscrowAgg,
      disputedOrdersCount,
      openDisputeTicketsCount,
      adminTotal,
      adminActive,
      recentAuditLogs,
    ] = await Promise.all([
      prisma.user.count({ where: { role: { not: 'ADMIN' } } }),
      prisma.user.groupBy({ by: ['role'], where: { role: { not: 'ADMIN' } }, _count: { id: true } }),
      prisma.farmerProfile.count({ where: { aadhaarVerified: false } }),
      prisma.fPOProfile.count({ where: { registrationCertVerified: false } }),
      prisma.buyerProfile.count({
        where: { verificationStatus: { in: ['PENDING', 'NOT_SUBMITTED', 'ADDITIONAL_INFORMATION_REQUIRED'] } },
      }),
      prisma.logisticsProfile.count({ where: { verificationStatus: 'PENDING' } }),
      prisma.user.count({
        where: {
          role: { not: 'ADMIN' },
          OR: [
            { status: 'PENDING_VERIFICATION' },
            { farmerProfile: { is: { aadhaarVerified: false } } },
            { fpoProfile: { is: { registrationCertVerified: false } } },
            { logisticsProfile: { is: { verificationStatus: 'PENDING' } } },
            {
              buyerProfile: {
                is: { verificationStatus: { in: ['PENDING', 'NOT_SUBMITTED', 'ADDITIONAL_INFORMATION_REQUIRED'] } },
              },
            },
          ],
        },
      }),
      prisma.vehicle.count({ where: { verificationStatus: 'PENDING' } }),
      prisma.vehicle.count({ where: { verificationStatus: 'VERIFIED' } }),
      prisma.vehicle.count(),
      prisma.payment.aggregate({
        where: { status: { in: ['ESCROW_HELD', 'DISPUTED'] } },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      prisma.payment.aggregate({
        where: { status: 'RELEASED' },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      prisma.order.count({ where: { status: 'DISPUTED' } }),
      prisma.disputeTicket.count({ where: { status: 'OPEN' } }),
      prisma.user.count({ where: { role: 'ADMIN' } }),
      prisma.user.count({ where: { role: 'ADMIN', status: 'ACTIVE' } }),
      prisma.auditLog.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { name: true, email: true, role: true } } },
      }),
    ]);

    const roleCounts = { FARMER: 0, FPO: 0, BUYER: 0, LOGISTICS: 0 };
    stakeholdersByRole.forEach((item) => {
      if (item.role && roleCounts[item.role] !== undefined) {
        roleCounts[item.role] = item._count?.id || 0;
      }
    });

    return sendSuccess(res, {
      health: {
        apiStatus: 'OPERATIONAL',
        database: 'CONNECTED',
        dbLatencyMs,
        uptimeSeconds: Math.floor(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
        nodeEnv: process.env.NODE_ENV || 'development',
      },
      stats: {
        admins: { total: adminTotal, active: adminActive },
        onboarding: {
          totalStakeholders,
          pendingKyc: unverifiedTotal,
          byRole: roleCounts,
          unverifiedBreakdown: {
            farmers: unverifiedFarmers,
            fpos: unverifiedFpos,
            buyers: pendingBuyers,
            drivers: pendingDrivers,
          },
        },
        fleet: {
          totalVehicles,
          pendingVehicles,
          verifiedVehicles,
          pendingDrivers,
        },
        escrow: {
          heldAmount: Number(heldEscrowAgg?._sum?.totalAmount || 0),
          heldCount: heldEscrowAgg?._count?.id || 0,
          releasedAmount: Number(releasedEscrowAgg?._sum?.totalAmount || 0),
          releasedCount: releasedEscrowAgg?._count?.id || 0,
          openDisputes: disputedOrdersCount + openDisputeTicketsCount,
        },
      },
      recentAuditLogs,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    logger.error('Failed to retrieve admin health & overview', { error: err.message });
    return sendError(res, 'ADMIN_OVERVIEW_ERROR', 'Failed to compile platform health and security metrics', 500, {
      details: err.message,
    });
  }
};

/**
 * GET /api/admin/admins
 * Lists all ADMIN accounts for role & access governance.
 */
const getAdmins = async (req, res) => {
  try {
    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN' },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        updatedAt: true,
        createdAt: true,
        adminProfile: true,
      },
    });
    return sendSuccess(res, admins);
  } catch (err) {
    logger.error('Failed to load admin accounts', { error: err.message });
    return sendError(res, 'ADMIN_LIST_ERROR', 'Failed to load administrator accounts', 500, {
      details: err.message,
    });
  }
};

/**
 * POST /api/admin/admins
 * Creates a new Administrator user account and records the action in AuditLog.
 */
const createAdmin = async (req, res) => {
  try {
    const { name, email, phone, password, designation, department } = req.body;
    const trimmedName = String(name || '').trim();
    const trimmedEmail = String(email || '').trim().toLowerCase();
    const trimmedPhone = String(phone || '').trim();

    if (!trimmedName || !trimmedEmail || !trimmedPhone || !password) {
      return sendError(res, 'VALIDATION_ERROR', 'Name, email, phone, and password are required.', 400);
    }
    if (String(password).length < 8) {
      return sendError(res, 'VALIDATION_ERROR', 'Password must be at least 8 characters.', 400);
    }

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: trimmedEmail }, { phone: trimmedPhone }] },
    });
    if (existing) {
      return sendError(res, 'CONFLICT', 'An account with this email or phone already exists.', 409);
    }

    const passwordHash = await bcrypt.hash(String(password), 12);
    const created = await prisma.$transaction(async (tx) => {
      const adminUser = await tx.user.create({
        data: {
          name: trimmedName,
          email: trimmedEmail,
          phone: trimmedPhone,
          passwordHash,
          role: 'ADMIN',
          status: 'ACTIVE',
          isEmailVerified: true,
          isPhoneVerified: true,
          adminProfile: {
            create: {
              department: String(department || 'DoCA').trim(),
              designation: String(designation || 'Governance Officer').trim(),
            },
          },
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          status: true,
          createdAt: true,
          adminProfile: true,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'ADMIN_ACTION',
          entityType: 'User',
          entityId: adminUser.id,
          userId: req.user?.id || null,
          metadata: {
            action: 'ADMIN_ACCOUNT_CREATED',
            adminEmail: adminUser.email,
            adminName: adminUser.name,
            designation: adminUser.adminProfile?.designation || null,
          },
        },
      });

      return adminUser;
    });

    return sendSuccess(res, { admin: created, message: `Administrator ${created.name} created.` }, 201);
  } catch (err) {
    logger.error('Failed to create admin account', { error: err.message });
    return sendError(res, 'ADMIN_CREATE_ERROR', 'Failed to create administrator account', 500, {
      details: err.message,
    });
  }
};

/**
 * PATCH /api/admin/admins/:id/status
 * Activates or suspends another Administrator account (blocks self-suspension).
 */
const updateAdminStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const allowed = ['ACTIVE', 'SUSPENDED'];
    if (!status || !allowed.includes(status)) {
      return sendError(res, 'VALIDATION_ERROR', `Invalid status. Must be one of: ${allowed.join(', ')}`, 400);
    }

    if (id === req.user?.id && status !== 'ACTIVE') {
      return sendError(res, 'VALIDATION_ERROR', 'You cannot suspend your own currently signed-in Admin account.', 400);
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target || target.role !== 'ADMIN') {
      return sendError(res, 'NOT_FOUND', 'Administrator account not found.', 404);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id },
        data: { status },
        select: { id: true, name: true, email: true, role: true, status: true, updatedAt: true },
      });

      await tx.auditLog.create({
        data: {
          action: status === 'ACTIVE' ? 'USER_APPROVED' : 'USER_SUSPENDED',
          entityType: 'User',
          entityId: id,
          userId: req.user?.id || null,
          metadata: {
            action: 'ADMIN_STATUS_UPDATED',
            targetEmail: target.email,
            previousStatus: target.status,
            newStatus: status,
          },
        },
      });

      if (status === 'SUSPENDED') {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      return user;
    });

    return sendSuccess(res, { admin: updated, message: `Admin ${updated.name} updated to ${status}.` });
  } catch (err) {
    logger.error('Failed to update admin status', { error: err.message });
    return sendError(res, 'ADMIN_STATUS_ERROR', 'Failed to update administrator status', 500, {
      details: err.message,
    });
  }
};

/**
 * GET /api/admin/audit-logs
 * Live financial override & security event log from PostgreSQL AuditLog table.
 */
const getAuditLogs = async (req, res) => {
  try {
    const { category, search } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    const where = {};
    if (category === 'FINANCIAL_OVERRIDES') {
      where.OR = [
        { action: { in: ['PAYMENT_RELEASED', 'RESERVATION_CREATED', 'RESERVATION_RELEASED'] } },
        { entityType: { in: ['Order', 'DisputeTicket'] } },
      ];
    } else if (category === 'SECURITY') {
      where.OR = [
        { action: { in: ['USER_REGISTERED', 'USER_APPROVED', 'USER_SUSPENDED'] } },
        { entityType: { in: ['User', 'Vehicle', 'LogisticsProfile'] } },
      ];
    }

    if (search && search.trim()) {
      const q = search.trim();
      const searchCond = {
        OR: [
          { entityId: { contains: q, mode: 'insensitive' } },
          { user: { name: { contains: q, mode: 'insensitive' } } },
          { user: { email: { contains: q, mode: 'insensitive' } } },
        ],
      };
      if (where.OR) {
        where.AND = [{ OR: where.OR }, searchCond];
        delete where.OR;
      } else {
        Object.assign(where, searchCond);
      }
    }

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, name: true, email: true, role: true } },
        },
      }),
    ]);

    const meta = buildPaginationMeta(total, page, limit);
    return sendSuccess(res, logs, 200, meta);
  } catch (err) {
    logger.error('Failed to fetch audit logs', { error: err.message });
    return sendError(res, 'ADMIN_AUDIT_LOGS_ERROR', 'Failed to load financial override and security records', 500, {
      details: err.message,
    });
  }
};

/* ═══════════════════════════════════════════════════════════════════════════
 * 2. ONBOARDING & KYC VERIFICATION (FARMER, FPO, BUYER, LOGISTICS)
 * ═══════════════════════════════════════════════════════════════════════════ */

/**
 * GET /api/admin/users
 * Lists Farmers, FPOs, Buyers & Logistics Operators for KYC review and fraud prevention.
 */
const getUsers = async (req, res) => {
  try {
    const { role, status, search } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    const conditions = [{ role: { not: 'ADMIN' } }];
    if (role && role !== 'ALL') {
      conditions.push({ role });
    }
    if (status && status !== 'ALL') {
      if (status === 'UNVERIFIED') {
        conditions.push({
          OR: [
            { status: 'PENDING_VERIFICATION' },
            { farmerProfile: { is: { aadhaarVerified: false } } },
            { fpoProfile: { is: { registrationCertVerified: false } } },
            { logisticsProfile: { is: { verificationStatus: 'PENDING' } } },
            {
              buyerProfile: {
                is: { verificationStatus: { in: ['PENDING', 'NOT_SUBMITTED', 'ADDITIONAL_INFORMATION_REQUIRED'] } },
              },
            },
          ],
        });
      } else {
        conditions.push({ status });
      }
    }
    if (search && search.trim()) {
      const q = search.trim();
      conditions.push({
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          { phone: { contains: q } },
        ],
      });
    }

    const where = { AND: conditions };

    const [total, users, unverifiedCount, activeCount, suspendedCount, pendingStatusCount] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          farmerProfile: true,
          fpoProfile: true,
          buyerProfile: true,
          logisticsProfile: true,
        },
      }),
      prisma.user.count({
        where: {
          role: { not: 'ADMIN' },
          OR: [
            { status: 'PENDING_VERIFICATION' },
            { farmerProfile: { is: { aadhaarVerified: false } } },
            { fpoProfile: { is: { registrationCertVerified: false } } },
            { logisticsProfile: { is: { verificationStatus: 'PENDING' } } },
            {
              buyerProfile: {
                is: { verificationStatus: { in: ['PENDING', 'NOT_SUBMITTED', 'ADDITIONAL_INFORMATION_REQUIRED'] } },
              },
            },
          ],
        },
      }),
      prisma.user.count({ where: { role: { not: 'ADMIN' }, status: 'ACTIVE' } }),
      prisma.user.count({ where: { role: { not: 'ADMIN' }, status: 'SUSPENDED' } }),
      prisma.user.count({ where: { role: { not: 'ADMIN' }, status: 'PENDING_VERIFICATION' } }),
    ]);

    const safeUsers = users.map(({ passwordHash, ...safe }) => safe);

    const meta = {
      ...buildPaginationMeta(total, page, limit),
      summary: {
        totalStakeholders: activeCount + suspendedCount + pendingStatusCount,
        unverifiedQueueCount: unverifiedCount,
        pendingVerificationCount: pendingStatusCount,
        activeCount,
        suspendedCount,
      },
    };
    return sendSuccess(res, safeUsers, 200, meta);
  } catch (err) {
    logger.error('Failed to fetch onboarding users', { error: err.message });
    return sendError(res, 'ADMIN_USERS_ERROR', 'Failed to load user onboarding directory', 500, {
      details: err.message,
    });
  }
};

/**
 * PATCH /api/admin/users/:id/status
 * Approves or suspends a Farmer/FPO/Buyer/Logistics account and syncs profile KYC flags.
 */
const updateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, verificationStatus, remarks, verificationNotes } = req.body;
    const finalRemarks = remarks || verificationNotes;

    const statusFromVerification =
      verificationStatus === 'VERIFIED'
        ? 'ACTIVE'
        : verificationStatus === 'SUSPENDED' || verificationStatus === 'REJECTED'
        ? 'SUSPENDED'
        : verificationStatus === 'PENDING'
        ? 'PENDING_VERIFICATION'
        : null;

    const targetStatus = status || statusFromVerification;
    const allowedStatuses = ['ACTIVE', 'SUSPENDED', 'PENDING_VERIFICATION'];
    if (!targetStatus || !allowedStatuses.includes(targetStatus)) {
      return sendError(res, 'VALIDATION_ERROR', `Invalid status. Must be one of: ${allowedStatuses.join(', ')}`, 400);
    }

    const existingUser = await prisma.user.findUnique({
      where: { id },
      include: {
        farmerProfile: true,
        fpoProfile: true,
        buyerProfile: true,
        logisticsProfile: true,
      },
    });

    if (!existingUser) {
      return sendError(res, 'USER_NOT_FOUND', `User with ID ${id} was not found`, 404);
    }

    if ((existingUser.role === 'ADMIN' || existingUser.id === req.user?.id) && targetStatus !== 'ACTIVE') {
      return sendError(
        res,
        'VALIDATION_ERROR',
        'Administrator accounts cannot be suspended from the KYC onboarding console.',
        400,
      );
    }

    const isApproved = targetStatus === 'ACTIVE';
    const mappedProfileVerification =
      verificationStatus || (isApproved ? 'VERIFIED' : targetStatus === 'SUSPENDED' ? 'REJECTED' : 'PENDING');

    const updatedUser = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id },
        data: { status: targetStatus },
        select: { id: true, name: true, email: true, phone: true, role: true, status: true, updatedAt: true },
      });

      if (existingUser.buyerProfile) {
        await tx.buyerProfile.update({
          where: { userId: id },
          data: {
            verificationStatus: isApproved ? 'VERIFIED' : targetStatus === 'SUSPENDED' ? 'REJECTED' : 'PENDING',
            verificationNotes: finalRemarks || existingUser.buyerProfile.verificationNotes,
          },
        });
      }

      if (existingUser.logisticsProfile) {
        await tx.logisticsProfile.update({
          where: { userId: id },
          data: {
            verificationStatus: isApproved ? 'VERIFIED' : targetStatus === 'SUSPENDED' ? 'REJECTED' : 'PENDING',
            driverVerified: isApproved,
            licenseVerified: isApproved,
            adminRemarks: finalRemarks || existingUser.logisticsProfile.adminRemarks,
            rejectionReason: targetStatus === 'SUSPENDED' ? finalRemarks || 'Suspended by Admin' : null,
            verifiedAt: isApproved ? new Date() : existingUser.logisticsProfile.verifiedAt,
          },
        });
      }

      if (existingUser.fpoProfile) {
        await tx.fPOProfile.update({
          where: { userId: id },
          data: { registrationCertVerified: isApproved },
        });
      }

      if (existingUser.farmerProfile) {
        await tx.farmerProfile.update({
          where: { userId: id },
          data: { aadhaarVerified: isApproved },
        });
      }

      await tx.auditLog.create({
        data: {
          action: isApproved ? 'USER_APPROVED' : targetStatus === 'SUSPENDED' ? 'USER_SUSPENDED' : 'ADMIN_ACTION',
          entityType: 'User',
          entityId: id,
          userId: req.user?.id || null,
          metadata: {
            previousStatus: existingUser.status,
            newStatus: targetStatus,
            verificationStatus: mappedProfileVerification,
            role: existingUser.role,
            remarks: finalRemarks || `Updated by Admin (${req.user?.email || 'admin'})`,
          },
        },
      });

      if (targetStatus === 'SUSPENDED') {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      return u;
    });

    return sendSuccess(res, {
      user: updatedUser,
      verificationStatus: mappedProfileVerification,
      message: `${updatedUser.name} (${updatedUser.role}) updated to ${targetStatus}.`,
    });
  } catch (err) {
    logger.error('Failed to update user status', { error: err.message, userId: req.params.id });
    return sendError(res, 'UPDATE_STATUS_ERROR', 'Failed to update user verification status', 500, {
      details: err.message,
    });
  }
};

/* ═══════════════════════════════════════════════════════════════════════════
 * 3. BASIC FLEET & DRIVER ELIGIBILITY
 * ═══════════════════════════════════════════════════════════════════════════ */

/**
 * GET /api/admin/fleet
 * Commercial vehicles & transporter driver licence verification queues.
 */
const getFleetQueue = async (req, res) => {
  try {
    const [pendingVehicles, verifiedVehiclesCount, rejectedVehiclesCount, pendingPartners, allPartners] =
      await Promise.all([
        prisma.vehicle.findMany({
          where: { verificationStatus: 'PENDING' },
          include: {
            logistics: {
              include: { user: { select: { id: true, name: true, email: true, phone: true, status: true } } },
            },
            documents: true,
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.vehicle.count({ where: { verificationStatus: 'VERIFIED' } }),
        prisma.vehicle.count({ where: { verificationStatus: 'REJECTED' } }),
        prisma.logisticsProfile.findMany({
          where: { verificationStatus: 'PENDING' },
          include: {
            user: { select: { id: true, name: true, email: true, phone: true, status: true } },
            vehicles: { include: { documents: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.logisticsProfile.findMany({
          include: {
            user: { select: { id: true, name: true, email: true, phone: true, status: true } },
            vehicles: { include: { documents: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

    return sendSuccess(res, {
      stats: {
        pendingVehiclesCount: pendingVehicles.length,
        verifiedVehiclesCount,
        rejectedVehiclesCount,
        pendingPartnersCount: pendingPartners.length,
        totalPartnersCount: allPartners.length,
      },
      pendingVehicles,
      pendingPartners,
      allPartners,
    });
  } catch (err) {
    logger.error('Failed to load fleet eligibility queue', { error: err.message });
    return sendError(res, 'ADMIN_FLEET_ERROR', 'Failed to load fleet and driver eligibility queue', 500, {
      details: err.message,
    });
  }
};

/**
 * PATCH /api/admin/fleet/vehicles/:id/verify
 * Verifies or rejects a commercial vehicle's permit, fitness, insurance & RC certificates.
 */
const verifyFleetVehicle = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, adminRemarks, rejectionReason } = req.body;
    const allowed = ['VERIFIED', 'REJECTED', 'PENDING'];
    if (!status || !allowed.includes(status)) {
      return sendError(res, 'VALIDATION_ERROR', `Invalid status. Must be one of: ${allowed.join(', ')}`, 400);
    }
    if (status === 'REJECTED' && !String(rejectionReason || adminRemarks || '').trim()) {
      return sendError(res, 'VALIDATION_ERROR', 'Rejection remarks are required when rejecting a vehicle permit.', 400);
    }

    const existing = await prisma.vehicle.findUnique({ where: { id }, include: { documents: true } });
    if (!existing) {
      return sendError(res, 'VEHICLE_NOT_FOUND', `Vehicle ${id} was not found`, 404);
    }

    const isApproved = status === 'VERIFIED';
    const updated = await prisma.$transaction(async (tx) => {
      const veh = await tx.vehicle.update({
        where: { id },
        data: {
          verificationStatus: status,
          rcVerified: isApproved,
          insuranceVerified: isApproved,
          fitnessVerified: isApproved,
          permitVerified: isApproved,
          pucVerified: isApproved,
          taxVerified: isApproved,
          adminRemarks: adminRemarks || (isApproved ? 'Commercial permit & documents verified' : null),
          rejectionReason: status === 'REJECTED' ? rejectionReason || adminRemarks : null,
          verifiedAt: isApproved ? new Date() : null,
        },
        include: { documents: true, logistics: true },
      });

      if (existing.documents.length > 0) {
        await tx.vehicleDocument.updateMany({
          where: { vehicleId: id },
          data: {
            verificationStatus: status,
            adminRemarks: adminRemarks || null,
            rejectionReason: status === 'REJECTED' ? rejectionReason || adminRemarks : null,
            verifiedAt: isApproved ? new Date() : null,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          action: 'ADMIN_ACTION',
          entityType: 'Vehicle',
          entityId: id,
          userId: req.user?.id || null,
          metadata: {
            action: 'VEHICLE_VERIFICATION_UPDATED',
            vehicleNumber: veh.vehicleNumber,
            previousStatus: existing.verificationStatus,
            newStatus: status,
            remarks: adminRemarks || rejectionReason || null,
          },
        },
      });

      return veh;
    });

    return sendSuccess(res, {
      vehicle: updated,
      message: `Vehicle ${updated.vehicleNumber} marked as ${status}.`,
    });
  } catch (err) {
    logger.error('Failed to verify vehicle', { error: err.message });
    return sendError(res, 'VERIFY_VEHICLE_ERROR', 'Failed to update vehicle eligibility', 500, {
      details: err.message,
    });
  }
};

/**
 * PATCH /api/admin/fleet/drivers/:id/verify
 * Verifies or rejects a driver's commercial licence & syncs User status.
 */
const verifyFleetDriver = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, adminRemarks, rejectionReason } = req.body;
    const allowed = ['VERIFIED', 'REJECTED', 'PENDING'];
    if (!status || !allowed.includes(status)) {
      return sendError(res, 'VALIDATION_ERROR', `Invalid status. Must be one of: ${allowed.join(', ')}`, 400);
    }
    if (status === 'REJECTED' && !String(rejectionReason || adminRemarks || '').trim()) {
      return sendError(res, 'VALIDATION_ERROR', 'Rejection remarks are required when rejecting a driver licence.', 400);
    }

    const existing = await prisma.logisticsProfile.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!existing) {
      return sendError(res, 'DRIVER_NOT_FOUND', `Logistics profile ${id} was not found`, 404);
    }

    const isApproved = status === 'VERIFIED';
    const nextUserStatus = isApproved ? 'ACTIVE' : status === 'REJECTED' ? 'SUSPENDED' : 'PENDING_VERIFICATION';

    const updated = await prisma.$transaction(async (tx) => {
      const profile = await tx.logisticsProfile.update({
        where: { id },
        data: {
          verificationStatus: status,
          driverVerified: isApproved,
          licenseVerified: isApproved,
          adminRemarks: adminRemarks || (isApproved ? 'Commercial driving licence verified' : null),
          rejectionReason: status === 'REJECTED' ? rejectionReason || adminRemarks : null,
          verifiedAt: isApproved ? new Date() : null,
        },
        include: { user: { select: { id: true, name: true, email: true, phone: true, status: true } }, vehicles: true },
      });

      if (existing.userId) {
        await tx.user.update({
          where: { id: existing.userId },
          data: { status: nextUserStatus },
        });
        if (nextUserStatus === 'SUSPENDED') {
          await tx.refreshToken.updateMany({
            where: { userId: existing.userId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          action: isApproved ? 'USER_APPROVED' : 'ADMIN_ACTION',
          entityType: 'LogisticsProfile',
          entityId: id,
          userId: req.user?.id || null,
          metadata: {
            action: 'DRIVER_VERIFICATION_UPDATED',
            companyName: profile.companyName,
            userId: existing.userId,
            previousStatus: existing.verificationStatus,
            newStatus: status,
            userStatus: nextUserStatus,
          },
        },
      });

      return profile;
    });

    return sendSuccess(res, {
      driver: updated,
      message: `Transport partner ${updated.companyName} marked ${status}.`,
    });
  } catch (err) {
    logger.error('Failed to verify driver', { error: err.message });
    return sendError(res, 'VERIFY_DRIVER_ERROR', 'Failed to update driver eligibility', 500, {
      details: err.message,
    });
  }
};

/* ═══════════════════════════════════════════════════════════════════════════
 * 4. PAYMENT & ESCROW RESOLUTION (HELD FUNDS + QUALITY/WEIGHT DISPUTES)
 * ═══════════════════════════════════════════════════════════════════════════ */

/**
 * GET /api/admin/disputes
 * Returns escrow summary plus Orders / DisputeTickets filtered by OPEN, HELD_ESCROW, RESOLVED, or ALL.
 */
const getDisputes = async (req, res) => {
  try {
    const { status, search } = req.query;
    const { page, limit, skip } = parsePagination(req.query);

    const orderWhere = {};
    if (!status || status === 'OPEN') {
      orderWhere.status = 'DISPUTED';
    } else if (status === 'HELD_ESCROW') {
      orderWhere.payment = { status: { in: ['ESCROW_HELD', 'DISPUTED'] } };
    } else if (status === 'RESOLVED') {
      orderWhere.OR = [
        { status: { in: ['SETTLED', 'CANCELLED'] } },
        { payment: { status: { in: ['RELEASED', 'REFUNDED'] } } },
      ];
    }

    if (search && search.trim()) {
      const q = search.trim();
      const sCond = {
        OR: [
          { orderNumber: { contains: q, mode: 'insensitive' } },
          { buyer: { user: { name: { contains: q, mode: 'insensitive' } } } },
          { buyer: { organizationName: { contains: q, mode: 'insensitive' } } },
        ],
      };
      if (orderWhere.OR) {
        orderWhere.AND = [{ OR: orderWhere.OR }, sCond];
        delete orderWhere.OR;
      } else {
        Object.assign(orderWhere, sCond);
      }
    }

    const shouldFetchTickets = status !== 'HELD_ESCROW';
    const ticketWhere = {};
    if (!status || status === 'OPEN') {
      ticketWhere.status = 'OPEN';
    } else if (status === 'RESOLVED') {
      ticketWhere.status = { in: ['RESOLVED_FARMER', 'RESOLVED_BUYER', 'SPLIT_SETTLEMENT'] };
    }
    if (search && search.trim()) {
      const q = search.trim();
      ticketWhere.OR = [
        { ticketNumber: { contains: q, mode: 'insensitive' } },
        { orderNumber: { contains: q, mode: 'insensitive' } },
        { disputeReason: { contains: q, mode: 'insensitive' } },
      ];
    }

    const orderInclude = {
      buyer: { include: { user: { select: { name: true, email: true, phone: true } } } },
      payment: true,
      delivery: {
        include: { vehicle: true, logistics: { include: { user: { select: { name: true, phone: true } } } } },
      },
      requirement: true,
      reservation: {
        include: {
          proposal: {
            include: {
              items: {
                include: {
                  farmer: { include: { user: { select: { name: true, phone: true } } } },
                  fpo: { include: { user: { select: { name: true, phone: true } } } },
                },
              },
            },
          },
        },
      },
      statusHistory: { orderBy: { createdAt: 'desc' }, take: 5 },
    };

    const [orders, tickets, heldAgg, releasedAgg, refundedAgg, openDisputeOrders, openTicketCount] = await Promise.all([
      prisma.order.findMany({
        where: orderWhere,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: orderInclude,
      }),
      shouldFetchTickets ? prisma.disputeTicket.findMany({ where: ticketWhere, orderBy: { updatedAt: 'desc' } }) : [],
      prisma.payment.aggregate({
        where: { status: { in: ['ESCROW_HELD', 'DISPUTED'] } },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      prisma.payment.aggregate({
        where: { status: 'RELEASED' },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      prisma.payment.aggregate({
        where: { status: 'REFUNDED' },
        _sum: { totalAmount: true },
        _count: { id: true },
      }),
      prisma.order.count({ where: { status: 'DISPUTED' } }),
      prisma.disputeTicket.count({ where: { status: 'OPEN' } }),
    ]);

    const extractSupplierName = (ord) => {
      const names = (ord?.reservation?.proposal?.items || [])
        .map((it) => it.fpo?.fpoName || it.farmer?.user?.name || it.fpo?.user?.name)
        .filter(Boolean);
      return [...new Set(names)].join(', ') || null;
    };

    const ticketsByOrderId = new Map();
    tickets.forEach((t) => {
      if (t.orderId) ticketsByOrderId.set(t.orderId, t);
    });

    const enrichedOrders = orders.map((ord) => {
      const tkt = ticketsByOrderId.get(ord.id);
      return {
        ...ord,
        sourceRecordType: 'ORDER',
        commodity: ord.requirement?.cropName || tkt?.qualityAssaySummary?.cropName || null,
        supplierName: extractSupplierName(ord),
        buyerName: ord.buyer?.organizationName || ord.buyer?.user?.name || null,
        ticketId: tkt?.ticketNumber || null,
        ticketOrigin: tkt?.ticketOrigin || null,
        raisedByRole: tkt?.raisedByRole || null,
        disputeReason: tkt?.disputeReason || (ord.status === 'DISPUTED' ? 'QUALITY_OR_WEIGHT_DISPUTE' : null),
        disputeDescription: tkt?.disputeDescription || null,
        evidenceUrls: tkt?.evidenceUrls || [],
        escrowStatus: tkt?.escrowStatus || ord.payment?.status || null,
        escrowDepositRef: tkt?.escrowDepositRef || ord.payment?.providerRef || null,
        qualityAssaySummary: tkt?.qualityAssaySummary || null,
        arbitrationVerdict: tkt?.arbitrationVerdict || null,
        arbitrationRemarks: tkt?.arbitrationRemarks || null,
      };
    });

    const mappedOrderIds = new Set(orders.map((o) => o.id));
    const unmappedTickets = tickets.filter((t) => !t.orderId || !mappedOrderIds.has(t.orderId));

    // Enrich standalone tickets from any matching Order or user profiles in DB
    const linkedOrderRefs = unmappedTickets.flatMap((t) => [t.orderId, t.orderNumber]).filter(Boolean);
    const linkedUserIds = unmappedTickets.flatMap((t) => [t.raisedByUserId, t.againstUserId]).filter(Boolean);

    const [linkedOrders, linkedUsers] = await Promise.all([
      linkedOrderRefs.length
        ? prisma.order.findMany({
            where: { OR: [{ id: { in: linkedOrderRefs } }, { orderNumber: { in: linkedOrderRefs } }] },
            include: orderInclude,
          })
        : [],
      linkedUserIds.length
        ? prisma.user.findMany({
            where: { id: { in: linkedUserIds } },
            select: {
              id: true,
              name: true,
              role: true,
              buyerProfile: { select: { organizationName: true } },
              fpoProfile: { select: { fpoName: true } },
            },
          })
        : [],
    ]);

    const linkedOrderByIdOrNum = new Map();
    linkedOrders.forEach((o) => {
      linkedOrderByIdOrNum.set(o.id, o);
      if (o.orderNumber) linkedOrderByIdOrNum.set(o.orderNumber, o);
    });
    const linkedUserById = new Map(linkedUsers.map((u) => [u.id, u]));

    const standaloneTickets = unmappedTickets.map((t) => {
      const ord = linkedOrderByIdOrNum.get(t.orderId) || linkedOrderByIdOrNum.get(t.orderNumber) || null;
      const raisedUser = t.raisedByUserId ? linkedUserById.get(t.raisedByUserId) : null;
      const againstUser = t.againstUserId ? linkedUserById.get(t.againstUserId) : null;
      const assay = t.qualityAssaySummary && typeof t.qualityAssaySummary === 'object' ? t.qualityAssaySummary : {};
      const telemetry = t.logisticsTelemetry && typeof t.logisticsTelemetry === 'object' ? t.logisticsTelemetry : {};

      return {
        id: t.id,
        sourceRecordType: 'DISPUTE_TICKET',
        orderNumber: ord?.orderNumber || t.orderNumber || t.ticketNumber,
        ticketId: t.ticketNumber,
        ticketOrigin: t.ticketOrigin,
        raisedByRole: t.raisedByRole,
        commodity: ord?.requirement?.cropName || assay.cropName || assay.commodity || null,
        totalQuantityKg: ord?.totalQuantityKg ?? assay.quantityKg ?? telemetry.quantityKg ?? null,
        agreedPriceTotal: ord?.agreedPriceTotal ?? ord?.payment?.totalAmount ?? assay.escrowAmount ?? null,
        buyer: ord?.buyer || null,
        buyerName:
          ord?.buyer?.organizationName ||
          ord?.buyer?.user?.name ||
          raisedUser?.buyerProfile?.organizationName ||
          raisedUser?.name ||
          assay.buyerName ||
          null,
        supplierName:
          (ord ? extractSupplierName(ord) : null) ||
          againstUser?.fpoProfile?.fpoName ||
          againstUser?.name ||
          assay.supplierName ||
          null,
        delivery: ord?.delivery || null,
        payment: ord?.payment || null,
        status: t.status === 'OPEN' ? 'DISPUTED' : t.status === 'RESOLVED_BUYER' ? 'CANCELLED' : 'SETTLED',
        disputeReason: t.disputeReason,
        disputeDescription: t.disputeDescription,
        evidenceUrls: t.evidenceUrls || [],
        escrowStatus: t.escrowStatus || ord?.payment?.status || 'DISPUTED',
        escrowDepositRef: t.escrowDepositRef || ord?.payment?.providerRef || null,
        qualityAssaySummary: t.qualityAssaySummary || null,
        arbitrationVerdict: t.arbitrationVerdict,
        arbitrationRemarks: t.arbitrationRemarks,
        createdAt: t.createdAt,
      };
    });

    const items = [...enrichedOrders, ...standaloneTickets];
    return sendSuccess(res, {
      items,
      summary: {
        openDisputesCount: openDisputeOrders + openTicketCount,
        heldEscrowTotal: Number(heldAgg?._sum?.totalAmount || 0),
        heldEscrowCount: heldAgg?._count?.id || 0,
        releasedTotal: Number(releasedAgg?._sum?.totalAmount || 0),
        releasedCount: releasedAgg?._count?.id || 0,
        refundedTotal: Number(refundedAgg?._sum?.totalAmount || 0),
        refundedCount: refundedAgg?._count?.id || 0,
      },
    });
  } catch (err) {
    logger.error('Failed to fetch escrow and disputes', { error: err.message });
    return sendError(res, 'ADMIN_DISPUTES_ERROR', 'Failed to load payment escrow and dispute records', 500, {
      details: err.message,
    });
  }
};

/**
 * POST /api/admin/disputes/:id/resolve
 * Resolves a quality/weight dispute or executes an escrow override (release/refund/split) atomically.
 */
const resolveDispute = async (req, res) => {
  try {
    const { id } = req.params;
    const { verdict, splitBuyerPercent, remarks, overrideEscrowStatus } = req.body;

    const allowedVerdicts = [
      'RELEASE_TO_SELLER',
      'REFUND_TO_BUYER',
      'SPLIT_SETTLEMENT',
      'RESOLVED_FARMER',
      'RESOLVED_BUYER',
      'ESCROW_OVERRIDE',
    ];
    if (!verdict || !allowedVerdicts.includes(verdict)) {
      return sendError(res, 'VALIDATION_ERROR', `Invalid verdict. Must be one of: ${allowedVerdicts.join(', ')}`, 400);
    }

    const isRefund =
      overrideEscrowStatus === 'REFUNDED' || verdict === 'REFUND_TO_BUYER' || verdict === 'RESOLVED_BUYER';
    const newOrderStatus =
      overrideEscrowStatus === 'ESCROW_HELD' ? 'DISPUTED' : isRefund ? 'CANCELLED' : 'SETTLED';
    const newPaymentStatus = overrideEscrowStatus || (isRefund ? 'REFUNDED' : 'RELEASED');
    const ticketStatus =
      verdict === 'SPLIT_SETTLEMENT'
        ? 'SPLIT_SETTLEMENT'
        : isRefund
        ? 'RESOLVED_BUYER'
        : 'RESOLVED_FARMER';

    const orderSettlementInclude = {
      payment: true,
      reservation: {
        include: {
          proposal: { include: { items: true } },
        },
      },
    };

    const applyOrderSettlement = async (tx, ordRecord) => {
      const order = await tx.order.update({
        where: { id: ordRecord.id },
        data: { status: newOrderStatus },
      });

      const validPrismaPaymentStatuses = ['ESCROW_HELD', 'RELEASED', 'REFUNDED', 'DISPUTED'];
      if (ordRecord.payment && validPrismaPaymentStatuses.includes(newPaymentStatus)) {
        await tx.payment.update({
          where: { orderId: ordRecord.id },
          data: {
            status: newPaymentStatus,
            releasedAt: newPaymentStatus === 'RELEASED' ? new Date() : ordRecord.payment.releasedAt,
            refundedAt: newPaymentStatus === 'REFUNDED' ? new Date() : ordRecord.payment.refundedAt,
          },
        });
      }

      // Sync ProduceListing reserved/sold quantities with Farmer/FPO portals on first final settlement/refund
      const alreadyFinalized = ['SETTLED', 'CANCELLED'].includes(ordRecord.status);
      const allocItems = ordRecord.reservation?.proposal?.items || [];
      if (!alreadyFinalized && ['SETTLED', 'CANCELLED'].includes(newOrderStatus) && allocItems.length > 0) {
        if (newOrderStatus === 'CANCELLED' && ordRecord.reservation && !ordRecord.reservation.releasedAt) {
          await tx.reservation.update({
            where: { id: ordRecord.reservation.id },
            data: { releasedAt: new Date() },
          });
        }

        for (const item of allocItems) {
          const listing = await tx.produceListing.findUnique({ where: { id: item.listingId } });
          if (!listing) continue;
          const qty = Number(item.allocatedQtyKg || 0);
          if (qty <= 0) continue;

          if (newOrderStatus === 'SETTLED') {
            const nextReserved = Math.max(0, Number(listing.reservedQty || 0) - qty);
            const nextSold = Number(listing.soldQty || 0) + qty;
            const nextListingStatus = nextSold >= listing.totalQuantityKg ? 'SOLD' : listing.status;
            await tx.produceListing.update({
              where: { id: listing.id },
              data: { reservedQty: nextReserved, soldQty: nextSold, status: nextListingStatus },
            });
          } else if (newOrderStatus === 'CANCELLED') {
            const nextReserved = Math.max(0, Number(listing.reservedQty || 0) - qty);
            const availableLeft = listing.totalQuantityKg - nextReserved - Number(listing.soldQty || 0);
            const nextListingStatus =
              availableLeft > 0 ? (nextReserved > 0 ? 'PARTIALLY_RESERVED' : 'AVAILABLE') : listing.status;
            await tx.produceListing.update({
              where: { id: listing.id },
              data: { reservedQty: nextReserved, status: nextListingStatus },
            });
          }
        }
      }

      await tx.orderStatusEvent.create({
        data: {
          orderId: ordRecord.id,
          fromStatus: ordRecord.status,
          toStatus: newOrderStatus,
          changedBy: req.user?.id || 'admin',
          reason: `Escrow Arbitration: ${verdict}. ${remarks || ''}`.trim(),
          metadata: {
            verdict,
            escrowStatus: newPaymentStatus,
            splitBuyerPercent: verdict === 'SPLIT_SETTLEMENT' ? splitBuyerPercent : undefined,
          },
        },
      });

      return order;
    };

    const existingOrder = await prisma.order.findUnique({
      where: { id },
      include: orderSettlementInclude,
    });

    if (existingOrder) {
      const result = await prisma.$transaction(async (tx) => {
        const order = await applyOrderSettlement(tx, existingOrder);

        await tx.disputeTicket.updateMany({
          where: { orderId: id },
          data: {
            status: ticketStatus,
            escrowStatus: newPaymentStatus,
            arbitrationVerdict: verdict,
            splitBuyerPercent: verdict === 'SPLIT_SETTLEMENT' ? Number(splitBuyerPercent || 50) : null,
            arbitrationRemarks: remarks || null,
            resolvedBy: req.user?.email || 'admin',
            resolvedAt: new Date(),
          },
        });

        await tx.auditLog.create({
          data: {
            action: newPaymentStatus === 'RELEASED' ? 'PAYMENT_RELEASED' : 'ADMIN_ACTION',
            entityType: 'Order',
            entityId: id,
            userId: req.user?.id || null,
            metadata: {
              action: 'DISPUTE_ARBITRATION_SETTLED',
              orderNumber: existingOrder.orderNumber,
              totalAmount: existingOrder.agreedPriceTotal,
              verdict,
              escrowStatus: newPaymentStatus,
              overrideEscrowStatus: overrideEscrowStatus || null,
              remarks: remarks || null,
            },
          },
        });

        return order;
      });

      return sendSuccess(res, {
        order: result,
        verdict,
        escrowStatus: newPaymentStatus,
        message: `Escrow resolution executed for ${existingOrder.orderNumber}: ${newPaymentStatus}.`,
      });
    }

    const existingTicket = await prisma.disputeTicket.findUnique({ where: { id } });
    if (!existingTicket) {
      return sendError(res, 'DISPUTE_NOT_FOUND', `Order or DisputeTicket with ID ${id} was not found`, 404);
    }

    const linkedOrder =
      existingTicket.orderId || existingTicket.orderNumber
        ? await prisma.order.findFirst({
            where: {
              OR: [
                ...(existingTicket.orderId ? [{ id: existingTicket.orderId }] : []),
                ...(existingTicket.orderNumber ? [{ orderNumber: existingTicket.orderNumber }] : []),
              ],
            },
            include: orderSettlementInclude,
          })
        : null;

    const updatedTicket = await prisma.$transaction(async (tx) => {
      if (linkedOrder) {
        await applyOrderSettlement(tx, linkedOrder);
      }

      const tkt = await tx.disputeTicket.update({
        where: { id },
        data: {
          status: ticketStatus,
          escrowStatus: newPaymentStatus,
          arbitrationVerdict: verdict,
          splitBuyerPercent: verdict === 'SPLIT_SETTLEMENT' ? Number(splitBuyerPercent || 50) : null,
          arbitrationRemarks: remarks || null,
          resolvedBy: req.user?.email || 'admin',
          resolvedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          action: newPaymentStatus === 'RELEASED' ? 'PAYMENT_RELEASED' : 'ADMIN_ACTION',
          entityType: 'DisputeTicket',
          entityId: id,
          userId: req.user?.id || null,
          metadata: {
            action: 'DISPUTE_TICKET_RESOLVED',
            ticketNumber: tkt.ticketNumber,
            orderNumber: linkedOrder?.orderNumber || tkt.orderNumber || null,
            verdict,
            escrowStatus: newPaymentStatus,
            overrideEscrowStatus: overrideEscrowStatus || null,
            remarks: remarks || null,
          },
        },
      });

      return tkt;
    });

    return sendSuccess(res, {
      ticket: updatedTicket,
      verdict,
      escrowStatus: newPaymentStatus,
      message: `DisputeTicket ${updatedTicket.ticketNumber} resolved (${newPaymentStatus}).`,
    });
  } catch (err) {
    logger.error('Failed to resolve escrow dispute', { error: err.message, id: req.params.id });
    return sendError(res, 'DISPUTE_RESOLUTION_ERROR', 'Failed to execute escrow resolution', 500, {
      details: err.message,
    });
  }
};

module.exports = {
  getOverview,
  getAdmins,
  createAdmin,
  updateAdminStatus,
  getAuditLogs,
  getUsers,
  updateUserStatus,
  getFleetQueue,
  verifyFleetVehicle,
  verifyFleetDriver,
  getDisputes,
  resolveDispute,
};
