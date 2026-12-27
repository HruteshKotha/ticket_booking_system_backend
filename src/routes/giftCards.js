const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { sequelize, GiftCard, GiftCardTransaction, Booking } = require('../models');

// GET /api/gift-cards - list user's gift cards and transaction history
router.get('/', authenticate, async (req, res, next) => {
  try {
    const cards = await GiftCard.findAll({
      where: { issued_to: req.user.user_id },
      include: [
        {
          model: GiftCardTransaction,
          as: 'transactions',
          required: false,
        },
      ],
      order: [['created_at', 'DESC']],
    });

    const transactions = await GiftCardTransaction.findAll({
      where: { user_id: req.user.user_id },
      order: [['created_at', 'DESC']],
      limit: 30,
    });

    return res.json({
      success: true,
      data: { cards, transactions },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/gift-cards/issue - issue a new gift card for the authenticated user
router.post(
  '/issue',
  authenticate,
  [body('amount').isFloat({ min: 50, max: 10000 }).withMessage('Amount must be between ₹50 and ₹10,000')],
  validate,
  async (req, res, next) => {
    const t = await sequelize.transaction();
    try {
      const amount = parseFloat(Number(req.body.amount).toFixed(2));
      const card_code = `GC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const expires = new Date();
      expires.setFullYear(expires.getFullYear() + 1);
      const expires_at = expires.toISOString().split('T')[0];

      const card = await GiftCard.create(
        {
          card_code,
          initial_value: amount,
          balance: amount,
          issued_to: req.user.user_id,
          is_active: true,
          expires_at,
        },
        { transaction: t }
      );

      await GiftCardTransaction.create(
        {
          card_id: card.card_id,
          user_id: req.user.user_id,
          amount,
          type: 'CREDIT',
          note: `Gift card issued (${card_code})`,
        },
        { transaction: t }
      );

      await t.commit();
      return res.status(201).json({ success: true, message: 'Gift card issued', data: card });
    } catch (err) {
      await t.rollback();
      next(err);
    }
  }
);

// POST /api/gift-cards/validate - validate gift card eligibility and balance
router.post(
  '/validate',
  authenticate,
  [body('card_code').trim().notEmpty().withMessage('Gift card code is required')],
  validate,
  async (req, res, next) => {
    try {
      const code = req.body.card_code.trim().toUpperCase();
      const amount = Math.max(0, Number(req.body.amount) || 0);
      const card = await GiftCard.findOne({ where: { card_code: code } });

      if (!card || (card.issued_to && Number(card.issued_to) !== req.user.user_id)) {
        return res.status(404).json({ success: false, message: 'Gift card not found' });
      }
      if (!card.is_active || Number(card.balance) <= 0) {
        return res.status(400).json({ success: false, message: 'Gift card is inactive or has zero balance' });
      }
      if (card.expires_at && new Date(card.expires_at) < new Date(new Date().toISOString().split('T')[0])) {
        return res.status(400).json({ success: false, message: 'Gift card has expired' });
      }

      const applicable_amount = parseFloat(Math.min(Number(card.balance), amount || Number(card.balance)).toFixed(2));
      return res.json({
        success: true,
        data: {
          card_id: card.card_id,
          card_code: card.card_code,
          balance: Number(card.balance),
          applicable_amount,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/gift-cards/redeem - apply gift card to user's pending booking in a transaction
router.post(
  '/redeem',
  authenticate,
  [
    body('card_code').trim().notEmpty().withMessage('Gift card code is required'),
    body('booking_id').isInt({ min: 1 }).withMessage('Valid booking_id is required'),
  ],
  validate,
  async (req, res, next) => {
    const t = await sequelize.transaction();
    try {
      const code = req.body.card_code.trim().toUpperCase();
      const bookingId = Number(req.body.booking_id);

      const booking = await Booking.findOne({
        where: { booking_id: bookingId, user_id: req.user.user_id },
        transaction: t,
        lock: true,
      });
      if (!booking) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Booking not found' });
      }
      if (!['SEATS_HELD', 'INITIATED', 'PAYMENT_PENDING'].includes(booking.booking_status)) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'Gift card can only be applied before confirmation' });
      }

      const existingDebit = await GiftCardTransaction.findOne({
        where: { booking_id: bookingId, type: 'DEBIT' },
        transaction: t,
      });
      if (existingDebit) {
        await t.rollback();
        return res.status(409).json({ success: false, message: 'A gift card has already been redeemed for this booking' });
      }

      const card = await GiftCard.findOne({
        where: { card_code: code },
        transaction: t,
        lock: true,
      });
      if (!card || (card.issued_to && Number(card.issued_to) !== req.user.user_id)) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Gift card not found' });
      }
      if (!card.is_active || Number(card.balance) <= 0) {
        await t.rollback();
        return res.status(400).json({ success: false, message: 'Gift card has no remaining balance' });
      }

      const currentTotal = Number(booking.total_amount);
      const applyAmount = parseFloat(Math.min(Number(card.balance), currentTotal).toFixed(2));
      const newBalance = parseFloat((Number(card.balance) - applyAmount).toFixed(2));
      const newTotal = parseFloat(Math.max(0, currentTotal - applyAmount).toFixed(2));
      const newDiscount = parseFloat((Number(booking.discount || 0) + applyAmount).toFixed(2));

      await card.update(
        { balance: newBalance, is_active: newBalance > 0 },
        { transaction: t }
      );
      await booking.update(
        { discount: newDiscount, total_amount: newTotal },
        { transaction: t }
      );
      await GiftCardTransaction.create(
        {
          card_id: card.card_id,
          booking_id: booking.booking_id,
          user_id: req.user.user_id,
          amount: applyAmount,
          type: 'DEBIT',
          note: `Redeemed on booking ${booking.booking_reference}`,
        },
        { transaction: t }
      );

      await t.commit();
      return res.json({
        success: true,
        message: `Gift card applied: ₹${applyAmount}`,
        data: {
          applied_amount: applyAmount,
          remaining_balance: newBalance,
          total_amount: newTotal,
        },
      });
    } catch (err) {
      await t.rollback();
      next(err);
    }
  }
);

module.exports = router;
