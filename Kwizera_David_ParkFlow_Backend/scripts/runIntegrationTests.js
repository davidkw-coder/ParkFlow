import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import mysql from 'mysql2/promise';

if (
  process.env.TEST_DB_NAME !== 'parkflow_test_db'
  || !process.env.TEST_DB_HOST?.trim()
  || !process.env.TEST_DB_USER?.trim()
) {
  console.error('Configure TEST_DB_HOST, TEST_DB_PORT, TEST_DB_USER, TEST_DB_PASSWORD, and TEST_DB_NAME=parkflow_test_db first.');
  process.exit(2);
}

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to run integration tests with NODE_ENV=production.');
  process.exit(2);
}

let connection;
try {
  connection = await mysql.createConnection({
    host: process.env.TEST_DB_HOST,
    port: Number(process.env.TEST_DB_PORT ?? 3306),
    user: process.env.TEST_DB_USER,
    password: process.env.TEST_DB_PASSWORD ?? '',
    connectTimeout: 5000,
  });
  await connection.query('SELECT 1');
  console.log('Isolated MySQL test server is reachable.');
} catch (error) {
  console.error(`Cannot reach configured isolated test database server (${error.code ?? 'connection error'}).`);
  console.error('Check that MySQL is running and TEST_DB_* points to the disposable test account/server.');
  process.exit(2);
} finally {
  if (connection) await connection.end();
}

for (const successRate of ['100', '0']) {
  console.log(`Running isolated MySQL integration suites with simulated Mobile Money success rate ${successRate}%.`);
  const result = spawnSync(process.execPath, [
    '--test',
    'test/payments.integration.test.js',
    'test/reports.integration.test.js',
  ], {
    stdio: 'inherit',
    env: {
      ...process.env,
      RUN_PAYMENT_DB_TESTS: '1',
      RUN_REPORT_DB_TESTS: '1',
      SIMULATED_MOBILE_MONEY_SUCCESS_RATE: successRate,
    },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
