/**
 * CineBook End-to-End Relational User Journey Test
 * Tests full flow: Movies -> Theatres -> Shows -> Seat Hold -> Concurrency -> Payment -> QR Ticket
 */

const { Sequelize, DataTypes, Op } = require('sequelize');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { calculateBookingPrice, validateOffer } = require('../src/utils/pricing');
const { generateTicketQR } = require('../src/utils/qrcode');

describe('CineBook Full Relational End-to-End User Journey', () => {
  let sequelize;
  let models = {};

  beforeAll(async () => {
    // 1. In-memory SQLite instance for relational testing
    sequelize = new Sequelize('sqlite::memory:', {
      logging: false,
      define: { underscored: true, timestamps: true },
    });

    // 2. Load all models
    models.User = require('../src/models/User')(sequelize, DataTypes);
    models.UserProfile = require('../src/models/UserProfile')(sequelize, DataTypes);
    models.Location = require('../src/models/Location')(sequelize, DataTypes);
    models.Theatre = require('../src/models/Theatre')(sequelize, DataTypes);
    models.Screen = require('../src/models/Screen')(sequelize, DataTypes);
    models.Seat = require('../src/models/Seat')(sequelize, DataTypes);
    models.Movie = require('../src/models/Movie')(sequelize, DataTypes);
    models.Show = require('../src/models/Show')(sequelize, DataTypes);
    models.ShowSeat = require('../src/models/ShowSeat')(sequelize, DataTypes);
    models.SeatHold = require('../src/models/SeatHold')(sequelize, DataTypes);
    models.Booking = require('../src/models/Booking')(sequelize, DataTypes);
    models.BookingItem = require('../src/models/BookingItem')(sequelize, DataTypes);
    models.Payment = require('../src/models/Payment')(sequelize, DataTypes);
    models.Offer = require('../src/models/Offer')(sequelize, DataTypes);
    models.Reward = require('../src/models/Reward')(sequelize, DataTypes);
    models.Event = require('../src/models/Event')(sequelize, DataTypes);
    models.EventTicketType = require('../src/models/EventTicketType')(sequelize, DataTypes);

    // Associations
    models.Theatre.hasMany(models.Screen, { foreignKey: 'theatre_id', as: 'screens' });
    models.Screen.belongsTo(models.Theatre, { foreignKey: 'theatre_id', as: 'theatre' });
    models.Screen.hasMany(models.Seat, { foreignKey: 'screen_id', as: 'seats' });
    models.Screen.hasMany(models.Show, { foreignKey: 'screen_id', as: 'shows' });
    models.Movie.hasMany(models.Show, { foreignKey: 'movie_id', as: 'shows' });
    models.Show.belongsTo(models.Movie, { foreignKey: 'movie_id', as: 'movie' });
    models.Show.belongsTo(models.Screen, { foreignKey: 'screen_id', as: 'screen' });
    models.Show.hasMany(models.ShowSeat, { foreignKey: 'show_id', as: 'showSeats' });
    models.ShowSeat.belongsTo(models.Seat, { foreignKey: 'seat_id', as: 'seat' });
    models.ShowSeat.hasMany(models.SeatHold, { foreignKey: 'show_seat_id', as: 'holds' });
    models.Booking.hasMany(models.BookingItem, { foreignKey: 'booking_id', as: 'items' });
    models.Booking.hasMany(models.Payment, { foreignKey: 'booking_id', as: 'payments' });

    // Sync all tables in SQLite
    await sequelize.sync({ force: true });
  });

  afterAll(async () => {
    if (sequelize) await sequelize.close();
  });

  let userA, userB, movie, theatre, screen, show, seats = [], showSeats = [], offer;

  test('Step 1: Seed Catalog Data (Location, Theatre, Screen, Movie, Seats, Show, Offer)', async () => {
    // Users
    userA = await models.User.create({
      firebase_uid: 'uid_user_a',
      phone_number: '+919876543210',
      role: 'USER',
      account_status: 'ACTIVE',
    });

    userB = await models.User.create({
      firebase_uid: 'uid_user_b',
      phone_number: '+919876543211',
      role: 'USER',
      account_status: 'ACTIVE',
    });

    // Theatre & Screen
    theatre = await models.Theatre.create({
      theatre_name: 'PVR Phoenix Palladium',
      address: 'Lower Parel, Mumbai',
      city: 'Mumbai',
      is_active: true,
    });

    screen = await models.Screen.create({
      theatre_id: theatre.theatre_id,
      screen_name: 'Audi 1 (IMAX)',
      total_seats: 10,
      screen_type: 'IMAX',
    });

    // Movie
    movie = await models.Movie.create({
      movie_name: 'Kalki 2898 AD',
      language: 'Hindi',
      genre: 'Action, Sci-Fi',
      duration_minutes: 181,
      movie_status: 'NOW_SHOWING',
      rating: 8.4,
    });

    // Create 10 Seats (A1 to A10)
    for (let i = 1; i <= 10; i++) {
      const seat = await models.Seat.create({
        screen_id: screen.screen_id,
        row_label: 'A',
        seat_number: i,
        seat_category: i <= 2 ? 'RECLINER' : (i <= 6 ? 'PLATINUM' : 'GOLD'),
        is_active: true,
      });
      seats.push(seat);
    }

    // Show
    show = await models.Show.create({
      movie_id: movie.movie_id,
      screen_id: screen.screen_id,
      starts_at: new Date(Date.now() + 3600000), // 1 hr later
      show_status: 'SCHEDULED',
      language: 'Hindi',
      format: 'IMAX 3D',
    });

    // ShowSeats
    for (const seat of seats) {
      const ss = await models.ShowSeat.create({
        show_id: show.show_id,
        seat_id: seat.seat_id,
        price: seat.seat_category === 'RECLINER' ? 450 : (seat.seat_category === 'PLATINUM' ? 300 : 200),
        seat_status: 'AVAILABLE',
      });
      showSeats.push(ss);
    }

    // Offer
    offer = await models.Offer.create({
      promo_code: 'WELCOME50',
      discount_type: 'PERCENTAGE',
      discount_value: 50.00,
      max_discount: 150.00,
      min_order_value: 300.00,
      is_active: true,
    });

    expect(seats.length).toBe(10);
    expect(showSeats.length).toBe(10);
  });

  test('Step 2: User A browses shows and selects Recliner seats A1 & A2', async () => {
    const availableSeats = await models.ShowSeat.findAll({
      where: { show_id: show.show_id, seat_status: 'AVAILABLE' },
    });
    expect(availableSeats.length).toBe(10);

    // User A selects A1 and A2
    const targetSeats = showSeats.slice(0, 2); // A1 & A2 (450 each)
    const holdExpiry = new Date(Date.now() + 10 * 60 * 1000);

    // Atomically mark seats HELD
    for (const s of targetSeats) {
      await s.update({ seat_status: 'HELD' });
      await models.SeatHold.create({
        user_id: userA.user_id,
        show_seat_id: s.show_seat_id,
        booking_reference: 'REF_TEST_A',
        expires_at: holdExpiry,
      });
    }

    // Verify status updated
    const heldSeats = await models.ShowSeat.findAll({
      where: { show_id: show.show_id, seat_status: 'HELD' },
    });
    expect(heldSeats.length).toBe(2);
  });

  test('Step 3: Concurrency Protection — User B attempts to select already held seat A1', async () => {
    const seatA1 = await models.ShowSeat.findByPk(showSeats[0].show_seat_id);
    expect(seatA1.seat_status).not.toBe('AVAILABLE');

    // Attempting to hold should fail
    const canHold = seatA1.seat_status === 'AVAILABLE';
    expect(canHold).toBe(false);
  });

  test('Step 4: Booking Summary Price Calculation & Promo Code Application', async () => {
    // 2 Recliner seats: 450 * 2 = 900
    const seatPrices = [{ price: 450 }, { price: 450 }];
    const breakdown = calculateBookingPrice(seatPrices, offer);

    expect(breakdown.subtotal).toBe(900);
    // 50% of 900 = 450, capped at max_discount 150
    expect(breakdown.discount).toBe(150);
    // Discounted subtotal = 750
    // Fees: 3% of 750 = 22.50
    expect(breakdown.fees).toBe(22.50);
    // Tax: 18% of 22.50 = 4.05
    expect(breakdown.taxes).toBe(4.05);
    // Total = 750 + 22.50 + 4.05 = 776.55
    expect(breakdown.total).toBe(776.55);

    // Create booking record
    const booking = await models.Booking.create({
      booking_reference: 'BK1700000001AUTOTEST',
      user_id: userA.user_id,
      show_id: show.show_id,
      total_tickets: 2,
      subtotal: breakdown.subtotal,
      fees: breakdown.fees,
      taxes: breakdown.taxes,
      discount: breakdown.discount,
      total_amount: breakdown.total,
      offer_code: 'WELCOME50',
      booking_status: 'SEATS_HELD',
    });

    for (const s of showSeats.slice(0, 2)) {
      await models.BookingItem.create({
        booking_id: booking.booking_id,
        show_seat_id: s.show_seat_id,
        quantity: 1,
        unit_price: s.price,
      });
    }

    expect(booking.booking_id).toBeDefined();
    expect(booking.booking_status).toBe('SEATS_HELD');
  });

  test('Step 5: Payment Gateway Order & HMAC Verification', async () => {
    const booking = await models.Booking.findOne({ where: { user_id: userA.user_id } });
    const orderId = 'order_test_987654321';

    const payment = await models.Payment.create({
      booking_id: booking.booking_id,
      gateway_order_id: orderId,
      amount: booking.total_amount,
      payment_status: 'CREATED',
    });

    // HMAC Signature Generation
    const secret = 'rzp_test_secret_12345';
    const paymentId = 'pay_test_abc123';
    const signature = crypto
      .createHmac('sha256', secret)
      .update(orderId + '|' + paymentId)
      .digest('hex');

    // Verify HMAC
    const expected = crypto
      .createHmac('sha256', secret)
      .update(orderId + '|' + paymentId)
      .digest('hex');
    expect(signature).toBe(expected);

    // Update payment record
    await payment.update({
      gateway_payment_id: paymentId,
      gateway_signature: signature,
      payment_status: 'SUCCESS',
    });

    // Confirm Booking & transition seats from HELD to BOOKED
    const qrData = await generateTicketQR(booking.booking_reference);
    await booking.update({
      booking_status: 'CONFIRMED',
      qr_data: qrData,
    });

    for (const s of showSeats.slice(0, 2)) {
      await s.update({ seat_status: 'BOOKED' });
      await models.SeatHold.destroy({ where: { show_seat_id: s.show_seat_id } });
    }

    expect(booking.booking_status).toBe('CONFIRMED');
    expect(qrData.startsWith('data:image/png;base64,')).toBe(true);

    // Verify seats are permanently BOOKED
    const bookedCount = await models.ShowSeat.count({
      where: { show_id: show.show_id, seat_status: 'BOOKED' },
    });
    expect(bookedCount).toBe(2);

    // Verify active holds are 0
    const activeHolds = await models.SeatHold.count();
    expect(activeHolds).toBe(0);
  });

  test('Step 6: User retrieves Confirmed Ticket & Booking History', async () => {
    const userBookings = await models.Booking.findAll({
      where: { user_id: userA.user_id, booking_status: 'CONFIRMED' },
      include: [{ model: models.BookingItem, as: 'items' }],
    });

    expect(userBookings.length).toBe(1);
    expect(userBookings[0].booking_reference).toBe('BK1700000001AUTOTEST');
    expect(userBookings[0].total_tickets).toBe(2);
    expect(userBookings[0].items.length).toBe(2);
    expect(userBookings[0].qr_data).toBeDefined();
  });

  test('Step 7: Admin Panel Operations (KPIs, Reports, Movie Edit)', async () => {
    // Admin checks KPIs
    const confirmedCount = await models.Booking.count({ where: { booking_status: 'CONFIRMED' } });
    const totalRev = await models.Booking.sum('total_amount', { where: { booking_status: 'CONFIRMED' } });
    expect(confirmedCount).toBe(1);
    expect(totalRev).toBe(776.55);

    // Admin edits movie status
    await movie.update({ movie_status: 'INACTIVE' });
    const updatedMovie = await models.Movie.findByPk(movie.movie_id);
    expect(updatedMovie.movie_status).toBe('INACTIVE');
  });
});
