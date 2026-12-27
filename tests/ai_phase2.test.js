/**
 * CineBook AI Integration Phase 2 Tests
 * Tests Movie Recommendation Agent & Admin Analytics Agent against local MySQL.
 */

const path = require('path');
const request = require('supertest');

process.chdir(path.resolve(__dirname, '..'));
require('dotenv').config({ path: path.resolve('.env') });
process.env.NODE_ENV = 'development';
process.env.DISABLE_RATE_LIMIT = 'true';

jest.setTimeout(20000);

const app = require('../src/app');
const {
  sequelize, User, UserProfile, UserPreference, Reward, Movie, Wishlist,
} = require('../src/models');

describe('AI Phase 2: Movie Recommendation & Admin Analytics Agents', () => {
  const ts = Date.now();
  let tokenA = '';
  let tokenB = '';
  let adminToken = '';
  let uidA = null;
  let uidB = null;
  let realMovieIds = new Set();
  const originalEnv = { ...process.env };
  let fetchSpy = null;

  beforeAll(async () => {
    await sequelize.authenticate();

    const regA = await request(app).post('/api/auth/register').send({
      full_name: 'Rec User A',
      email: `rec_a_${ts}@cinebook.test`,
      password: 'Password123!',
    });
    tokenA = regA.body.data.token;
    uidA = regA.body.data.user.user_id;

    const regB = await request(app).post('/api/auth/register').send({
      full_name: 'Rec User B',
      email: `rec_b_${ts}@cinebook.test`,
      password: 'Password123!',
    });
    tokenB = regB.body.data.token;
    uidB = regB.body.data.user.user_id;

    // Give User A a Telugu preference & User B a Hindi preference
    await UserPreference.update({ preferred_language: 'Telugu' }, { where: { user_id: uidA } });
    await UserPreference.update({ preferred_language: 'Hindi' }, { where: { user_id: uidB } });

    const adm = await request(app).post('/api/admin/login').send({
      email: 'admin@cinebook.com',
      password: 'Admin@12345',
    });
    adminToken = adm.body.data.token;

    const movies = await Movie.findAll({ attributes: ['movie_id'] });
    realMovieIds = new Set(movies.map((m) => Number(m.movie_id)));
  });

  afterEach(() => {
    if (fetchSpy) {
      fetchSpy.mockRestore();
      fetchSpy = null;
    }
    process.env = { ...originalEnv, NODE_ENV: 'development', DISABLE_RATE_LIMIT: 'true' };
  });

  afterAll(async () => {
    for (const uid of [uidA, uidB].filter(Boolean)) {
      await Wishlist.destroy({ where: { user_id: uid } });
      await Reward.destroy({ where: { user_id: uid } });
      await UserPreference.destroy({ where: { user_id: uid } });
      await UserProfile.destroy({ where: { user_id: uid } });
      await User.destroy({ where: { user_id: uid } });
    }
    await sequelize.close();
  });

  test('1. Unauthorized recommendation request is rejected (401)', async () => {
    const res = await request(app).post('/api/ai/recommendations').send({});
    expect(res.status).toBe(401);
  });

  test('2. Authenticated recommendation returns only real MySQL movies', async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    const res = await request(app)
      .post('/api/ai/recommendations')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ limit: 5 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.usedFallback).toBe(true);
    expect(res.body.data.provider).toBe('deterministic');
    expect(res.body.data.recommendations.length).toBeGreaterThan(0);

    for (const rec of res.body.data.recommendations) {
      expect(realMovieIds.has(Number(rec.movie_id))).toBe(true);
      expect(rec.movie_name).toBeTruthy();
      expect(rec.reason).toBeTruthy();
      expect(typeof rec.score).toBe('number');
    }
  });

  test('3. User-specific preference isolation (Telugu vs Hindi) & body user_id ignored', async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    // Even if User A passes user_id: uidB in body, backend uses req.user.user_id (uidA -> Telugu)
    const resA = await request(app)
      .post('/api/ai/recommendations')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ user_id: uidB, limit: 3 });

    const resB = await request(app)
      .post('/api/ai/recommendations')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ limit: 3 });

    expect(resA.status).toBe(200);
    expect(resB.status).toBe(200);
    expect(resA.body.data.recommendations[0].language).toBe('Telugu');
    expect(resB.body.data.recommendations[0].language).toBe('Hindi');
  });

  test('4. AI provider quota exhaustion (429) falls back safely to deterministic recommendations', async () => {
    process.env.GROQ_API_KEY = 'test_key';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 429 });

    const res = await request(app)
      .post('/api/ai/recommendations')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ limit: 4 });

    expect(res.status).toBe(200);
    expect(res.body.data.aiGenerated).toBe(false);
    expect(res.body.data.usedFallback).toBe(true);
    expect(res.body.data.recommendations.length).toBeGreaterThan(0);
  });

  test('5. AI-invented movie_id from LLM is filtered out and only real movies returned', async () => {
    process.env.GROQ_API_KEY = 'test_key';
    delete process.env.GEMINI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                items: [
                  { movie_id: 999999, reason: 'Fake invented movie' },
                  { movie_id: 1, reason: 'Great sci-fi spectacle' },
                ],
              }),
            },
          },
        ],
      }),
    });

    const res = await request(app)
      .post('/api/ai/recommendations')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ limit: 3 });

    expect(res.status).toBe(200);
    const ids = res.body.data.recommendations.map((m) => Number(m.movie_id));
    expect(ids).not.toContain(999999);
    expect(ids).toContain(1);
  });

  test('6. Admin analytics restricts normal users (403) and unauthenticated callers (401)', async () => {
    const unauth = await request(app).post('/api/ai/admin/insights').send({});
    expect(unauth.status).toBe(401);

    const userAttempt = await request(app)
      .post('/api/ai/admin/insights')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({});
    expect(userAttempt.status).toBe(403);
  });

  test('7. Admin analytics insights grounded in actual MySQL statistics (no PII exposed)', async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    const res = await request(app)
      .post('/api/ai/admin/insights')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ days: 30 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.figures.activeMovies).toBeGreaterThanOrEqual(1);
    expect(res.body.data.figures.totalScheduledSeats).toBeGreaterThan(0);
    expect(Array.isArray(res.body.data.insights)).toBe(true);
    expect(Array.isArray(res.body.data.recommendations)).toBe(true);

    const raw = JSON.stringify(res.body.data);
    expect(raw).not.toContain('password_hash');
    expect(raw).not.toContain(`rec_a_${ts}`);
  });
});
