# ParkFlow dashboard, reports, and audit logs

Part 7 adds authenticated, database-backed dashboard and reporting endpoints and read-only audit-log retrieval. It reuses the existing MySQL tables and facility assignments; it adds no tables.

## Access rules

All four roles may call these endpoints. An OWNER sees organization-wide data when `facility_id` is omitted and may select any existing facility. A MANAGER, ATTENDANT, or CASHIER sees only facilities currently assigned through `facility_users`; selecting an unassigned facility returns `403`. Empty facility assignments produce empty results, never an unrestricted query.

These are reporting permissions only. They do not change the existing facility-scoped authorization for operational APIs.

## Dashboard

### `GET /api/dashboard/overview`

Optional query parameter: `facility_id`.

The response contains:

- `parking`: slot totals by status and `occupancy_percentage` (`occupied / total * 100`, rounded to two decimals; zero when there are no slots).
- `sessions`: active-session total, current vehicles parked, and active counts by facility and vehicle type.
- `vehicles`: records whose `vehicles.created_at` falls on the current UTC day, optionally grouped by type. This counts vehicle records, not visits.
- `revenue`: all-time, current-day, and current-month successful revenue; successful, pending, and failed payment counts; and successful revenue grouped by payment method. Only `SUCCESS` payments contribute to revenue. Monetary amounts remain decimal strings to avoid binary floating-point rounding.
- `recent_activity`: up to 20 recent vehicle entries, completed sessions, and successful payments, including ticket, registration, facility, amount where relevant, and UTC timestamp.
- `as_of_utc`: database UTC timestamp for the dashboard calculation.

Dashboard results are aggregates over MySQL data. Payment aggregates join each payment to its one parking session and do not join other one-to-many tables.

## Reports

All date parameters use `YYYY-MM-DD`; `start_date` must not be after `end_date`. Date bounds are inclusive calendar days in UTC. Detailed reports default to page 1 and 20 rows; `limit` is capped at 100. Empty matches return empty arrays and zero totals.

### `GET /api/reports/revenue`

Filters: `start_date`, `end_date`, `facility_id`, `payment_method` (`CASH` or `MOBILE_MONEY`).

Returns `total_successful_revenue`, `successful_payment_count`, and successful revenue/payment counts grouped by payment method, UTC payment date (`paid_at`), and accessible facility. Failed, pending, and voided attempts never contribute.

### `GET /api/reports/sessions`

Filters: `start_date`, `end_date`, `facility_id`, `status` (`ACTIVE`, `COMPLETED`, `CANCELLED`), `vehicle_type`, `page`, `limit`.

The period filters on session entry time. The response includes total and status counts, total and average duration in minutes, counts by entry date and facility, and paginated session details with ticket, vehicle registration, entry/exit timestamps, fee, and status. Completed sessions use stored duration; active sessions use elapsed UTC duration at query time; cancelled sessions without a duration are excluded from duration averages.

### `GET /api/reports/vehicles`

Filters: `start_date`, `end_date`, `facility_id`, `vehicle_type`, `registration_number`, `page`, `limit`.

Registration periods filter on `vehicles.created_at`, not session-entry time. Because vehicle records are global and do not store a registering facility, a facility filter includes a vehicle when it has at least one parking session at that facility. An `EXISTS` filter avoids counting a vehicle multiple times when it has multiple visits there. Results include type counts and registration details/timestamps.

### `GET /api/reports/occupancy`

Filters: `facility_id`, `start_date`, `end_date`.

The schema has no occupancy history. This endpoint always reports the **current** slot status, includes `as_of_utc`, and identifies `current_snapshot: true` and `historical_data_available: false`. Supplied dates are validated and echoed in `requested_period`, but are not applied (`applied: false`); they do not represent historical occupancy. The response includes overall counts/percentage and counts by facility.

## Audit logs

### `GET /api/audit-logs`

Filters: `user_id`, `facility_id`, `action`, `entity_type`, `start_date`, `end_date`, `page`, `limit`.

Returns audit ID, user ID/name where still available, facility ID/name, action, description, entity type/ID, IP address when recorded, UTC creation timestamp, and pagination. User and facility names are left-joined, preserving entries when their related row has been deleted. Audit logs are read-only through the API.

OWNERs may read organization-wide audit history, including facility-less authentication events. Other roles are automatically restricted to assigned facilities; facility-less and unassigned-facility events are not returned. Supplying another facility returns `403`.

The shared audit writer records successful/failed login attempts (without passwords or email addresses in descriptions), new vehicle registration, session creation, slot occupation/release, checkout calculations, successful/failed payments, payment confirmation/voiding, and facility/slot creation and changes. Events written during operational transactions commit or roll back with the associated operation.

## Timezone convention

The backend sets every pooled MySQL connection to UTC. Session entry/exit, payment `paid_at`, `TIMESTAMP` report boundaries, and all report date filters use UTC. API timestamps are serialized with a `Z` suffix. Dashboard "today" and "this month" are UTC calendar periods.

## Examples

```text
GET /api/dashboard/overview
GET /api/dashboard/overview?facility_id=1
GET /api/reports/revenue?start_date=2026-12-01&end_date=2026-12-16&payment_method=CASH
GET /api/reports/sessions?status=COMPLETED&vehicle_type=CAR&page=1&limit=20
GET /api/reports/vehicles?start_date=2026-12-01&end_date=2026-12-16&registration_number=RAB123A
GET /api/reports/occupancy?facility_id=1
GET /api/audit-logs?facility_id=1&action=PARKING_SESSION_CREATED&page=1&limit=20
```

Example response envelope:

```json
{
  "success": true,
  "message": "Dashboard overview retrieved successfully.",
  "data": {
    "as_of_utc": "2026-12-16T08:30:00.000Z",
    "parking": {
      "total_slots": 14,
      "available_slots": 11,
      "occupied_slots": 1,
      "maintenance_slots": 2,
      "occupancy_percentage": 7.14
    },
    "sessions": {
      "active_sessions": 1,
      "vehicles_currently_parked": 1,
      "by_facility": [],
      "by_vehicle_type": []
    },
    "vehicles": {
      "registered_today": 0,
      "registered_today_by_type": []
    },
    "revenue": {
      "total_successful_revenue": "0.00",
      "today_successful_revenue": "0.00",
      "this_month_successful_revenue": "0.00",
      "successful_payments": 0,
      "pending_payments": 0,
      "failed_payments": 0,
      "by_payment_method": []
    },
    "recent_activity": []
  }
}
```

Values above illustrate the response shape only; actual results come from the connected database.

## Postman

Import [`ParkFlow_Dashboard_Reports_Audit.postman_collection.json`](./ParkFlow_Dashboard_Reports_Audit.postman_collection.json). Create and select a Postman environment with:

- `baseUrl` (for example `http://localhost:5000/api`)
- `ownerEmail`, `ownerPassword`, and `ownerToken`
- `managerToken` and `cashierToken`
- `facilityId`, `cashierFacilityId`, and an existing `unauthorizedFacilityId`
- `userId`, `startDate`, and `endDate`

The OWNER login request stores `ownerToken` in the active environment. Use real local test accounts; do not save credentials in a shared collection or commit them. The collection contains request assertions but is not evidence that Postman has executed them.

## Database index and tests

Fresh installs include `idx_vehicles_created_at`, which supports daily dashboard counts and vehicle-registration date ranges. Apply [`../database/migrations/20261216_dashboard_vehicle_created_at.sql`](../database/migrations/20261216_dashboard_vehicle_created_at.sql) once to an existing database before deploying this version. No other schema changes are required.

Run the database-free suite with `pnpm test`. The opt-in reporting integration suite creates and drops an isolated database, so configure it only with a non-production MySQL account that can create and drop databases:

```powershell
$env:RUN_REPORT_DB_TESTS = "1"
pnpm exec node --test test/reports.integration.test.js
```
