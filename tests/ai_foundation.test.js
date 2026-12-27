/**
 * CineBook AI Phase 1 Foundation Tests
 * Mocks external fetch calls; never consumes real API quota.
 */

const path = require('path');
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');

process.chdir(path.resolve(__dirname, '..'));
require('dotenv').config({ path: path.resolve('.env') });

const {
  generateWithFallback,
  getConfiguredProviders,
  sanitizePromptText,
  callGroq,
} = require('../src/services/ai/aiProvider');
const { aiLimiter, validateAiInput } = require('../src/middleware/aiSecurity');

describe('AI Provider Foundation & Security Tests', () => {
  const originalEnv = { ...process.env };
  let fetchSpy;

  beforeEach(() => {
    process.env = { ...originalEnv };
    process.env.GROQ_API_KEY = 'test_groq_key';
    process.env.GEMINI_API_KEY = 'test_gemini_key';
    process.env.OLLAMA_BASE_URL = 'http://localhost:11434';
    process.env.AI_PROVIDER = 'groq';
  });

  afterEach(() => {
    if (fetchSpy) {
      fetchSpy.mockRestore();
      fetchSpy = null;
    }
    process.env = originalEnv;
  });

  test('1. Configured provider success (Groq)', async () => {
    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'AI recommendation ready' } }] }),
    });

    const result = await generateWithFallback({
      systemPrompt: 'System',
      userPrompt: 'Recommend sci-fi movies',
      preferredProvider: 'groq',
    });

    expect(result.ok).toBe(true);
    expect(result.aiGenerated).toBe(true);
    expect(result.usedFallback).toBe(false);
    expect(result.provider).toBe('groq');
    expect(result.text).toBe('AI recommendation ready');
  });

  test('2. Provider timeout triggers fallback & records AI_TIMEOUT', async () => {
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';

    fetchSpy = jest.spyOn(global, 'fetch').mockRejectedValue(abortErr);

    const result = await generateWithFallback({
      userPrompt: 'Hello',
      timeoutMs: 50,
      fallbackFn: () => ({ text: 'Deterministic fallback response', data: [] }),
    });

    expect(result.ok).toBe(true);
    expect(result.aiGenerated).toBe(false);
    expect(result.usedFallback).toBe(true);
    expect(result.provider).toBe('deterministic');
    expect(result.errors[0].code).toBe('AI_TIMEOUT');
  });

  test('3. HTTP 429 quota error is detected and triggers fallback', async () => {
    fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: false, status: 429 })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Gemini response' }] } }] }),
      });

    const result = await generateWithFallback({ userPrompt: 'Help with booking' });

    expect(result.ok).toBe(true);
    expect(result.aiGenerated).toBe(true);
    expect(result.provider).toBe('gemini');
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({ provider: 'groq', code: 'AI_QUOTA_EXCEEDED', status: 429 });
  });

  test('4. HTTP 503 provider error is detected and falls back', async () => {
    fetchSpy = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ message: { content: 'Ollama local response' } }),
      });

    const result = await generateWithFallback({ userPrompt: 'Find shows' });

    expect(result.ok).toBe(true);
    expect(result.aiGenerated).toBe(true);
    expect(result.provider).toBe('ollama');
    expect(result.errors[0]).toMatchObject({ provider: 'groq', code: 'AI_PROVIDER_ERROR', status: 503 });
  });

  test('5. Missing API key is skipped by getConfiguredProviders and rejected by direct caller', async () => {
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OLLAMA_BASE_URL;

    expect(getConfiguredProviders()).toEqual([]);
    await expect(callGroq({ userPrompt: 'Test', timeoutMs: 100 })).rejects.toThrow('GROQ_API_KEY is not configured');
  });

  test('6. All providers unavailable uses deterministic fallback cleanly', async () => {
    fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 503 });

    const result = await generateWithFallback({
      userPrompt: 'Recommend a movie',
      fallbackFn: () => ({ text: 'Showing top rated movies from catalog.', data: { movies: [] } }),
    });

    expect(result.ok).toBe(true);
    expect(result.aiGenerated).toBe(false);
    expect(result.usedFallback).toBe(true);
    expect(result.provider).toBe('deterministic');
    expect(result.text).toBe('Showing top rated movies from catalog.');
    expect(result.errors).toHaveLength(3);
  });

  test('7. Prompt sanitizer redacts JWTs and card numbers', () => {
    const raw = 'Token eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyX2lkIjoxfQ.sig1234567890 card 4111 1111 1111 1111';
    const clean = sanitizePromptText(raw);
    expect(clean).toContain('[REDACTED_TOKEN]');
    expect(clean).toContain('[REDACTED_CARD]');
    expect(clean).not.toContain('4111');
  });

  test('8. AI rate limiting blocks excessive requests with HTTP 429', async () => {
    const testApp = express();
    testApp.use(express.json());
    const rateLimit = require('express-rate-limit');
    const strictLimiter = rateLimit({
      windowMs: 60 * 1000,
      max: 2,
      message: { success: false, message: 'Too many AI requests' },
    });
    testApp.post('/limited', strictLimiter, validateAiInput, (req, res) => res.json({ success: true }));

    expect((await request(testApp).post('/limited').send({ message: 'hi' })).status).toBe(200);
    expect((await request(testApp).post('/limited').send({ message: 'hi' })).status).toBe(200);
    expect((await request(testApp).post('/limited').send({ message: 'hi' })).status).toBe(429);

    const tooLong = 'a'.repeat(501);
    const badInputApp = express();
    badInputApp.use(express.json());
    badInputApp.post('/check', validateAiInput, (req, res) => res.json({ success: true }));
    expect((await request(badInputApp).post('/check').send({ message: tooLong })).status).toBe(400);
    expect(typeof aiLimiter).toBe('function');
  });

  test('9. Unauthorized requests rejected on /api/ai/status (401) and /api/ai/admin/status (403)', async () => {
    process.env.NODE_ENV = 'development';
    process.env.DISABLE_RATE_LIMIT = 'true';
    const app = require('../src/app');

    const unauth = await request(app).get('/api/ai/status');
    expect(unauth.status).toBe(401);

    const userToken = jwt.sign(
      { user_id: 999999, email: 'normal@cinebook.test', role: 'USER' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const userOnAdmin = await request(app)
      .get('/api/ai/admin/status')
      .set('Authorization', `Bearer ${userToken}`);
    expect(userOnAdmin.status).toBe(403);
  });
});
