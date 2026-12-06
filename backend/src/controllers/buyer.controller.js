/**
 * SasyaVahini — Buyer Profile & Address Controller (Phase 2)
 *
 * Implements authenticated profile management, address management,
 * account settings, and password updates for buyers.
 *
 * Owner: Member 3 (Ganga Satish — Buyer & Marketplace Module)
 */

const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const logger = require('../utils/logger');
const { sendSuccess, sendError } = require('../utils/apiResponse');
const {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} = require('../utils/errors');

const BCRYPT_ROUNDS = 12;

/**
 * Helper to compute actual profile completion percentage and checklist
 */
function calculateProfileCompletion(user, buyerProfile) {
  let score = 0;
  const checklist = {
    basicInfo: false,
    addressAdded: false,
    contactVerified: false,
    businessInfo: false,
  };

  // 1. Basic Information (name, email, phone) — 30%
  if (user.name && user.email && user.phone) {
    score += 30;
    checklist.basicInfo = true;
  }

  // 2. Delivery Address Added — 30%
  const hasSavedAddress =
    (buyerProfile?.addresses && buyerProfile.addresses.length > 0) ||
    Boolean(buyerProfile?.deliveryAddress);
  if (hasSavedAddress) {
    score += 30;
    checklist.addressAdded = true;
  }

  // 3. Contact Verified (Email or Phone) — 20%
  if (user.isEmailVerified || user.isPhoneVerified) {
    score += 20;
    checklist.contactVerified = true;
  }

  // 4. Role-specific completion — 20%
  const isBusiness =
    buyerProfile?.buyerType &&
    buyerProfile.buyerType.toUpperCase() !== 'CONSUMER' &&
    buyerProfile.buyerType.toUpperCase() !== 'INDIVIDUAL';

  if (isBusiness) {
    if (buyerProfile?.organizationName && (buyerProfile?.gstNumber || buyerProfile?.businessCategory)) {
      score += 20;
      checklist.businessInfo = true;
    }
  } else {
    // Individual consumer completed preferences
    if (buyerProfile?.notificationPreferences || user.preferredLocale) {
      score += 20;
      checklist.businessInfo = true;
    }
  }

  return {
    completionPercentage: Math.min(100, score),
    checklist,
    isComplete: score >= 80,
  };
}

/**
 * Ensure buyer profile exists for user
 */
async function getOrCreateBuyerProfile(userId, userName) {
  let profile = await prisma.buyerProfile.findUnique({
    where: { userId },
    include: {
      addresses: {
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
      },
    },
  });

  if (!profile) {
    profile = await prisma.buyerProfile.create({
      data: {
        userId,
        organizationName: `${userName} (Buyer)`,
        buyerType: 'Individual',
        verificationStatus: 'NOT_SUBMITTED',
      },
      include: {
        addresses: true,
      },
    });
  }

  return profile;
}

/**
 * GET /api/buyer/profile
 */
const getProfile = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        phone: true,
        name: true,
        role: true,
        status: true,
        isEmailVerified: true,
        isPhoneVerified: true,
        preferredLocale: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) throw new NotFoundError('User profile not found');

    const buyerProfile = await getOrCreateBuyerProfile(req.user.id, user.name);
    const { completionPercentage, checklist, isComplete } = calculateProfileCompletion(
      user,
      buyerProfile
    );

    return sendSuccess(res, {
      user,
      profile: buyerProfile,
      completionPercentage,
      checklist,
      isComplete,
      addresses: buyerProfile.addresses || [],
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/buyer/profile
 */
const updateProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const {
      name,
      preferredLocale,
      organizationName,
      businessCategory,
      contactPerson,
      gstNumber,
      deliveryAddress,
      deliveryDistrict,
      deliveryState,
      billingAddress,
      billingState,
      billingDistrict,
      billingPincode,
      billingGstin,
      requestVerification,
    } = req.body;

    // 1. Update user fields
    const userUpdates = {};
    if (name) userUpdates.name = name;
    if (preferredLocale) userUpdates.preferredLocale = preferredLocale;

    let updatedUser = null;
    if (Object.keys(userUpdates).length > 0) {
      updatedUser = await prisma.user.update({
        where: { id: userId },
        data: userUpdates,
        select: {
          id: true,
          email: true,
          phone: true,
          name: true,
          role: true,
          status: true,
          isEmailVerified: true,
          isPhoneVerified: true,
          preferredLocale: true,
        },
      });
    } else {
      updatedUser = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          phone: true,
          name: true,
          role: true,
          status: true,
          isEmailVerified: true,
          isPhoneVerified: true,
          preferredLocale: true,
        },
      });
    }

    // 2. Prepare BuyerProfile updates
    const currentProfile = await getOrCreateBuyerProfile(userId, updatedUser.name);
    const profileUpdates = {};

    if (organizationName !== undefined) profileUpdates.organizationName = organizationName;
    if (businessCategory !== undefined) profileUpdates.businessCategory = businessCategory;
    if (contactPerson !== undefined) profileUpdates.contactPerson = contactPerson;
    if (gstNumber !== undefined) profileUpdates.gstNumber = gstNumber;
    if (deliveryAddress !== undefined) profileUpdates.deliveryAddress = deliveryAddress;
    if (deliveryDistrict !== undefined) profileUpdates.deliveryDistrict = deliveryDistrict;
    if (deliveryState !== undefined) profileUpdates.deliveryState = deliveryState;
    if (billingAddress !== undefined) profileUpdates.billingAddress = billingAddress;
    if (billingState !== undefined) profileUpdates.billingState = billingState;
    if (billingDistrict !== undefined) profileUpdates.billingDistrict = billingDistrict;
    if (billingPincode !== undefined) profileUpdates.billingPincode = billingPincode;
    if (billingGstin !== undefined) profileUpdates.billingGstin = billingGstin;

    // Transition verification to PENDING if requested and not already VERIFIED
    if (requestVerification) {
      if (currentProfile.verificationStatus !== 'VERIFIED') {
        profileUpdates.verificationStatus = 'PENDING';
        profileUpdates.verificationNotes = 'Verification documents and details submitted by buyer.';
      }
    }

    const updatedProfile = await prisma.buyerProfile.update({
      where: { id: currentProfile.id },
      data: profileUpdates,
      include: {
        addresses: {
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });

    const { completionPercentage, checklist, isComplete } = calculateProfileCompletion(
      updatedUser,
      updatedProfile
    );

    logger.info('Buyer profile updated', { userId });

    return sendSuccess(res, {
      user: updatedUser,
      profile: updatedProfile,
      completionPercentage,
      checklist,
      isComplete,
      addresses: updatedProfile.addresses || [],
      message: 'Profile updated successfully',
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/buyer/addresses
 */
const getAddresses = async (req, res, next) => {
  try {
    const buyerProfile = await getOrCreateBuyerProfile(req.user.id, req.user.name || 'Buyer');
    const addresses = await prisma.buyerAddress.findMany({
      where: { buyerId: buyerProfile.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });

    return sendSuccess(res, addresses);
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/buyer/addresses
 */
const createAddress = async (req, res, next) => {
  try {
    const buyerProfile = await getOrCreateBuyerProfile(req.user.id, req.user.name || 'Buyer');
    const existingCount = await prisma.buyerAddress.count({
      where: { buyerId: buyerProfile.id },
    });

    // If first address or requested default, set as default
    const shouldBeDefault = req.body.isDefault === true || existingCount === 0;

    const result = await prisma.$transaction(async (tx) => {
      if (shouldBeDefault) {
        await tx.buyerAddress.updateMany({
          where: { buyerId: buyerProfile.id },
          data: { isDefault: false },
        });
      }

      const created = await tx.buyerAddress.create({
        data: {
          buyerId: buyerProfile.id,
          recipientName: req.body.recipientName,
          contactNumber: req.body.contactNumber,
          addressType: req.body.addressType || 'HOME',
          addressLine1: req.body.addressLine1,
          addressLine2: req.body.addressLine2 || null,
          locality: req.body.locality || null,
          city: req.body.city,
          state: req.body.state,
          postalCode: req.body.postalCode,
          country: req.body.country || 'India',
          deliveryInstructions: req.body.deliveryInstructions || null,
          isDefault: shouldBeDefault,
        },
      });

      // Synchronize primary address on BuyerProfile for logistics & fulfillment compatibility
      if (shouldBeDefault) {
        await tx.buyerProfile.update({
          where: { id: buyerProfile.id },
          data: {
            deliveryAddress: `${created.addressLine1}, ${created.locality ? created.locality + ', ' : ''}${created.city} - ${created.postalCode}`,
            deliveryDistrict: created.city,
            deliveryState: created.state,
          },
        });
      }

      return created;
    });

    logger.info('Buyer address created', { buyerId: buyerProfile.id, addressId: result.id });
    return sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/buyer/addresses/:addressId
 */
const updateAddress = async (req, res, next) => {
  try {
    const { addressId } = req.params;
    const buyerProfile = await getOrCreateBuyerProfile(req.user.id, req.user.name || 'Buyer');

    const existing = await prisma.buyerAddress.findUnique({
      where: { id: addressId },
    });

    if (!existing || existing.buyerId !== buyerProfile.id) {
      throw new NotFoundError('Address not found or unauthorized');
    }

    const shouldBeDefault = req.body.isDefault === true;

    const updated = await prisma.$transaction(async (tx) => {
      if (shouldBeDefault && !existing.isDefault) {
        await tx.buyerAddress.updateMany({
          where: { buyerId: buyerProfile.id },
          data: { isDefault: false },
        });
      }

      const resAddress = await tx.buyerAddress.update({
        where: { id: addressId },
        data: {
          recipientName: req.body.recipientName,
          contactNumber: req.body.contactNumber,
          addressType: req.body.addressType,
          addressLine1: req.body.addressLine1,
          addressLine2: req.body.addressLine2,
          locality: req.body.locality,
          city: req.body.city,
          state: req.body.state,
          postalCode: req.body.postalCode,
          country: req.body.country,
          deliveryInstructions: req.body.deliveryInstructions,
          isDefault: shouldBeDefault !== undefined ? shouldBeDefault : existing.isDefault,
        },
      });

      if (shouldBeDefault) {
        await tx.buyerProfile.update({
          where: { id: buyerProfile.id },
          data: {
            deliveryAddress: `${resAddress.addressLine1}, ${resAddress.locality ? resAddress.locality + ', ' : ''}${resAddress.city} - ${resAddress.postalCode}`,
            deliveryDistrict: resAddress.city,
            deliveryState: resAddress.state,
          },
        });
      }

      return resAddress;
    });

    return sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
};

/**
 * DELETE /api/buyer/addresses/:addressId
 */
const deleteAddress = async (req, res, next) => {
  try {
    const { addressId } = req.params;
    const buyerProfile = await getOrCreateBuyerProfile(req.user.id, req.user.name || 'Buyer');

    const existing = await prisma.buyerAddress.findUnique({
      where: { id: addressId },
    });

    if (!existing || existing.buyerId !== buyerProfile.id) {
      throw new NotFoundError('Address not found or unauthorized');
    }

    await prisma.$transaction(async (tx) => {
      await tx.buyerAddress.delete({
        where: { id: addressId },
      });

      // If the deleted address was default, promote the newest remaining address
      if (existing.isDefault) {
        const remaining = await tx.buyerAddress.findFirst({
          where: { buyerId: buyerProfile.id },
          orderBy: { createdAt: 'desc' },
        });

        if (remaining) {
          await tx.buyerAddress.update({
            where: { id: remaining.id },
            data: { isDefault: true },
          });
          await tx.buyerProfile.update({
            where: { id: buyerProfile.id },
            data: {
              deliveryAddress: `${remaining.addressLine1}, ${remaining.city} - ${remaining.postalCode}`,
              deliveryDistrict: remaining.city,
              deliveryState: remaining.state,
            },
          });
        }
      }
    });

    return sendSuccess(res, { message: 'Address deleted successfully' });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/buyer/addresses/:addressId/default
 */
const setDefaultAddress = async (req, res, next) => {
  try {
    const { addressId } = req.params;
    const buyerProfile = await getOrCreateBuyerProfile(req.user.id, req.user.name || 'Buyer');

    const existing = await prisma.buyerAddress.findUnique({
      where: { id: addressId },
    });

    if (!existing || existing.buyerId !== buyerProfile.id) {
      throw new NotFoundError('Address not found or unauthorized');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.buyerAddress.updateMany({
        where: { buyerId: buyerProfile.id },
        data: { isDefault: false },
      });

      const target = await tx.buyerAddress.update({
        where: { id: addressId },
        data: { isDefault: true },
      });

      await tx.buyerProfile.update({
        where: { id: buyerProfile.id },
        data: {
          deliveryAddress: `${target.addressLine1}, ${target.city} - ${target.postalCode}`,
          deliveryDistrict: target.city,
          deliveryState: target.state,
        },
      });

      return target;
    });

    return sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/buyer/settings
 */
const getSettings = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        email: true,
        phone: true,
        preferredLocale: true,
        status: true,
        isEmailVerified: true,
        isPhoneVerified: true,
        createdAt: true,
      },
    });

    const buyerProfile = await getOrCreateBuyerProfile(req.user.id, req.user.name || 'Buyer');

    // Default notification preferences
    const defaultNotificationPreferences = {
      orderUpdates: true,
      deliveryAlerts: true,
      priceDrops: false,
      securityAlerts: true,
      smsEnabled: true,
      emailEnabled: true,
    };

    const notificationPreferences = {
      ...defaultNotificationPreferences,
      ...(buyerProfile.notificationPreferences || {}),
    };

    return sendSuccess(res, {
      account: {
        userId: user.id,
        email: user.email,
        phone: user.phone,
        status: user.status,
        buyerType: buyerProfile.buyerType,
        verificationStatus: buyerProfile.verificationStatus,
        isEmailVerified: user.isEmailVerified,
        isPhoneVerified: user.isPhoneVerified,
        createdAt: user.createdAt,
      },
      preferences: {
        preferredLocale: user.preferredLocale || 'en',
        notificationPreferences,
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/buyer/settings
 */
const updateSettings = async (req, res, next) => {
  try {
    const { preferredLocale, notificationPreferences } = req.body;
    const userId = req.user.id;

    if (preferredLocale) {
      await prisma.user.update({
        where: { id: userId },
        data: { preferredLocale },
      });
    }

    const buyerProfile = await getOrCreateBuyerProfile(userId, req.user.name || 'Buyer');

    let updatedPreferences = buyerProfile.notificationPreferences || {};
    if (notificationPreferences) {
      updatedPreferences = {
        ...updatedPreferences,
        ...notificationPreferences,
      };

      await prisma.buyerProfile.update({
        where: { id: buyerProfile.id },
        data: { notificationPreferences: updatedPreferences },
      });
    }

    logger.info('Buyer settings updated', { userId });

    return sendSuccess(res, {
      preferredLocale: preferredLocale || req.user.preferredLocale,
      notificationPreferences: updatedPreferences,
      message: 'Settings updated successfully',
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/buyer/change-password
 */
const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.id;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });

    if (!user) throw new NotFoundError('User not found');

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) {
      throw new AuthenticationError('Current password entered is incorrect');
    }

    const isSame = await bcrypt.compare(newPassword, user.passwordHash);
    if (isSame) {
      throw new ValidationError('New password cannot be identical to your current password');
    }

    const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { passwordHash: newHash },
      }),
      // Revoke all existing refresh tokens for security
      prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    logger.info('Password successfully changed for buyer', { userId });

    return sendSuccess(res, {
      message: 'Password changed successfully. Active sessions updated for security.',
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/buyer/orders
 * Returns real PostgreSQL orders, escrow payment records & linked DisputeTickets for the logged-in buyer.
 */
const getOrders = async (req, res, next) => {
  try {
    const buyerProfile = await getOrCreateBuyerProfile(req.user.id, req.user.name || 'Buyer');

    const orders = await prisma.order.findMany({
      where: { buyerId: buyerProfile.id },
      orderBy: { createdAt: 'desc' },
      include: {
        payment: true,
        requirement: true,
        delivery: {
          include: {
            vehicle: { select: { vehicleNumber: true, vehicleType: true, capacityKg: true, driverName: true } },
            logistics: { select: { companyName: true } },
          },
        },
        reservation: {
          include: {
            proposal: {
              include: {
                items: {
                  include: {
                    listing: { select: { id: true, cropName: true, qualityGrade: true, district: true } },
                    farmer: { include: { user: { select: { id: true, name: true } } } },
                    fpo: { include: { user: { select: { id: true, name: true } } } },
                  },
                },
              },
            },
          },
        },
        statusHistory: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
    });

    const orderIds = orders.map((o) => o.id);
    const orderNums = orders.map((o) => o.orderNumber).filter(Boolean);
    const tickets =
      orderIds.length || orderNums.length
        ? await prisma.disputeTicket.findMany({
            where: {
              OR: [
                ...(orderIds.length ? [{ orderId: { in: orderIds } }] : []),
                ...(orderNums.length ? [{ orderNumber: { in: orderNums } }] : []),
              ],
            },
            orderBy: { updatedAt: 'desc' },
          })
        : [];

    const ticketByOrder = new Map();
    tickets.forEach((t) => {
      if (t.orderId && !ticketByOrder.has(t.orderId)) ticketByOrder.set(t.orderId, t);
      if (t.orderNumber && !ticketByOrder.has(t.orderNumber)) ticketByOrder.set(t.orderNumber, t);
    });

    const formatted = orders.map((ord) => {
      const items = ord.reservation?.proposal?.items || [];
      const supplierNames = [
        ...new Set(items.map((it) => it.fpo?.fpoName || it.farmer?.user?.name || it.fpo?.user?.name).filter(Boolean)),
      ];
      const ticket = ticketByOrder.get(ord.id) || ticketByOrder.get(ord.orderNumber) || null;
      return {
        ...ord,
        cropName: ord.requirement?.cropName || items[0]?.listing?.cropName || 'Agricultural Produce',
        supplierName: supplierNames.join(', ') || 'Direct Farm Supplier',
        escrowStatus: ticket?.escrowStatus || ord.payment?.status || 'ESCROW_HELD',
        disputeTicket: ticket,
      };
    });

    return sendSuccess(res, formatted);
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/buyer/orders
 * Live Buyer Checkout: atomically reserves ProduceListing stock, creates Order + Payment(ESCROW_HELD).
 */
const checkoutOrder = async (req, res, next) => {
  try {
    const { items, deliveryAddress, deliveryDistrict, deliveryState, notes } = req.body;
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, name: true, status: true },
    });
    if (!user || user.status === 'SUSPENDED') {
      throw new AuthenticationError('Your account has been suspended by an administrator.');
    }

    const buyerProfile = await getOrCreateBuyerProfile(req.user.id, user.name);
    const defaultAddr = buyerProfile.addresses?.find((a) => a.isDefault) || buyerProfile.addresses?.[0] || null;
    const resolvedAddress =
      deliveryAddress ||
      (defaultAddr ? `${defaultAddr.addressLine1}, ${defaultAddr.city}, ${defaultAddr.state} ${defaultAddr.postalCode}` : null) ||
      buyerProfile.deliveryAddress ||
      `${buyerProfile.deliveryDistrict || 'Pune'}, ${buyerProfile.deliveryState || 'Maharashtra'}`;
    const resolvedDistrict = deliveryDistrict || defaultAddr?.city || buyerProfile.deliveryDistrict || 'Pune';
    const resolvedState = deliveryState || defaultAddr?.state || buyerProfile.deliveryState || 'Maharashtra';

    const result = await prisma.$transaction(async (tx) => {
      const validatedLines = [];
      let totalQuantityKg = 0;
      let productSubtotal = 0;

      for (const reqItem of items) {
        const listing = await tx.produceListing.findUnique({
          where: { id: reqItem.listingId },
          include: {
            farmer: { select: { id: true, userId: true } },
            fpo: { select: { id: true, userId: true } },
          },
        });
        if (!listing) {
          throw new NotFoundError(`Produce listing ${reqItem.listingId}`);
        }
        const qty = Number(reqItem.quantityKg);
        const freeQty = Math.max(0, Number(listing.totalQuantityKg) - Number(listing.reservedQty || 0) - Number(listing.soldQty || 0));
        if (qty > freeQty) {
          throw new ConflictError(`Insufficient stock for ${listing.cropName}: only ${freeQty} kg available.`);
        }

        const nextReserved = Number(listing.reservedQty || 0) + qty;
        const nextStatus = nextReserved >= Number(listing.totalQuantityKg) - Number(listing.soldQty || 0) ? 'RESERVED' : 'PARTIALLY_RESERVED';
        await tx.produceListing.update({
          where: { id: listing.id },
          data: { reservedQty: nextReserved, status: nextStatus },
        });

        totalQuantityKg += qty;
        productSubtotal += qty * Number(listing.askingPricePerKg);
        validatedLines.push({ listing, qty });
      }

      const cropSummary = [...new Set(validatedLines.map((l) => l.listing.cropName))].join(', ');
      const maxPrice = Math.max(...validatedLines.map((l) => Number(l.listing.askingPricePerKg)));

      const requirement = await tx.buyerRequirement.create({
        data: {
          buyerId: buyerProfile.id,
          cropName: cropSummary,
          quantityKg: totalQuantityKg,
          maxPricePerKg: maxPrice,
          requiredByDate: new Date(Date.now() + 3 * 86400000),
          qualityGrade: validatedLines[0].listing.qualityGrade,
          deliveryState: resolvedState,
          deliveryDistrict: resolvedDistrict,
          deliveryAddress: resolvedAddress,
          notes: notes || null,
          status: 'FULLY_MATCHED',
        },
      });

      const proposal = await tx.allocationProposal.create({
        data: {
          requirementId: requirement.id,
          totalAllocatedKg: totalQuantityKg,
          matchScore: 98,
          status: 'ACCEPTED',
          consentDeadline: new Date(Date.now() + 48 * 3600000),
          items: {
            create: validatedLines.map(({ listing, qty }) => ({
              listingId: listing.id,
              farmerId: listing.farmerId,
              fpoId: listing.fpoId || null,
              allocatedQtyKg: qty,
              proposedPricePerKg: listing.askingPricePerKg,
              status: 'ACCEPTED',
              consentAt: new Date(),
            })),
          },
        },
      });

      const orderNumber = `SV-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`;
      const agreedPriceTotal = Math.round(productSubtotal * 100) / 100;
      const platformFee = Math.round(agreedPriceTotal * 0.02 * 100) / 100;

      const order = await tx.order.create({
        data: {
          buyerId: buyerProfile.id,
          requirementId: requirement.id,
          orderNumber,
          totalQuantityKg,
          agreedPriceTotal,
          status: 'CONFIRMED',
          deliveryAddress: resolvedAddress,
          notes: notes || null,
        },
      });

      await tx.reservation.create({
        data: {
          proposalId: proposal.id,
          orderId: order.id,
          totalReservedKg: totalQuantityKg,
        },
      });

      const escrowRef = `ESC-${Date.now().toString().slice(-8)}`;
      const payment = await tx.payment.create({
        data: {
          orderId: order.id,
          buyerId: buyerProfile.id,
          totalAmount: agreedPriceTotal,
          platformFee,
          taxAmount: 0,
          netFarmerPayout: agreedPriceTotal,
          status: 'ESCROW_HELD',
          providerName: 'MOCK_ESCROW',
          providerRef: escrowRef,
          paidAt: new Date(),
        },
      });

      await tx.orderStatusEvent.create({
        data: {
          orderId: order.id,
          fromStatus: null,
          toStatus: 'CONFIRMED',
          changedBy: req.user.id,
          reason: `Buyer checkout submitted — ₹${agreedPriceTotal} held in escrow (${escrowRef})`,
        },
      });

      await tx.auditLog.create({
        data: {
          action: 'RESERVATION_CREATED',
          entityType: 'Order',
          entityId: order.id,
          userId: req.user.id,
          metadata: {
            action: 'BUYER_CHECKOUT_ESCROW_HELD',
            orderNumber,
            totalQuantityKg,
            totalAmount: agreedPriceTotal,
            escrowRef,
          },
        },
      });

      const supplierUserIds = [
        ...new Set(validatedLines.flatMap((l) => [l.listing.farmer?.userId, l.listing.fpo?.userId]).filter(Boolean)),
      ];
      for (const sUid of supplierUserIds) {
        await tx.notification.create({
          data: {
            userId: sUid,
            orderId: order.id,
            type: 'ORDER_UPDATE',
            title: `New Buyer Order ${orderNumber}`,
            body: `${totalQuantityKg} kg of ${cropSummary} reserved (₹${agreedPriceTotal} held in escrow).`,
          },
        });
      }

      return { order, payment };
    });

    return sendSuccess(
      res,
      {
        order: result.order,
        payment: result.payment,
        message: `Order ${result.order.orderNumber} placed. Funds (₹${result.order.agreedPriceTotal}) are securely held in escrow.`,
      },
      201,
    );
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/buyer/orders/:orderId/confirm-delivery
 * Buyer confirms delivery satisfaction -> releases escrow to seller & marks ProduceListing SOLD.
 */
const confirmOrderDelivery = async (req, res, next) => {
  try {
    const buyerProfile = await getOrCreateBuyerProfile(req.user.id, req.user.name || 'Buyer');
    const { orderId } = req.params;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        payment: true,
        reservation: { include: { proposal: { include: { items: true } } } },
      },
    });
    if (!order || order.buyerId !== buyerProfile.id) {
      throw new NotFoundError('Order');
    }
    if (['SETTLED', 'CANCELLED', 'DISPUTED'].includes(order.status)) {
      throw new ConflictError(`Cannot confirm delivery while order is ${order.status}.`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const o = await tx.order.update({ where: { id: orderId }, data: { status: 'SETTLED' } });
      if (order.payment) {
        await tx.payment.update({
          where: { orderId },
          data: { status: 'RELEASED', releasedAt: new Date() },
        });
      }
      for (const item of order.reservation?.proposal?.items || []) {
        const listing = await tx.produceListing.findUnique({ where: { id: item.listingId } });
        if (!listing) continue;
        const qty = Number(item.allocatedQtyKg || 0);
        const nextReserved = Math.max(0, Number(listing.reservedQty || 0) - qty);
        const nextSold = Number(listing.soldQty || 0) + qty;
        await tx.produceListing.update({
          where: { id: listing.id },
          data: {
            reservedQty: nextReserved,
            soldQty: nextSold,
            status: nextSold >= Number(listing.totalQuantityKg) ? 'SOLD' : listing.status,
          },
        });
      }
      await tx.orderStatusEvent.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: 'SETTLED',
          changedBy: req.user.id,
          reason: 'Buyer confirmed delivery — escrow released to supplier',
        },
      });
      await tx.auditLog.create({
        data: {
          action: 'PAYMENT_RELEASED',
          entityType: 'Order',
          entityId: orderId,
          userId: req.user.id,
          metadata: { action: 'BUYER_CONFIRMED_DELIVERY', orderNumber: order.orderNumber, totalAmount: order.agreedPriceTotal },
        },
      });
      return o;
    });

    return sendSuccess(res, { order: updated, message: `Delivery confirmed and escrow released for ${order.orderNumber}.` });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/buyer/orders/:orderId/dispute
 * Buyer raises a quality/weight dispute -> holds/freezes escrow & routes to Admin Tab 4.
 */
const raiseOrderDispute = async (req, res, next) => {
  try {
    const buyerProfile = await getOrCreateBuyerProfile(req.user.id, req.user.name || 'Buyer');
    const { orderId } = req.params;
    const { disputeReason, disputeDescription, deliveredWeightKg, reportedGrade } = req.body;

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        payment: true,
        requirement: true,
        reservation: {
          include: {
            proposal: {
              include: {
                items: {
                  include: {
                    farmer: { select: { userId: true } },
                    fpo: { select: { userId: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!order || order.buyerId !== buyerProfile.id) {
      throw new NotFoundError('Order');
    }
    if (['SETTLED', 'CANCELLED'].includes(order.status)) {
      throw new ConflictError(`Cannot raise dispute on an already ${order.status} order.`);
    }
    if (order.status === 'DISPUTED') {
      throw new ConflictError('A dispute is already open for this order and under Admin review.');
    }

    const againstUserId =
      order.reservation?.proposal?.items?.[0]?.farmer?.userId ||
      order.reservation?.proposal?.items?.[0]?.fpo?.userId ||
      null;

    const ticket = await prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id: orderId }, data: { status: 'DISPUTED' } });
      if (order.payment) {
        await tx.payment.update({ where: { orderId }, data: { status: 'DISPUTED' } });
      }
      const createdTicket = await tx.disputeTicket.create({
        data: {
          ticketNumber: `TKT-${new Date().getFullYear()}-${Date.now().toString().slice(-6)}`,
          orderId: order.id,
          orderNumber: order.orderNumber,
          ticketOrigin: 'BUYER_DELIVERY_CLAIM',
          raisedByUserId: req.user.id,
          raisedByRole: 'BUYER',
          againstUserId,
          disputeReason,
          disputeDescription,
          qualityAssaySummary: {
            cropName: order.requirement?.cropName || null,
            assumedGrade: order.requirement?.qualityGrade || 'GRADE_A',
            assignedGrade: reportedGrade || 'QUALITY_DISPUTED',
            contractedWeightKg: order.totalQuantityKg,
            deliveredWeightKg: deliveredWeightKg != null ? Number(deliveredWeightKg) : null,
          },
          escrowStatus: 'DISPUTED',
          escrowDepositRef: order.payment?.providerRef || null,
          status: 'OPEN',
        },
      });
      await tx.orderStatusEvent.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: 'DISPUTED',
          changedBy: req.user.id,
          reason: `Buyer raised dispute (${disputeReason}): ${disputeDescription}`,
        },
      });
      await tx.auditLog.create({
        data: {
          action: 'ADMIN_ACTION',
          entityType: 'DisputeTicket',
          entityId: createdTicket.id,
          userId: req.user.id,
          metadata: {
            action: 'BUYER_DISPUTE_RAISED',
            ticketNumber: createdTicket.ticketNumber,
            orderNumber: order.orderNumber,
            disputeReason,
          },
        },
      });
      if (againstUserId) {
        await tx.notification.create({
          data: {
            userId: againstUserId,
            orderId: order.id,
            type: 'ALERT',
            title: `Dispute Opened on ${order.orderNumber}`,
            body: `Buyer flagged ${disputeReason.replace(/_/g, ' ')}. Escrow frozen for Admin review.`,
          },
        });
      }
      return createdTicket;
    });

    return sendSuccess(
      res,
      {
        ticket,
        message: `Dispute ${ticket.ticketNumber} submitted. Escrow funds for ${order.orderNumber} are frozen for Admin review.`,
      },
      201,
    );
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getProfile,
  updateProfile,
  getAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  getSettings,
  updateSettings,
  changePassword,
  getOrders,
  checkoutOrder,
  confirmOrderDelivery,
  raiseOrderDispute,
};
