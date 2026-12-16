import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { config } from '../config/env.js';

const dummyPasswordHash = bcrypt.hash(
  `Aa1${randomBytes(32).toString('hex')}`,
  config.bcryptSaltRounds,
);

export function isStrongPassword(password) {
  return typeof password === 'string'
    && Buffer.byteLength(password, 'utf8') <= 72
    && password.length >= 12
    && /[a-z]/.test(password)
    && /[A-Z]/.test(password)
    && /\d/.test(password);
}

export function hashPassword(password) {
  if (!isStrongPassword(password)) {
    throw new Error('Password does not meet the minimum strength requirements.');
  }
  return bcrypt.hash(password, config.bcryptSaltRounds);
}

export function verifyPassword(password, passwordHash) {
  return dummyPasswordHash.then((dummyHash) => (
    bcrypt.compare(password, passwordHash ?? dummyHash)
  ));
}
