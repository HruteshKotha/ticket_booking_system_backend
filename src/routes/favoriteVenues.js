const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { FavoriteVenue, Theatre } = require('../models');

// GET /api/favorite-venues - list user's favourite theatres
router.get('/', authenticate, async (req, res, next) => {
  try {
    const favorites = await FavoriteVenue.findAll({
      where: { user_id: req.user.user_id },
      include: [{ model: Theatre, as: 'theatre' }],
      order: [['created_at', 'DESC']],
    });
    return res.json({ success: true, data: favorites });
  } catch (err) {
    next(err);
  }
});

// POST /api/favorite-venues - add a theatre to favourites
router.post(
  '/',
  authenticate,
  [body('theatre_id').isInt({ min: 1 }).withMessage('Valid theatre_id is required')],
  validate,
  async (req, res, next) => {
    try {
      const theatreId = Number(req.body.theatre_id);
      const theatre = await Theatre.findByPk(theatreId);
      if (!theatre) {
        return res.status(404).json({ success: false, message: 'Theatre not found' });
      }

      const [fav, created] = await FavoriteVenue.findOrCreate({
        where: { user_id: req.user.user_id, theatre_id: theatreId },
        defaults: { user_id: req.user.user_id, theatre_id: theatreId },
      });

      return res.status(created ? 201 : 200).json({
        success: true,
        message: created ? 'Added to favourite venues' : 'Already in favourite venues',
        data: { ...fav.toJSON(), theatre },
      });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/favorite-venues/:theatreId - remove theatre from favourites
router.delete('/:theatreId', authenticate, async (req, res, next) => {
  try {
    const deleted = await FavoriteVenue.destroy({
      where: { user_id: req.user.user_id, theatre_id: req.params.theatreId },
    });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Favourite venue not found' });
    }
    return res.json({ success: true, message: 'Removed from favourite venues' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
