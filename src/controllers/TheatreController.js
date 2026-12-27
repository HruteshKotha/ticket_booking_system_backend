const { Theatre, Screen } = require('../models');
const { Op, literal } = require('sequelize');

class TheatreController {
  static async getNearby(req, res, next) {
    try {
      const { lat, lng, radius = 20, city } = req.query;

      const numLat = parseFloat(lat);
      const numLng = parseFloat(lng);
      const numRadius = parseFloat(radius) || 20;

      let theatres;
      if (!isNaN(numLat) && !isNaN(numLng)) {
        // Haversine formula in SQL to find theatres within radius (km)
        theatres = await Theatre.findAll({
          where: {
            is_active: true,
            [Op.and]: literal(
              `(6371 * acos(cos(radians(${numLat})) * cos(radians(latitude)) *
              cos(radians(longitude) - radians(${numLng})) +
              sin(radians(${numLat})) * sin(radians(latitude)))) <= ${numRadius}`
            ),
          },
          order: literal(
            `(6371 * acos(cos(radians(${numLat})) * cos(radians(latitude)) *
            cos(radians(longitude) - radians(${numLng})) +
            sin(radians(${numLat})) * sin(radians(latitude)))) ASC`
          ),
        });
      } else if (city) {
        theatres = await Theatre.findAll({
          where: { city: { [Op.like]: `%${city}%` }, is_active: true },
        });
      } else {
        theatres = await Theatre.findAll({ where: { is_active: true }, limit: 20 });
      }

      return res.json({ success: true, data: theatres });
    } catch (error) { next(error); }
  }

  static async listTheatres(req, res, next) {
    try {
      const { city, search, page = 1, limit = 20 } = req.query;
      const where = { is_active: true };
      if (city) where.city = { [Op.like]: `%${city}%` };
      if (search) {
        where[Op.or] = [
          { theatre_name: { [Op.like]: `%${search}%` } },
          { address: { [Op.like]: `%${search}%` } },
          { city: { [Op.like]: `%${search}%` } },
        ];
      }

      const { rows: theatres, count } = await Theatre.findAndCountAll({
        where, limit: parseInt(limit), offset: (parseInt(page) - 1) * parseInt(limit),
      });
      return res.json({ success: true, data: { theatres, total: count } });
    } catch (error) { next(error); }
  }

  static async getTheatre(req, res, next) {
    try {
      const theatre = await Theatre.findByPk(req.params.id, {
        include: [{ model: Screen, as: 'screens' }],
      });
      if (!theatre) return res.status(404).json({ success: false, message: 'Theatre not found' });
      return res.json({ success: true, data: theatre });
    } catch (error) { next(error); }
  }
}

module.exports = TheatreController;
