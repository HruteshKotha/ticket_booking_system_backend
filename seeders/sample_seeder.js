/**
 * CineBook Sample Data Seeder
 * Run with: node seeders/sample_seeder.js
 *
 * Seeds: 5 locations, admin user, 5 movies, 3 theatres, screens, seats,
 *        shows, show_seats, 3 events, event_ticket_types, 3 offers
 */

require('dotenv').config();
const bcrypt = require('bcryptjs');
const {
  sequelize,
  Location,
  User,
  UserProfile,
  UserPreference,
  Reward,
  Movie,
  Theatre,
  Screen,
  Seat,
  Show,
  ShowSeat,
  Event,
  EventTicketType,
  Offer,
} = require('../src/models');

const log = (msg) => console.log(`[Seeder] ${msg}`);

async function seedLocations() {
  const count = await Location.count();
  if (count > 0) { log('Locations already seeded — skipping.'); return; }

  await Location.bulkCreate([
    { city: 'Mumbai',    state: 'Maharashtra', country: 'India', latitude: 19.0760, longitude: 72.8777, is_active: true },
    { city: 'Delhi',     state: 'Delhi',       country: 'India', latitude: 28.7041, longitude: 77.1025, is_active: true },
    { city: 'Bangalore', state: 'Karnataka',   country: 'India', latitude: 12.9716, longitude: 77.5946, is_active: true },
    { city: 'Hyderabad', state: 'Telangana',   country: 'India', latitude: 17.3850, longitude: 78.4867, is_active: true },
    { city: 'Chennai',   state: 'Tamil Nadu',  country: 'India', latitude: 13.0827, longitude: 80.2707, is_active: true },
  ]);
  log('Seeded 5 locations.');
}

async function seedAdminUser() {
  const existing = await User.findOne({ where: { email: 'admin@cinebook.com' } });
  if (existing) { log('Admin user already exists — skipping.'); return; }

  const passwordHash = await bcrypt.hash('Admin@12345', 10);
  const admin = await User.create({
    firebase_uid: 'FIREBASE_UID_ADMIN_DEFAULT',
    phone_number: '+919000000000',
    email: 'admin@cinebook.com',
    password_hash: passwordHash,
    role: 'ADMIN',
    account_status: 'ACTIVE',
  });

  await UserProfile.create({
    user_id: admin.user_id,
    full_name: 'CineBook Admin',
    gender: 'PREFER_NOT_TO_SAY',
  });

  await UserPreference.create({
    user_id: admin.user_id,
    preferred_city: 'Mumbai',
    preferred_language: 'Hindi',
  });

  await Reward.create({
    user_id: admin.user_id,
    balance_points: 500,
  });

  log('Seeded admin user (admin@cinebook.com / Admin@12345).');
}

async function seedMovies() {
  const count = await Movie.count();
  if (count > 0) { log('Movies already seeded — skipping.'); return; }

  await Movie.bulkCreate([
    {
      movie_name: 'Kalki 2898 AD',
      description: 'A futuristic saga set in the mythological city of Kashi 2898 AD.',
      duration_minutes: 181,
      language: 'Hindi',
      genre: 'Action, Sci-Fi',
      release_date: '2024-06-27',
      rating: 8.4,
      movie_status: 'NOW_SHOWING',
      director: 'Nag Ashwin',
      certificate: 'UA',
      poster_url: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=500',
      banner_url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200',
      trailer_url: 'https://youtube.com/watch?v=kalki_trailer',
    },
    {
      movie_name: 'Stree 2',
      description: 'The horror-comedy sequel returns with new supernatural threats.',
      duration_minutes: 140,
      language: 'Hindi',
      genre: 'Horror, Comedy',
      release_date: '2024-08-15',
      rating: 8.5,
      movie_status: 'NOW_SHOWING',
      director: 'Amar Kaushik',
      certificate: 'UA',
      poster_url: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=500',
      banner_url: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=1200',
      trailer_url: 'https://youtube.com/watch?v=stree2_trailer',
    },
    {
      movie_name: 'Pushpa 2: The Rule',
      description: 'Pushpa Raj continues his rise in the world of red sandalwood smuggling.',
      duration_minutes: 190,
      language: 'Telugu',
      genre: 'Action, Drama',
      release_date: '2024-12-05',
      rating: 8.8,
      movie_status: 'NOW_SHOWING',
      director: 'Sukumar',
      certificate: 'UA',
      poster_url: 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=500',
      banner_url: 'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?w=1200',
      trailer_url: 'https://youtube.com/watch?v=pushpa2_trailer',
    },
    {
      movie_name: 'Deadpool & Wolverine',
      description: 'Wolverine is recovering from his injuries when he crosses paths with the loudmouth, Deadpool.',
      duration_minutes: 128,
      language: 'English',
      genre: 'Action, Comedy, Sci-Fi',
      release_date: '2024-07-26',
      rating: 8.0,
      movie_status: 'NOW_SHOWING',
      director: 'Shawn Levy',
      certificate: 'A',
      poster_url: 'https://images.unsplash.com/photo-1578836537282-3171d77f8632?w=500',
      banner_url: 'https://images.unsplash.com/photo-1578836537282-3171d77f8632?w=1200',
      trailer_url: 'https://youtube.com/watch?v=deadpool_trailer',
    },
    {
      movie_name: 'Avatar: Fire and Ash',
      description: 'The journey continues across Pandora as Jake and Neytiri face new tribes.',
      duration_minutes: 190,
      language: 'English',
      genre: 'Action, Adventure, Sci-Fi',
      release_date: '2025-12-19',
      rating: 9.0,
      movie_status: 'UPCOMING',
      director: 'James Cameron',
      certificate: 'UA',
      poster_url: 'https://images.unsplash.com/photo-1440404653325-ab127d49abc1?w=500',
      banner_url: 'https://images.unsplash.com/photo-1440404653325-ab127d49abc1?w=1200',
      trailer_url: 'https://youtube.com/watch?v=avatar3_trailer',
    },
  ]);
  log('Seeded 5 movies.');
}

async function seedTheatresAndScreens() {
  const count = await Theatre.count();
  if (count > 0) { log('Theatres already seeded — skipping.'); return; }

  const theatres = [
    { theatre_name: 'PVR Cinemas Phoenix Palladium', address: 'Phoenix Mills, 462 Senapati Bapat Marg, Lower Parel', city: 'Mumbai', state: 'Maharashtra', pincode: '400013', latitude: 18.9930, longitude: 72.8265, facilities: ['Parking', 'Food Court', 'Dolby Atmos', 'Recliner', 'Wheelchair Access'], is_active: true },
    { theatre_name: 'INOX Megaplex Inorbit Mall', address: 'Inorbit Mall, Link Road, Malad West', city: 'Mumbai', state: 'Maharashtra', pincode: '400064', latitude: 19.1764, longitude: 72.8347, facilities: ['Parking', 'IMAX', 'MX4D', 'Gourmet Food'], is_active: true },
    { theatre_name: 'PVR Director\'s Cut Ambience Mall', address: 'Ambience Mall, NH-8, DLF Phase 3', city: 'Delhi', state: 'Delhi', pincode: '122002', latitude: 28.5042, longitude: 77.0970, facilities: ['Valet Parking', 'Luxury Recliners', 'Private Lounge', 'Dine-In'], is_active: true },
  ];

  for (const td of theatres) {
    const theatre = await Theatre.create(td);
    for (let s = 1; s <= 2; s++) {
      const screen = await Screen.create({
        theatre_id: theatre.theatre_id,
        screen_name: `Screen ${s}`,
        screen_type: s === 1 ? 'IMAX' : '2D',
        total_seats: 60,
      });

      const rows = ['A', 'B', 'C', 'D', 'E', 'F'];
      const seatData = [];
      for (const row of rows) {
        for (let col = 1; col <= 10; col++) {
          seatData.push({
            screen_id: screen.screen_id,
            row_label: row,
            seat_number: col,
            seat_category: row === 'A' ? 'RECLINER' : (row <= 'C' ? 'PLATINUM' : 'GOLD'),
            is_active: true,
          });
        }
      }
      await Seat.bulkCreate(seatData);
    }
    log(`Seeded theatre: ${theatre.theatre_name} with 2 screens and 120 seats.`);
  }
}

async function seedShows() {
  const count = await Show.count();
  if (count > 0) { log('Shows already seeded — skipping.'); return; }

  const movies = await Movie.findAll({ where: { movie_status: 'NOW_SHOWING' } });
  const screens = await Screen.findAll();

  const showHours = [10, 13, 17, 20];
  const showData = [];

  for (let dayOffset = 0; dayOffset < 3; dayOffset++) {
    for (let mi = 0; mi < Math.min(movies.length, 3); mi++) {
      for (let st = 0; st < 2; st++) {
        const startsAt = new Date();
        startsAt.setDate(startsAt.getDate() + dayOffset);
        startsAt.setHours(showHours[st], 30, 0, 0);

        const endsAt = new Date(startsAt.getTime() + (movies[mi].duration_minutes || 150) * 60000);

        showData.push({
          movie_id: movies[mi].movie_id,
          screen_id: screens[(mi + st) % screens.length].screen_id,
          starts_at: startsAt,
          ends_at: endsAt,
          show_status: 'SCHEDULED',
          language: movies[mi].language,
          format: '2D',
        });
      }
    }
  }

  const createdShows = await Show.bulkCreate(showData);
  log(`Seeded ${createdShows.length} shows.`);

  // Create ShowSeat inventory for first 4 shows
  for (const show of createdShows.slice(0, 4)) {
    const seats = await Seat.findAll({ where: { screen_id: show.screen_id } });
    const showSeatData = seats.map((seat) => ({
      show_id: show.show_id,
      seat_id: seat.seat_id,
      price: seat.seat_category === 'RECLINER' ? 450 : (seat.seat_category === 'PLATINUM' ? 300 : 200),
      seat_status: 'AVAILABLE',
    }));
    await ShowSeat.bulkCreate(showSeatData);
  }
  log('Seeded show_seats for active shows.');
}

async function seedEvents() {
  const count = await Event.count();
  if (count > 0) { log('Events already seeded — skipping.'); return; }

  const events = await Event.bulkCreate([
    {
      event_title: 'Arijit Singh Symphony Live 2026',
      category: 'CONCERT',
      description: 'An enchanting evening with India\'s soulful voice accompanied by a 60-piece live orchestra.',
      venue_name: 'Jio World Garden, BKC',
      venue_address: 'G Block, Bandra Kurla Complex',
      city: 'Mumbai',
      event_date: '2026-03-15',
      start_time: '19:00:00',
      end_time: '23:00:00',
      banner_url: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=1200',
      event_status: 'UPCOMING',
    },
    {
      event_title: 'Zakir Khan: Papa Yaar Live',
      category: 'COMEDY',
      description: 'The Sakht Launda brings his brand-new hilarious stand-up special.',
      venue_name: 'NCPA: Tata Theatre',
      venue_address: 'NCPA Marg, Nariman Point',
      city: 'Mumbai',
      event_date: '2026-02-28',
      start_time: '20:00:00',
      end_time: '22:00:00',
      banner_url: 'https://images.unsplash.com/photo-1585699324551-f6c309eedeca?w=1200',
      event_status: 'UPCOMING',
    },
  ]);
  log(`Seeded ${events.length} events.`);

  for (const ev of events) {
    await EventTicketType.bulkCreate([
      { event_id: ev.event_id, type_name: 'Silver Pass', price: 999, total_capacity: 500, available_tickets: 450 },
      { event_id: ev.event_id, type_name: 'Gold Pass', price: 2499, total_capacity: 200, available_tickets: 180 },
      { event_id: ev.event_id, type_name: 'VIP Lounge', price: 4999, total_capacity: 50, available_tickets: 42 },
    ]);
  }
  log('Seeded event ticket types.');
}

async function seedOffers() {
  const count = await Offer.count();
  if (count > 0) { log('Offers already seeded — skipping.'); return; }

  await Offer.bulkCreate([
    {
      promo_code: 'WELCOME50',
      discount_type: 'PERCENTAGE',
      discount_value: 50.00,
      max_discount: 150.00,
      min_order_value: 300.00,
      valid_from: new Date(),
      valid_until: new Date(Date.now() + 60 * 86400000),
      usage_limit: 10000,
      is_active: true,
      description: '50% off up to ₹150 on your first booking',
    },
    {
      promo_code: 'WEEKEND',
      discount_type: 'FLAT',
      discount_value: 100.00,
      max_discount: 100.00,
      min_order_value: 400.00,
      valid_from: new Date(),
      valid_until: new Date(Date.now() + 60 * 86400000),
      usage_limit: 5000,
      is_active: true,
      description: 'Flat ₹100 off on weekend bookings',
    },
    {
      promo_code: 'MOVIE20',
      discount_type: 'PERCENTAGE',
      discount_value: 20.00,
      max_discount: 200.00,
      min_order_value: 500.00,
      valid_from: new Date(),
      valid_until: new Date(Date.now() + 90 * 86400000),
      usage_limit: 20000,
      is_active: true,
      description: '20% off up to ₹200 on all movies',
    },
  ]);
  log('Seeded 3 offers.');
}

(async () => {
  try {
    await sequelize.authenticate();
    log('Database connected.');

    await seedLocations();
    await seedAdminUser();
    await seedMovies();
    await seedTheatresAndScreens();
    await seedShows();
    await seedEvents();
    await seedOffers();

    log('✅ All sample seeding complete!');
  } catch (err) {
    console.error('[Seeder] Error:', err.message);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
})();
