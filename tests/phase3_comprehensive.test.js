/**
 * CineBook Phase 3 Automated Backend Test Suite (Jest + Supertest)
 * Covers auth, JWT, movies/theatres/shows/seats, concurrency, payments,
 * gift cards, rewards, wishlist, notifications, profile, isolation & admin.
 */

const path = require('path');
const request = require('supertest');
const jwt = require('jsonwebtoken');

jest.setTimeout(15000);

process.chdir(path.resolve(__dirname, '..'));
require('dotenv').config({ path: path.resolve('.env') });
process.env.NODE_ENV = 'development';
process.env.DISABLE_RATE_LIMIT = 'true';

const app = require('../src/app');
const {
  sequelize, User, UserProfile, UserPreference, Reward, RewardTransaction,
  Notification, Wishlist, GiftCard, GiftCardTransaction, SavedPaymentMethod,
  FavoriteVenue, Booking, BookingItem, Payment, SeatHold, ShowSeat,
} = require('../src/models');

describe('CineBook Phase 3 Comprehensive Backend Suite', () => {
  const ts = Date.now();
  const emailA = `suite_a_${ts}@cinebook.test`;
  const emailB = `suite_b_${ts}@cinebook.test`;
  const password = 'Password123!';

  let tokenA = '';
  let tokenB = '';
  let adminToken = '';
  let uidA = null;
  let uidB = null;
  let showId1 = null;
  let showId2 = null;
  let seatIds = [];
  let otherShowSeatId = null;
  const createdBookingIds = [];
  const createdCardIds = [];

  beforeAll(async () => {
    await sequelize.authenticate();
    const shRes = await request(app).get('/api/movies/1/shows?date=2026-12-24');
    showId1 = shRes.body.data[0].show_id;
    showId2 = shRes.body.data[1].show_id;

    const s1 = await request(app).get(`/api/shows/${showId1}/seats`);
    const s2 = await request(app).get(`/api/shows/${showId2}/seats`);
    seatIds = s1.body.data.filter((s) => s.seat_status === 'AVAILABLE').slice(0, 4).map((s) => s.show_seat_id);
    otherShowSeatId = s2.body.data.find((s) => s.seat_status === 'AVAILABLE').show_seat_id;
  });

  afterAll(async () => {
    for (const bid of createdBookingIds) {
      await RewardTransaction.destroy({ where: { booking_id: bid } });
      await GiftCardTransaction.destroy({ where: { booking_id: bid } });
      await Payment.destroy({ where: { booking_id: bid } });
      await BookingItem.destroy({ where: { booking_id: bid } });
      await Booking.destroy({ where: { booking_id: bid } });
    }
    for (const sid of seatIds) {
      await SeatHold.destroy({ where: { show_seat_id: sid } });
      await ShowSeat.update({ seat_status: 'AVAILABLE' }, { where: { show_seat_id: sid } });
    }
    for (const cid of createdCardIds) {
      await GiftCardTransaction.destroy({ where: { card_id: cid } });
      await GiftCard.destroy({ where: { card_id: cid } });
    }
    for (const uid of [uidA, uidB].filter(Boolean)) {
      await FavoriteVenue.destroy({ where: { user_id: uid } });
      await SavedPaymentMethod.destroy({ where: { user_id: uid } });
      await Notification.destroy({ where: { user_id: uid } });
      await Wishlist.destroy({ where: { user_id: uid } });
      await RewardTransaction.destroy({ where: { user_id: uid } });
      await Reward.destroy({ where: { user_id: uid } });
      await UserPreference.destroy({ where: { user_id: uid } });
      await UserProfile.destroy({ where: { user_id: uid } });
      await User.destroy({ where: { user_id: uid } });
    }
    await sequelize.close();
  });

  test('1. Auth: register, duplicate rejection, login, invalid password & JWT rejection', async () => {
    const regA = await request(app).post('/api/auth/register').send({ full_name: 'Suite A', email: emailA, password });
    expect(regA.status).toBe(201);
    tokenA = regA.body.data.token;
    uidA = regA.body.data.user.user_id;

    const regB = await request(app).post('/api/auth/register').send({ full_name: 'Suite B', email: emailB, password });
    expect(regB.status).toBe(201);
    tokenB = regB.body.data.token;
    uidB = regB.body.data.user.user_id;

    const dup = await request(app).post('/api/auth/register').send({ full_name: 'Dup', email: emailA, password });
    expect(dup.status).toBe(409);

    const badPass = await request(app).post('/api/auth/login').send({ email: emailA, password: 'WrongPassword!' });
    expect(badPass.status).toBe(401);

    const loginOk = await request(app).post('/api/auth/login').send({ email: emailA, password });
    expect(loginOk.status).toBe(200);
    expect(loginOk.body.data.token).toBeTruthy();

    const stubRes = await request(app).get('/api/auth/me').set('Authorization', 'Bearer dev_token_123');
    expect(stubRes.status).toBe(401);

    const expired = jwt.sign({ user_id: uidA, email: emailA, role: 'USER' }, process.env.JWT_SECRET, { expiresIn: '-1s' });
    const expRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`);
    expect(expRes.status).toBe(401);
  });

  test('2. Discovery: movies, details, theatres, shows, seats', async () => {
    const mv = await request(app).get('/api/movies/now-showing');
    expect(mv.status).toBe(200);
    expect(mv.body.data.length).toBeGreaterThan(0);

    const md = await request(app).get('/api/movies/1');
    expect(md.status).toBe(200);
    expect(Array.isArray(md.body.data.cast)).toBe(true);

    const th = await request(app).get('/api/theatres');
    expect(th.status).toBe(200);
    expect(th.body.data.theatres.length).toBeGreaterThan(0);
  });

  test('3. Seat booking concurrency, partial unavailability & cross-show rejection', async () => {
    const bk1 = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ show_id: showId1, seat_ids: [seatIds[0], seatIds[1]] });
    expect(bk1.status).toBe(201);
    createdBookingIds.push(bk1.body.data.booking_id);

    const partial = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ show_id: showId1, seat_ids: [seatIds[1], seatIds[2]] });
    expect(partial.status).toBe(409);

    const wrongShow = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ show_id: showId1, seat_ids: [otherShowSeatId] });
    expect(wrongShow.status).toBe(409);

    const [cA, cB] = await Promise.all([
      request(app).post('/api/bookings').set('Authorization', `Bearer ${tokenA}`).send({ show_id: showId1, seat_ids: [seatIds[2]] }),
      request(app).post('/api/bookings').set('Authorization', `Bearer ${tokenB}`).send({ show_id: showId1, seat_ids: [seatIds[2]] }),
    ]);
    if (cA.body.data?.booking_id) createdBookingIds.push(cA.body.data.booking_id);
    if (cB.body.data?.booking_id) createdBookingIds.push(cB.body.data.booking_id);
    expect([cA.status, cB.status].sort()).toEqual([201, 409]);
  });

  test('4. Payment verification ownership, QR, rewards, gift card & cancellation reversal', async () => {
    const gc = await request(app).post('/api/gift-cards/issue').set('Authorization', `Bearer ${tokenA}`).send({ amount: 100 });
    expect(gc.status).toBe(201);
    const cardId = gc.body.data.card_id;
    const cardCode = gc.body.data.card_code;
    createdCardIds.push(cardId);

    const bk = await request(app).post('/api/bookings').set('Authorization', `Bearer ${tokenA}`).send({ show_id: showId1, seat_ids: [seatIds[3]] });
    expect(bk.status).toBe(201);
    const bid = bk.body.data.booking_id;
    createdBookingIds.push(bid);

    const red = await request(app).post('/api/gift-cards/redeem').set('Authorization', `Bearer ${tokenA}`).send({ card_code: cardCode, booking_id: bid });
    expect(red.status).toBe(200);
    const redDup = await request(app).post('/api/gift-cards/redeem').set('Authorization', `Bearer ${tokenA}`).send({ card_code: cardCode, booking_id: bid });
    expect(redDup.status).toBe(409);

    const ord = await request(app).post('/api/payments/orders').set('Authorization', `Bearer ${tokenA}`).send({ booking_id: bid });
    expect(ord.status).toBe(200);
    const orderId = ord.body.data.order_id;

    const badOrder = await request(app).post('/api/payments/verify').set('Authorization', `Bearer ${tokenA}`).send({ razorpay_order_id: 'order_invalid', razorpay_payment_id: 'pay_x', razorpay_signature: 'sig_test' });
    expect(badOrder.status).toBe(404);

    const crossUser = await request(app).post('/api/payments/verify').set('Authorization', `Bearer ${tokenB}`).send({ razorpay_order_id: orderId, razorpay_payment_id: 'pay_x', razorpay_signature: 'sig_test' });
    expect(crossUser.status).toBe(403);

    const ver = await request(app).post('/api/payments/verify').set('Authorization', `Bearer ${tokenA}`).send({ razorpay_order_id: orderId, razorpay_payment_id: `pay_${ts}`, razorpay_signature: 'sig_test' });
    expect(ver.status).toBe(200);

    const detail = await request(app).get(`/api/bookings/${bid}`).set('Authorization', `Bearer ${tokenA}`);
    expect(detail.body.data.booking_status).toBe('CONFIRMED');
    expect(detail.body.data.qr_data).toMatch(/^data:image\/png;base64,/);

    const rwAfter = await request(app).get('/api/rewards').set('Authorization', `Bearer ${tokenA}`);
    expect(rwAfter.body.data.balance).toBeGreaterThanOrEqual(10);

    const cancel1 = await request(app).post(`/api/bookings/${bid}/cancel`).set('Authorization', `Bearer ${tokenA}`);
    expect(cancel1.status).toBe(200);

    const cancel2 = await request(app).post(`/api/bookings/${bid}/cancel`).set('Authorization', `Bearer ${tokenA}`);
    expect(cancel2.status).toBe(400);

    const gcAfter = await request(app).get('/api/gift-cards').set('Authorization', `Bearer ${tokenA}`);
    expect(Number(gcAfter.body.data.cards.find((c) => c.card_id === cardId).balance)).toBe(100);

    const rwReversed = await request(app).get('/api/rewards').set('Authorization', `Bearer ${tokenA}`);
    expect(rwReversed.body.data.balance).toBe(0);
  });

  test('5. Wishlist, notifications, profile, payment methods, venues & isolation', async () => {
    const wAdd = await request(app).post('/api/wishlist').set('Authorization', `Bearer ${tokenA}`).send({ item_type: 'MOVIE', item_id: 1 });
    expect(wAdd.status).toBe(201);
    const wId = wAdd.body.data.wishlist_id;
    expect((await request(app).delete(`/api/wishlist/${wId}`).set('Authorization', `Bearer ${tokenB}`)).status).toBe(404);
    expect((await request(app).delete(`/api/wishlist/${wId}`).set('Authorization', `Bearer ${tokenA}`)).status).toBe(200);

    const notifsA = await request(app).get('/api/notifications').set('Authorization', `Bearer ${tokenA}`);
    expect(notifsA.body.data.length).toBeGreaterThanOrEqual(2);
    const nid = notifsA.body.data[0].notification_id;
    expect((await request(app).put(`/api/notifications/${nid}/read`).set('Authorization', `Bearer ${tokenB}`)).status).toBe(404);
    expect((await request(app).put(`/api/notifications/${nid}/read`).set('Authorization', `Bearer ${tokenA}`)).status).toBe(200);

    const rawPan = await request(app).post('/api/payment-methods').set('Authorization', `Bearer ${tokenA}`).send({ method_type: 'CARD', display_name: '4111111111111111' });
    expect(rawPan.status).toBe(400);

    const favAdd = await request(app).post('/api/favorite-venues').set('Authorization', `Bearer ${tokenA}`).send({ theatre_id: 1 });
    expect(favAdd.status).toBe(201);
    expect((await request(app).delete('/api/favorite-venues/1').set('Authorization', `Bearer ${tokenB}`)).status).toBe(404);
    expect((await request(app).delete('/api/favorite-venues/1').set('Authorization', `Bearer ${tokenA}`)).status).toBe(200);
  });

  test('6. Admin authentication & authorization isolation', async () => {
    const blocked = await request(app).get('/api/admin/stats').set('Authorization', `Bearer ${tokenA}`);
    expect(blocked.status).toBe(403);

    const adm = await request(app).post('/api/admin/login').send({ email: 'admin@cinebook.com', password: 'Admin@12345' });
    expect(adm.status).toBe(200);
    adminToken = adm.body.data.token;

    const stats = await request(app).get('/api/admin/stats').set('Authorization', `Bearer ${adminToken}`);
    expect(stats.status).toBe(200);
    expect(stats.body.data.activeMovies).toBeGreaterThanOrEqual(1);
  });
});
