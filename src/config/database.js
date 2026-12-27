require('dotenv').config();
const fs = require('fs');

function getSslConfig() {
  const ssl = {
    require: true,
    minVersion: 'TLSv1.2',
  };

  if (process.env.DB_SSL_CA) {
    ssl.ca = process.env.DB_SSL_CA.replace(/\\n/g, '\n');
    ssl.rejectUnauthorized = true;
  } else if (process.env.DB_SSL_CA_PATH && fs.existsSync(process.env.DB_SSL_CA_PATH)) {
    ssl.ca = fs.readFileSync(process.env.DB_SSL_CA_PATH, 'utf8');
    ssl.rejectUnauthorized = true;
  } else {
    // Supabase managed PostgreSQL uses TLS without requiring a local CA bundle by default
    ssl.rejectUnauthorized = process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true';
  }

  return ssl;
}

const useSslInDev = process.env.DB_SSL === 'true' || Boolean(process.env.DATABASE_URL);

module.exports = {
  development: {
    url: process.env.DATABASE_URL || null,
    username: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'movie_booking',
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    dialect: 'postgres',
    dialectOptions: useSslInDev ? { ssl: getSslConfig() } : {},
    define: {
      underscored: true,
      timestamps: true,
    },
    logging: console.log,
  },
  test: {
    url: process.env.TEST_DATABASE_URL || process.env.DATABASE_URL || null,
    username: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME ? `${process.env.DB_NAME}_test` : 'movie_booking_test',
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    dialect: 'postgres',
    dialectOptions: useSslInDev ? { ssl: getSslConfig() } : {},
    define: {
      underscored: true,
      timestamps: true,
    },
    logging: false,
  },
  production: {
    url: process.env.DATABASE_URL || null,
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 5432,
    dialect: 'postgres',
    dialectOptions: {
      ssl: getSslConfig(),
    },
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
    define: {
      underscored: true,
      timestamps: true,
    },
    logging: false,
  },
};
