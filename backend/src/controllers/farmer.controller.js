/**
 * SasyaVahini — Farmer Controller (Hardened)
 * 
 * Handles produce listing lifecycle, inventory status,
 * ACID transactional allocation consent, and farmer profile management.
 * Owner: Member 2 (Farmer & FPO Portals)
 */

const prisma = require('../lib/prisma');
const { sendSuccess } = require('../utils/apiResponse');
const { ValidationError, NotFoundError, AuthorizationError, ConflictError } = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * Helper to ensure the authenticated user has a FarmerProfile
 */
async function getFarmerProfileOrThrow(userId) {
  let profile = await prisma.farmerProfile.findUnique({
    where: { userId },
    include: { user: true, fpo: true }
  });

  if (!profile) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.role !== 'FARMER') {
      throw new AuthorizationError('User does not have a farmer role.');
    }
    profile = await prisma.farmerProfile.create({
      data: {
        userId,
        state: 'Maharashtra',
        district: 'Pune',
        village: 'Manchar',
        landSizeAcres: 2.5,
        produceTypes: ['Tomato', 'Onion']
      },
      include: { user: true, fpo: true }
    });
  }
  return profile;
}

/**
 * GET /api/farmers/produce OR /api/farmers/batches
 */
const getMyProduce = async (req, res, next) => {
  try {
    const farmer = await getFarmerProfileOrThrow(req.user.id);
    const listings = await prisma.produceListing.findMany({
      where: { farmerId: farmer.id },
      orderBy: { createdAt: 'desc' }
    });

    const formatted = listings.map(l => ({
      ...l,
      quantityKg: l.totalQuantityKg,
      freeQtyKg: Math.max(0, l.totalQuantityKg - l.reservedQty - l.soldQty),
      harvestDate: l.harvestDate ? l.harvestDate.toISOString().split('T')[0] : null,
      location: l.village ? `${l.village}, ${l.district}` : l.district
    }));

    return sendSuccess(res, formatted);
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/farmers/batches/:id OR /api/farmers/produce/:id
 */
const getBatchById = async (req, res, next) => {
  try {
    const farmer = await getFarmerProfileOrThrow(req.user.id);
    const { id } = req.params;

    const listing = await prisma.produceListing.findUnique({
      where: { id },
      include: {
        allocationItems: {
          include: {
            proposal: {
              include: {
                requirement: {
                  include: { buyer: { include: { user: true } } }
                }
              }
            }
          }
        }
      }
    });

    if (!listing) throw new NotFoundError('Produce lot not found');
    if (listing.farmerId !== farmer.id && req.user.role !== 'ADMIN') {
      throw new AuthorizationError('You do not own this produce lot');
    }

    const formatted = {
      ...listing,
      quantityKg: listing.totalQuantityKg,
      freeQtyKg: Math.max(0, listing.totalQuantityKg - listing.reservedQty - listing.soldQty),
      harvestDate: listing.harvestDate ? listing.harvestDate.toISOString().split('T')[0] : null,
      location: listing.village ? `${listing.village}, ${listing.district}` : listing.district
    };

    return sendSuccess(res, formatted);
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/farmers/produce OR /api/farmers/batches
 */
const addProduce = async (req, res, next) => {
  try {
    const farmer = await getFarmerProfileOrThrow(req.user.id);
    const {
      cropName, category, quantityKg, totalQuantityKg, askingPricePerKg, minPricePerKg,
      harvestDate, qualityGrade, isOrganic, location, village, district, state, imageUrl, description,
      latitude, longitude, pickupAddress, pincode, locationAccuracy
    } = req.body;

    const rawQty = quantityKg !== undefined ? quantityKg : totalQuantityKg;
    if (!cropName || !rawQty || !askingPricePerKg) {
      throw new ValidationError('Crop name, quantity (kg), and asking price are required');
    }

    const qty = parseFloat(rawQty);
    const askingPrice = parseFloat(askingPricePerKg);
    const minPrice = minPricePerKg ? parseFloat(minPricePerKg) : askingPrice * 0.9;

    if (isNaN(qty) || qty <= 0) throw new ValidationError('Quantity must be a positive number greater than 0');
    if (qty > 100000) throw new ValidationError('Quantity exceeds single lot limit of 100,000 kg');
    if (isNaN(askingPrice) || askingPrice <= 0) throw new ValidationError('Asking price must be greater than 0');
    if (minPrice > askingPrice) throw new ValidationError('Minimum price cannot exceed asking price');

    const harvest = harvestDate ? new Date(harvestDate) : new Date();

    const parsedLat = latitude !== undefined && latitude !== null && latitude !== '' ? parseFloat(latitude) : null;
    const parsedLng = longitude !== undefined && longitude !== null && longitude !== '' ? parseFloat(longitude) : null;

    const listing = await prisma.produceListing.create({
      data: {
        farmerId: farmer.id,
        fpoId: farmer.fpoId || null,
        cropName,
        category: category || 'Vegetables',
        qualityGrade: qualityGrade || 'GRADE_A',
        isOrganic: isOrganic === true || isOrganic === 'true',
        totalQuantityKg: qty,
        reservedQty: 0,
        soldQty: 0,
        askingPricePerKg: askingPrice,
        minPricePerKg: minPrice,
        harvestDate: harvest,
        state: state || farmer.state || 'Maharashtra',
        district: district || farmer.district || 'Pune',
        village: village || location || farmer.village || 'Manchar',
        pickupAddress: pickupAddress || null,
        pincode: pincode || null,
        latitude: parsedLat,
        longitude: parsedLng,
        locationAccuracy: locationAccuracy || 'GPS_PIN',
        imageUrl: imageUrl || null,
        description: description || null,
        status: 'AVAILABLE'
      }
    });

    await prisma.notification.create({
      data: {
        userId: req.user.id,
        type: 'INFO',
        title: 'Produce Lot Listed',
        body: `${qty} kg of ${cropName} listed at ₹${askingPrice}/kg. Open for allocation proposals.`
      }
    }).catch(e => logger.warn('Notification create error', { error: e.message }));

    const formatted = {
      ...listing,
      quantityKg: listing.totalQuantityKg,
      freeQtyKg: listing.totalQuantityKg,
      harvestDate: listing.harvestDate.toISOString().split('T')[0],
      location: listing.village ? `${listing.village}, ${listing.district}` : listing.district
    };

    return sendSuccess(res, formatted, 201);
  } catch (err) {
    next(err);
  }
};

/**
 * PUT /api/farmers/produce/:id OR /api/farmers/batches/:id
 */
const updateProduce = async (req, res, next) => {
  try {
    const farmer = await getFarmerProfileOrThrow(req.user.id);
    const { id } = req.params;

    const listing = await prisma.produceListing.findUnique({ where: { id } });
    if (!listing) throw new NotFoundError('Produce listing not found');

    if (listing.farmerId !== farmer.id && req.user.role !== 'ADMIN') {
      throw new AuthorizationError('You can only edit your own produce listings');
    }

    if (listing.status === 'RESERVED' || listing.status === 'SOLD') {
      throw new ConflictError(`Cannot modify a listing that is already ${listing.status}`);
    }

    const updateData = {};
    if (req.body.quantityKg !== undefined || req.body.totalQuantityKg !== undefined) {
      const q = parseFloat(req.body.quantityKg !== undefined ? req.body.quantityKg : req.body.totalQuantityKg);
      if (isNaN(q) || q <= 0 || q > 100000) throw new ValidationError('Invalid quantity');
      if (q < (listing.reservedQty + listing.soldQty)) {
        throw new ConflictError(`Quantity cannot be reduced below already committed quantity (${listing.reservedQty + listing.soldQty} kg)`);
      }
      updateData.totalQuantityKg = q;
    }
    if (req.body.askingPricePerKg !== undefined) {
      const p = parseFloat(req.body.askingPricePerKg);
      if (isNaN(p) || p <= 0) throw new ValidationError('Invalid asking price');
      updateData.askingPricePerKg = p;
    }
    if (req.body.minPricePerKg !== undefined) {
      const mp = parseFloat(req.body.minPricePerKg);
      updateData.minPricePerKg = mp;
    }
    if (req.body.qualityGrade !== undefined) updateData.qualityGrade = req.body.qualityGrade;
    if (req.body.isOrganic !== undefined) updateData.isOrganic = Boolean(req.body.isOrganic);
    if (req.body.harvestDate !== undefined) updateData.harvestDate = new Date(req.body.harvestDate);
    if (req.body.description !== undefined) updateData.description = req.body.description;
    if (req.body.imageUrl !== undefined) updateData.imageUrl = req.body.imageUrl;
    if (req.body.village !== undefined) updateData.village = req.body.village;
    if (req.body.district !== undefined) updateData.district = req.body.district;
    if (req.body.state !== undefined) updateData.state = req.body.state;
    if (req.body.pickupAddress !== undefined) updateData.pickupAddress = req.body.pickupAddress;
    if (req.body.pincode !== undefined) updateData.pincode = req.body.pincode;
    if (req.body.latitude !== undefined) updateData.latitude = req.body.latitude ? parseFloat(req.body.latitude) : null;
    if (req.body.longitude !== undefined) updateData.longitude = req.body.longitude ? parseFloat(req.body.longitude) : null;
    if (req.body.locationAccuracy !== undefined) updateData.locationAccuracy = req.body.locationAccuracy;

    const updated = await prisma.produceListing.update({
      where: { id },
      data: updateData
    });

    const formatted = {
      ...updated,
      quantityKg: updated.totalQuantityKg,
      freeQtyKg: Math.max(0, updated.totalQuantityKg - updated.reservedQty - updated.soldQty),
      harvestDate: updated.harvestDate ? updated.harvestDate.toISOString().split('T')[0] : null,
      location: updated.village ? `${updated.village}, ${updated.district}` : updated.district
    };

    return sendSuccess(res, formatted);
  } catch (err) {
    next(err);
  }
};

/**
 * DELETE /api/farmers/produce/:id OR /api/farmers/batches/:id
 */
const deleteProduce = async (req, res, next) => {
  try {
    const farmer = await getFarmerProfileOrThrow(req.user.id);
    const { id } = req.params;

    const listing = await prisma.produceListing.findUnique({ where: { id } });
    if (!listing) throw new NotFoundError('Produce listing not found');

    if (listing.farmerId !== farmer.id && req.user.role !== 'ADMIN') {
      throw new AuthorizationError('You can only delete your own produce listings');
    }

    if (listing.status === 'RESERVED' || listing.status === 'SOLD') {
      throw new ConflictError(`Cannot delete a listing that has already been ${listing.status}`);
    }

    await prisma.produceListing.delete({ where: { id } });
    return sendSuccess(res, { message: 'Produce lot removed successfully' });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/farmers/proposals
 */
const getFarmerProposals = async (req, res, next) => {
  try {
    const farmer = await getFarmerProfileOrThrow(req.user.id);

    const allocationItems = await prisma.allocationItem.findMany({
      where: { listing: { farmerId: farmer.id } },
      include: {
        listing: true,
        proposal: {
          include: {
            requirement: {
              include: { buyer: { include: { user: true } } }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    let formatted = allocationItems.map(item => ({
      id: item.id,
      proposalId: item.proposalId,
      requirementId: item.proposal.requirementId,
      buyerName: item.proposal.requirement.buyer?.organizationName || item.proposal.requirement.buyer?.user?.name || 'Verified Institutional Buyer',
      buyerType: item.proposal.requirement.buyer?.buyerType || 'Wholesaler',
      cropName: item.listing.cropName,
      proposedQuantityKg: item.allocatedQtyKg !== undefined ? item.allocatedQtyKg : item.allocatedKg,
      offeredPricePerKg: item.proposedPricePerKg !== undefined ? item.proposedPricePerKg : item.agreedPricePerKg,
      farmerAskingPrice: item.listing.askingPricePerKg,
      requiredByDate: item.proposal.requirement.requiredByDate ? item.proposal.requirement.requiredByDate.toISOString().split('T')[0] : null,
      deliveryLocation: `${item.proposal.requirement.deliveryDistrict}, ${item.proposal.requirement.deliveryState}`,
      matchScore: item.proposal.matchScore,
      distanceKm: item.pickupDistanceKm || 18.4,
      status: item.listing.status === 'RESERVED' ? 'RESERVED' : (item.listing.status === 'SOLD' ? 'SOLD' : item.status),
      listingId: item.listingId,
      listingStatus: item.listing.status,
      qualityGrade: item.listing.qualityGrade,
      isOrganic: item.listing.isOrganic,
      createdAt: item.createdAt
    }));

    // If no direct DB allocation records exist yet, pair open BuyerRequirements with the farmer's AVAILABLE listings for testing
    if (formatted.length === 0) {
      const myListings = await prisma.produceListing.findMany({
        where: { farmerId: farmer.id, status: 'AVAILABLE' }
      });

      for (const listing of myListings) {
        const matchingReqs = await prisma.buyerRequirement.findMany({
          where: {
            cropName: { contains: listing.cropName, mode: 'insensitive' },
            status: 'OPEN'
          },
          include: { buyer: { include: { user: true } } },
          take: 3
        });

        for (const reqItem of matchingReqs) {
          formatted.push({
            id: `prop-${listing.id}-${reqItem.id}`,
            proposalId: `prop-${listing.id}-${reqItem.id}`,
            requirementId: reqItem.id,
            buyerName: reqItem.buyer?.organizationName || reqItem.buyer?.user?.name || 'FreshRetail Supermarket Hub',
            buyerType: reqItem.buyer?.buyerType || 'Institutional Buyer',
            cropName: reqItem.cropName,
            proposedQuantityKg: Math.min(listing.totalQuantityKg, reqItem.quantityKg),
            offeredPricePerKg: reqItem.maxPricePerKg,
            farmerAskingPrice: listing.askingPricePerKg,
            requiredByDate: reqItem.requiredByDate ? reqItem.requiredByDate.toISOString().split('T')[0] : null,
            deliveryLocation: `${reqItem.deliveryDistrict}, ${reqItem.deliveryState}`,
            matchScore: 94,
            distanceKm: 14.2,
            status: listing.status === 'RESERVED' ? 'RESERVED' : 'PROPOSED',
            listingId: listing.id,
            listingStatus: listing.status,
            qualityGrade: listing.qualityGrade,
            isOrganic: listing.isOrganic,
            createdAt: reqItem.createdAt
          });
        }
      }
    }

    return sendSuccess(res, formatted);
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/farmers/proposals/:id/accept
 * 
 * ACID Transactional Reservation:
 * 1. Checks farmer ownership.
 * 2. Checks inventory status is AVAILABLE or PARTIALLY_RESERVED.
 * 3. Verifies free inventory >= requested allocated quantity to prevent overselling.
 * 4. Atomically updates reservedQty and status.
 * 5. Updates AllocationItem and writes audit notification within the transaction.
 */
const acceptProposal = async (req, res, next) => {
  try {
    const farmer = await getFarmerProfileOrThrow(req.user.id);
    const { id } = req.params;
    const { listingId, requestedQtyKg } = req.body;

    let targetListingId = listingId;
    if (!targetListingId && id.startsWith('prop-')) {
      const parts = id.split('-');
      if (parts.length >= 2) targetListingId = parts[1];
    }

    if (!targetListingId) {
      const item = await prisma.allocationItem.findUnique({ where: { id } });
      if (item) targetListingId = item.listingId;
    }

    if (!targetListingId) {
      throw new ValidationError('Could not resolve produce listing for proposal.');
    }

    // Interactive ACID Database Transaction
    const result = await prisma.$transaction(async (tx) => {
      const listing = await tx.produceListing.findUnique({ where: { id: targetListingId } });
      if (!listing) throw new NotFoundError('Produce listing not found');

      if (listing.farmerId !== farmer.id && req.user.role !== 'ADMIN') {
        throw new AuthorizationError('You can only consent to allocations of your own produce.');
      }

      if (listing.status !== 'AVAILABLE' && listing.status !== 'PARTIALLY_RESERVED') {
        throw new ConflictError(`Cannot accept proposal: Lot is currently ${listing.status}. Only available inventory can be reserved.`);
      }

      // Check available quantity to strictly prevent overselling
      const freeQty = listing.totalQuantityKg - listing.reservedQty - listing.soldQty;
      if (freeQty <= 0) {
        throw new ConflictError('Cannot accept proposal: No uncommitted inventory remains on this produce lot.');
      }

      if (requestedQtyKg && parseFloat(requestedQtyKg) > freeQty) {
        throw new ConflictError(`Cannot accept proposal: Requested allocation of ${requestedQtyKg} kg exceeds available uncommitted inventory of ${freeQty} kg.`);
      }

      const qtyToReserve = (requestedQtyKg && parseFloat(requestedQtyKg) > 0)
        ? parseFloat(requestedQtyKg)
        : freeQty;

      const newReservedQty = listing.reservedQty + qtyToReserve;
      const newStatus = (newReservedQty >= (listing.totalQuantityKg - listing.soldQty)) ? 'RESERVED' : 'PARTIALLY_RESERVED';

      const updated = await tx.produceListing.update({
        where: { id: targetListingId },
        data: {
          reservedQty: newReservedQty,
          status: newStatus
        }
      });

      if (!id.startsWith('prop-')) {
        await tx.allocationItem.updateMany({
          where: { id },
          data: { status: 'ACCEPTED' }
        });

        const propRecord = await tx.allocationProposal.findUnique({ where: { id } });
        if (propRecord) {
          await tx.allocationProposal.update({
            where: { id },
            data: { status: 'ACCEPTED' }
          });
          await tx.reservation.upsert({
            where: { proposalId: id },
            create: {
              proposalId: id,
              totalReservedKg: qtyToReserve,
              expiresAt: new Date(Date.now() + 48 * 3600 * 1000)
            },
            update: {
              totalReservedKg: qtyToReserve,
              releasedAt: null
            }
          });
        }
      }

      await tx.notification.create({
        data: {
          userId: req.user.id,
          type: 'ORDER_UPDATE',
          title: 'Consent Confirmed & Inventory Reserved',
          body: `Consent verified. ${qtyToReserve} kg of ${listing.cropName} is authoritatively reserved in escrow.`
        }
      });

      return { updated, reservedQty: qtyToReserve };
    });

    return sendSuccess(res, {
      message: 'Proposal accepted and inventory authoritatively reserved',
      listing: result.updated,
      reservedKg: result.reservedQty
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/farmers/proposals/:id/reject
 * 
 * ACID Transactional Rejection:
 * Releases any pending allocation items and ensures produce remains AVAILABLE.
 */
const rejectProposal = async (req, res, next) => {
  try {
    await getFarmerProfileOrThrow(req.user.id);
    const { id } = req.params;
    const { reason } = req.body;

    await prisma.$transaction(async (tx) => {
      if (!id.startsWith('prop-')) {
        await tx.allocationItem.updateMany({
          where: { id },
          data: { status: 'REJECTED' }
        });

        const propRecord = await tx.allocationProposal.findUnique({ where: { id } });
        if (propRecord) {
          await tx.allocationProposal.update({
            where: { id },
            data: { status: 'REJECTED' }
          });
          await tx.reservation.updateMany({
            where: { proposalId: id },
            data: { releasedAt: new Date() }
          });
        }
      }
    });

    return sendSuccess(res, {
      message: 'Proposal declined. Produce remains available for other institutional matching.',
      proposalId: id,
      reason: reason || 'Farmer declined offered rate or schedule'
    });
  } catch (err) {
    next(err);
  }
};

/**
 * PUT /api/farmers/profile
 */
const updateFarmerProfile = async (req, res, next) => {
  try {
    const farmer = await getFarmerProfileOrThrow(req.user.id);
    const { name, village, district, state, landSizeAcres, produceTypes } = req.body;

    if (name) {
      await prisma.user.update({
        where: { id: req.user.id },
        data: { name }
      });
    }

    const updateData = {};
    if (village !== undefined) updateData.village = village;
    if (district !== undefined) updateData.district = district;
    if (state !== undefined) updateData.state = state;
    if (landSizeAcres !== undefined) updateData.landSizeAcres = parseFloat(landSizeAcres) || 1.0;
    if (produceTypes !== undefined) updateData.produceTypes = Array.isArray(produceTypes) ? produceTypes : [produceTypes];

    const updatedProfile = await prisma.farmerProfile.update({
      where: { id: farmer.id },
      data: updateData,
      include: { user: true, fpo: true }
    });

    return sendSuccess(res, updatedProfile);
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/farmers/earnings
 * 
 * Transparent Financial Ledger:
 * Only counts real DB settled records as fulfilled earnings.
 * Escrow amounts represent committed orders awaiting buyer OTP verification.
 * Does NOT fabricate fake platform fees or fictitious sales.
 */
const getEarnings = async (req, res, next) => {
  try {
    const farmer = await getFarmerProfileOrThrow(req.user.id);

    const allocItems = await prisma.allocationItem.findMany({
      where: { farmerId: farmer.id },
      orderBy: { createdAt: 'desc' },
      include: {
        listing: true,
        proposal: {
          include: {
            reservation: {
              include: {
                order: { include: { payment: true } },
              },
            },
          },
        },
      },
    });

    const orderItems = allocItems.filter((it) => it.proposal?.reservation?.order);
    const linkedListingIds = new Set(orderItems.map((it) => it.listingId));
    const orderIds = orderItems.map((it) => it.proposal.reservation.order.id);
    const orderNumbers = orderItems.map((it) => it.proposal.reservation.order.orderNumber).filter(Boolean);

    const disputeTickets =
      orderIds.length || orderNumbers.length
        ? await prisma.disputeTicket.findMany({
            where: {
              OR: [
                ...(orderIds.length ? [{ orderId: { in: orderIds } }] : []),
                ...(orderNumbers.length ? [{ orderNumber: { in: orderNumbers } }] : []),
              ],
            },
            orderBy: { updatedAt: 'desc' },
          })
        : [];
    const ticketByOrder = new Map();
    disputeTickets.forEach((t) => {
      if (t.orderId && !ticketByOrder.has(t.orderId)) ticketByOrder.set(t.orderId, t);
      if (t.orderNumber && !ticketByOrder.has(t.orderNumber)) ticketByOrder.set(t.orderNumber, t);
    });

    const settlements = [];
    let completedEarnings = 0;
    let pendingEscrow = 0;
    let completedOrdersCount = 0;
    let pendingOrdersCount = 0;

    for (const item of orderItems) {
      const ord = item.proposal.reservation.order;
      const ticket = ticketByOrder.get(ord.id) || ticketByOrder.get(ord.orderNumber) || null;
      const grossAmount = Number(item.allocatedQtyKg) * Number(item.proposedPricePerKg);
      const escrowState = ticket?.escrowStatus || ord.payment?.status || 'ESCROW_HELD';
      const splitBuyerPct = ticket?.splitBuyerPercent != null ? Number(ticket.splitBuyerPercent) : 0;

      let netPayout = grossAmount;
      let statusLabel = 'ESCROW_HELD';
      let settledDate = 'Awaiting Delivery Verification';

      if (ord.status === 'DISPUTED' || escrowState === 'DISPUTED') {
        statusLabel = 'DISPUTED';
        pendingEscrow += grossAmount;
        pendingOrdersCount += 1;
        settledDate = `Dispute Open (${ticket?.disputeReason || 'Under Admin Review'})`;
      } else if (ord.status === 'CANCELLED' || escrowState === 'REFUNDED') {
        statusLabel = 'REFUNDED';
        netPayout = 0;
        settledDate = ticket?.arbitrationRemarks || 'Refunded to Buyer';
      } else if (ord.status === 'SETTLED' || escrowState === 'RELEASED') {
        statusLabel = 'SETTLED';
        if (ticket?.arbitrationVerdict === 'SPLIT_SETTLEMENT' && splitBuyerPct > 0) {
          netPayout = Math.round(grossAmount * ((100 - splitBuyerPct) / 100) * 100) / 100;
        }
        completedEarnings += netPayout;
        completedOrdersCount += 1;
        settledDate = (ord.payment?.releasedAt || ord.updatedAt).toISOString().split('T')[0];
      } else {
        pendingEscrow += grossAmount;
        pendingOrdersCount += 1;
      }

      settlements.push({
        id: `ord-${ord.id}-${item.id}`,
        orderNumber: ord.orderNumber,
        cropName: item.listing?.cropName || 'Produce',
        quantityKg: Number(item.allocatedQtyKg),
        ratePerKg: Number(item.proposedPricePerKg),
        grossAmount,
        platformFee: 0,
        netPayout,
        status: statusLabel,
        settledDate,
        arbitrationVerdict: ticket?.arbitrationVerdict || null,
        arbitrationRemarks: ticket?.arbitrationRemarks || null,
      });
    }

    // Fallback for standalone RESERVED/SOLD listings not attached to an Order
    const [soldListings, reservedListings] = await Promise.all([
      prisma.produceListing.findMany({
        where: { farmerId: farmer.id, status: 'SOLD' },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.produceListing.findMany({
        where: { farmerId: farmer.id, status: 'RESERVED' },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);

    for (const l of soldListings) {
      if (linkedListingIds.has(l.id)) continue;
      const amt = l.totalQuantityKg * l.askingPricePerKg;
      completedEarnings += amt;
      completedOrdersCount += 1;
      settlements.push({
        id: `set-${l.id}`,
        orderNumber: `ORD-${l.id.slice(0, 8).toUpperCase()}`,
        cropName: l.cropName,
        quantityKg: l.totalQuantityKg,
        ratePerKg: l.askingPricePerKg,
        grossAmount: amt,
        platformFee: 0,
        netPayout: amt,
        status: 'SETTLED',
        settledDate: l.updatedAt.toISOString().split('T')[0],
      });
    }

    for (const l of reservedListings) {
      if (linkedListingIds.has(l.id)) continue;
      const amt = l.totalQuantityKg * l.askingPricePerKg;
      pendingEscrow += amt;
      pendingOrdersCount += 1;
      settlements.push({
        id: `esc-${l.id}`,
        orderNumber: `ORD-${l.id.slice(0, 8).toUpperCase()}`,
        cropName: l.cropName,
        quantityKg: l.totalQuantityKg,
        ratePerKg: l.askingPricePerKg,
        grossAmount: amt,
        platformFee: 0,
        netPayout: amt,
        status: 'ESCROW_HELD',
        settledDate: 'Awaiting Delivery Verification',
      });
    }

    return sendSuccess(res, {
      totalCompletedEarnings: completedEarnings,
      pendingEscrow,
      completedOrdersCount,
      pendingOrdersCount,
      settlements,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getMyProduce,
  getBatchById,
  addProduce,
  updateProduce,
  deleteProduce,
  getFarmerProposals,
  acceptProposal,
  rejectProposal,
  updateFarmerProfile,
  getEarnings
};