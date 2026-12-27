const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const {
  sequelize,
  User,
  UserProfile,
  Movie,
  Theatre,
  Screen,
  Seat,
  Show,
  ShowSeat,
  Booking,
  BookingItem,
  Payment,
  Event,
  EventTicketType,
  Offer,
} = require('../models');

class AdminController {
  // POST /api/admin/login
  static async login(req, res, next) {
    try {
      const { email, password } = req.body;
      if (!email || !password) {
        return res.status(400).json({ success: false, message: 'Email and password required' });
      }

      // Check for user in database (resilient to offline DB in bootstrap)
      let user = null;
      try {
        user = await User.findOne({
          where: { email, role: 'ADMIN' },
          include: [{ model: UserProfile, as: 'profile' }],
        });
      } catch (dbErr) {
        console.warn('⚠️ Admin DB lookup fallback (standby mode):', dbErr.message);
      }

      // Allow default seed admin fallback ONLY in non-production bootstrap
      let isValidPassword = false;
      if (user && user.password_hash) {
        isValidPassword = await bcrypt.compare(password, user.password_hash);
      } else if (process.env.NODE_ENV !== 'production' && email === 'admin@cinebook.com' && password === 'Admin@12345') {
        isValidPassword = true;
      }

      if (!isValidPassword) {
        return res.status(401).json({ success: false, message: 'Invalid admin credentials' });
      }

      if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
        return res.status(500).json({ success: false, message: 'Server JWT configuration missing' });
      }

      const tokenPayload = {
        user_id: user ? user.user_id : 1,
        email: email,
        role: 'ADMIN',
      };

      const token = jwt.sign(
        tokenPayload,
        process.env.JWT_SECRET || 'cinebook_super_secret_jwt_key_2026',
        { expiresIn: '7d' }
      );

      return res.json({
        success: true,
        message: 'Admin authentication successful',
        data: {
          token,
          admin: {
            user_id: user ? user.user_id : 1,
            email,
            name: user?.profile?.full_name || 'System Admin',
            role: 'ADMIN',
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }

  // GET /api/admin/stats
  static async getStats(req, res, next) {
    try {
      const [
        totalUsers,
        totalBookings,
        activeMovies,
        upcomingEvents,
        totalRevenueResult,
      ] = await Promise.all([
        User.count({ where: { account_status: 'ACTIVE' } }),
        Booking.count({ where: { booking_status: { [Op.in]: ['CONFIRMED', 'INITIATED', 'SEATS_HELD'] } } }),
        Movie.count({ where: { movie_status: 'NOW_SHOWING' } }),
        Event.count({ where: { event_status: { [Op.in]: ['UPCOMING', 'ACTIVE'] } } }),
        Booking.sum('total_amount', { where: { booking_status: 'CONFIRMED' } }),
      ]);

      const totalRevenue = totalRevenueResult || 0;

      // Recent 10 bookings
      const recentBookings = await Booking.findAll({
        limit: 10,
        order: [['created_at', 'DESC']],
        include: [
          { model: User, as: 'user', attributes: ['phone_number', 'email'] },
          { model: Show, as: 'show', include: [{ model: Movie, as: 'movie', attributes: ['movie_name'] }] },
        ],
      });

      // Calculate real daily trends for last 7 days from Booking table
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
      sevenDaysAgo.setHours(0, 0, 0, 0);

      const recent7DayBookings = await Booking.findAll({
        where: {
          created_at: { [Op.gte]: sevenDaysAgo },
        },
        attributes: ['created_at', 'total_amount', 'booking_status'],
      });

      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const trendsMap = {};
      for (let i = 0; i < 7; i++) {
        const d = new Date();
        d.setDate(d.getDate() - (6 - i));
        const key = dayNames[d.getDay()];
        trendsMap[key] = { day: key, bookings: 0, revenue: 0 };
      }

      recent7DayBookings.forEach((b) => {
        const rawDate = b.createdAt || b.created_at;
        const d = rawDate ? new Date(rawDate) : null;
        if (d && !isNaN(d.getTime())) {
          const day = dayNames[d.getDay()];
          if (trendsMap[day]) {
            trendsMap[day].bookings += 1;
            if (b.booking_status === 'CONFIRMED') {
              trendsMap[day].revenue += parseFloat(b.total_amount || 0);
            }
          }
        }
      });
      const weeklyTrends = Object.values(trendsMap);

      return res.json({
        success: true,
        data: {
          totalUsers,
          totalBookings,
          totalRevenue,
          activeMovies,
          upcomingEvents,
          recentBookings,
          weeklyTrends,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  // ── Movies CRUD ─────────────────────────────────────────────────────────────
  static async listMovies(req, res, next) {
    try {
      const { search, status } = req.query;
      const where = {};
      if (search) where.movie_name = { [Op.iLike]: `%${search}%` };
      if (status) where.movie_status = status;

      const movies = await Movie.findAll({
        where,
        order: [['release_date', 'DESC']],
      });
      res.json({ success: true, data: movies });
    } catch (err) { next(err); }
  }

  static async createMovie(req, res, next) {
    try {
      const movie = await Movie.create(req.body);
      res.status(201).json({ success: true, message: 'Movie created successfully', data: movie });
    } catch (err) { next(err); }
  }

  static async updateMovie(req, res, next) {
    try {
      const movie = await Movie.findByPk(req.params.id);
      if (!movie) return res.status(404).json({ success: false, message: 'Movie not found' });
      await movie.update(req.body);
      res.json({ success: true, message: 'Movie updated successfully', data: movie });
    } catch (err) { next(err); }
  }

  static async deleteMovie(req, res, next) {
    try {
      const movie = await Movie.findByPk(req.params.id);
      if (!movie) return res.status(404).json({ success: false, message: 'Movie not found' });
      await movie.destroy();
      res.json({ success: true, message: 'Movie deleted successfully' });
    } catch (err) { next(err); }
  }

  // ── Theatres & Screens CRUD ─────────────────────────────────────────────────
  static async listTheatres(req, res, next) {
    try {
      const theatres = await Theatre.findAll({
        include: [{ model: Screen, as: 'screens' }],
        order: [['theatre_name', 'ASC']],
      });
      res.json({ success: true, data: theatres });
    } catch (err) { next(err); }
  }

  static async createTheatre(req, res, next) {
    try {
      const theatre = await Theatre.create(req.body);
      res.status(201).json({ success: true, message: 'Theatre created', data: theatre });
    } catch (err) { next(err); }
  }

  static async updateTheatre(req, res, next) {
    try {
      const theatre = await Theatre.findByPk(req.params.id);
      if (!theatre) return res.status(404).json({ success: false, message: 'Theatre not found' });
      await theatre.update(req.body);
      res.json({ success: true, message: 'Theatre updated', data: theatre });
    } catch (err) { next(err); }
  }

  static async deleteTheatre(req, res, next) {
    try {
      const theatre = await Theatre.findByPk(req.params.id);
      if (!theatre) return res.status(404).json({ success: false, message: 'Theatre not found' });
      await theatre.destroy();
      res.json({ success: true, message: 'Theatre deleted' });
    } catch (err) { next(err); }
  }

  static async listScreens(req, res, next) {
    try {
      const { theatre_id } = req.query;
      const where = theatre_id ? { theatre_id } : {};
      const screens = await Screen.findAll({
        where,
        include: [{ model: Theatre, as: 'theatre' }],
      });
      res.json({ success: true, data: screens });
    } catch (err) { next(err); }
  }

  static async createScreen(req, res, next) {
    const t = await sequelize.transaction();
    try {
      const { theatre_id, screen_name, screen_type, rows = 8, seats_per_row = 10 } = req.body;
      const total_seats = rows * seats_per_row;
      const screen = await Screen.create({
        theatre_id,
        screen_name,
        screen_type: screen_type || '2D',
        total_seats,
      }, { transaction: t });

      // Automatically generate layout seats
      const rowLabels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'].slice(0, rows);
      const seatsData = [];
      rowLabels.forEach((row, rIdx) => {
        let cat = 'SILVER';
        if (rIdx < 2) cat = 'RECLINER';
        else if (rIdx < 4) cat = 'PLATINUM';
        else if (rIdx < 6) cat = 'GOLD';

        for (let num = 1; num <= seats_per_row; num++) {
          seatsData.push({
            screen_id: screen.screen_id,
            row_label: row,
            seat_number: num,
            seat_category: cat,
            is_active: true,
          });
        }
      });

      await Seat.bulkCreate(seatsData, { transaction: t });
      await t.commit();

      res.status(201).json({ success: true, message: 'Screen and seat layout created', data: screen });
    } catch (err) {
      await t.rollback();
      next(err);
    }
  }

  static async deleteScreen(req, res, next) {
    const t = await sequelize.transaction();
    try {
      const screen = await Screen.findByPk(req.params.id);
      if (!screen) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Screen not found' });
      }
      const activeShows = await Show.count({ where: { screen_id: screen.screen_id }, transaction: t });
      if (activeShows > 0) {
        await t.rollback();
        return res.status(400).json({
          success: false,
          message: `Cannot delete screen: ${activeShows} show(s) exist on this screen. Remove shows first.`,
        });
      }
      await Seat.destroy({ where: { screen_id: screen.screen_id }, transaction: t });
      await screen.destroy({ transaction: t });
      await t.commit();
      res.json({ success: true, message: 'Screen and seats deleted' });
    } catch (err) {
      await t.rollback();
      next(err);
    }
  }

  // ── Shows CRUD ──────────────────────────────────────────────────────────────
  static async listShows(req, res, next) {
    try {
      const { movie_id, theatre_id, date } = req.query;
      const where = {};
      if (movie_id) where.movie_id = movie_id;
      if (date) {
        const start = new Date(date);
        const end = new Date(date);
        end.setDate(end.getDate() + 1);
        where.starts_at = { [Op.between]: [start, end] };
      }

      const shows = await Show.findAll({
        where,
        include: [
          { model: Movie, as: 'movie' },
          { model: Screen, as: 'screen', include: [{ model: Theatre, as: 'theatre' }] },
        ],
        order: [['starts_at', 'ASC']],
      });
      res.json({ success: true, data: shows });
    } catch (err) { next(err); }
  }

  static async createShow(req, res, next) {
    const t = await sequelize.transaction();
    try {
      const { movie_id, screen_id, starts_at, ends_at, language, format, pricing } = req.body;
      const show = await Show.create({
        movie_id,
        screen_id,
        starts_at,
        ends_at: ends_at || new Date(new Date(starts_at).getTime() + 2.5 * 3600000),
        language: language || 'Hindi',
        format: format || '2D',
        show_status: 'SCHEDULED',
      }, { transaction: t });

      // Generate show_seats inventory from screen's seats
      const seats = await Seat.findAll({ where: { screen_id, is_active: true } });
      const defaultPriceMap = {
        SILVER: pricing?.silver || 150,
        GOLD: pricing?.gold || 200,
        PLATINUM: pricing?.platinum || 300,
        RECLINER: pricing?.recliner || 450,
      };

      const showSeatsData = seats.map((seat) => ({
        show_id: show.show_id,
        seat_id: seat.seat_id,
        price: defaultPriceMap[seat.seat_category] || 200,
        seat_status: 'AVAILABLE',
      }));

      await ShowSeat.bulkCreate(showSeatsData, { transaction: t });
      await t.commit();

      res.status(201).json({ success: true, message: 'Show scheduled and seats initialized', data: show });
    } catch (err) {
      await t.rollback();
      next(err);
    }
  }

  static async updateShow(req, res, next) {
    try {
      const show = await Show.findByPk(req.params.id);
      if (!show) return res.status(404).json({ success: false, message: 'Show not found' });
      const { starts_at, ends_at, show_status, language, format } = req.body;
      await show.update({
        ...(starts_at && { starts_at }),
        ...(ends_at && { ends_at }),
        ...(show_status && { show_status }),
        ...(language && { language }),
        ...(format && { format }),
      });
      res.json({ success: true, message: 'Show updated successfully', data: show });
    } catch (err) { next(err); }
  }

  static async deleteShow(req, res, next) {
    try {
      const show = await Show.findByPk(req.params.id);
      if (!show) return res.status(404).json({ success: false, message: 'Show not found' });
      await ShowSeat.destroy({ where: { show_id: show.show_id } });
      await show.destroy();
      res.json({ success: true, message: 'Show deleted' });
    } catch (err) { next(err); }
  }

  // ── Bookings Management ─────────────────────────────────────────────────────
  static async listBookings(req, res, next) {
    try {
      const { status, search, startDate, endDate, page = 1, limit = 20 } = req.query;
      const where = {};
      if (status) where.booking_status = status;
      if (startDate && endDate) {
        where.created_at = {
          [Op.between]: [new Date(startDate), new Date(new Date(endDate).setHours(23, 59, 59, 999))],
        };
      } else if (startDate) {
        where.created_at = { [Op.gte]: new Date(startDate) };
      }

      if (search) {
        where[Op.or] = [
          { booking_reference: { [Op.iLike]: `%${search}%` } },
          { '$user.phone_number$': { [Op.iLike]: `%${search}%` } },
          { '$user.email$': { [Op.iLike]: `%${search}%` } },
        ];
      }

      const { rows: bookings, count } = await Booking.findAndCountAll({
        where,
        limit: parseInt(limit),
        offset: (parseInt(page) - 1) * parseInt(limit),
        order: [['created_at', 'DESC']],
        include: [
          { model: User, as: 'user', attributes: ['user_id', 'phone_number', 'email'] },
          { model: Show, as: 'show', include: [{ model: Movie, as: 'movie' }, { model: Screen, as: 'screen', include: [{ model: Theatre, as: 'theatre' }] }] },
          { model: BookingItem, as: 'items', include: [{ model: ShowSeat, as: 'showSeat', include: [{ model: Seat, as: 'seat' }] }] },
          { model: Payment, as: 'payments' },
        ],
      });
      res.json({
        success: true,
        data: {
          bookings,
          total: count,
          page: parseInt(page),
          pages: Math.ceil(count / limit),
        },
      });
    } catch (err) { next(err); }
  }

  static async getBooking(req, res, next) {
    try {
      const booking = await Booking.findByPk(req.params.id, {
        include: [
          { model: User, as: 'user', attributes: ['user_id', 'phone_number', 'email'], include: [{ model: UserProfile, as: 'profile' }] },
          { model: Show, as: 'show', include: [{ model: Movie, as: 'movie' }, { model: Screen, as: 'screen', include: [{ model: Theatre, as: 'theatre' }] }] },
          { model: BookingItem, as: 'items', include: [{ model: ShowSeat, as: 'showSeat', include: [{ model: Seat, as: 'seat' }] }] },
          { model: Payment, as: 'payments' },
        ],
      });
      if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
      res.json({ success: true, data: booking });
    } catch (err) { next(err); }
  }

  static async cancelBooking(req, res, next) {
    const t = await sequelize.transaction();
    try {
      const booking = await Booking.findByPk(req.params.id, { transaction: t, lock: true });
      if (!booking) {
        await t.rollback();
        return res.status(404).json({ success: false, message: 'Booking not found' });
      }

      // Free seats
      const items = await BookingItem.findAll({ where: { booking_id: booking.booking_id }, transaction: t });
      for (const item of items) {
        if (item.show_seat_id) {
          await ShowSeat.update({ seat_status: 'AVAILABLE' }, { where: { show_seat_id: item.show_seat_id }, transaction: t });
        }
      }

      await booking.update({ booking_status: 'CANCELLED', cancelled_at: new Date() }, { transaction: t });
      await t.commit();
      res.json({ success: true, message: 'Booking cancelled by admin' });
    } catch (err) {
      await t.rollback();
      next(err);
    }
  }

  // ── Users Management ────────────────────────────────────────────────────────
  static async listUsers(req, res, next) {
    try {
      const { status, search, page = 1, limit = 20 } = req.query;
      const where = {};
      if (status) where.account_status = status;
      if (search) {
        where[Op.or] = [
          { phone_number: { [Op.iLike]: `%${search}%` } },
          { email: { [Op.iLike]: `%${search}%` } },
        ];
      }

      const { rows: users, count } = await User.findAndCountAll({
        where,
        include: [{ model: UserProfile, as: 'profile' }],
        limit: parseInt(limit),
        offset: (parseInt(page) - 1) * parseInt(limit),
        order: [['created_at', 'DESC']],
        attributes: { exclude: ['password_hash'] },
      });

      res.json({ success: true, data: { users, total: count } });
    } catch (err) { next(err); }
  }

  static async updateUserStatus(req, res, next) {
    try {
      const { status } = req.body;
      const user = await User.findByPk(req.params.id);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      await user.update({ account_status: status });
      res.json({ success: true, message: `User status updated to ${status}` });
    } catch (err) { next(err); }
  }

  static async updateUserRole(req, res, next) {
    try {
      const { role } = req.body;
      if (!['ADMIN', 'USER'].includes(role)) {
        return res.status(400).json({ success: false, message: 'Role must be ADMIN or USER' });
      }
      const user = await User.findByPk(req.params.id);
      if (!user) return res.status(404).json({ success: false, message: 'User not found' });
      await user.update({ role });
      res.json({ success: true, message: `User role updated to ${role}` });
    } catch (err) { next(err); }
  }

  // ── Events CRUD ─────────────────────────────────────────────────────────────
  static async listEvents(req, res, next) {
    try {
      const events = await Event.findAll({
        include: [{ model: EventTicketType, as: 'ticketTypes' }],
        order: [['event_date', 'ASC']],
      });
      res.json({ success: true, data: events });
    } catch (err) { next(err); }
  }

  static async createEvent(req, res, next) {
    const t = await sequelize.transaction();
    try {
      const { ticketTypes, ...eventData } = req.body;
      const event = await Event.create(eventData, { transaction: t });

      if (ticketTypes && ticketTypes.length > 0) {
        const tiers = ticketTypes.map((tier) => ({
          ...tier,
          event_id: event.event_id,
          available_quantity: tier.total_quantity,
        }));
        await EventTicketType.bulkCreate(tiers, { transaction: t });
      }

      await t.commit();
      res.status(201).json({ success: true, message: 'Event created', data: event });
    } catch (err) {
      await t.rollback();
      next(err);
    }
  }

  static async updateEvent(req, res, next) {
    try {
      const event = await Event.findByPk(req.params.id);
      if (!event) return res.status(404).json({ success: false, message: 'Event not found' });
      await event.update(req.body);
      res.json({ success: true, message: 'Event updated', data: event });
    } catch (err) { next(err); }
  }

  static async deleteEvent(req, res, next) {
    try {
      const event = await Event.findByPk(req.params.id);
      if (!event) return res.status(404).json({ success: false, message: 'Event not found' });
      await EventTicketType.destroy({ where: { event_id: event.event_id } });
      await event.destroy();
      res.json({ success: true, message: 'Event deleted' });
    } catch (err) { next(err); }
  }

  // ── Offers CRUD ─────────────────────────────────────────────────────────────
  static async listOffers(req, res, next) {
    try {
      const offers = await Offer.findAll({ order: [['created_at', 'DESC']] });
      res.json({ success: true, data: offers });
    } catch (err) { next(err); }
  }

  static async createOffer(req, res, next) {
    try {
      const offer = await Offer.create(req.body);
      res.status(201).json({ success: true, message: 'Offer created', data: offer });
    } catch (err) { next(err); }
  }

  static async updateOffer(req, res, next) {
    try {
      const offer = await Offer.findByPk(req.params.id);
      if (!offer) return res.status(404).json({ success: false, message: 'Offer not found' });
      await offer.update(req.body);
      res.json({ success: true, message: 'Offer updated', data: offer });
    } catch (err) { next(err); }
  }

  static async deleteOffer(req, res, next) {
    try {
      const offer = await Offer.findByPk(req.params.id);
      if (!offer) return res.status(404).json({ success: false, message: 'Offer not found' });
      await offer.destroy();
      res.json({ success: true, message: 'Offer deleted' });
    } catch (err) { next(err); }
  }

  // ── Reports & Analytics ─────────────────────────────────────────────────────
  static async getReports(req, res, next) {
    try {
      const { startDate, endDate } = req.query;
      const where = {};
      if (startDate && endDate) {
        where.created_at = {
          [Op.between]: [new Date(startDate), new Date(new Date(endDate).setHours(23, 59, 59, 999))],
        };
      } else if (startDate) {
        where.created_at = { [Op.gte]: new Date(startDate) };
      }

      // Fetch bookings in date range with associations
      const bookings = await Booking.findAll({
        where,
        include: [
          { model: User, as: 'user', attributes: ['phone_number', 'email'] },
          {
            model: Show,
            as: 'show',
            include: [
              { model: Movie, as: 'movie', attributes: ['movie_id', 'movie_name', 'genre', 'language'] },
              {
                model: Screen,
                as: 'screen',
                include: [{ model: Theatre, as: 'theatre', attributes: ['theatre_id', 'theatre_name', 'city'] }],
              },
            ],
          },
          { model: Payment, as: 'payments' },
        ],
        order: [['created_at', 'ASC']],
      });

      let totalRevenue = 0;
      let totalTickets = 0;
      let confirmedCount = 0;
      let cancelledCount = 0;
      let cancelledRevenue = 0;

      const dailySalesMap = {};
      const movieStatsMap = {};
      const theatreStatsMap = {};
      const statusMap = {};

      bookings.forEach((b) => {
        const status = b.booking_status || 'UNKNOWN';
        statusMap[status] = (statusMap[status] || 0) + 1;

        const rawDate = b.createdAt || b.created_at;
        const dateObj = rawDate ? new Date(rawDate) : new Date();
        const validDate = !isNaN(dateObj.getTime()) ? dateObj : new Date();
        const dateKey = validDate.toISOString().split('T')[0];

        if (!dailySalesMap[dateKey]) {
          dailySalesMap[dateKey] = { date: dateKey, revenue: 0, bookings: 0, tickets: 0 };
        }
        dailySalesMap[dateKey].bookings += 1;

        if (status === 'CONFIRMED') {
          const amt = parseFloat(b.total_amount || 0);
          const tix = parseInt(b.total_tickets || 0, 10);
          totalRevenue += amt;
          totalTickets += tix;
          confirmedCount += 1;

          dailySalesMap[dateKey].revenue += amt;
          dailySalesMap[dateKey].tickets += tix;

          // Movie breakdown
          const movie = b.show?.movie;
          if (movie) {
            const mId = movie.movie_id;
            if (!movieStatsMap[mId]) {
              movieStatsMap[mId] = {
                movie_id: mId,
                movie_name: movie.movie_name,
                genre: movie.genre,
                language: movie.language,
                ticketsSold: 0,
                revenue: 0,
                bookingsCount: 0,
              };
            }
            movieStatsMap[mId].ticketsSold += tix;
            movieStatsMap[mId].revenue += amt;
            movieStatsMap[mId].bookingsCount += 1;
          }

          // Theatre breakdown
          const theatre = b.show?.screen?.theatre;
          if (theatre) {
            const tId = theatre.theatre_id;
            if (!theatreStatsMap[tId]) {
              theatreStatsMap[tId] = {
                theatre_id: tId,
                theatre_name: theatre.theatre_name,
                city: theatre.city,
                ticketsSold: 0,
                revenue: 0,
                bookingsCount: 0,
              };
            }
            theatreStatsMap[tId].ticketsSold += tix;
            theatreStatsMap[tId].revenue += amt;
            theatreStatsMap[tId].bookingsCount += 1;
          }
        } else if (status === 'CANCELLED') {
          cancelledCount += 1;
          cancelledRevenue += parseFloat(b.total_amount || 0);
        }
      });

      const dailySales = Object.values(dailySalesMap).sort((a, b) => a.date.localeCompare(b.date));
      const moviePerformance = Object.values(movieStatsMap).sort((a, b) => b.revenue - a.revenue);
      const theatrePerformance = Object.values(theatreStatsMap).sort((a, b) => b.revenue - a.revenue);

      return res.json({
        success: true,
        data: {
          summary: {
            totalRevenue,
            totalTickets,
            confirmedBookings: confirmedCount,
            cancelledBookings: cancelledCount,
            cancelledRevenue,
            totalBookings: bookings.length,
            avgBookingValue: confirmedCount > 0 ? Number((totalRevenue / confirmedCount).toFixed(2)) : 0,
          },
          dailySales,
          moviePerformance,
          theatrePerformance,
          statusBreakdown: Object.entries(statusMap).map(([status, count]) => ({ status, count })),
        },
      });
    } catch (err) {
      next(err);
    }
  }
}

module.exports = AdminController;
