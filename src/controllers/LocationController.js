const { Location } = require('../models');
class LocationController {
  static async listLocations(req, res, next) {
    try {
      const locations = await Location.findAll({ where: { is_active: true }, order: [['city', 'ASC']] });
      return res.json({ success: true, data: locations });
    } catch (error) { next(error); }
  }
}
module.exports = LocationController;
