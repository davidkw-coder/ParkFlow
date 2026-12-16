# ParkFlow backend: authentication and authorization

This backend implements the Part 3 authentication layer and Part 4 facility/slot APIs against the MySQL schema in [`database/parkflow.sql`](./database/parkflow.sql). It does not include vehicle, checkout, or payment APIs.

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

The existing schema does not store floor/level or zone for a slot, and frontend mock location IDs are strings while database IDs are integers. The APIs return the requested database-backed fields (`facility_id`, `slot_number`, `slot_type`, and `status`) without inventing level/zone values or changing the frontend. A later UI adapter can map IDs and labels; level/zone require a justified schema extension if the floor-plan UI must be driven from MySQL.

## Testing with Postman

Import [`docs/ParkFlow_Authentication.postman_collection.json`](./docs/ParkFlow_Authentication.postman_collection.json). Set the collection variables for `baseUrl`, the provisioned owner/manager/cashier credentials, active facility IDs, and an unassigned facility ID. Run the corresponding login requests before requests that need `accessToken`, `managerToken`, or `cashierToken`.

For the expired-token case, set `expiredToken` to a correctly signed JWT whose `exp` is in the past, created with the local `JWT_SECRET`; do not put that secret into the collection. The collection asserts responses but does not claim that its requests have been run.

`pnpm test` runs unit and HTTP-level checks that do not need MySQL. Login with an existing user, registration, `/me` with a valid token, and the bootstrap process require a reachable database and were not integration-tested unless you run them locally.

Import [`docs/ParkFlow_Facilities_Slots.postman_collection.json`](./docs/ParkFlow_Facilities_Slots.postman_collection.json) to exercise facilities and slots. Set owner/attendant tokens, an assigned facility ID, and a different unauthorized facility/slot ID. The collection includes request assertions but does not imply Postman requests were executed.
