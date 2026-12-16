import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { test } from 'node:test';
import mysql from 'mysql2/promise';
import { getTestDatabaseConfig } from '../scripts/testDatabase.js';

const enabled = process.env.RUN_REPORT_DB_TESTS === '1';

test('dashboard, reports, and audit retrieval are scoped and database-driven', {
  skip: !enabled,
  timeout: 120_000,
}, async (t) => {
  const testDatabase = getTestDatabaseConfig('reports');
  const databaseName = testDatabase.database;
  process.env.JWT_SECRET = 'reports-integration-secret-with-at-least-32-bytes';

  const admin = await mysql.createConnection({
    ...testDatabase.connection,
    multipleStatements: true,
  });
  let server;
  let pool;
  let databaseCreated = false;

  try {
    await admin.query("SET time_zone = '+00:00'");
    await admin.query(
      `CREATE DATABASE \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    databaseCreated = true;
    const schema = (await readFile(new URL('../database/parkflow.sql', import.meta.url), 'utf8'))
      .replaceAll('parkflow_db', databaseName);
    await admin.query(schema);
    await admin.query('ALTER TABLE vehicles DROP INDEX idx_vehicles_created_at');
    const vehicleIndexMigration = (
      await readFile(
        new URL('../database/migrations/20261216_dashboard_vehicle_created_at.sql', import.meta.url),
        'utf8',
      )
    ).replaceAll('parkflow_db', databaseName);
    await admin.query(vehicleIndexMigration);

    const { default: app } = await import('../src/app.js');
    pool = (await import('../src/config/db.js')).pool;
    const [[timezone]] = await pool.execute('SELECT @@session.time_zone AS session_timezone');
    assert.equal(timezone.session_timezone, '+00:00');
    const [vehicleIndexes] = await pool.execute(
      `SHOW INDEX FROM vehicles WHERE Key_name = 'idx_vehicles_created_at'`,
    );
    assert.equal(vehicleIndexes.length, 1);
    const { generateAccessToken } = await import('../src/utils/generateToken.js');
    const { recordAuditLog } = await import('../src/utils/auditLog.js');

    const password = 'ReportIntegration123';
    const passwordHash = await bcrypt.hash(password, 10);
    const users = {};
    for (const [key, fullName, email, role, facilityId] of [
      ['owner', 'Report Owner', 'owner@reports.test', 'OWNER', 1],
      ['manager', 'Report Manager', 'manager@reports.test', 'MANAGER', 1],
      ['attendant', 'Report Attendant', 'attendant@reports.test', 'ATTENDANT', 1],
      ['cashier', 'Report Cashier', 'cashier@reports.test', 'CASHIER', 1],
      ['otherCashier', 'Other Facility Cashier', 'other@reports.test', 'CASHIER', 2],
    ]) {
      const [result] = await pool.execute(
        `INSERT INTO users (full_name, email, password_hash, role)
         VALUES (?, ?, ?, ?)`,
        [fullName, email, passwordHash, role],
      );
      users[key] = result.insertId;
      await pool.execute(
        'INSERT INTO facility_users (facility_id, user_id) VALUES (?, ?)',
        [facilityId, result.insertId],
      );
    }

    const tokens = {};
    for (const [key, userKey, facilityIds] of [
      ['owner', 'owner', [1]],
      ['manager', 'manager', [1]],
      ['attendant', 'attendant', [1]],
      ['cashier', 'cashier', [1]],
      ['otherCashier', 'otherCashier', [2]],
    ]) {
      tokens[key] = generateAccessToken({
        id: users[userKey],
        role: ({
          owner: 'OWNER',
          manager: 'MANAGER',
          attendant: 'ATTENDANT',
          cashier: 'CASHIER',
          otherCashier: 'CASHIER',
        })[userKey],
      }, facilityIds);
    }

    await pool.execute(
      `UPDATE vehicles
          SET created_at = '2025-01-01 00:00:00'
        WHERE id IN (1, 2, 3, 4)`,
    );
    const [vehicleResult] = await pool.execute(
      `INSERT INTO vehicles (registration_number, vehicle_type)
       VALUES ('RPT001', 'CAR')`,
    );
    const currentVehicleId = vehicleResult.insertId;

    const [activeResult] = await pool.execute(
      `INSERT INTO parking_sessions
        (ticket_number, vehicle_id, facility_id, slot_id, entry_time, status, registered_by)
       VALUES ('RPT-ACTIVE-001', ?, 1, 1, UTC_TIMESTAMP() - INTERVAL 60 MINUTE, 'ACTIVE', ?)`,
      [currentVehicleId, users.attendant],
    );
    const activeSessionId = activeResult.insertId;
    await pool.execute("UPDATE parking_slots SET status = 'OCCUPIED' WHERE id = 1");

    const [completedOne] = await pool.execute(
      `INSERT INTO parking_sessions
        (ticket_number, vehicle_id, facility_id, slot_id, entry_time, exit_time,
         duration_minutes, parking_fee, status, registered_by, checked_out_by)
       VALUES ('RPT-COMP-001', 1, 1, 2, '2025-01-02 10:00:00',
         '2025-01-02 11:00:00', 60, 10.00, 'COMPLETED', ?, ?)`,
      [users.attendant, users.cashier],
    );
    const [completedTwo] = await pool.execute(
      `INSERT INTO parking_sessions
        (ticket_number, vehicle_id, facility_id, slot_id, entry_time, exit_time,
         duration_minutes, parking_fee, status, registered_by, checked_out_by)
       VALUES ('RPT-COMP-002', 3, 2, 8, '2025-01-03 10:00:00',
         '2025-01-03 12:00:00', 120, 20.00, 'COMPLETED', ?, ?)`,
      [users.attendant, users.otherCashier],
    );
    await pool.execute(
      `INSERT INTO parking_sessions
        (ticket_number, vehicle_id, facility_id, slot_id, entry_time, status, registered_by)
       VALUES ('RPT-CANCEL-001', 4, 1, 3, '2025-01-04 10:00:00', 'CANCELLED', ?)`,
      [users.attendant],
    );

    await pool.execute(
      `INSERT INTO payments
        (parking_session_id, amount, payment_method, payment_reference, status, received_by, paid_at)
       VALUES (?, 10.00, 'CASH', 'RPT-SUCCESS-CASH', 'SUCCESS', ?, UTC_TIMESTAMP())`,
      [completedOne.insertId, users.cashier],
    );
    await pool.execute(
      `INSERT INTO payments
        (parking_session_id, amount, payment_method, payment_reference, status, received_by, paid_at)
       VALUES (?, 20.00, 'MOBILE_MONEY', 'RPT-SUCCESS-MOBILE', 'SUCCESS', ?, '2025-01-03 12:00:00')`,
      [completedTwo.insertId, users.otherCashier],
    );
    await pool.execute(
      `INSERT INTO payments
        (parking_session_id, amount, payment_method, payment_reference, status, received_by)
       VALUES (?, 99.00, 'CASH', 'RPT-PENDING', 'PENDING', ?)`,
      [activeSessionId, users.cashier],
    );
    await pool.execute(
      `INSERT INTO payments
        (parking_session_id, amount, payment_method, payment_reference, status, received_by)
       VALUES (?, 2.00, 'MOBILE_MONEY', 'RPT-FAILED', 'FAILED', ?)`,
      [activeSessionId, users.cashier],
    );

    await recordAuditLog(pool, {
      userId: users.cashier,
      facilityId: 1,
      action: 'REPORT_TEST_FACILITY_ONE',
      description: 'Facility one audit fixture.',
      entityType: 'TEST',
      entityId: 1,
    });
    await recordAuditLog(pool, {
      userId: users.otherCashier,
      facilityId: 2,
      action: 'REPORT_TEST_FACILITY_TWO',
      description: 'Facility two audit fixture.',
      entityType: 'TEST',
      entityId: 2,
    });

    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

    async function request(path, { method = 'GET', token = tokens.owner, body } = {}) {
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

    await t.test('dashboard aggregates all facilities only for OWNER and scopes staff', async () => {
      const ownerDashboard = await request('/dashboard/overview');
      assert.equal(ownerDashboard.status, 200, JSON.stringify(ownerDashboard.body));
      assert.deepEqual(ownerDashboard.body.data.parking, {
        total_slots: 14,
        available_slots: 11,
        occupied_slots: 1,
        maintenance_slots: 2,
        occupancy_percentage: 7.14,
      });
      assert.equal(ownerDashboard.body.data.sessions.active_sessions, 1);
      assert.equal(ownerDashboard.body.data.sessions.vehicles_currently_parked, 1);
      assert.equal(ownerDashboard.body.data.vehicles.registered_today, 1);
      assert.equal(ownerDashboard.body.data.revenue.total_successful_revenue, '30.00');
      assert.equal(ownerDashboard.body.data.revenue.today_successful_revenue, '10.00');
      assert.equal(ownerDashboard.body.data.revenue.this_month_successful_revenue, '10.00');
      assert.equal(ownerDashboard.body.data.revenue.successful_payments, 2);
      assert.equal(ownerDashboard.body.data.revenue.pending_payments, 1);
      assert.equal(ownerDashboard.body.data.revenue.failed_payments, 1);

      const managerDashboard = await request('/dashboard/overview', { token: tokens.manager });
      assert.equal(managerDashboard.status, 200);
      assert.equal(managerDashboard.body.data.parking.total_slots, 7);
      assert.equal(managerDashboard.body.data.revenue.total_successful_revenue, '10.00');
      assert.equal(managerDashboard.body.data.sessions.by_facility.length, 1);
      const attendantDashboard = await request('/dashboard/overview', { token: tokens.attendant });
      assert.equal(attendantDashboard.status, 200);
      assert.equal(attendantDashboard.body.data.parking.total_slots, 7);
      const ownerSecondFacility = await request('/dashboard/overview?facility_id=2');
      assert.equal(ownerSecondFacility.status, 200);
      assert.equal(ownerSecondFacility.body.data.parking.total_slots, 7);
      assert.equal(
        (await request('/dashboard/overview?facility_id=2', { token: tokens.manager })).status,
        403,
      );
      assert.equal((await request('/dashboard/overview?facility_id=999999')).status, 404);
    });

    await t.test('revenue reports apply UTC date and payment-method filters without duplicates', async () => {
      const dateReport = await request(
        '/reports/revenue?start_date=2025-01-03&end_date=2025-01-03',
      );
      assert.equal(dateReport.status, 200, JSON.stringify(dateReport.body));
      assert.equal(dateReport.body.data.total_successful_revenue, '20.00');
      assert.equal(dateReport.body.data.successful_payment_count, 1);
      assert.equal(dateReport.body.data.by_payment_method[0].payment_method, 'MOBILE_MONEY');
      assert.equal(dateReport.body.data.by_facility[0].facility_id, 2);

      const methodReport = await request(
        '/reports/revenue?start_date=2025-01-03&end_date=2025-01-03&payment_method=CASH',
      );
      assert.equal(methodReport.status, 200);
      assert.equal(methodReport.body.data.total_successful_revenue, '0.00');
      assert.deepEqual(methodReport.body.data.by_date, []);
      assert.equal(
        (await request('/reports/revenue?facility_id=2', { token: tokens.manager })).status,
        403,
      );
    });

    await t.test('session reports filter statuses, dates, and paginate details', async () => {
      const sessions = await request(
        '/reports/sessions?facility_id=1&start_date=2025-01-02&end_date=2025-01-04&limit=1',
        { token: tokens.manager },
      );
      assert.equal(sessions.status, 200, JSON.stringify(sessions.body));
      assert.equal(sessions.body.data.total_sessions, 2);
      assert.equal(sessions.body.data.status_counts.completed, 1);
      assert.equal(sessions.body.data.status_counts.cancelled, 1);
      assert.equal(sessions.body.data.total_duration_minutes, 60);
      assert.equal(sessions.body.data.pagination.total_pages, 2);
      assert.equal(sessions.body.data.items.length, 1);

      const filtered = await request(
        '/reports/sessions?facility_id=1&start_date=2025-01-02&end_date=2025-01-04&status=COMPLETED&vehicle_type=CAR',
        { token: tokens.manager },
      );
      assert.equal(filtered.status, 200);
      assert.equal(filtered.body.data.total_sessions, 1);
      assert.equal(filtered.body.data.items[0].ticket_number, 'RPT-COMP-001');
    });

    await t.test('vehicle reports use vehicle registration timestamps and current occupancy is explicit', async () => {
      const today = new Date().toISOString().slice(0, 10);
      const vehicles = await request(
        `/reports/vehicles?facility_id=1&start_date=${today}&end_date=${today}&vehicle_type=CAR`,
        { token: tokens.manager },
      );
      assert.equal(vehicles.status, 200, JSON.stringify(vehicles.body));
      assert.equal(vehicles.body.data.total_registrations, 1);
      assert.equal(vehicles.body.data.items[0].registration_number, 'RPT001');
      assert.match(vehicles.body.data.items[0].registered_at, /Z$/);

      const occupancy = await request(
        '/reports/occupancy?facility_id=1&start_date=2025-01-01&end_date=2025-01-31',
        { token: tokens.manager },
      );
      assert.equal(occupancy.status, 200);
      assert.equal(occupancy.body.data.current_snapshot, true);
      assert.equal(occupancy.body.data.historical_data_available, false);
      assert.equal(occupancy.body.data.requested_period.applied, false);
      assert.equal(occupancy.body.data.total_slots, 7);
      assert.equal(occupancy.body.data.occupied_slots, 1);
    });

    await t.test('audit retrieval includes login outcomes and never crosses facility scope', async () => {
      const facilityUpdate = await request('/facilities/1', {
        method: 'PUT',
        body: { description: 'Updated by report integration test.' },
      });
      assert.equal(facilityUpdate.status, 200, JSON.stringify(facilityUpdate.body));
      const slotMaintenance = await request('/slots/5/status', {
        method: 'PATCH',
        token: tokens.manager,
        body: { status: 'MAINTENANCE' },
      });
      assert.equal(slotMaintenance.status, 200, JSON.stringify(slotMaintenance.body));
      const slotAvailable = await request('/slots/5/status', {
        method: 'PATCH',
        token: tokens.manager,
        body: { status: 'AVAILABLE' },
      });
      assert.equal(slotAvailable.status, 200, JSON.stringify(slotAvailable.body));

      const ownerLogin = await request('/auth/login', {
        method: 'POST',
        token: null,
        body: { email: 'owner@reports.test', password },
      });
      assert.equal(ownerLogin.status, 200);
      const failedLogin = await request('/auth/login', {
        method: 'POST',
        token: null,
        body: { email: 'unknown@reports.test', password: 'InvalidPassword123' },
      });
      assert.equal(failedLogin.status, 401);

      const ownerLogs = await request('/audit-logs?limit=100');
      assert.equal(ownerLogs.status, 200, JSON.stringify(ownerLogs.body));
      assert.equal(
        ownerLogs.body.data.items.some((item) => item.action === 'LOGIN_SUCCESS'),
        true,
      );
      assert.equal(
        ownerLogs.body.data.items.some(
          (item) => item.action === 'LOGIN_FAILED' && item.user_id === null,
        ),
        true,
      );
      assert.equal(
        ownerLogs.body.data.items.some((item) => item.action === 'REPORT_TEST_FACILITY_TWO'),
        true,
      );
      assert.equal(
        ownerLogs.body.data.items.some((item) => item.action === 'FACILITY_UPDATED'),
        true,
      );
      assert.equal(
        ownerLogs.body.data.items.filter(
          (item) => item.action === 'PARKING_SLOT_STATUS_CHANGED',
        ).length >= 2,
        true,
      );
      assert.equal(
        ownerLogs.body.data.items.some((item) => (
          item.description ?? ''
        ).includes('InvalidPassword123')),
        false,
      );

      const staffLogs = await request('/audit-logs?limit=100', { token: tokens.cashier });
      assert.equal(staffLogs.status, 200);
      assert.equal(
        staffLogs.body.data.items.every((item) => item.facility_id === 1),
        true,
      );
      assert.equal(
        staffLogs.body.data.items.some((item) => item.action === 'REPORT_TEST_FACILITY_TWO'),
        false,
      );
      assert.equal(
        (await request('/audit-logs?facility_id=2', { token: tokens.manager })).status,
        403,
      );

      const filteredLogs = await request(`/audit-logs?facility_id=1&user_id=${users.cashier}&limit=1`, {
        token: tokens.manager,
      });
      assert.equal(filteredLogs.status, 200);
      assert.equal(filteredLogs.body.data.pagination.limit, 1);
      assert.equal(filteredLogs.body.data.items[0].user_name, 'Report Cashier');
    });

    await t.test('invalid date ranges are rejected before query execution', async () => {
      for (const path of [
        '/reports/revenue?start_date=2025-02-01&end_date=2025-01-01',
        '/reports/sessions?start_date=2025-02-01&end_date=2025-01-01',
        '/reports/vehicles?start_date=2025-02-01&end_date=2025-01-01',
        '/reports/occupancy?start_date=2025-02-01&end_date=2025-01-01',
        '/audit-logs?start_date=2025-02-01&end_date=2025-01-01',
      ]) {
        assert.equal((await request(path)).status, 400, path);
      }
      assert.equal((await request('/reports/revenue?start_date=2025-02-30')).status, 400);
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
