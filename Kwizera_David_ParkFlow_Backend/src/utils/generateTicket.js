import { randomBytes } from 'node:crypto';

export function generateTicketNumber(now = new Date()) {
  const date = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, '0'),
    String(now.getUTCDate()).padStart(2, '0'),
  ].join('');
  const suffix = randomBytes(6).toString('hex').toUpperCase();
  return `PF-${date}-${suffix}`;
}
