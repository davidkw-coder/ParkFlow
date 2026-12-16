import 'dotenv/config';

const port = Number(process.env.PORT ?? 5000);
const dbPort = Number(process.env.DB_PORT ?? 3306);
const bcryptSaltRounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 12);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port.');
}

if (!Number.isInteger(dbPort) || dbPort < 1 || dbPort > 65535) {
  throw new Error('DB_PORT must be a valid TCP port.');
}

if (!Number.isInteger(bcryptSaltRounds) || bcryptSaltRounds < 10 || bcryptSaltRounds > 14) {
  throw new Error('BCRYPT_SALT_ROUNDS must be an integer from 10 to 14.');
}

export const config = Object.freeze({
  port,
  nodeEnv: process.env.NODE_ENV ?? 'development',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '1h',
  bcryptSaltRounds,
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
}
