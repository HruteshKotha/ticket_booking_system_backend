const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { SavedPaymentMethod } = require('../models');

const ALLOWED_TYPES = ['CARD', 'UPI', 'NETBANKING', 'WALLET'];

// GET /api/payment-methods - list current user's saved payment method references
router.get('/', authenticate, async (req, res, next) => {
  try {
    const methods = await SavedPaymentMethod.findAll({
      where: { user_id: req.user.user_id },
      attributes: ['method_id', 'method_type', 'display_name', 'is_default', 'expires_at', 'created_at'],
      order: [['is_default', 'DESC'], ['created_at', 'DESC']],
    });
    return res.json({ success: true, data: methods });
  } catch (err) {
    next(err);
  }
});

// POST /api/payment-methods - add a tokenized/masked payment method reference (no raw card/CVV)
router.post(
  '/',
  authenticate,
  [
    body('method_type').isIn(ALLOWED_TYPES).withMessage('Invalid payment method type'),
    body('display_name').trim().notEmpty().withMessage('Display label is required').isLength({ max: 200 }),
    body('is_default').optional().isBoolean(),
    body('expires_at').optional({ nullable: true }).isISO8601().withMessage('Invalid expiry date'),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { method_type, display_name, is_default = false, expires_at = null } = req.body;

      // Reject accidental raw PAN/card numbers (13-19 consecutive digits)
      const digitsOnly = display_name.replace(/[\s-]/g, '');
      if (/^\d{13,19}$/.test(digitsOnly)) {
        return res.status(400).json({
          success: false,
          message: 'Do not enter full card numbers. Provide a masked label (e.g. Visa •••• 4242).',
        });
      }

      if (is_default) {
        await SavedPaymentMethod.update(
          { is_default: false },
          { where: { user_id: req.user.user_id } }
        );
      }

      const gateway_token = `ref_${crypto.randomUUID()}`;
      const method = await SavedPaymentMethod.create({
        user_id: req.user.user_id,
        method_type,
        display_name: display_name.trim(),
        gateway_token,
        is_default: Boolean(is_default),
        expires_at: expires_at || null,
      });

      return res.status(201).json({
        success: true,
        message: 'Payment method saved',
        data: {
          method_id: method.method_id,
          method_type: method.method_type,
          display_name: method.display_name,
          is_default: method.is_default,
          expires_at: method.expires_at,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/payment-methods/:id - remove own saved payment method
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const deleted = await SavedPaymentMethod.destroy({
      where: { method_id: req.params.id, user_id: req.user.user_id },
    });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Payment method not found' });
    }
    return res.json({ success: true, message: 'Payment method removed' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
