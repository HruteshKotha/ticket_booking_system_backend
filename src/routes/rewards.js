const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { Reward, RewardTransaction } = require('../models');

// GET /api/rewards - get user reward balance and transaction history
router.get('/', authenticate, async (req, res, next) => {
  try {
    const [reward] = await Reward.findOrCreate({
      where: { user_id: req.user.user_id },
      defaults: { user_id: req.user.user_id, balance_points: 100 },
    });

    const transactions = await RewardTransaction.findAll({
      where: { user_id: req.user.user_id },
      order: [['created_at', 'DESC']],
      limit: 20,
    });

    return res.json({
      success: true,
      data: {
        balance: reward.balance_points,
        transactions,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
