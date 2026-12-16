import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import app from '../src/app.js';

process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test('protected profile route rejects missing tokens', async () => {
  const response = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(response.status, 401);
  assert.equal((await response.json()).success, false);
});

test('facility, slot, vehicle, and session APIs reject requests without authentication', async () => {
  const [
    facilitiesResponse,
    slotsResponse,
    vehiclesResponse,
    sessionsResponse,
    checkoutResponse,
    paymentsResponse,
    dashboardResponse,
    reportsResponse,
    auditLogsResponse,
  ] = await Promise.all([
    fetch(`${baseUrl}/api/facilities`),
    fetch(`${baseUrl}/api/slots/availability`),
    fetch(`${baseUrl}/api/vehicles`),
    fetch(`${baseUrl}/api/sessions/active`),
    fetch(`${baseUrl}/api/sessions/1/checkout`, { method: 'POST' }),
    fetch(`${baseUrl}/api/payments`),
    fetch(`${baseUrl}/api/dashboard/overview`),
    fetch(`${baseUrl}/api/reports/revenue`),
    fetch(`${baseUrl}/api/audit-logs`),
  ]);
  assert.equal(facilitiesResponse.status, 401);
  assert.equal(slotsResponse.status, 401);
  assert.equal(vehiclesResponse.status, 401);
  assert.equal(sessionsResponse.status, 401);
  assert.equal(checkoutResponse.status, 401);
  assert.equal(paymentsResponse.status, 401);
  assert.equal(dashboardResponse.status, 401);
  assert.equal(reportsResponse.status, 401);
  assert.equal(auditLogsResponse.status, 401);
});

test('protected profile route rejects malformed tokens before database access', async () => {
  const response = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: 'Bearer not-a-valid-jwt' },
  });
  assert.equal(response.status, 401);
});

test('login validates request data before database access', async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email', password: 'anything' }),
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).message, 'Invalid request data.');
});

test('unknown routes return a consistent not-found response', async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).success, false);
});
