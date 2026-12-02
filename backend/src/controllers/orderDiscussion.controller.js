/**
 * SasyaVahini — Order Discussion Room Controller
 *
 * Real-time / threaded negotiation messages and mutual final terms agreement
 * between smallholder farmers and buyers for direct farm-gate orders.
 *
 * Owner: Member 1 Upgrades
 */

const prisma = require('../lib/prisma');
const { sendSuccess } = require('../utils/apiResponse');
const { ValidationError, NotFoundError, AuthorizationError } = require('../utils/errors');
const logger = require('../utils/logger');

async function findOrderAndAuthorize(orderId, user) {
  // Try DirectOrder first
  let directOrder = await prisma.directOrder.findUnique({
    where: { id: orderId },
    include: {
      listing: true,
      farmer: { include: { user: true } },
      buyer: { include: { user: true } }
    }
  });

  if (!directOrder) {
    // Try lookup by directOrderNumber
    directOrder = await prisma.directOrder.findFirst({
      where: { directOrderNumber: orderId },
      include: {
        listing: true,
        farmer: { include: { user: true } },
        buyer: { include: { user: true } }
      }
    });
  }

  if (directOrder) {
    const isFarmer = directOrder.farmer.userId === user.id;
    const isBuyer = directOrder.buyer.userId === user.id;
    const isAdmin = user.role === 'ADMIN';

    if (!isFarmer && !isBuyer && !isAdmin) {
      throw new AuthorizationError('You are not authorized to participate in this discussion room.');
    }

    return { type: 'DIRECT', order: directOrder };
  }

  // Fallback to institutional Order if present
  const standardOrder = await prisma.order.findUnique({
    where: { id: orderId },
    include: { buyer: { include: { user: true } } }
  });

  if (!standardOrder) {
    throw new NotFoundError('Order not found.');
  }

  const isBuyer = standardOrder.buyer.userId === user.id;
  const isAdmin = user.role === 'ADMIN';

  if (!isBuyer && !isAdmin) {
    throw new AuthorizationError('You are not authorized to participate in this discussion.');
  }

  return { type: 'STANDARD', order: standardOrder };
}

/**
 * GET /api/orders/:orderId/discussion
 */
const getDiscussion = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const { order } = await findOrderAndAuthorize(orderId, req.user);

    const messages = await prisma.orderDiscussionMessage.findMany({
      where: { orderId: order.id },
      include: {
        sender: {
          select: { id: true, name: true, role: true }
        }
      },
      orderBy: { createdAt: 'asc' }
    });

    const hasFarmerAgreed = messages.some((m) => m.isAgreedByFarmer);
    const hasBuyerAgreed = messages.some((m) => m.isAgreedByBuyer);
    const isMutuallyAgreed = hasFarmerAgreed && hasBuyerAgreed;

    return sendSuccess(res, {
      orderId: order.id,
      orderNumber: order.directOrderNumber || order.orderNumber,
      isMutuallyAgreed,
      hasFarmerAgreed,
      hasBuyerAgreed,
      messages
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/orders/:orderId/discussion
 */
const postDiscussionMessage = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const { message } = req.body;

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      throw new ValidationError('Message cannot be empty.');
    }

    const { order } = await findOrderAndAuthorize(orderId, req.user);
    const senderRole = req.user.role === 'FARMER' ? 'FARMER' : 'BUYER';

    const created = await prisma.orderDiscussionMessage.create({
      data: {
        orderId: order.id,
        senderId: req.user.id,
        senderUserId: req.user.id,
        senderRole,
        message: message.trim()
      },
      include: {
        sender: {
          select: { id: true, name: true, role: true }
        }
      }
    });

    return sendSuccess(res, created, 201);
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/orders/:orderId/discussion/confirm
 * Submit final mutual terms agreement confirmation
 */
const confirmDiscussion = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const { termsSummary } = req.body || {};

    const { order } = await findOrderAndAuthorize(orderId, req.user);
    const isFarmer = req.user.role === 'FARMER';
    const isBuyer = req.user.role === 'BUYER';

    if (!isFarmer && !isBuyer && req.user.role !== 'ADMIN') {
      throw new AuthorizationError('Only farmers or buyers involved in the order can confirm agreement.');
    }

    const senderRole = isFarmer ? 'FARMER' : 'BUYER';
    const defaultText = `${senderRole} confirmed final terms and pricing agreement.`;

    const confirmMsg = await prisma.orderDiscussionMessage.create({
      data: {
        orderId: order.id,
        senderId: req.user.id,
        senderUserId: req.user.id,
        senderRole,
        message: termsSummary && termsSummary.trim() ? termsSummary.trim() : defaultText,
        isAgreedByFarmer: isFarmer,
        isAgreedByBuyer: isBuyer
      },
      include: {
        sender: {
          select: { id: true, name: true, role: true }
        }
      }
    });

    // Determine aggregate agreement
    const allMessages = await prisma.orderDiscussionMessage.findMany({
      where: { orderId: order.id }
    });

    const hasFarmerAgreed = allMessages.some((m) => m.isAgreedByFarmer);
    const hasBuyerAgreed = allMessages.some((m) => m.isAgreedByBuyer);
    const isMutuallyAgreed = hasFarmerAgreed && hasBuyerAgreed;

    // If mutually agreed and currently pending, transition direct order to ACCEPTED
    if (isMutuallyAgreed && order.status === 'PENDING') {
      await prisma.directOrder.update({
        where: { id: order.id },
        data: { status: 'ACCEPTED' }
      });
    }

    return sendSuccess(res, {
      message: 'Agreement confirmation recorded.',
      isMutuallyAgreed,
      hasFarmerAgreed,
      hasBuyerAgreed,
      latestMessage: confirmMsg
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getDiscussion,
  postDiscussionMessage,
  confirmDiscussion
};
