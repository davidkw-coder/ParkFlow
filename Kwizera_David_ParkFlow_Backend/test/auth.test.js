import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import { generateAccessToken } from '../src/utils/generateToken.js';
import { isStrongPassword, hashPassword, verifyPassword } from '../src/utils/passwordUtils.js';
import { canCreateRole, hasFacilityAccess } from '../src/utils/permissions.js';
import { authorizeRoles } from '../src/middleware/roleMiddleware.js';
import { requireFacilityAccess } from '../src/middleware/facilityAccessMiddleware.js';
import { getJwtSecret } from '../src/config/env.js';
import { isPositiveDatabaseId, isSafePhotoReference } from '../src/utils/validation.js';
import { normalizeRegistration } from '../src/utils/normalizeRegistration.js';
import { generateTicketNumber } from '../src/utils/generateTicket.js';

process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';

test('role creation policy limits managers to attendants and cashiers', () => {
  assert.equal(canCreateRole('OWNER', 'MANAGER'), true);
  assert.equal(canCreateRole('MANAGER', 'ATTENDANT'), true);
  assert.equal(canCreateRole('MANAGER', 'OWNER'), false);
  assert.equal(canCreateRole('ATTENDANT', 'CASHIER'), false);
});

test('facility access requires every requested facility to be assigned', () => {
  const user = { facilityIds: [1, '2'] };
  assert.equal(hasFacilityAccess(user, ['1', 2]), true);
  assert.equal(hasFacilityAccess(user, [1, 3]), false);
  assert.equal(hasFacilityAccess(user, []), false);
});

test('database ID validation rejects zero, malformed, and out-of-range values', () => {
  assert.equal(isPositiveDatabaseId('1'), true);
  assert.equal(isPositiveDatabaseId('18446744073709551615'), true);
  assert.equal(isPositiveDatabaseId('0'), false);
  assert.equal(isPositiveDatabaseId('1 OR 1=1'), false);
  assert.equal(isPositiveDatabaseId('18446744073709551616'), false);
});

test('vehicle registrations normalize separators and case consistently', () => {
  assert.equal(normalizeRegistration(' rab 123-a '), 'RAB123A');
  assert.equal(normalizeRegistration('KDA123A'), 'KDA123A');
});

test('parking tickets include a UTC date and a random uppercase suffix', () => {
  const ticket = generateTicketNumber(new Date('2026-12-16T07:30:00.000Z'));
  assert.match(ticket, /^PF-20261216-[A-F0-9]{12}$/);
});

test('photo references allow safe URLs and upload references, not arbitrary paths', () => {
  assert.equal(isSafePhotoReference('uploads/vehicles/car-123.jpg'), true);
  assert.equal(isSafePhotoReference('https://cdn.example.test/car-123.jpg'), true);
  assert.equal(isSafePhotoReference('../../private/car.jpg'), false);
  assert.equal(isSafePhotoReference('file:///private/car.jpg'), false);
  assert.equal(isSafePhotoReference('http://cdn.example.test/car.jpg'), false);
});

test('role middleware distinguishes missing identity from insufficient role', async () => {
  const invoke = (middleware, req) => new Promise((resolve) => {
    middleware(req, {}, (error) => resolve(error));
  });

  assert.equal((await invoke(authorizeRoles('OWNER'), {})).status, 401);
  assert.equal(
    (await invoke(authorizeRoles('OWNER'), { user: { role: 'CASHIER' } })).status,
    403,
  );
  assert.equal(
    await invoke(authorizeRoles('OWNER'), { user: { role: 'OWNER' } }),
    undefined,
  );
});

test('facility middleware blocks access to unassigned facilities', async () => {
  const middleware = requireFacilityAccess((req) => req.body.facility_ids);
  const error = await new Promise((resolve) => {
    middleware(
      { user: { facilityIds: [1] }, body: { facility_ids: [2] } },
      {},
      (nextError) => resolve(nextError),
    );
  });
  assert.equal(error.status, 403);
});

test('password hashes verify without storing or returning the submitted password', async () => {
  const password = 'SecurePassword123';
  assert.equal(isStrongPassword(password), true);
  assert.equal(isStrongPassword('short'), false);
  const passwordHash = await hashPassword(password);
  assert.notEqual(passwordHash, password);
  assert.equal(await verifyPassword(password, passwordHash), true);
  assert.equal(await verifyPassword('WrongPassword123', passwordHash), false);
  assert.equal(await verifyPassword('UnknownAccount123', undefined), false);
});

test('access tokens carry identity, role, facilities, and an expiration', () => {
  const token = generateAccessToken(
    { id: 7, role: 'ATTENDANT' },
    [1, 2],
  );
  const claims = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
  assert.equal(claims.sub, '7');
  assert.equal(claims.role, 'ATTENDANT');
  assert.deepEqual(claims.facility_ids, ['1', '2']);
  assert.equal(typeof claims.exp, 'number');
});
