import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import newman from 'newman';
import { getTestDatabaseConfig } from './testDatabase.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to run Postman collections with NODE_ENV=production.');
}

const thisDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(thisDir, '..');
const testDatabase = getTestDatabaseConfig('postman');
const databaseName = testDatabase.database;
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'parkflow-isolated-postman-test-secret-32-bytes';
process.env.PARKING_CURRENCY = 'USD';
process.env.SIMULATED_MOBILE_MONEY_SUCCESS_RATE = '90';

let admin;
let pool;
let appServer;
let databaseCreated = false;
let totalRequests = 0;
let passedRequests = 0;
let failedRequests = 0;
let passedAssertions = 0;
let failedAssertions = 0;

const collectionFiles = [
  'ParkFlow_Authentication.postman_collection.json',
  'ParkFlow_Facilities_Slots.postman_collection.json',
  'ParkFlow_Vehicle_Registration_Sessions.postman_collection.json',
  'ParkFlow_Payments_Checkout.postman_collection.json',
  'ParkFlow_Dashboard_Reports_Audit.postman_collection.json',
].filter((filename) => !process.env.POSTMAN_ONLY || filename.includes(process.env.POSTMAN_ONLY));

function runCollection(collection, environment) {
  return new Promise((resolve) => {
    newman.run({
      collection,
      environment: {
        name: 'ParkFlow isolated Postman run',
        values: Object.entries(environment).map(([key, value]) => ({
          key,
          value: String(value),
          type: 'default',
          enabled: true,
        })),
      },
      reporters: ['cli'],
      color: 'off',
      timeoutRequest: 10_000,
      timeoutScript: 5_000,
    }, (error, summary) => resolve({ error, summary }));
  });
}

try {
  admin = await mysql.createConnection({
    ...testDatabase.connection,
    multipleStatements: true,
  });
  await admin.query('SELECT 1');
  await admin.query(`CREATE DATABASE \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  databaseCreated = true;
  const schema = (await readFile(path.join(rootDir, 'database/parkflow.sql'), 'utf8'))
    .replaceAll('parkflow_db', databaseName);
  await admin.query(schema);

  const { pool: databasePool } = await import('../src/config/db.js');
  pool = databasePool;
  const passwordByRole = new Map([
    ['owner', 'PostmanOwner123'],
    ['manager', 'PostmanManager123'],
    ['cashier', 'PostmanCashier123'],
    ['attendant', 'PostmanAttendant123'],
    ['outsideAttendant', 'PostmanOutside123'],
    ['inactive', 'PostmanInactive123'],
  ]);
  const passwordHashes = new Map();
  for (const [name, password] of passwordByRole) {
    passwordHashes.set(name, await bcrypt.hash(password, 12));
  }

  const actorDefinitions = [
    ['owner', 'Postman Owner', 'owner@postman.test', 'OWNER', true, 1],
    ['manager', 'Postman Manager', 'manager@postman.test', 'MANAGER', true, 1],
    ['cashier', 'Postman Cashier', 'cashier@postman.test', 'CASHIER', true, 1],
    ['attendant', 'Postman Attendant', 'attendant@postman.test', 'ATTENDANT', true, 1],
    ['outsideAttendant', 'Outside Attendant', 'outside@postman.test', 'ATTENDANT', true, 2],
    ['inactive', 'Inactive User', 'inactive@postman.test', 'CASHIER', false, 1],
  ];
  const actors = {};
  for (const [key, name, email, role, active, facilityId] of actorDefinitions) {
    const [result] = await pool.execute(
      `INSERT INTO users (full_name, email, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, ?)`,
      [name, email, passwordHashes.get(key), role, active],
    );
    actors[key] = { id: result.insertId, email, role, facilityId };
    await pool.execute(
      'INSERT INTO facility_users (facility_id, user_id) VALUES (?, ?)',
      [facilityId, result.insertId],
    );
  }

  const { generateAccessToken } = await import('../src/utils/generateToken.js');
  const token = (key) => generateAccessToken(actors[key], [actors[key].facilityId]);

  const sessionIds = {};
  const sessionFixtures = [
    ['cash', 1, 5, 'PM-CASH-001', 5.00],
    ['mobile', 2, 6, 'PM-MOBILE-001', 2.50],
    ['pending', 3, 7, 'PM-PENDING-001', 7.00],
    ['void', 4, 1, 'PM-VOID-001', 5.00],
  ];
  for (const [key, vehicleId, slotId, ticket, amount] of sessionFixtures) {
    const [session] = await pool.execute(
      `INSERT INTO parking_sessions
        (ticket_number, vehicle_id, facility_id, slot_id, entry_time, status, registered_by)
       VALUES (?, ?, 1, ?, UTC_TIMESTAMP() - INTERVAL 125 MINUTE, 'ACTIVE', ?)`,
      [ticket, vehicleId, slotId, actors.attendant.id],
    );
    sessionIds[key] = session.insertId;
    await pool.execute("UPDATE parking_slots SET status = 'OCCUPIED' WHERE id = ?", [slotId]);
    if (key === 'pending' || key === 'void') {
      await pool.execute(
        `INSERT INTO payments
          (parking_session_id, amount, payment_method, payment_reference, status, received_by)
         VALUES (?, ?, 'CASH', ?, 'PENDING', ?)`,
        [session.insertId, amount, `PM-${key.toUpperCase()}-${session.insertId}`, actors.cashier.id],
      );
    }
  }
  const [[pendingPayment]] = await pool.execute(
    "SELECT id FROM payments WHERE payment_reference LIKE 'PM-PENDING-%' LIMIT 1",
  );
  const [[voidPayment]] = await pool.execute(
    "SELECT id FROM payments WHERE payment_reference LIKE 'PM-VOID-%' LIMIT 1",
  );

  const environment = {
    baseUrl: '',
    ownerEmail: actors.owner.email,
    ownerPassword: passwordByRole.get('owner'),
    managerEmail: actors.manager.email,
    managerPassword: passwordByRole.get('manager'),
    cashierEmail: actors.cashier.email,
    cashierPassword: passwordByRole.get('cashier'),
    inactiveEmail: actors.inactive.email,
    inactivePassword: passwordByRole.get('inactive'),
    ownerToken: token('owner'),
    managerToken: token('manager'),
    cashierToken: token('cashier'),
    attendantToken: token('attendant'),
    token: token('attendant'),
    unauthorizedToken: token('outsideAttendant'),
    unauthorizedFacilityId: 2,
    unassignedFacilityId: 2,
    unauthorizedSlotId: 8,
    facilityId: 1,
    cashierFacilityId: 1,
    userId: actors.owner.id,
    slotId: 2,
    occupiedSlotId: 2,
    duplicateSlotId: 3,
    maintenanceSlotId: 4,
    invalidFacilityId: '18446744073709551615',
    invalidSlotId: '18446744073709551615',
    registrationNumber: 'RAB123A',
    rollbackRegistration: 'TRG987X',
    newFacilityName: `Postman Test ${Date.now()}`,
    slotNumber: 'PM-01',
    updatedSlotNumber: 'PM-02',
    cashSessionId: sessionIds.cash,
    mobileSessionId: sessionIds.mobile,
    invalidSessionId: 999999999,
    pendingPaymentId: pendingPayment.id,
    voidPaymentId: voidPayment.id,
    cashAmount: '5.00',
    mobileAmount: '2.50',
    fromDate: '2000-01-01',
    toDate: '2099-12-31',
    startDate: '2020-01-01',
    endDate: '2099-12-31',
  };

  const { default: app } = await import('../src/app.js');
  appServer = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    appServer.once('listening', resolve);
    appServer.once('error', reject);
  });
  environment.baseUrl = `http://127.0.0.1:${appServer.address().port}/api`;
  const health = await fetch(`${environment.baseUrl.replace('/api', '')}/api/health`);
  if (health.status !== 200) throw new Error(`Isolated API health check returned HTTP ${health.status}.`);

  let hasFailures = false;
  for (const filename of collectionFiles) {
    const collection = JSON.parse(await readFile(path.join(rootDir, 'docs', filename), 'utf8'));
    const runEnvironment = { ...environment };
    if (filename.includes('Facilities_Slots')) runEnvironment.slotNumber = 'PM-01';
    if (filename.includes('Vehicle_Registration_Sessions')) runEnvironment.slotNumber = 'PM-02';
    collection.variable ??= [];
    for (const [key, value] of Object.entries(runEnvironment)) {
      const existing = collection.variable.find((variable) => variable.key === key);
      if (existing) existing.value = String(value);
      else collection.variable.push({ key, value: String(value), type: 'string' });
    }
    const { error, summary } = await runCollection(collection, runEnvironment);
    if (error) {
      hasFailures = true;
      console.error(`${filename}: Newman runner error: ${error.message}`);
      continue;
    }
    const stats = summary.run.stats;
    const requestStats = stats.requests;
    const assertionStats = stats.assertions;
    totalRequests += requestStats.total;
    passedRequests += requestStats.total - requestStats.failed;
    failedRequests += requestStats.failed;
    passedAssertions += assertionStats.total - assertionStats.failed;
    failedAssertions += assertionStats.failed;
    console.log(`${filename}: ${requestStats.total - requestStats.failed}/${requestStats.total} requests passed; ${assertionStats.total - assertionStats.failed}/${assertionStats.total} assertions passed.`);
    if (summary.run.failures.length > 0) {
      hasFailures = true;
      console.error(`${filename} assertion/script failures:`);
      for (const failure of summary.run.failures) {
        console.error(`- ${failure.source?.name ?? 'request'}: ${failure.error?.message ?? 'Newman failure'}`);
      }
    }
  }

  console.log(`Postman totals: ${passedRequests}/${totalRequests} requests; ${passedAssertions}/${passedAssertions + failedAssertions} assertions; ${failedRequests} failed requests; ${failedAssertions} failed assertions.`);
  if (hasFailures) process.exitCode = 1;
} finally {
  if (appServer) await new Promise((resolve) => appServer.close(resolve));
  if (pool) await pool.end();
  if (admin) {
    try {
      if (databaseCreated) await admin.query(`DROP DATABASE \`${databaseName}\``);
    } finally {
      await admin.end();
    }
  }
}
