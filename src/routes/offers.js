const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { Offer } = require('../models');

// GET /api/offers - list active offers
router.get('/', async (req, res, next) => {
  try {
    const now = new Date();
    const offers = await Offer.findAll({
      where: {
        is_active: true,
        [Op.and]: [
          {
            [Op.or]: [
              { valid_from: null },
              { valid_from: { [Op.lte]: now } },
            ],
          },
          {
            [Op.or]: [
              { valid_until: null },
              { valid_until: { [Op.gte]: now } },
            ],
          },
        ],
      },
      order: [['created_at', 'DESC']],
    });
    return res.json({ success: true, data: offers });
  } catch (err) {
    // Standby fallback for unconfigured/offline DB
    return res.json({
      success: true,
      data: [
        { promo_code: 'WELCOME50', discount_type: 'PERCENTAGE', discount_value: 50, max_discount: 150, description: '50% off on first booking' },
        { promo_code: 'WEEKEND', discount_type: 'FLAT', discount_value: 100, min_order_value: 400, description: 'Flat ₹100 off on weekend bookings' },
      ],
    });
  }
});

// POST /api/offers/validate - validate promo code with amount
router.post('/validate', async (req, res, next) => {
  try {
    const { code, amount } = req.body;
    if (!code) {
      return res.status(400).json({ success: false, message: 'Promo code is required' });
    }

    const cleanCode = code.toUpperCase().trim();
    let offer = null;

    try {
      const now = new Date();
      offer = await Offer.findOne({
        where: {
          promo_code: cleanCode,
          is_active: true,
          [Op.and]: [
            {
              [Op.or]: [
                { valid_from: null },
                { valid_from: { [Op.lte]: now } },
              ],
            },
            {
              [Op.or]: [
                { valid_until: null },
                { valid_until: { [Op.gte]: now } },
              ],
            },
          ],
        },
      });
    } catch (dbErr) {
      // Standby fallback lookup
      if (cleanCode === 'WELCOME50') {
        offer = { promo_code: 'WELCOME50', discount_type: 'PERCENTAGE', discount_value: 50, max_discount: 150, min_order_value: 300, description: '50% off on first booking' };
      } else if (cleanCode === 'WEEKEND') {
        offer = { promo_code: 'WEEKEND', discount_type: 'FLAT', discount_value: 100, max_discount: 100, min_order_value: 400, description: 'Flat ₹100 off' };
      }
    }

    if (!offer) {
      return res.status(404).json({ success: false, message: 'Invalid or expired promo code' });
    }

    const orderAmount = Number(amount) || 0;
    if (offer.min_order_value && orderAmount < Number(offer.min_order_value)) {
      return res.status(400).json({
        success: false,
        message: `Minimum order value of ₹${offer.min_order_value} required for this promo code`,
      });
    }

    let discount = 0;
    if (offer.discount_type === 'PERCENTAGE') {
      discount = (orderAmount * Number(offer.discount_value)) / 100;
    } else {
      discount = Number(offer.discount_value);
    }

    if (offer.max_discount && discount > Number(offer.max_discount)) {
      discount = Number(offer.max_discount);
    }

    discount = Math.round(discount * 100) / 100;

    return res.json({
      success: true,
      data: {
        promo_code: offer.promo_code,
        discount_amount: discount,
        description: offer.description,
        discount_type: offer.discount_type,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
