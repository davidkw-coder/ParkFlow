import app from './app.js';
import { config, validateRuntimeConfig } from './config/env.js';
import { pool } from './config/db.js';

validateRuntimeConfig();
await pool.query('SELECT 1');

const server = app.listen(config.port, () => {
  console.log(`ParkFlow API listening on port ${config.port}.`);
});

async function shutdown(signal) {
  console.log(`${signal} received; closing the server.`);
  server.close(async (error) => {
    if (error) {
      console.error('HTTP server shutdown failed.', error);
      process.exitCode = 1;
    }
    await pool.end();
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
