const { Event, EventTicketType } = require('../models');
const { Op } = require('sequelize');

class EventController {
  static async listEvents(req, res, next) {
    try {
      const { category, city, page = 1, limit = 20 } = req.query;
      const where = { event_status: { [Op.in]: ['UPCOMING', 'ACTIVE'] } };
      if (category) where.category = category;

      const { rows: events, count } = await Event.findAndCountAll({
        where,
        include: [{ model: EventTicketType, as: 'ticketTypes' }],
        order: [['event_date', 'ASC']],
        limit: parseInt(limit),
        offset: (parseInt(page) - 1) * parseInt(limit),
      });
      return res.json({ success: true, data: { events, total: count } });
    } catch (error) { next(error); }
  }

  static async getEvent(req, res, next) {
    try {
      const event = await Event.findByPk(req.params.id, {
        include: [{ model: EventTicketType, as: 'ticketTypes' }],
      });
      if (!event) return res.status(404).json({ success: false, message: 'Event not found' });
      return res.json({ success: true, data: event });
    } catch (error) { next(error); }
  }
}

module.exports = EventController;
