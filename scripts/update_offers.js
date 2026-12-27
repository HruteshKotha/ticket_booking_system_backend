const path = require('path');
const dotenv = require('../node_modules/dotenv');
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const mysql = require('../node_modules/mysql2/promise');

async function updateOffers() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  await conn.query("UPDATE offers SET valid_until = '2030-12-31 23:59:59', is_active = 1 WHERE is_active = 1;");
  const [rows] = await conn.query('SELECT promo_code, discount_type, discount_value, max_discount, valid_until, is_active FROM offers;');
  console.log('Offers updated:', rows);
  await conn.end();
}

updateOffers().catch(err => {
  console.error(err);
  process.exit(1);
});
