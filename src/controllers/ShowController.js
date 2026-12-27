const { Show, ShowSeat, Seat, Screen, Theatre, Movie } = require('../models');

class ShowController {
  static async getShow(req, res, next) {
    try {
      const show = await Show.findByPk(req.params.id, {
        include: [
          { model: Movie, as: 'movie' },
          { model: Screen, as: 'screen', include: [{ model: Theatre, as: 'theatre' }] },
        ],
      });
      if (!show) return res.status(404).json({ success: false, message: 'Show not found' });
      return res.json({ success: true, data: show });
    } catch (error) { next(error); }
  }

  static async getShowSeats(req, res, next) {
    try {
      const show = await Show.findByPk(req.params.id);
      if (!show) return res.status(404).json({ success: false, message: 'Show not found' });

      // Release expired holds first
      const { releaseExpiredHolds } = require('../services/SeatHoldService');
      await releaseExpiredHolds();

      const showSeats = await ShowSeat.findAll({
        where: { show_id: req.params.id },
        include: [{ model: Seat, as: 'seat' }],
        order: [[{ model: Seat, as: 'seat' }, 'row_label', 'ASC'],
                [{ model: Seat, as: 'seat' }, 'seat_number', 'ASC']],
      });

      return res.json({ success: true, data: showSeats });
    } catch (error) { next(error); }
  }
}

module.exports = ShowController;
