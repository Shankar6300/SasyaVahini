/**
 * SasyaVahini — Dispute Management Controller
 *
 * Enables farmers and FPOs to raise disputes on direct orders or aggregated produce lots,
 * ensuring transparent admin arbitration and fair dispute resolution.
 *
 * Owner: Member 1 Upgrades
 */

const prisma = require('../lib/prisma');
const { sendSuccess } = require('../utils/apiResponse');
const { ValidationError, NotFoundError, AuthorizationError } = require('../utils/errors');
const logger = require('../utils/logger');

/**
 * POST /api/disputes
 * Raise a dispute ticket on an order or produce lot
 */
const createDispute = async (req, res, next) => {
  try {
    const { orderId, lotId, againstUserId, category, description } = req.body;

    if (!orderId && !lotId) {
      throw new ValidationError('A dispute must specify either an orderId or a lotId.');
    }

    if (!category || !description) {
      throw new ValidationError('Category and detailed description are required to raise a dispute.');
    }

    // Verify order or lot exists
    if (orderId) {
      const order = await prisma.directOrder.findUnique({ where: { id: orderId } });
      const standardOrder = !order ? await prisma.order.findUnique({ where: { id: orderId } }) : null;
      if (!order && !standardOrder) {
        throw new NotFoundError('Referenced order not found.');
      }
    }

    if (lotId) {
      const lot = await prisma.produceLot.findUnique({ where: { id: lotId } });
      if (!lot) {
        throw new NotFoundError('Referenced produce lot not found.');
      }
    }

    const dispute = await prisma.disputeTicket.create({
      data: {
        orderId: orderId || null,
        directOrderId: orderId || null,
        lotId: lotId || null,
        raisedByUserId: req.user.id,
        againstUserId: againstUserId || null,
        category,
        description,
        status: 'OPEN'
      },
      include: {
        raisedByUser: {
          select: { id: true, name: true, role: true, email: true, phone: true }
        },
        order: true,
        lot: true
      }
    });

    logger.info('Dispute ticket raised', {
      disputeId: dispute.id,
      raisedBy: req.user.id,
      category,
      orderId,
      lotId
    });

    return sendSuccess(res, {
      ...dispute,
      message: 'Dispute ticket submitted successfully. Assigned to platform governance desk for mediation.'
    }, 201);
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/disputes
 * List disputes for authenticated user (or all disputes for admin)
 */
const getDisputes = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === 'ADMIN';
    const where = isAdmin
      ? {}
      : {
          OR: [
            { raisedByUserId: req.user.id },
            { againstUserId: req.user.id }
          ]
        };

    const disputes = await prisma.disputeTicket.findMany({
      where,
      include: {
        raisedByUser: {
          select: { id: true, name: true, role: true, email: true }
        },
        againstUser: {
          select: { id: true, name: true, role: true, email: true }
        },
        order: true,
        lot: true
      },
      orderBy: { createdAt: 'desc' }
    });

    return sendSuccess(res, disputes);
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/disputes/:id
 */
const getDisputeById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const dispute = await prisma.disputeTicket.findUnique({
      where: { id },
      include: {
        raisedByUser: {
          select: { id: true, name: true, role: true, email: true }
        },
        againstUser: {
          select: { id: true, name: true, role: true, email: true }
        },
        order: true,
        lot: true
      }
    });

    if (!dispute) throw new NotFoundError('Dispute ticket not found.');

    const isOwner = dispute.raisedByUserId === req.user.id || dispute.againstUserId === req.user.id;
    if (!isOwner && req.user.role !== 'ADMIN') {
      throw new AuthorizationError('You do not have permission to view this dispute ticket.');
    }

    return sendSuccess(res, dispute);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createDispute,
  getDisputes,
  getDisputeById
};
