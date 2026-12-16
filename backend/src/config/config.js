require('dotenv').config({ quiet: true });

const base = {
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  dialect: 'mysql',
  dialectOptions: process.env.DB_SERVER_PUBLIC_KEY
    ? { serverPublicKey: require('node:fs').readFileSync(process.env.DB_SERVER_PUBLIC_KEY, 'utf8') }
    : {},
  logging: false,
  timezone: '+00:00', // store everything in UTC
  define: { underscored: true },
};

module.exports = {
  development: { ...base },
  test: { ...base, database: process.env.DB_NAME_TEST || `${process.env.DB_NAME}_test` },
  production: { ...base },
};
