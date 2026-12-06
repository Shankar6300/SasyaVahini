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
const directOrderService = require('../services/directOrder.service');
const { loadFreightRateContext, estimateDirectOrderFreight } = require('../utils/farmerFreight');

const DIRECT_ORDER_DISCUSSION_INCLUDE = {
  listing: true,
  farmer: { include: { user: true } },
  buyer: { include: { user: true } }
};

function isBuyerV2DirectOrder(order) {
  return Boolean(order && (order.reservationExpiresAt || order.latestTermsJson));
}

async function findOrderAndAuthorize(orderId, user) {
  // Try DirectOrder first by id, requestNumber, or directOrderNumber
  let directOrder = await prisma.directOrder.findUnique({
    where: { id: orderId },
    include: DIRECT_ORDER_DISCUSSION_INCLUDE
  });

  if (!directOrder) {
    directOrder = await prisma.directOrder.findFirst({
      where: {
        OR: [
          { directOrderNumber: orderId },
          { requestNumber: orderId }
        ]
      },
      include: DIRECT_ORDER_DISCUSSION_INCLUDE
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

function extractNegotiationMeta(ord) {
  const neg = ord?.negotiation || ord || {};
  const termsVersion = neg.termsVersion ?? ord?.termsVersion ?? 1;
  const latestTermsJson = neg.latestTerms ?? ord?.latestTermsJson ?? null;
  const hasFarmerAgreed = Boolean(neg.isAgreedByFarmer ?? ord?.isAgreedByFarmer);
  const hasBuyerAgreed = Boolean(neg.isAgreedByBuyer ?? ord?.isAgreedByBuyer);
  const farmerAgreedVersion = neg.farmerAgreedVersion ?? ord?.farmerAgreedVersion ?? null;
  const buyerAgreedVersion = neg.buyerAgreedVersion ?? ord?.buyerAgreedVersion ?? null;
  const isMutuallyAgreed =
    ord?.status === 'AGREEMENT_CONFIRMED' ||
    (hasFarmerAgreed &&
      hasBuyerAgreed &&
      farmerAgreedVersion === termsVersion &&
      buyerAgreedVersion === termsVersion);

  return {
    termsVersion,
    latestTermsJson,
    hasFarmerAgreed,
    hasBuyerAgreed,
    farmerAgreedVersion,
    buyerAgreedVersion,
    isMutuallyAgreed
  };
}

/**
 * GET /api/orders/:orderId/discussion
 */
const getDiscussion = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const { type, order } = await findOrderAndAuthorize(orderId, req.user);

    if (type === 'DIRECT' && isBuyerV2DirectOrder(order)) {
      const [payload, rateContext] = await Promise.all([
        directOrderService.getOrderMessages(req.user, order.id),
        loadFreightRateContext()
      ]);
      const ord = payload.order;
      const meta = extractNegotiationMeta(ord);
      const freight = estimateDirectOrderFreight({ ...order, ...ord, shipment: order.shipment || ord.shipment }, rateContext);

      return sendSuccess(res, {
        orderId: ord.id,
        orderNumber: ord.directOrderNumber || ord.requestNumber,
        requestNumber: ord.requestNumber,
        status: ord.status,
        termsVersion: meta.termsVersion,
        latestTermsJson: meta.latestTermsJson,
        reservation: ord.reservation || null,
        isMutuallyAgreed: meta.isMutuallyAgreed,
        hasFarmerAgreed: meta.hasFarmerAgreed,
        hasBuyerAgreed: meta.hasBuyerAgreed,
        freightEstimate: freight,
        logisticsCharges: freight.logisticsCharges,
        estimatedLogisticsFee: freight.estimatedLogisticsFee,
        logisticsDistanceKm: freight.distanceKm,
        order: {
          ...ord,
          logisticsCharges: freight.logisticsCharges,
          estimatedLogisticsFee: freight.estimatedLogisticsFee,
          logisticsDistanceKm: freight.distanceKm,
          freightEstimate: freight
        },
        serverTime: payload.serverTime,
        messages: payload.messages || []
      });
    }

    const rateContext = type === 'DIRECT' ? await loadFreightRateContext() : {};
    const freight = type === 'DIRECT' ? estimateDirectOrderFreight(order, rateContext) : null;

    const messages = await prisma.orderDiscussionMessage.findMany({
      where: { orderId: order.id },
      include: {
        sender: {
          select: { id: true, name: true, role: true }
        }
      },
      orderBy: { createdAt: 'asc' }
    });

    const hasFarmerAgreed = Boolean(order.isAgreedByFarmer) || messages.some((m) => m.isAgreedByFarmer);
    const hasBuyerAgreed = Boolean(order.isAgreedByBuyer) || messages.some((m) => m.isAgreedByBuyer);
    const isMutuallyAgreed = hasFarmerAgreed && hasBuyerAgreed;

    return sendSuccess(res, {
      orderId: order.id,
      orderNumber: order.directOrderNumber || order.requestNumber || order.orderNumber,
      requestNumber: order.requestNumber || null,
      status: order.status,
      termsVersion: order.termsVersion || 1,
      latestTermsJson: order.latestTermsJson || null,
      freightEstimate: freight,
      logisticsCharges: freight?.logisticsCharges ?? null,
      estimatedLogisticsFee: freight?.estimatedLogisticsFee ?? null,
      logisticsDistanceKm: freight?.distanceKm ?? null,
      isMutuallyAgreed,
      hasFarmerAgreed,
      hasBuyerAgreed,
      serverTime: new Date().toISOString(),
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
    const { message, clientMessageId } = req.body;

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      throw new ValidationError('Message cannot be empty.');
    }

    const { type, order } = await findOrderAndAuthorize(orderId, req.user);

    if (type === 'DIRECT' && isBuyerV2DirectOrder(order)) {
      const result = await directOrderService.sendDiscussionMessage(req.user, order.id, {
        message: message.trim(),
        clientMessageId
      });
      return sendSuccess(res, result.messageRecord, 201);
    }

    const senderRole = req.user.role === 'FARMER' ? 'FARMER' : 'BUYER';

    const created = await prisma.orderDiscussionMessage.create({
      data: {
        orderId: order.id,
        senderId: req.user.id,
        senderUserId: req.user.id,
        senderName: req.user.name || senderRole,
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
 * POST /api/orders/:orderId/discussion/propose
 * Propose revised commercial / logistics terms in the Discussion Room
 */
const proposeDiscussionTerms = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const { type, order } = await findOrderAndAuthorize(orderId, req.user);
    if (type !== 'DIRECT') {
      throw new ValidationError('Commercial terms proposal is only available for direct buyer orders.');
    }

    const prevLogistics = order.logisticsCharges ?? order.latestTermsJson?.logisticsCharges ?? null;
    const rawIncomingLogistics = req.body?.logisticsCharges;
    const nextLogistics =
      rawIncomingLogistics != null && Number.isFinite(Number(rawIncomingLogistics)) && Number(rawIncomingLogistics) >= 0
        ? Math.round(Number(rawIncomingLogistics) * 100) / 100
        : prevLogistics;

    let updatedOrder = await directOrderService.proposeNegotiatedTerms(req.user, order.id, req.body || {});
    if (nextLogistics != null) {
      const mergedTerms = {
        ...(updatedOrder.latestTermsJson || {}),
        logisticsCharges: nextLogistics
      };
      updatedOrder = await prisma.directOrder.update({
        where: { id: order.id },
        data: {
          logisticsCharges: nextLogistics,
          latestTermsJson: mergedTerms
        }
      });
    }
    const meta = extractNegotiationMeta(updatedOrder);
    return sendSuccess(res, {
      orderId: updatedOrder.id,
      orderNumber: updatedOrder.directOrderNumber || updatedOrder.requestNumber,
      status: updatedOrder.status,
      termsVersion: meta.termsVersion,
      latestTermsJson: meta.latestTermsJson,
      logisticsCharges: updatedOrder.logisticsCharges ?? nextLogistics ?? null,
      order: updatedOrder,
      message: `Terms v${meta.termsVersion} proposed successfully.`
    });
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
    const { termsSummary, termsVersion } = req.body || {};

    const { type, order } = await findOrderAndAuthorize(orderId, req.user);
    const isFarmer = req.user.role === 'FARMER';
    const isBuyer = req.user.role === 'BUYER';

    if (!isFarmer && !isBuyer && req.user.role !== 'ADMIN') {
      throw new AuthorizationError('Only farmers or buyers involved in the order can confirm agreement.');
    }

    if (type === 'DIRECT' && isBuyerV2DirectOrder(order)) {
      const updated = await directOrderService.confirmFinalAgreement(req.user, order.id, {
        termsVersion: termsVersion != null ? Number(termsVersion) : order.termsVersion
      });
      const meta = extractNegotiationMeta(updated);
      const latestMessage = Array.isArray(updated.messages) && updated.messages.length > 0
        ? updated.messages[updated.messages.length - 1]
        : null;

      return sendSuccess(res, {
        message: meta.isMutuallyAgreed
          ? 'Mutual final terms agreement confirmed. Ready for farm-gate quality assay.'
          : 'Agreement confirmation recorded.',
        isMutuallyAgreed: meta.isMutuallyAgreed,
        hasFarmerAgreed: meta.hasFarmerAgreed,
        hasBuyerAgreed: meta.hasBuyerAgreed,
        status: updated.status,
        termsVersion: meta.termsVersion,
        order: updated,
        latestMessage
      });
    }

    const senderRole = isFarmer ? 'FARMER' : 'BUYER';
    const defaultText = `${senderRole} confirmed final terms and pricing agreement.`;

    const confirmMsg = await prisma.orderDiscussionMessage.create({
      data: {
        orderId: order.id,
        senderId: req.user.id,
        senderUserId: req.user.id,
        senderName: req.user.name || senderRole,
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

    if (type === 'DIRECT') {
      const nextData = {
        isAgreedByFarmer: isFarmer ? true : Boolean(order.isAgreedByFarmer),
        isAgreedByBuyer: isBuyer ? true : Boolean(order.isAgreedByBuyer)
      };
      if (isMutuallyAgreed && order.status === 'PENDING') {
        nextData.status = 'ACCEPTED';
      }
      await prisma.directOrder.update({
        where: { id: order.id },
        data: nextData
      });
    }

    return sendSuccess(res, {
      message: 'Agreement confirmation recorded.',
      isMutuallyAgreed,
      hasFarmerAgreed,
      hasBuyerAgreed,
      status: order.status,
      latestMessage: confirmMsg
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getDiscussion,
  postDiscussionMessage,
  proposeDiscussionTerms,
  confirmDiscussion
};
