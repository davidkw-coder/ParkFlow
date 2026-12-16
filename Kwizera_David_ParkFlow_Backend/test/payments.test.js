import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateParkingFee,
  formatCents,
  parseMoneyToCents,
} from '../src/utils/calculateParkingFee.js';
import {
  generatePaymentReference,
  getSimulatedMobileMoneyStatus,
} from '../src/utils/generatePaymentReference.js';

test('grace period covers the whole stay and produces a zero fee', () => {
  const result = calculateParkingFee({
    durationSeconds: 9 * 60,
    hourlyRate: '2.50',
    minimumCharge: '2.50',
    gracePeriodMinutes: 10,
    maximumDailyCharge: '20.00',
  });
  assert.deepEqual(result, { durationMinutes: 9, parkingFee: '0.00' });
});

test('started billable hours apply the grace period once', () => {
  const result = calculateParkingFee({
    durationSeconds: 71 * 60,
    hourlyRate: '2.50',
    minimumCharge: '2.50',
    gracePeriodMinutes: 10,
    maximumDailyCharge: '20.00',
  });
  assert.deepEqual(result, { durationMinutes: 71, parkingFee: '5.00' });
});

test('minimum charge applies after hourly calculation and daily caps apply per 24-hour block', () => {
  const minimum = calculateParkingFee({
    durationSeconds: 11 * 60,
    hourlyRate: '1.25',
    minimumCharge: '2.50',
    gracePeriodMinutes: 10,
    maximumDailyCharge: '20.00',
  });
  const capped = calculateParkingFee({
    durationSeconds: 25 * 60 * 60 + 10 * 60,
    hourlyRate: '2.50',
    minimumCharge: '2.50',
    gracePeriodMinutes: 10,
    maximumDailyCharge: '20.00',
  });
  assert.equal(minimum.parkingFee, '2.50');
  assert.equal(capped.parkingFee, '22.50');
});

test('money parsing uses integer cents and rejects excessive precision', () => {
  assert.equal(parseMoneyToCents(2000), 200000n);
  assert.equal(parseMoneyToCents('2000.05'), 200005n);
  assert.equal(parseMoneyToCents('1.005'), null);
  assert.equal(parseMoneyToCents('-1.00'), null);
  assert.equal(parseMoneyToCents('1e3'), null);
  assert.equal(formatCents(200005n), '2000.05');
});

test('payment references are unique-format candidates with a UTC date', () => {
  assert.match(
    generatePaymentReference(new Date('2026-12-16T07:30:00.000Z')),
    /^PF-PAY-20261216-[A-F0-9]{16}$/,
  );
});

test('simulated Mobile Money outcomes are generated server-side from the configured rate', () => {
  assert.equal(getSimulatedMobileMoneyStatus(100, 99), 'SUCCESS');
  assert.equal(getSimulatedMobileMoneyStatus(0, 0), 'FAILED');
  assert.equal(getSimulatedMobileMoneyStatus(90, 90), 'FAILED');
  assert.equal(getSimulatedMobileMoneyStatus(90, 89), 'SUCCESS');
});
