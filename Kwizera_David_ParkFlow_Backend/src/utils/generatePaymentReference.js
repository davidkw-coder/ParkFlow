import { randomBytes } from 'node:crypto';

export function generatePaymentReference(now = new Date()) {
  const date = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, '0'),
    String(now.getUTCDate()).padStart(2, '0'),
  ].join('');
  const suffix = randomBytes(8).toString('hex').toUpperCase();
  return `PF-PAY-${date}-${suffix}`;
}

export function getSimulatedMobileMoneyStatus(successRate, randomValue) {
  if (
    !Number.isInteger(successRate)
    || successRate < 0
    || successRate > 100
    || !Number.isInteger(randomValue)
    || randomValue < 0
    || randomValue > 99
  ) {
    throw new RangeError('Simulation rate and random value are out of range.');
  }
  return randomValue < successRate ? 'SUCCESS' : 'FAILED';
}
