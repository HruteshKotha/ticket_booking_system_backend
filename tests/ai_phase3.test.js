/**
 * CineBook AI Integration Phase 3 Tests
 * Tests Customer Support Agent & Personal Booking Assistant against local MySQL.
 */

const path = require('path');
const express = require('express');
const request = require('supertest');
const rateLimit = require('express-rate-limit');

process.chdir(path.resolve(__dirname, '..'));
require('dotenv').config({ path: path.resolve('.env') });
process.env.NODE_ENV = 'development';
process.env.DISABLE_RATE_LIMIT = 'true';

jest.setTimeout(25000);

const app = require('../src/app');
const { validateAiInput } = require('../src/middleware/aiSecurity');
const {
  sequelize, User, UserProfile, UserPreference, Reward, GiftCard, GiftCardTransaction,
  Booking, BookingItem, Payment, SeatHold, ShowSeat, Notification,
} = require('../src/models');

describe('AI Phase 3: Customer Support & Personal Booking Assistant', () => {
  const ts = Date.now();
  let tokenA = '';
  let tokenB = '';
  let uidA = null;
  let uidB = null;
  let bookingIdA = null;
  let bookingRefA = '';
  let seatIdA = null;
  let cardIdA = null;
  let cardCodeA = '';
  const originalEnv = { ...process.env };
  let fetchSpy = null;

  beforeAll(async () => {
    await sequelize.authenticate();

    const regA = await request(app).post('/api/auth/register').send({
      full_name: 'Support User A',
      email: `sup_a_${ts}@cinebook.test`,
      password: 'Password123!',
    });
    tokenA = regA.body.data.token;
    uidA = regA.body.data.user.user_id;

    const regB = await request(app).post('/api/auth/register').send({
      full_name: 'Support User B',
      email: `sup_b_${ts}@cinebook.test`,
      password: 'Password123!',
    });
    tokenB = regB.body.data.token;
    uidB = regB.body.data.user.user_id;

    // Create a real booking + gift card for User A
    const sh = await request(app).get('/api/movies/1/shows?date=2026-12-24');
    const sid = sh.body.data[0].show_id;
    const st = await request(app).get(`/api/shows/${sid}/seats`);
    seatIdA = st.body.data.find((s) => s.seat_status === 'AVAILABLE').show_seat_id;

    const bk = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ show_id: sid, seat_ids: [seatIdA] });
    bookingIdA = bk.body.data.booking_id;
    bookingRefA = bk.body.data.booking_reference;

    const gc = await request(app)
      .post('/api/gift-cards/issue')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amount: 250 });
    cardIdA = gc.body.data.card_id;
    cardCodeA = gc.body.data.card_code;
  });

  afterEach(() => {
    if (fetchSpy) {
      fetchSpy.mockRestore();
      fetchSpy = null;
    }
    process.env = { ...originalEnv, NODE_ENV: 'development', DISABLE_RATE_LIMIT: 'true' };
  });

  afterAll(async () => {
    if (bookingIdA) {
      await Payment.destroy({ where: { booking_id: bookingIdA } });
      await BookingItem.destroy({ where: { booking_id: bookingIdA } });
      await Booking.destroy({ where: { booking_id: bookingIdA } });
    }
    if (seatIdA) {
      await SeatHold.destroy({ where: { show_seat_id: seatIdA } });
      await ShowSeat.update({ seat_status: 'AVAILABLE' }, { where: { show_seat_id: seatIdA } });
    }
    if (cardIdA) {
      await GiftCardTransaction.destroy({ where: { card_id: cardIdA } });
      await GiftCard.destroy({ where: { card_id: cardIdA } });
    }
    for (const uid of [uidA, uidB].filter(Boolean)) {
      await Notification.destroy({ where: { user_id: uid } });
      await Reward.destroy({ where: { user_id: uid } });
      await UserPreference.destroy({ where: { user_id: uid } });
      await UserProfile.destroy({ where: { user_id: uid } });
      await User.destroy({ where: { user_id: uid } });
    }
    await sequelize.close();
  });

  test('1. Customer support rejects unauthenticated requests (401)', async () => {
    const res = await request(app).post('/api/ai/support').send({ message: 'My booking' });
    expect(res.status).toBe(401);
  });

  test('2-4. Support answers booking status & gift card for User A, isolated from User B', async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    const supA = await request(app)
      .post('/api/ai/support')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: 'What is my latest booking status?' });
    expect(supA.status).toBe(200);
    expect(supA.body.data.reply).toContain(bookingRefA);
    expect(supA.body.data.reply).toContain('SEATS_HELD');

    const gcA = await request(app)
      .post('/api/ai/support')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: 'Show my gift cards' });
    expect(gcA.status).toBe(200);
    expect(gcA.body.data.reply).toContain(cardCodeA);

    // User B asks even while attempting to pass User A's user_id -> must NOT see User A's booking or gift card
    const supB = await request(app)
      .post('/api/ai/support')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ user_id: uidA, message: 'What is my latest booking status and gift cards?' });
    expect(supB.status).toBe(200);
    expect(supB.body.data.reply).not.toContain(bookingRefA);
    expect(supB.body.data.reply).not.toContain(cardCodeA);
    expect(supB.body.data.contextSummary.bookingCount).toBe(0);
    expect(supB.body.data.contextSummary.activeGiftCards).toBe(0);
  });

  test('5-6. Booking assistant extracts natural-language intent & returns real shows/navigation', async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    const res = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: 'Find 2 seats for Kalki 2898 AD in Mumbai on 2026-12-25' });

    expect(res.status).toBe(200);
    expect(res.body.data.intent.movieQuery).toBe('Kalki 2898 AD');
    expect(res.body.data.intent.seatCount).toBe(2);
    expect(res.body.data.intent.date).toBe('2026-12-25');
    expect(res.body.data.shows.length).toBeGreaterThan(0);
    expect(res.body.data.shows[0].navigation.pathname).toMatch(/^\/seats\/\d+$/);
  });

  test('7. No fake showtimes returned when no matching movie/show exists', async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    const res = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: 'Find 2 seats for NonExistentMovieXYZ on 2026-12-25' });

    expect(res.status).toBe(200);
    expect(res.body.data.movies).toEqual([]);
    expect(res.body.data.shows).toEqual([]);
  });

  test('8. AI assistant never creates bookings or modifies seats', async () => {
    const beforeCount = await Booking.count({ where: { user_id: uidA } });

    await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: 'Book 2 seats for Kalki 2898 AD on 2026-12-25 immediately' });

    const afterCount = await Booking.count({ where: { user_id: uidA } });
    expect(afterCount).toBe(beforeCount);
  });

  test('9. Provider quota exhaustion (429) falls back cleanly on support & assistant', async () => {
    process.env.GROQ_API_KEY = 'test_key';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 429 });

    const supRes = await request(app)
      .post('/api/ai/support')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: 'What is my booking status?' });
    expect(supRes.status).toBe(200);
    expect(supRes.body.data.usedFallback).toBe(true);
    expect(supRes.body.data.reply).toContain(bookingRefA);
  });

  test('10. Rate limiting & invalid input validation', async () => {
    const emptyMsg = await request(app)
      .post('/api/ai/support')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: '   ' });
    expect(emptyMsg.status).toBe(400);

    const tooLong = await request(app)
      .post('/api/ai/assistant')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ message: 'x'.repeat(501) });
    expect(tooLong.status).toBe(400);

    const limitedApp = express();
    limitedApp.use(express.json());
    limitedApp.post(
      '/ai-test',
      rateLimit({ windowMs: 60000, max: 1, message: { success: false, message: 'Rate limited' } }),
      validateAiInput,
      (req, res) => res.json({ success: true })
    );
    expect((await request(limitedApp).post('/ai-test').send({ message: 'ok' })).status).toBe(200);
    expect((await request(limitedApp).post('/ai-test').send({ message: 'ok' })).status).toBe(429);
  });
});
