const { Movie, MovieCast, Show, Screen, Theatre } = require('../models');
const { Op } = require('sequelize');

class MovieController {
  static async listMovies(req, res, next) {
    try {
      const { search, genre, language, page = 1, limit = 20 } = req.query;
      const where = {};
      if (search) where.movie_name = { [Op.iLike]: `%${search}%` };
      if (genre) where.genre = { [Op.iLike]: `%${genre}%` };
      if (language) where.language = language;

      const { rows: movies, count } = await Movie.findAndCountAll({
        where,
        limit: parseInt(limit),
        offset: (parseInt(page) - 1) * parseInt(limit),
        order: [['release_date', 'DESC']],
      });

      return res.json({
        success: true,
        data: { movies, total: count, page: parseInt(page), pages: Math.ceil(count / limit) },
      });
    } catch (error) { next(error); }
  }

  static async getUpcoming(req, res, next) {
    try {
      const movies = await Movie.findAll({
        where: { movie_status: 'UPCOMING' },
        order: [['release_date', 'ASC']],
        limit: 20,
      });
      return res.json({ success: true, data: movies });
    } catch (error) { next(error); }
  }

  static async getNowShowing(req, res, next) {
    try {
      const movies = await Movie.findAll({
        where: { movie_status: 'NOW_SHOWING' },
        order: [['rating', 'DESC']],
        limit: 20,
      });
      return res.json({ success: true, data: movies });
    } catch (error) { next(error); }
  }

  static async getMovie(req, res, next) {
    try {
      const movie = await Movie.findByPk(req.params.id, {
        include: [{ model: MovieCast, as: 'cast' }],
      });
      if (!movie) return res.status(404).json({ success: false, message: 'Movie not found' });
      return res.json({ success: true, data: movie });
    } catch (error) { next(error); }
  }

  static async getMovieShows(req, res, next) {
    try {
      const { date, city } = req.query;
      const whereShow = {
        movie_id: req.params.id,
        show_status: 'SCHEDULED',
      };
      if (date) {
        const dStr = String(date).split('T')[0];
        const [y, m, d] = dStr.split('-').map(Number);
        const start = new Date(y, m - 1, d, 0, 0, 0, 0);
        const end = new Date(y, m - 1, d, 23, 59, 59, 999);
        whereShow.starts_at = { [Op.between]: [start, end] };
      } else {
        whereShow.starts_at = { [Op.gte]: new Date(Date.now() - 2 * 60 * 60 * 1000) };
      }

      const shows = await Show.findAll({
        where: whereShow,
        include: [{
          model: Screen,
          as: 'screen',
          include: [{
            model: Theatre,
            as: 'theatre',
            ...(city ? { where: { city } } : {}),
          }],
        }],
        order: [['starts_at', 'ASC']],
      });
      return res.json({ success: true, data: shows });
    } catch (error) { next(error); }
  }
}

module.exports = MovieController;
