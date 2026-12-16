# ParkFlow backend: authentication, facility operations, checkout, reports, and audit

This backend implements the Part 3 authentication layer, Part 4 facility/slot APIs, Part 5 vehicle registration and active-session APIs, Part 6 checkout and payments, and Part 7 dashboard statistics, reports, and audit logs against the MySQL schema in [`database/parkflow.sql`](./database/parkflow.sql).

## Setup

Requirements: Node.js 20+ and a MySQL 8.0.16+ server (or a compatible MariaDB server with generated columns and enforced `CHECK` constraints).

1. Import [`database/parkflow.sql`](./database/parkflow.sql) into MySQL if Part 2 is not already set up.
2. From this directory, copy `.env.example` to `.env`.
3. Generate a JWT secret, for example:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

   Put the generated value in `JWT_SECRET`. Do not commit `.env`.
4. Set the MySQL connection values in `.env`, then install and run:

   ```powershell
   pnpm install
   pnpm test
   pnpm start
   ```

The server checks the JWT configuration and MySQL connection before listening on `PORT`.

On Windows/XAMPP, see [database/README.md](./database/README.md#windows-11-with-xampp) for instructions to start MySQL, verify its port, import a fresh schema safely, configure `.env`, and check `/api/health`. The backend reads `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`; it does not assume that XAMPP is running or that its root credentials apply.

## Part 8 readiness and deployment

The API is configured through `.env`; `.env` files and dependencies are ignored by Git. Set `NODE_ENV=production`, `PORT`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, a randomly generated `JWT_SECRET` of at least 32 bytes, `JWT_EXPIRES_IN`, and `CLIENT_URL` to the exact deployed frontend origin. `CLIENT_URL` accepts a comma-separated list of exact trusted origins. Helmet supplies HTTP security headers; an explicit CORS allowlist, a 16 KB JSON limit, and login/registration rate limits are also configured. Run behind HTTPS at the hosting platform or reverse proxy. Do not enable Express proxy trust until the trusted proxy topology is known.

The health endpoint is `GET /api/health`; it returns HTTP 200 when MySQL answers `SELECT 1` and 503 otherwise. API documentation is in [`docs/openapi.yaml`](./docs/openapi.yaml); frontend setup and current data-shape differences are in [`docs/FRONTEND_INTEGRATION.md`](./docs/FRONTEND_INTEGRATION.md). Five Postman collections are under `docs/`, use a `baseUrl` variable, and have been executed with Newman on an isolated test database. See [`docs/FINAL_VERIFICATION_REPORT.md`](./docs/FINAL_VERIFICATION_REPORT.md). Import schema updates from `database/migrations/` only against a reviewed database; the vehicle timestamp index and unique payment-reference migrations are intended for existing deployments.

The test command is `pnpm test`. It runs Node's built-in test runner. MySQL suites skip in the default run; use `pnpm test:integration` with `TEST_DB_*` configured to run the payment suite with both Mobile Money outcomes and the dashboard/report suite against uniquely named disposable schemas. `pnpm test:postman` seeds another disposable schema and executes all five collections with Newman. Both commands require a MySQL account that can create/drop databases matching only the `parkflow_test_db_*` prefix. Do not point these variables at production data. Run `pnpm docs:validate` to validate OpenAPI and compare documented routes/methods to the required backend route list.

## Project layout

```text
src/config/       environment and MySQL pool
src/controllers/  HTTP handlers
src/middleware/   authentication, roles, validation, errors
src/routes/       REST endpoints
src/services/     database-backed business operations
src/utils/        fee, token, validation, transaction helpers
database/         schema and migrations
docs/             OpenAPI, integration notes, Postman collections
test/             unit/API and optional MySQL integration tests
scripts/          local OWNER bootstrap
```

There is no deployment URL yet. See [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md). Deployment remains a hosting and MySQL provisioning step; after setting production environment variables, apply the schema/migrations, provision an OWNER securely, start with `pnpm start`, and verify `/api/health`. The five collections have been executed with Newman against an isolated MariaDB test server; see [`docs/FINAL_VERIFICATION_REPORT.md`](./docs/FINAL_VERIFICATION_REPORT.md). Logout is stateless and does not revoke issued JWTs. Mobile Money is simulated; image upload, frontend adapter integration, shared distributed rate-limit storage, and token revocation are not implemented.

## Initial OWNER account

The SQL file deliberately creates no users or example credentials. Before using protected registration, create the first OWNER from a trusted local terminal after configuring the database:

```powershell
pnpm bootstrap:owner
```

The command lists active facilities, prompts for an owner account, hides password input, hashes the password with bcrypt, and inserts the user plus `facility_users` rows in one transaction. It refuses to run if an OWNER already exists. This is a local provisioning operation, not a public registration endpoint.

After starting the API, log in with that OWNER account. Use its bearer token to call `POST /api/auth/register` and create MANAGER accounts for assigned facilities; an OWNER can also create ATTENDANT and CASHIER accounts directly. A MANAGER can then create ATTENDANT and CASHIER users within the manager's assigned facilities. Set the corresponding Postman variables to the credentials you provision.

## Authentication routes

| Method | Path | Access |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Public; rate-limited |
| `POST` | `/api/auth/register` | OWNER or MANAGER; rate-limited and facility-scoped |
| `GET` | `/api/auth/me` | Valid bearer token |
| `POST` | `/api/auth/logout` | Valid bearer token |

Use `Authorization: Bearer <access-token>` for protected routes. The token is signed with HS256, expires according to `JWT_EXPIRES_IN` (default `1h`), and carries a subject, role, and facility scope. Protected requests re-read the user's active status, role, and facility assignments from MySQL; token role and facility claims are not treated as authoritative. Password hashes are selected only for credential comparison and are never included in API responses.

Logout is stateless: it tells the client to discard its token, but the token remains usable until expiry. There is no token revocation table or denylist.

## Authorization policy

- **OWNER:** may create any of the defined user roles, only for facilities assigned to that OWNER.
- **MANAGER:** may create ATTENDANT and CASHIER users, only for facilities assigned to that MANAGER.
- **ATTENDANT / CASHIER:** cannot create users.
- All roles are limited to active facilities linked through `facility_users`. The Part 2 schema has no separate facility-owner relationship, so `facility_users` is the available database-backed ownership scope; OWNER does not receive global facility access.

Registration checks the requested role and every selected facility. It rechecks the actor's current role, active status, and assignments inside a transaction before inserting the user and assignments. A unique email constraint and duplicate-key handling prevent conflicting concurrent registrations.

The login and registration limiters use an in-memory store. For multiple server instances, configure a shared rate-limit store; behind a reverse proxy, configure Express `trust proxy` for the deployment instead of trusting arbitrary forwarded IP headers.

## Facility and parking-slot routes

All routes below require a bearer token. Facility reads are limited to `facility_users` assignments. OWNER-only facility creation automatically assigns the new facility to its creator; facility updates and activation/deactivation are restricted to assigned OWNERs. OWNERs and MANAGERs can create and edit slots only in facilities assigned to them. ATTENDANTs and CASHIERs can read assigned facilities and slots but cannot manage them.

| Method | Path | Access |
| --- | --- | --- |
| `GET` | `/api/facilities` | Authenticated; assigned facilities only |
| `GET` | `/api/facilities/:id` | Authenticated; assigned facility |
| `POST` | `/api/facilities` | OWNER |
| `PUT` | `/api/facilities/:id` | OWNER assigned to facility |
| `PATCH` | `/api/facilities/:id/status` | OWNER assigned to facility |
| `GET` | `/api/slots` | Authenticated; supports `facility_id` and `status` |
| `GET` | `/api/slots/availability` | Authenticated; optional `facility_id` |
| `GET` | `/api/slots/:id` | Authenticated; assigned facility |
| `POST` | `/api/slots` | OWNER or MANAGER assigned to an active facility |
| `PUT` | `/api/slots/:id` | OWNER or MANAGER assigned to an active facility |
| `PATCH` | `/api/slots/:id/status` | OWNER or MANAGER assigned to an active facility |

Slot creation locks the facility and checks `total_capacity` in a transaction. Slot numbers are normalized to uppercase and the schema's `(facility_id, slot_number)` unique constraint handles concurrent duplicates. Manual status changes permit AVAILABLE ↔ MAINTENANCE only; OCCUPIED is reserved for entry/checkout flows. Status changes and edits are rejected when an active session exists. Deactivating a facility is rejected while it has active sessions or occupied slots; facilities and slots are never physically deleted by these APIs. Part 5 entry/checkout transactions must lock the facility and slot rows before changing sessions or slot status so they remain serialized with these capacity, status, and deactivation checks.

## Vehicle registration and parking-session routes

All routes require a bearer token. Vehicle and session reads are restricted to records with parking history in facilities currently assigned through `facility_users`; requesting a specific unassigned facility returns 403, while a record outside the user's scope returns 404. OWNERs, MANAGERs, ATTENDANTs, and CASHIERs may read assigned operational records. Only ATTENDANTs may register a vehicle; the actor ID is always taken from the authenticated request.

| Method | Path | Access |
| --- | --- | --- |
| `POST` | `/api/vehicles` | ATTENDANT assigned to an active facility |
| `GET` | `/api/vehicles` | Authenticated; assigned records, optional `registration_number`, `facility_id`, `page`, and `limit` |
| `GET` | `/api/vehicles/:id` | Authenticated; assigned vehicle history, paginated with `page` and `limit` |
| `GET` | `/api/sessions/active` | Authenticated; supports `facility_id`, `page`, and `limit` |
| `GET` | `/api/sessions/search?q=RAB123A` | Authenticated; searches active sessions by registration, ticket, or slot; optional `facility_id`, `page`, and `limit` |
| `GET` | `/api/sessions/:id` | Authenticated; assigned session |

Vehicle registration accepts `registration_number`, `vehicle_type`, `facility_id`, and `slot_id`, with optional `phone_number` and `photo_reference`. Registration numbers are uppercased and spaces/hyphens removed before storage and comparison. Vehicle types must match the database enum. A photo reference is either an HTTPS URL or a path under `uploads/vehicles/`; this endpoint stores a reference only and does not upload image data.

Registration is atomic. The service locks the active attendant, then the facility row, verifies the current assignment and facility status, and locks the selected slot before reading or creating a vehicle, inserting an ACTIVE session, and marking the slot OCCUPIED. The facility-before-slot order matches Part 4's slot-management and deactivation transactions. Any failure rolls back the vehicle/session changes and slot update. This intentionally locks the facility row, so simultaneous entries at a single facility are serialized to remain safe with the existing facility deactivation and slot-management lock order.

The existing schema already enforces unique ticket numbers and uses generated unique indexes to permit at most one ACTIVE session per vehicle and per slot. The service also checks for an active session while holding the existing vehicle row lock; database uniqueness remains the final guard against concurrent duplicate entry. Tickets use a UTC date plus a cryptographically random suffix; ticket-key collisions are retried, and the unique database index is authoritative. Vehicles with completed historical sessions may return and reuse their existing vehicle record. Entry time comes from MySQL's UTC clock; the API does not accept entry time, ticket, session status, or user ID from the client. Fees are calculated only during checkout using the facility's effective pricing rule.

Registration response example:

```json
{
  "success": true,
  "message": "Vehicle registered successfully.",
  "data": {
    "vehicle": { "id": 10, "registration_number": "RAB123A", "vehicle_type": "CAR" },
    "session": {
      "id": 25,
      "ticket_number": "PF-20261216-A1B2C3D4E5F6",
      "facility_id": 1,
      "slot_id": 5,
      "entry_time": "2026-12-16T07:30:00.000Z",
      "status": "ACTIVE"
    },
    "slot": { "id": 5, "slot_number": "A-05", "status": "OCCUPIED" }
  }
}
```

List endpoints return `data.items` and `data.pagination` (`page`, `limit`, `total`, `total_pages`). Active session items include nested `vehicle`, `facility`, `slot`, and `attendant` data.

The frontend is available, but its registration and active-session pages currently use an in-memory mock context. They use string facility/slot IDs and expect fields such as `licensePlate`, `ticketNumber`, `slotLabel`, `entryDate`, and `entryTime`; the API uses database IDs and snake_case fields. The frontend also previews image data locally, while this API deliberately accepts only a file reference/URL. No frontend changes or implicit upload service were made; a future integration needs an adapter and a secure upload flow. The current schema also does not store slot floor/level, zone, vehicle make/model, or color.

## Checkout, payment, and receipt routes

These routes require a bearer token. Checkout, payment submission, payment lists, payment details, and receipts are available to OWNER, MANAGER, and CASHIER users assigned to the facility. Only OWNER and MANAGER can confirm or void a pending attempt.

| Method | Path | Access |
| --- | --- | --- |
| `POST` | `/api/sessions/:id/checkout` | OWNER, MANAGER, or CASHIER assigned to the facility |
| `POST` | `/api/payments` | OWNER, MANAGER, or CASHIER assigned to the facility |
| `GET` | `/api/payments` | OWNER, MANAGER, or CASHIER; supports `facility_id`, `method`, `status`, `from`, `to`, `page`, and `limit` |
| `GET` | `/api/payments/:id` | OWNER, MANAGER, or CASHIER assigned to the facility |
| `GET` | `/api/payments/:id/receipt` | OWNER, MANAGER, or CASHIER; successful payments only |
| `POST` | `/api/payments/:id/confirm` | OWNER or MANAGER assigned to the facility |
| `POST` | `/api/payments/:id/void` | OWNER or MANAGER assigned to the facility |

Checkout returns a fee summary without completing the session or releasing its slot. Fee calculation uses integer cents: the grace period applies once, billable time is rounded up to whole hours, the minimum is applied to a non-zero bill, and the optional daily maximum applies to each consecutive 24-hour billing block. The selected pricing rule must be active and effective at the MySQL checkout timestamp. Payment submission recalculates the fee inside the transaction and requires the submitted amount to match exactly.

Cash succeeds immediately. Mobile Money is a server-side simulation, not a provider integration: a configurable random outcome is recorded as SUCCESS or FAILED. On success, the payment, session completion, slot release, and audit records commit together. On failure, a FAILED attempt is retained and the session and occupied slot stay unchanged. `PARKING_CURRENCY` is an ISO-style three-letter code (default `USD`); `SIMULATED_MOBILE_MONEY_SUCCESS_RATE` is an integer from 0 to 100 (default `90`). Set the rate to `100` or `0` for deterministic development tests. Do not treat this simulator as a real payment integration.

The database permits multiple failed, pending, or voided attempts, but only one SUCCESS per session and one unique payment reference. The transaction locks the current session/facility/slot context, recalculates pricing, writes payment and audit data, and completes the session atomically. Confirmation and void routes support pending attempts from asynchronous/future workflows; the current synchronous payment endpoint finalizes its attempt in the same request and does not leave a PENDING row committed.

## Dashboard, reports, and audit logs

Part 7 adds `GET /api/dashboard/overview`, `GET /api/reports/revenue`, `/sessions`, `/vehicles`, `/occupancy`, and `GET /api/audit-logs`. Data is scoped to current facility assignments for MANAGER, ATTENDANT, and CASHIER; OWNER reporting is organization-wide unless a facility is selected. Reporting dates use UTC. Occupancy is a current snapshot because the existing schema does not record historical slot states.

See [`docs/DASHBOARD_REPORTS_AUDIT.md`](./docs/DASHBOARD_REPORTS_AUDIT.md) for calculation rules, permissions, filters, timezone behavior, migration instructions, and testing. Import [`docs/ParkFlow_Dashboard_Reports_Audit.postman_collection.json`](./docs/ParkFlow_Dashboard_Reports_Audit.postman_collection.json) to exercise the routes.

## Testing with Postman

Import [`docs/ParkFlow_Authentication.postman_collection.json`](./docs/ParkFlow_Authentication.postman_collection.json). Set the collection variables for `baseUrl`, the provisioned owner/manager/cashier credentials, active facility IDs, and an unassigned facility ID. Run the corresponding login requests before requests that need `accessToken`, `managerToken`, or `cashierToken`.

For the expired-token case, set `expiredToken` to a correctly signed JWT whose `exp` is in the past, created with the local `JWT_SECRET`; do not put that secret into the collection. This collection has been executed against the isolated database as recorded in the final verification report.

`pnpm test` runs unit and HTTP-level checks that do not need MySQL. Login with an existing user, registration, `/me` with a valid token, and the bootstrap process require a reachable database and were not integration-tested unless you run them locally.

Import [`docs/ParkFlow_Local.postman_environment.json`](./docs/ParkFlow_Local.postman_environment.json), fill local test credentials and IDs, then run the five `ParkFlow_*.postman_collection.json` collections in the order listed in [`docs/FINAL_VERIFICATION_REPORT.md`](./docs/FINAL_VERIFICATION_REPORT.md). Never store production secrets in an exported environment. For the automated disposable-database run, configure `TEST_DB_*` and use `pnpm test:postman`.

Import [`docs/ParkFlow_Vehicle_Registration_Sessions.postman_collection.json`](./docs/ParkFlow_Vehicle_Registration_Sessions.postman_collection.json) for vehicle and session requests. Set `token` to an assigned ATTENDANT token, `unauthorizedToken` to an attendant assigned to a different facility, and update the facility, available-slot, maintenance-slot, and unauthorized-facility variables for the target database. The successful registration request stores the returned vehicle, session, ticket, and slot identifiers for later requests. The collection includes assertions but does not imply its requests were run.

Import [`docs/ParkFlow_Payments_Checkout.postman_collection.json`](./docs/ParkFlow_Payments_Checkout.postman_collection.json) for checkout and payment checks. Set `cashierToken`, `managerToken`, active session IDs, and the expected quote amounts for the target database. A successful cash payment completes its session, so run validation requests first and use a separate active session for the Mobile Money case. The pending confirm/void examples require a pending payment created by an asynchronous test workflow. Collection scripts assert response shapes; importing the collection does not execute its requests.

Run `pnpm test` for unit and HTTP-level checks that do not require MySQL. Run `pnpm test:integration` with explicit `TEST_DB_*` settings to exercise temporary schemas. The runner verifies a disposable `parkflow_test_db` target and executes the payment suite with the simulator set to both `100` and `0`. Do not point test setup at a production database.

The isolated Part 7 database tests are also opt-in: set `RUN_REPORT_DB_TESTS=1` and run `pnpm exec node --test test/reports.integration.test.js`. They create and drop a temporary schema and require a non-production MySQL user with database creation privileges.
