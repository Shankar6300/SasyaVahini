/**
 * SasyaVahini — Order Discussion Routes
 * Real-time discussion & mutual agreement confirmation on orders
 * Owner: Member 1 Upgrades
 */

const express = require('express');
const router = express.Router();
const discussionController = require('../controllers/orderDiscussion.controller');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  createDiscussionMessageSchema,
  proposeDiscussionTermsSchema,
  confirmDiscussionSchema
} = require('../schemas/farmer.schema');

router.get('/:orderId/discussion', authenticate, discussionController.getDiscussion);
router.post('/:orderId/discussion', authenticate, validate(createDiscussionMessageSchema), discussionController.postDiscussionMessage);
router.post('/:orderId/discussion/propose', authenticate, validate(proposeDiscussionTermsSchema), discussionController.proposeDiscussionTerms);
router.post('/:orderId/discussion/confirm', authenticate, validate(confirmDiscussionSchema), discussionController.confirmDiscussion);

module.exports = router;
