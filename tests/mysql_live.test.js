/**
 * CineBook Live MySQL Integration Test Suite
 * Tests all REST API endpoints against the real MySQL database.
 */

const path = require('path');
const request = require('supertest');

// Configure environment
process.chdir(path.resolve(__dirname, '..'));
require('dotenv').config({ path: path.resolve('.env') });
process.env.NODE_ENV = 'development'; // Use development config to target real MySQL

const app = require('../src/app');
const { sequelize, ShowSeat, SeatHold, Booking, BookingItem, Payment } = require('../src/models');

describe('CineBook Live MySQL API Integration Test Suite', () => {
  let adminToken;
  let userToken = 'dev_token_user_1';
  let createdBookingId;
  let createdOrderId;
  let chosenSeatIds = [];

  beforeAll(async () => {
    // Reset seats on Show 1 so tests are repeatable
    await SeatHold.destroy({ where: {} });
    await ShowSeat.update({ seat_status: 'AVAILABLE' }, { where: { show_id: 1 } });
  });

  test('1. GET /health — Health Check', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toContain('Movie Ticket Booking API is running');
  });

  test('2. GET /api/locations — Fetches locations from MySQL', async () => {
    const res = await request(app).get('/api/locations');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(5);
    const cities = res.body.data.map((l) => l.city);
    expect(cities).toContain('Mumbai');
    expect(cities).toContain('Delhi');
  });

  test('3. GET /api/movies — Fetches movie catalog from MySQL', async () => {
    const res = await request(app).get('/api/movies');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.movies.length).toBeGreaterThanOrEqual(5);
  });

  test('4. GET /api/movies/now-showing — Fetches Now Showing movies', async () => {
    const res = await request(app).get('/api/movies/now-showing');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    const kalki = res.body.data.find((m) => m.movie_name.includes('Kalki'));
    expect(kalki).toBeDefined();
  });

  test('5. GET /api/movies/1 — Fetches single movie with Cast details', async () => {
    const res = await request(app).get('/api/movies/1');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.movie_name).toBe('Kalki 2898 AD');
    expect(Array.isArray(res.body.data.cast)).toBe(true);
    expect(res.body.data.cast.length).toBeGreaterThanOrEqual(3);
  });

  test('6. GET /api/theatres — Fetches theatres from MySQL', async () => {
    const res = await request(app).get('/api/theatres');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.theatres.length).toBeGreaterThanOrEqual(3);
  });

  test('7. GET /api/theatres/1 — Fetches single theatre with Screens', async () => {
    const res = await request(app).get('/api/theatres/1');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.theatre_name).toContain('PVR Cinemas');
    expect(res.body.data.screens.length).toBeGreaterThanOrEqual(1);
  });

  test('8. GET /api/shows/1 — Fetches Show 1 details with Screen & Theatre', async () => {
    const res = await request(app).get('/api/shows/1');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.show_id).toBe(1);
    expect(res.body.data.movie).toBeDefined();
    expect(res.body.data.screen).toBeDefined();
  });

  test('9. GET /api/shows/1/seats — Fetches 60 ShowSeats for Show 1', async () => {
    const res = await request(app).get('/api/shows/1/seats');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.length).toBe(60);
    expect(res.body.data[0].seat).toBeDefined();
    expect(res.body.data[0].price).toBeDefined();
  });

  test('10. GET /api/events — Fetches Live Events with Ticket Types', async () => {
    const res = await request(app).get('/api/events');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.events.length).toBeGreaterThanOrEqual(3);
    expect(res.body.data.events[0].ticketTypes.length).toBeGreaterThanOrEqual(1);
  });

  test('11. GET /api/offers — Fetches active promotional offers from MySQL', async () => {
    const res = await request(app).get('/api/offers');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  test('12. POST /api/offers/validate — Validates CINEBOOK50 discount calculation', async () => {
    const res = await request(app)
      .post('/api/offers/validate')
      .send({ code: 'CINEBOOK50', amount: 500 });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.discount_amount).toBe(150);
  });

  test('13. POST /api/admin/login — Authenticates admin credentials on MySQL', async () => {
    const res = await request(app).post('/api/admin/login').send({
      email: 'admin@cinebook.com',
      password: 'Admin@12345',
    });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    adminToken = res.body.data.token;
  });

  test('14. GET /api/admin/stats — Computes dashboard statistics from MySQL', async () => {
    const res = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totalUsers).toBeGreaterThanOrEqual(1);
    expect(res.body.data.activeMovies).toBeGreaterThanOrEqual(1);
    expect(res.body.data.upcomingEvents).toBeGreaterThanOrEqual(1);
  });

  test('15. POST /api/auth/session — Upserts mobile user session in MySQL', async () => {
    const res = await request(app)
      .post('/api/auth/session')
      .send({ idToken: 'dev_user_token_123' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user_id).toBeDefined();
  });

  test('16. POST /api/bookings — Reserves seats and holds in MySQL with transaction', async () => {
    const seatsRes = await request(app).get('/api/shows/1/seats');
    const available = seatsRes.body.data.filter((s) => s.seat_status === 'AVAILABLE');
    chosenSeatIds = [available[0].seat_id, available[1].seat_id];

    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        show_id: 1,
        seat_ids: chosenSeatIds,
        offer_code: 'CINEBOOK50',
      });
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.booking_id).toBeDefined();
    expect(res.body.data.booking_reference).toBeDefined();
    expect(res.body.data.total_amount).toBeDefined();
    createdBookingId = res.body.data.booking_id;
  });

  test('17. POST /api/payments/orders — Creates payment order record in MySQL', async () => {
    const res = await request(app)
      .post('/api/payments/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ booking_id: createdBookingId });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.order_id).toBeDefined();
    createdOrderId = res.body.data.order_id;
  });

  test('18. POST /api/payments/verify — Verifies payment and confirms booking in MySQL', async () => {
    const res = await request(app)
      .post('/api/payments/verify')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        razorpay_order_id: createdOrderId,
        razorpay_payment_id: `pay_live_test_${Date.now()}`,
        razorpay_signature: 'sig_test',
      });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toContain('Payment verified');
  });

  test('19. GET /api/bookings/my — Fetches confirmed booking history from MySQL', async () => {
    const res = await request(app)
      .get('/api/bookings/my')
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.bookings.length).toBeGreaterThanOrEqual(1);
    const confirmedBooking = res.body.data.bookings.find(
      (b) => b.booking_id === createdBookingId
    );
    expect(confirmedBooking).toBeDefined();
    expect(confirmedBooking.booking_status).toBe('CONFIRMED');
    expect(confirmedBooking.qr_data).toBeDefined();
  });
});
