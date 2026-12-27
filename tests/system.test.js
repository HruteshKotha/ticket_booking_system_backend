/**
 * CineBook Full-Stack System Verification Test Suite
 * Tests utilities, security, auth, payment verification, and API routing.
 */

const path = require('path');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Change working directory to backend
process.chdir(path.resolve(__dirname, '..'));

// Ensure env vars for test
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'cinebook_super_secret_jwt_key_2026_dev_mode';
process.env.PORT = '5001';

const { calculateBookingPrice, validateOffer } = require('../src/utils/pricing');
const { generateTicketQR } = require('../src/utils/qrcode');

describe('1. Pricing Engine & Offers', () => {
  test('calculates subtotal, 3% fee, 18% GST on fee accurately', () => {
    const seats = [{ price: 200 }, { price: 300 }]; // subtotal = 500
    const result = calculateBookingPrice(seats);

    expect(result.subtotal).toBe(500);
    // 3% of 500 = 15.00
    expect(result.fees).toBe(15.00);
    // 18% of 15.00 = 2.70
    expect(result.taxes).toBe(2.70);
    // Total = 500 + 15 + 2.70 = 517.70
    expect(result.total).toBe(517.70);
    expect(result.discount).toBe(0);
  });

  test('applies percentage discount with max cap correctly', () => {
    const offer = {
      promo_code: 'SAVE50',
      discount_type: 'PERCENTAGE',
      discount_value: 50, // 50%
      max_discount: 100,  // Capped at 100
      min_order_value: 100,
    };
    const discount = validateOffer(offer, 400);
    // 50% of 400 is 200, but capped at 100
    expect(discount).toBe(100);
  });

  test('applies flat discount and rejects if subtotal is below min_order_value', () => {
    const offer = {
      promo_code: 'FLAT100',
      discount_type: 'FLAT',
      discount_value: 100,
      min_order_value: 500,
    };
    // Below min order value
    expect(validateOffer(offer, 300)).toBe(0);
    // At or above min order value
    expect(validateOffer(offer, 600)).toBe(100);
  });
});

describe('2. QR Code Generation', () => {
  test('generates a base64 data URL with PNG format', async () => {
    const ref = 'BK1700000000TEST12';
    const qrDataUrl = await generateTicketQR(ref);

    expect(typeof qrDataUrl).toBe('string');
    expect(qrDataUrl.startsWith('data:image/png;base64,')).toBe(true);
    expect(qrDataUrl.length).toBeGreaterThan(100);
  });

  test('throws an error if booking reference is missing', async () => {
    await expect(generateTicketQR('')).rejects.toThrow();
  });
});

describe('3. Security & Admin Authentication', () => {
  test('hashes password and verifies with bcrypt', async () => {
    const plain = 'Admin@12345';
    const hash = await bcrypt.hash(plain, 10);
    expect(hash).not.toBe(plain);
    const isMatch = await bcrypt.compare(plain, hash);
    expect(isMatch).toBe(true);
  });

  test('signs and verifies Admin JWT token with role claims', () => {
    const payload = { user_id: 1, email: 'admin@cinebook.com', role: 'ADMIN' };
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    expect(decoded.email).toBe('admin@cinebook.com');
    expect(decoded.role).toBe('ADMIN');
    expect(decoded.user_id).toBe(1);
  });
});

describe('4. Express Server & REST API Endpoints', () => {
  let app;
  let adminToken;

  beforeAll(() => {
    // Import configured Express app
    app = require('../src/app');
  });

  test('GET /health returns 200 and running status', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toContain('Movie Ticket Booking API is running');
  });

  test('GET /unknown-route triggers 404 notFound middleware', async () => {
    const res = await request(app).get('/unknown-endpoint-xyz');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/admin/login fails without email or password', async () => {
    const res = await request(app).post('/api/admin/login').send({});
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/admin/login fails with incorrect password', async () => {
    const res = await request(app).post('/api/admin/login').send({
      email: 'admin@cinebook.com',
      password: 'WrongPassword999',
    });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/admin/login succeeds with valid bootstrap credentials', async () => {
    const res = await request(app).post('/api/admin/login').send({
      email: 'admin@cinebook.com',
      password: 'Admin@12345',
    });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    adminToken = res.body.data.token;
  });

  test('GET /api/admin/stats rejects unauthorized request without token', async () => {
    const res = await request(app).get('/api/admin/stats');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/offers/validate validates promo code presence', async () => {
    const res = await request(app).post('/api/offers/validate').send({});
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/auth/session rejects empty payload', async () => {
    const res = await request(app).post('/api/auth/session').send({});
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('POST /api/payments/orders rejects request without token', async () => {
    const res = await request(app).post('/api/payments/orders').send({ booking_id: 1 });
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});
