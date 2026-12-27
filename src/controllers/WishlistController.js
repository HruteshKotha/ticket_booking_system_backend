const { Wishlist, Movie, Event, Theatre } = require('../models');

class WishlistController {
  static async getWishlist(req, res, next) {
    try {
      const items = await Wishlist.findAll({
        where: { user_id: req.user.user_id },
        order: [['created_at', 'DESC']],
      });

      const movieIds = items.filter((i) => i.item_type === 'MOVIE').map((i) => i.item_id);
      const eventIds = items.filter((i) => i.item_type === 'EVENT').map((i) => i.item_id);
      const theatreIds = items.filter((i) => i.item_type === 'THEATRE').map((i) => i.item_id);

      const [movies, events, theatres] = await Promise.all([
        movieIds.length ? Movie.findAll({ where: { movie_id: movieIds } }) : [],
        eventIds.length ? Event.findAll({ where: { event_id: eventIds } }) : [],
        theatreIds.length ? Theatre.findAll({ where: { theatre_id: theatreIds } }) : [],
      ]);

      const movieMap = new Map(movies.map((m) => [Number(m.movie_id), m]));
      const eventMap = new Map(events.map((e) => [Number(e.event_id), e]));
      const theatreMap = new Map(theatres.map((t) => [Number(t.theatre_id), t]));

      const enriched = items.map((row) => {
        const plain = row.toJSON();
        const idNum = Number(plain.item_id);
        if (plain.item_type === 'MOVIE' && movieMap.has(idNum)) {
          const m = movieMap.get(idNum);
          return {
            ...plain,
            title: m.movie_name,
            subtitle: `${m.language} • ${m.genre}`,
            rating: m.rating,
            poster_url: m.poster_url,
          };
        }
        if (plain.item_type === 'EVENT' && eventMap.has(idNum)) {
          const e = eventMap.get(idNum);
          return {
            ...plain,
            title: e.event_name,
            subtitle: e.venue_name,
            date: e.event_date,
            poster_url: e.banner_url,
          };
        }
        if (plain.item_type === 'THEATRE' && theatreMap.has(idNum)) {
          const t = theatreMap.get(idNum);
          return {
            ...plain,
            title: t.theatre_name,
            subtitle: t.address || t.city,
          };
        }
        return { ...plain, title: `${plain.item_type} #${plain.item_id}` };
      });

      return res.json({ success: true, data: enriched });
    } catch (error) { next(error); }
  }

  static async addItem(req, res, next) {
    try {
      const { item_type, item_id } = req.body;
      if (!['MOVIE', 'EVENT', 'THEATRE'].includes(item_type) || !Number(item_id)) {
        return res.status(400).json({ success: false, message: 'Valid item_type and item_id are required' });
      }
      const [item, created] = await Wishlist.findOrCreate({
        where: { user_id: req.user.user_id, item_type, item_id: Number(item_id) },
      });
      return res.status(created ? 201 : 200).json({ success: true, data: item });
    } catch (error) { next(error); }
  }

  static async removeItem(req, res, next) {
    try {
      const deleted = await Wishlist.destroy({
        where: { wishlist_id: req.params.id, user_id: req.user.user_id },
      });
      if (!deleted) {
        return res.status(404).json({ success: false, message: 'Wishlist item not found' });
      }
      return res.json({ success: true, message: 'Removed from wishlist' });
    } catch (error) { next(error); }
  }
}

module.exports = WishlistController;
