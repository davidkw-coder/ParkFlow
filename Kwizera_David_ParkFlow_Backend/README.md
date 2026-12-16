# ParkFlow backend: authentication, facility operations, vehicles, and sessions

This backend implements the Part 3 authentication layer, Part 4 facility/slot APIs, and Part 5 vehicle registration and active-session APIs against the MySQL schema in [`database/parkflow.sql`](./database/parkflow.sql). Checkout, payments, receipts, and session completion are not implemented.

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

The existing schema already enforces unique ticket numbers and uses generated unique indexes to permit at most one ACTIVE session per vehicle and per slot. The service also checks for an active session while holding the existing vehicle row lock; database uniqueness remains the final guard against concurrent duplicate entry. Tickets use a UTC date plus a cryptographically random suffix; ticket-key collisions are retried, and the unique database index is authoritative. Vehicles with completed historical sessions may return and reuse their existing vehicle record. Entry time comes from MySQL's UTC clock; the API does not accept entry time, ticket, session status, or user ID from the client. No fees are calculated.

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

## Testing with Postman

Import [`docs/ParkFlow_Authentication.postman_collection.json`](./docs/ParkFlow_Authentication.postman_collection.json). Set the collection variables for `baseUrl`, the provisioned owner/manager/cashier credentials, active facility IDs, and an unassigned facility ID. Run the corresponding login requests before requests that need `accessToken`, `managerToken`, or `cashierToken`.

For the expired-token case, set `expiredToken` to a correctly signed JWT whose `exp` is in the past, created with the local `JWT_SECRET`; do not put that secret into the collection. The collection asserts responses but does not claim that its requests have been run.

`pnpm test` runs unit and HTTP-level checks that do not need MySQL. Login with an existing user, registration, `/me` with a valid token, and the bootstrap process require a reachable database and were not integration-tested unless you run them locally.

Import [`docs/ParkFlow_Facilities_Slots.postman_collection.json`](./docs/ParkFlow_Facilities_Slots.postman_collection.json) to exercise facilities and slots. Set owner/attendant tokens, an assigned facility ID, and a different unauthorized facility/slot ID. The collection includes request assertions but does not imply Postman requests were executed.

Import [`docs/ParkFlow_Vehicle_Registration_Sessions.postman_collection.json`](./docs/ParkFlow_Vehicle_Registration_Sessions.postman_collection.json) for vehicle and session requests. Set `token` to an assigned ATTENDANT token, `unauthorizedToken` to an attendant assigned to a different facility, and update the facility, available-slot, maintenance-slot, and unauthorized-facility variables for the target database. The successful registration request stores the returned vehicle, session, ticket, and slot identifiers for later requests. The collection includes assertions but does not imply its requests were run.
