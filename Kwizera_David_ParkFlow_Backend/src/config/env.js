import 'dotenv/config';

const port = Number(process.env.PORT ?? 5000);
const dbPort = Number(process.env.DB_PORT ?? 3306);
const bcryptSaltRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 12);
const simulatedMobileMoneySuccessRate = Number(
  process.env.SIMULATED_MOBILE_MONEY_SUCCESS_RATE ?? 90,
);
const parkingCurrency = (process.env.PARKING_CURRENCY ?? 'USD').trim().toUpperCase();

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port.');
}

if (!Number.isInteger(dbPort) || dbPort < 1 || dbPort > 65535) {
  throw new Error('DB_PORT must be a valid TCP port.');
}

if (!Number.isInteger(bcryptSaltRounds) || bcryptSaltRounds < 10 || bcryptSaltRounds > 14) {
  throw new Error('BCRYPT_SALT_ROUNDS must be an integer from 10 to 14.');
}

if (
  !Number.isInteger(simulatedMobileMoneySuccessRate)
  || simulatedMobileMoneySuccessRate < 0
  || simulatedMobileMoneySuccessRate > 100
) {
  throw new Error('SIMULATED_MOBILE_MONEY_SUCCESS_RATE must be an integer from 0 to 100.');
}

if (!/^[A-Z]{3}$/.test(parkingCurrency)) {
  throw new Error('PARKING_CURRENCY must be a three-letter uppercase currency code.');
}

export const config = Object.freeze({
  port,
  nodeEnv: process.env.NODE_ENV ?? 'development',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1h',
  bcryptSaltRounds,
  simulatedMobileMoneySuccessRate,
  parkingCurrency,
  clientUrls: (process.env.CLIENT_URL ?? 'http://localhost:5173')
    .split(',').map((origin) => origin.trim()).filter(Boolean),
  database: Object.freeze({
    host: process.env.DB_HOST ?? 'localhost',
    port: dbPort,
    user: process.env.DB_USER ?? 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'parkflow_db',
  }),
});

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }
  return secret;
}

export function validateRuntimeConfig() {
  getJwtSecret();
  if (config.nodeEnv === 'production') {
    for (const name of ['DB_HOST', 'DB_USER', 'DB_NAME', 'CLIENT_URL']) {
      if (!process.env[name]?.trim()) {
        throw new Error(`${name} must be configured in production.`);
      }
    }
    if (!process.env.DB_PASSWORD) {
      throw new Error('DB_PASSWORD must be configured in production.');
    }
    for (const origin of config.clientUrls) {
      let parsed;
      try { parsed = new URL(origin); } catch { throw new Error('CLIENT_URL must contain valid origin URLs.'); }
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) {
        throw new Error('CLIENT_URL values must be exact HTTP or HTTPS origins without paths.');
      }
    }
  }
}
