/**
 * SasyaVahini — Dispute Management Routes
 * Owner: Member 1 Upgrades
 */

const express = require('express');
const router = express.Router();
const disputeController = require('../controllers/dispute.controller');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createDisputeSchema } = require('../schemas/farmer.schema');

router.post('/', authenticate, validate(createDisputeSchema), disputeController.createDispute);
router.get('/', authenticate, disputeController.getDisputes);
router.get('/:id', authenticate, disputeController.getDisputeById);

module.exports = router;
