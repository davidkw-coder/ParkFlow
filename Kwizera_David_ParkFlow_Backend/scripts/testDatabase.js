import 'dotenv/config';

export function getTestDatabaseConfig(purpose) {
  if (process.env.TEST_DB_NAME !== 'parkflow_test_db') {
    throw new Error('Set TEST_DB_NAME=parkflow_test_db before running MySQL integration tests.');
  }
  if (!process.env.TEST_DB_HOST?.trim() || !process.env.TEST_DB_USER?.trim()) {
    throw new Error('Set TEST_DB_HOST and TEST_DB_USER for the isolated integration-test server.');
  }

  const port = Number(process.env.TEST_DB_PORT ?? 3306);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('TEST_DB_PORT must be a valid TCP port.');
  }

  const database = `parkflow_test_db_${purpose}_${process.pid}`;
  const connection = {
    host: process.env.TEST_DB_HOST,
    port,
    user: process.env.TEST_DB_USER,
    password: process.env.TEST_DB_PASSWORD ?? '',
    connectTimeout: 5000,
  };

  process.env.DB_HOST = connection.host;
  process.env.DB_PORT = String(connection.port);
  process.env.DB_USER = connection.user;
  process.env.DB_PASSWORD = connection.password;
  process.env.DB_NAME = database;

  return { connection, database };
}
