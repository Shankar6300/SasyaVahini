/**
 * SasyaVahini — Buyer Profile & Account Management Routes (Phase 2)
 *
 * All routes require authentication and BUYER role authorization.
 *
 * Owner: Member 3 (Ganga Satish — Buyer & Marketplace Module)
 */

const { Router } = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  updateBuyerProfileSchema,
  addressSchema,
  updateAddressSchema,
  updateSettingsSchema,
  changePasswordSchema,
  compareListingsSchema,
  createDirectOrderSchema,
  cancelDirectOrderSchema,
  sendDiscussionMessageSchema,
  proposeTermsSchema,
  confirmAgreementSchema,
  approveQualityEscrowSchema,
  verifyEscrowPaymentSchema,
  sandboxEscrowActionSchema,
  raiseQualityDisputeSchema,
  raiseDeliveryIssueSchema,
} = require('../schemas/buyer.schema');
const controller = require('../controllers/buyer.controller');
const marketplaceController = require('../controllers/marketplace.controller');
const cartController = require('../controllers/cart.controller');
const paymentController = require('../controllers/payment.controller');
const orderController = require('../controllers/order.controller');

const router = Router();

// Strictly require authenticated BUYER role
router.use(authenticate);
router.use(requireRole('BUYER'));

// ── Profile ──────────────────────────────────────────────────────────────────
router.get('/profile', controller.getProfile);
router.patch('/profile', validate(updateBuyerProfileSchema), controller.updateProfile);

// ── Addresses ────────────────────────────────────────────────────────────────
router.get('/addresses', controller.getAddresses);
router.post('/addresses', validate(addressSchema), controller.createAddress);
router.patch('/addresses/:addressId', validate(updateAddressSchema), controller.updateAddress);
router.delete('/addresses/:addressId', controller.deleteAddress);
router.patch('/addresses/:addressId/default', controller.setDefaultAddress);

// ── Account Settings & Preferences ───────────────────────────────────────────
router.get('/settings', controller.getSettings);
router.patch('/settings', validate(updateSettingsSchema), controller.updateSettings);

// ── Version 2 Phase 2: Logistics-Aware Two-Listing Comparison ─────────────────
router.post('/listings/compare', validate(compareListingsSchema), controller.compareListingsV2);

// ── Version 2 Phase 3: Direct Order Requests & Discussion Room ───────────────
router.post('/order-requests', validate(createDirectOrderSchema), controller.createOrderRequestV2);
router.get('/order-requests', controller.listOrderRequestsV2);
router.get('/order-requests/:id', controller.getOrderRequestDetailsV2);
router.post('/order-requests/:id/cancel', validate(cancelDirectOrderSchema), controller.cancelOrderRequestV2);
router.get('/order-requests/:id/messages', controller.getOrderDiscussionMessagesV2);
router.post('/order-requests/:id/messages', validate(sendDiscussionMessageSchema), controller.sendOrderDiscussionMessageV2);
router.get('/order-requests/:id/terms', controller.getOrderNegotiatedTermsV2);
router.post('/order-requests/:id/terms', validate(proposeTermsSchema), controller.proposeOrderTermsV2);
router.post('/order-requests/:id/confirm', validate(confirmAgreementSchema), controller.confirmOrderAgreementV2);

// ── Version 2 Phase 4: Quality Report Review, Escrow & Dispute Routes ───────
router.get('/quality-reviews', controller.listQualityReviewOrdersV2);
router.get('/order-requests/:id/quality-report', controller.getOrderQualityReportV2);
router.post('/order-requests/:id/quality-approve', validate(approveQualityEscrowSchema), controller.approveQualityAndInitEscrowV2);
router.post('/order-requests/:id/escrow/verify', validate(verifyEscrowPaymentSchema), controller.verifyEscrowPaymentV2);
router.post('/order-requests/:id/escrow/sandbox-authorize', validate(sandboxEscrowActionSchema), controller.sandboxAuthorizeEscrowV2);
router.get('/order-requests/:id/escrow', controller.getEscrowStatusV2);
router.post('/order-requests/:id/disputes', validate(raiseQualityDisputeSchema), controller.raiseQualityDisputeV2);
router.get('/order-requests/:id/disputes', controller.getDisputeStatusV2);

// ── Version 2 Phase 5: Pickup, Transit Tracking, Delivery OTP & Settlement ──
router.get('/deliveries', controller.listBuyerDeliveriesV2);
router.get('/order-requests/:id/delivery', controller.getOrderDeliveryV2);
router.get('/order-requests/:id/tracking', controller.getOrderTrackingV2);
router.get('/order-requests/:id/delivery-otp', controller.getDeliveryOtpV2);
router.get('/order-requests/:id/settlement', controller.getOrderSettlementV2);
router.post('/order-requests/:id/delivery-issues', validate(raiseDeliveryIssueSchema), controller.raiseDeliveryIssueV2);
router.get('/order-requests/:id/delivery-issues', controller.listOrderDeliveryIssuesV2);

// ── Phase 4: Supplier Comparison & Total Landed Cost ────────────────────────
router.get('/compare', marketplaceController.getComparisonData);
router.post('/compare/calculate', marketplaceController.calculateLandedCost);
router.get('/compare/price-history', marketplaceController.getPriceHistory);

// ── Phase 5: Shopping Cart & Checkout Preparation ───────────────────────────
router.get('/cart', cartController.getCart);
router.post('/cart/items', cartController.addToCart);
router.patch('/cart/items/:itemId', cartController.updateCartItem);
router.delete('/cart/items/:itemId', cartController.removeCartItem);
router.delete('/cart', cartController.clearCart);
router.post('/cart/validate', cartController.validateCart);
router.post('/checkout/summary', cartController.getCheckoutSummary);

// ── Phase 6: Secure Payment Gateway & Invoice Generation ────────────────────
router.post('/payments/initiate', paymentController.initiatePayment);
router.post('/payments/verify', paymentController.verifyPayment);
router.get('/transactions', paymentController.getBuyerTransactions);
router.get('/payments/transactions', paymentController.getBuyerTransactions);
router.get('/transactions/:transactionId', paymentController.getTransactionDetails);
router.get('/payments/transactions/:transactionId', paymentController.getTransactionDetails);
router.get('/invoices', paymentController.getBuyerInvoices);
router.get('/payments/invoices', paymentController.getBuyerInvoices);
router.get('/invoices/:invoiceId', paymentController.getInvoiceDetails);
router.get('/payments/invoices/:invoiceId', paymentController.getInvoiceDetails);
router.get('/invoices/:invoiceId/download', paymentController.downloadInvoicePdf);
router.get('/payments/invoices/:invoiceId/download', paymentController.downloadInvoicePdf);

// ── Phase 7: Order Management & Logistics Tracking ─────────────────────────
router.get('/orders', orderController.getBuyerOrders);
router.get('/orders/:id', orderController.getBuyerOrderDetails);
router.post('/orders/:id/cancel', orderController.cancelBuyerOrder);
router.get('/orders/:id/tracking', orderController.getBuyerOrderTracking);
router.get('/tracking/:id', orderController.getBuyerOrderTracking);

// ── Security & Password ──────────────────────────────────────────────────────
router.post('/change-password', validate(changePasswordSchema), controller.changePassword);

module.exports = router;
