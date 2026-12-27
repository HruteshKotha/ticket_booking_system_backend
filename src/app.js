require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const { sequelize } = require('./models');
const routes = require('./routes');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();

// Trust first proxy (required for accurate rate-limiting IP behind Render/Railway/Nginx)
app.set('trust proxy', 1);

const isProduction = process.env.NODE_ENV === 'production';

function validateProductionEnv() {
  if (!isProduction) return;
  const missing = [];
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.includes('your_') || process.env.JWT_SECRET.includes('dev_mode')) {
    missing.push('JWT_SECRET');
  }
  const hasDatabaseUrl = Boolean(process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('your_'));
  if (!hasDatabaseUrl) {
    const dbKeys = ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];
    for (const k of dbKeys) {
      if (!process.env[k] || process.env[k].includes('your_')) {
        missing.push(k);
      }
    }
  }
  if (missing.length > 0) {
    console.error(`❌ FATAL: Missing or insecure production environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }
}
validateProductionEnv();

// ─── Security Middleware ───────────────────────────────────────────────────────
app.use(helmet());
const DEFAULT_ALLOWED_ORIGINS = [
  'https://ticket-booking-system-frontend-phi.vercel.app',
];
const envOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const allowedOrigins = Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...envOrigins]));

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (native mobile apps, Postman, curl)
    if (!origin || !isProduction) {
      return callback(null, true);
    }
    const normalized = origin.replace(/\/+$/, '');
    if (allowedOrigins.includes(normalized)) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));

// ─── Rate Limiting ─────────────────────────────────────────────────────────────
const skipRateLimit = () => !isProduction && process.env.DISABLE_RATE_LIMIT === 'true';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500, // Allows normal movie/show/seat browsing without blocking
  skip: skipRateLimit,
  message: { success: false, message: 'Too many requests, please try again later.' }
});
app.use('/api/', limiter);

// ─── Auth rate limit ──────────────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 20,
  skip: skipRateLimit,
  message: { success: false, message: 'Too many authentication attempts. Please wait before retrying.' }
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/admin/login', authLimiter);

// ─── Sensitive Payment / Gift Card rate limit ─────────────────────────────────
const paymentLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 25,
  skip: skipRateLimit,
  message: { success: false, message: 'Too many payment requests. Please wait before retrying.' }
});
app.use('/api/payments/orders', paymentLimiter);
app.use('/api/payments/verify', paymentLimiter);
app.use('/api/gift-cards/issue', paymentLimiter);
app.use('/api/gift-cards/redeem', paymentLimiter);

// ─── Body Parsing ──────────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ─── Logging ───────────────────────────────────────────────────────────────────
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// ─── Health Check ──────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ success: true, message: 'Movie Ticket Booking API is running', timestamp: new Date().toISOString() });
});

// ─── API Routes ────────────────────────────────────────────────────────────────
app.use('/api', routes);

// ─── 404 & Error Handlers ──────────────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

// ─── Start Server ──────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await sequelize.authenticate();
    console.log('✅ MySQL Database connected successfully');
  } catch (error) {
    console.warn('⚠️  Database connection warning:', error.message);
    console.warn('📌 Note: Backend started in standby mode. Configure your MySQL credentials in backend/.env to connect to your database created via MySQL Workbench.');
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 CineBook Server running on http://0.0.0.0:${PORT}`);
    console.log(`📌 Environment: ${process.env.NODE_ENV || 'development'}`);
  });
};

if (require.main === module) {
  startServer();
}

module.exports = app;
