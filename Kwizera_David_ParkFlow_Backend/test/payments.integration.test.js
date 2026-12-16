import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { getTestDatabaseConfig } from '../scripts/testDatabase.js';

const enabled = process.env.RUN_PAYMENT_DB_TESTS === '1';

test('checkout and payments work transactionally against an isolated MySQL schema', {
  skip: !enabled,
  timeout: 120_000,
}, async (t) => {
  const testDatabase = getTestDatabaseConfig('payments');
  const databaseName = testDatabase.database;
  process.env.JWT_SECRET = 'payment-integration-secret-with-at-least-32-bytes';
  process.env.PARKING_CURRENCY = 'USD';
  if (process.env.SIMULATED_MOBILE_MONEY_SUCCESS_RATE === undefined) {
    process.env.SIMULATED_MOBILE_MONEY_SUCCESS_RATE = '100';
  }

  const { config } = await import('../src/config/env.js');
  const admin = await mysql.createConnection({
    ...testDatabase.connection,
    multipleStatements: true,
  });
  let server;
  let pool;
  let cashTestData;
  let databaseCreated = false;

  try {
    await admin.query(
      `CREATE DATABASE \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    databaseCreated = true;
    const schema = (await readFile(new URL('../database/parkflow.sql', import.meta.url), 'utf8'))
      .replaceAll('parkflow_db', databaseName);
    await admin.query(schema);

    const { default: app } = await import('../src/app.js');
    pool = (await import('../src/config/db.js')).pool;
    const { generateAccessToken } = await import('../src/utils/generateToken.js');
    assert.ok(
      [0, 100].includes(config.simulatedMobileMoneySuccessRate),
      'Run integration tests with SIMULATED_MOBILE_MONEY_SUCCESS_RATE set to 0 or 100.',
    );
    const passwordHash = await bcrypt.hash('PaymentIntegration123', 10);
    const users = {};
    for (const [key, fullName, email, role, facilityId] of [
      ['attendant', 'Payment Attendant', 'attendant@payment.test', 'ATTENDANT', 1],
      ['cashier', 'Payment Cashier', 'cashier@payment.test', 'CASHIER', 1],
      ['manager', 'Payment Manager', 'manager@payment.test', 'MANAGER', 1],
      ['otherCashier', 'Other Facility Cashier', 'other@payment.test', 'CASHIER', 2],
    ]) {
      const [result] = await pool.execute(
        'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)',
        [fullName, email, passwordHash, role],
      );
      users[key] = result.insertId;
      await pool.execute(
        'INSERT INTO facility_users (facility_id, user_id) VALUES (?, ?)',
        [facilityId, result.insertId],
      );
    }

    const tokens = {
      attendant: generateAccessToken({ id: users.attendant, role: 'ATTENDANT' }, [1]),
      cashier: generateAccessToken({ id: users.cashier, role: 'CASHIER' }, [1]),
      manager: generateAccessToken({ id: users.manager, role: 'MANAGER' }, [1]),
      otherCashier: generateAccessToken({ id: users.otherCashier, role: 'CASHIER' }, [2]),
    };
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    async function request(path, { method = 'GET', token = tokens.cashier, body } = {}) {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: response.status, body: await response.json() };
    }

    async function createSession(registrationNumber, slotId) {
      const result = await request('/vehicles', {
        method: 'POST',
        token: tokens.attendant,
        body: {
          registration_number: registrationNumber,
          vehicle_type: 'CAR',
          facility_id: 1,
          slot_id: slotId,
        },
      });
      assert.equal(result.status, 201, JSON.stringify(result.body));
      await pool.execute(
        'UPDATE parking_sessions SET entry_time = UTC_TIMESTAMP() - INTERVAL 125 MINUTE WHERE id = ?',
        [result.body.data.session.id],
      );
      return result.body.data;
    }

    await t.test('database-backed login succeeds, invalid credentials fail, and protected routes enforce JWTs', async () => {
      const login = await request('/auth/login', {
        method: 'POST',
        token: null,
        body: { email: 'cashier@payment.test', password: 'PaymentIntegration123' },
      });
      assert.equal(login.status, 200, JSON.stringify(login.body));
      assert.ok(login.body.data.accessToken);
      assert.equal((await request('/auth/me', { token: login.body.data.accessToken })).status, 200);

      const invalidLogin = await request('/auth/login', {
        method: 'POST',
        token: null,
        body: { email: 'cashier@payment.test', password: 'WrongPassword123' },
      });
      assert.equal(invalidLogin.status, 401);
      assert.equal((await request('/auth/me', { token: null })).status, 401);
      assert.equal((await request('/auth/me', { token: 'not.a.jwt' })).status, 401);
      assert.equal((await request('/facilities', { token: tokens.attendant })).status, 200);
    });

    await t.test('checkout calculates the fee without completing or releasing the session', async () => {
      const entry = await createSession('PAYCASH01', 1);
      const checkout = await request(`/sessions/${entry.session.id}/checkout`, {
        method: 'POST',
      });
      assert.equal(checkout.status, 200, JSON.stringify(checkout.body));
      assert.equal(checkout.body.data.parking_fee, '5.00');
      assert.equal(checkout.body.data.currency, 'USD');
      assert.equal(checkout.body.data.duration_minutes >= 125, true);
      const session = await request(`/sessions/${entry.session.id}`);
      const slot = await request('/slots/1');
      assert.equal(session.body.data.status, 'ACTIVE');
      assert.equal(slot.body.data.status, 'OCCUPIED');
      assert.equal((await request(`/sessions/${entry.session.id}/checkout`, {
        token: tokens.attendant,
        method: 'POST',
      })).status, 403);
      entry.payment = await request('/payments', {
        method: 'POST',
        body: { session_id: entry.session.id, amount: '5.00', method: 'CASH' },
      });
      assert.equal(entry.payment.status, 201, JSON.stringify(entry.payment.body));
      assert.equal(entry.payment.body.data.payment.status, 'SUCCESS');
      assert.equal(entry.payment.body.data.session.status, 'COMPLETED');
      assert.equal(entry.payment.body.data.slot.status, 'AVAILABLE');
      entry.paymentId = entry.payment.body.data.payment.id;
      entry.sessionId = entry.session.id;
      entry.slotId = 1;
      cashTestData = entry;
    });

    await t.test('cash receipts, payment lists, and duplicate completion are scoped', async () => {
      const entry = cashTestData;
      const duplicate = await request('/payments', {
        method: 'POST',
        body: { session_id: entry.sessionId, amount: '5.00', method: 'CASH' },
      });
      assert.equal(duplicate.status, 409);

      const payment = await request(`/payments/${entry.paymentId}`);
      assert.equal(payment.status, 200);
      assert.equal(payment.body.data.payment_reference, entry.payment.body.data.payment.payment_reference);

      const receipt = await request(`/payments/${entry.paymentId}/receipt`);
      assert.equal(receipt.status, 200);
      assert.equal(receipt.body.data.parking_ticket_number, entry.session.ticket_number);
      assert.equal(receipt.body.data.payment_status, 'SUCCESS');

      const list = await request('/payments?facility_id=1&method=CASH&status=SUCCESS&limit=5');
      assert.equal(list.status, 200, JSON.stringify(list.body));
      assert.equal(list.body.data.items.some((item) => item.id === entry.paymentId), true);
      assert.equal(list.body.data.pagination.total >= 1, true);
      assert.equal((await request(`/payments/${entry.paymentId}`, {
        token: tokens.otherCashier,
      })).status, 404);
      assert.equal((await request('/payments?facility_id=2')).status, 403);
    });

    await t.test('Mobile Money outcome is controlled by the server configuration', async () => {
      const entry = await createSession('PAYMOBILE01', 1);
      const mobile = await request('/payments', {
        method: 'POST',
        body: { session_id: entry.session.id, amount: '5.00', method: 'MOBILE_MONEY' },
      });
      assert.equal(mobile.status, 201, JSON.stringify(mobile.body));
      const expectedStatus = config.simulatedMobileMoneySuccessRate === 0 ? 'FAILED' : 'SUCCESS';
      assert.equal(mobile.body.data.payment.status, expectedStatus);
      const session = await request(`/sessions/${entry.session.id}`);
      const slot = await request('/slots/1');
      if (expectedStatus === 'SUCCESS') {
        assert.equal(session.body.data.status, 'COMPLETED');
        assert.equal(slot.body.data.status, 'AVAILABLE');
        assert.equal((await request(`/payments/${mobile.body.data.payment.id}/receipt`)).status, 200);
      } else {
        assert.equal(session.body.data.status, 'ACTIVE');
        assert.equal(slot.body.data.status, 'OCCUPIED');
        assert.equal((await request(`/payments/${mobile.body.data.payment.id}/receipt`)).status, 409);
      }
    });

    await t.test('invalid amounts and methods do not create payment attempts', async () => {
      const entry = await createSession('PAYINVALID01', 2);
      const underpayment = await request('/payments', {
        method: 'POST',
        body: { session_id: entry.session.id, amount: '4.99', method: 'CASH' },
      });
      assert.equal(underpayment.status, 400);
      const invalidMethod = await request('/payments', {
        method: 'POST',
        body: { session_id: entry.session.id, amount: '5.00', method: 'CARD' },
      });
      assert.equal(invalidMethod.status, 400);
      const [[paymentCount]] = await pool.execute(
        'SELECT COUNT(*) AS count FROM payments WHERE parking_session_id = ?',
        [entry.session.id],
      );
      const session = await request(`/sessions/${entry.session.id}`);
      const slot = await request('/slots/2');
      assert.equal(Number(paymentCount.count), 0);
      assert.equal(session.body.data.status, 'ACTIVE');
      assert.equal(slot.body.data.status, 'OCCUPIED');
    });

    await t.test('authorized managers can confirm or void only pending attempts', async () => {
      const confirmEntry = await createSession('PAYCONFIRM01', 3);
      const [pendingConfirm] = await pool.execute(
        `INSERT INTO payments
          (parking_session_id, amount, payment_method, payment_reference, status, received_by)
         VALUES (?, '5.00', 'CASH', 'PENDING-CONFIRM-TEST', 'PENDING', ?)`,
        [confirmEntry.session.id, users.cashier],
      );
      const confirmed = await request(`/payments/${pendingConfirm.insertId}/confirm`, {
        method: 'POST',
        token: tokens.manager,
      });
      assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
      assert.equal(confirmed.body.data.payment.status, 'SUCCESS');
      assert.equal(confirmed.body.data.session.status, 'COMPLETED');
      assert.equal(confirmed.body.data.slot.status, 'AVAILABLE');
      assert.equal((await request(`/payments/${pendingConfirm.insertId}/confirm`, {
        method: 'POST',
        token: tokens.cashier,
      })).status, 403);

      const voidEntry = await createSession('PAYVOID01', 3);
      const [pendingVoid] = await pool.execute(
        `INSERT INTO payments
          (parking_session_id, amount, payment_method, payment_reference, status, received_by)
         VALUES (?, '5.00', 'CASH', 'PENDING-VOID-TEST', 'PENDING', ?)`,
        [voidEntry.session.id, users.cashier],
      );
      const voided = await request(`/payments/${pendingVoid.insertId}/void`, {
        method: 'POST',
        token: tokens.manager,
      });
      assert.equal(voided.status, 200, JSON.stringify(voided.body));
      assert.equal(voided.body.data.payment.status, 'VOIDED');
      assert.equal(voided.body.data.session.status, 'ACTIVE');
      assert.equal(voided.body.data.slot.status, 'OCCUPIED');
    });

    await t.test('audit events are persisted with responsible users and facility', async () => {
      const [[auditCount]] = await pool.execute(
        `SELECT COUNT(*) AS count
           FROM audit_logs
          WHERE facility_id = 1
            AND action IN (
              'CHECKOUT_CALCULATED',
              'VEHICLE_REGISTERED',
              'PARKING_SESSION_CREATED',
              'PARKING_SLOT_OCCUPIED',
              'CASH_PAYMENT_SUCCEEDED',
              'MOBILE_MONEY_PAYMENT_SUCCESS',
              'MOBILE_MONEY_PAYMENT_FAILED',
              'PAYMENT_CONFIRMED',
              'PAYMENT_VOIDED',
              'PARKING_SESSION_COMPLETED',
              'PARKING_SLOT_RELEASED'
            )`,
      );
      assert.equal(Number(auditCount.count) >= 6, true);
    });
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (pool) {
      await pool.end();
    }
    try {
      if (databaseCreated) await admin.query(`DROP DATABASE \`${databaseName}\``);
    } finally {
      await admin.end();
    }
  }
});
