const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const PaymentController = require('../controllers/PaymentController');

router.post('/orders',  authenticate,
  body('booking_id').isInt({ min: 1 }),
  validate,
  PaymentController.createOrder
);
router.post('/verify',  authenticate,
  body('razorpay_order_id').notEmpty(),
  body('razorpay_payment_id').notEmpty(),
  body('razorpay_signature').notEmpty(),
  validate,
  PaymentController.verifyPayment
);
// Webhook (no auth — verified by signature)
router.post('/webhook', PaymentController.handleWebhook);

module.exports = router;
