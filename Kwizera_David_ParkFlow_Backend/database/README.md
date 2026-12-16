# ParkFlow database

The database schema is in [`parkflow.sql`](./parkflow.sql). It targets MySQL 8.0.16 or later, uses InnoDB and `utf8mb4`, and creates the `parkflow_db` database itself.

## Why MySQL

MySQL provides relational constraints and transactions for the links between facilities, access assignments, slots, vehicles, sessions, payments, and audit records. InnoDB supports foreign keys and transaction-safe updates, while `DECIMAL` stores monetary values without floating-point rounding.

## Create and import the database

The script contains both `CREATE DATABASE IF NOT EXISTS parkflow_db` and `USE parkflow_db`, so no tables or database need to be created manually.

### phpMyAdmin

1. Sign in to phpMyAdmin using a MySQL account with permission to create databases.
2. Select **Import** from the top navigation (do not select an existing database first).
3. Choose `database/parkflow.sql`, keep the format set to **SQL**, and select **Import** or **Go**.
4. Open `parkflow_db` in the database list to inspect its tables.

If your phpMyAdmin configuration requires a database to be selected before import, create `parkflow_db` with the `utf8mb4` character set and `utf8mb4_unicode_ci` collation first, then import the file.

### Windows 11 with XAMPP

1. Open **XAMPP Control Panel** and select **Start** beside **MySQL**. Wait for its status to turn green.
2. Verify the MySQL port in `C:\xampp\mysql\bin\my.ini` under `[mysqld]` (`port=3306` in a standard XAMPP install). If it differs, use the verified port in `DB_PORT` and phpMyAdmin's server connection settings.
3. Open `http://localhost/phpmyadmin` and verify the server is reachable. Import into `parkflow_db` only when it has not already been initialized. The SQL file uses `CREATE DATABASE IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, and idempotent reference inserts; it does not drop existing tables or records.
4. In PowerShell, from `Kwizera_David_ParkFlow_Backend`, run `Copy-Item .env.example .env`. Set `DB_HOST=127.0.0.1`, the verified `DB_PORT`, the credentials for the account you use in phpMyAdmin, and `DB_NAME=parkflow_db`. Verify the local account credentials; do not assume XAMPP root credentials and never commit `.env`.
5. Run `pnpm install; pnpm start`, then check `Invoke-RestMethod http://localhost:5000/api/health`. A healthy response reports `database: connected`.

For an initialized database, do **not** re-import just to apply migrations. Read each migration's preflight instructions and apply only the migrations required for that schema version. The payment-reference migration checks for duplicates before adding its unique index; resolve duplicates before applying it.

### Isolated integration-test database

Integration tests require a disposable database-creation account and explicit test target. Configure `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD`, and exactly `TEST_DB_NAME=parkflow_test_db` in the process environment or local `.env`. Tests create uniquely named `parkflow_test_db_*` schemas, apply the project schema, and drop only those schemas. Never set `TEST_DB_*` to production credentials or a production server. After MySQL is ready, run `pnpm test:integration` from PowerShell.

### MySQL Workbench

1. Connect to a MySQL 8.0.16+ server using an account allowed to create databases.
2. Choose **File → Open SQL Script** and open `database/parkflow.sql`.
3. Execute the full script using the lightning-bolt button.
4. Refresh the **SCHEMAS** panel and expand `parkflow_db` → **Tables**.

### Verify

Run these statements in a query tab:

```sql
USE parkflow_db;
SHOW TABLES;
SHOW CREATE TABLE parking_sessions;
SHOW CREATE TABLE payments;
SELECT COUNT(*) AS facility_count FROM facilities;
SELECT COUNT(*) AS slot_count FROM parking_slots;
SELECT COUNT(*) AS pricing_rule_count FROM pricing_rules;
```

The reference data includes two facilities, fourteen slots, four vehicles, and six pricing rules. No user accounts or password hashes are seeded.

## Tables and relationships

- `facilities` has many `parking_slots` and `pricing_rules`.
- `users` and `facilities` are many-to-many through `facility_users`; duplicate assignments are rejected.
- `vehicles` can have many historical `parking_sessions`; each session belongs to one vehicle, one facility, and one slot.
- A composite foreign key ensures that a session's slot belongs to that same facility.
- `users` are referenced as the user registering a session, checking out a session, or receiving a payment.
- `parking_sessions` have many `payments` attempts.
- `audit_logs` can refer to a user and facility. Those references become `NULL` if the related record is deleted, preserving the audit entry.

The complete table list is `users`, `facilities`, `facility_users`, `vehicles`, `parking_slots`, `pricing_rules`, `parking_sessions`, `payments`, and `audit_logs`.

## Backend transaction and data rules

- Normalize vehicle registration numbers before writing: uppercase them and remove spaces and separators. The column uses a case-insensitive unique constraint, but applications must apply the same normalization consistently.
- Database unique indexes allow only one `ACTIVE` session for a vehicle and one for a slot. Handle duplicate-key errors on concurrent vehicle entry attempts.
- Register a vehicle and occupy its slot in one transaction. Lock the relevant slot/facility rows and check capacity and slot status in that transaction; `total_capacity` is not automatically synchronized with slot rows.
- Checkout calculates, but does not finalize, the fee. The implemented policy applies grace once, rounds billable time up to whole hours, applies the minimum only to a non-zero bill, and applies an optional maximum per consecutive 24-hour billing block. Monetary calculations use integer cents in the backend.
- Payment submission must lock and recheck the active session, facility, slot, and effective pricing rule, verify the submitted amount, then write the payment/audit rows, complete the session, and release the slot in one transaction. A failed simulated Mobile Money attempt is retained as `FAILED`; the session and slot remain active/occupied.
- Only one `SUCCESS` payment is permitted for a session, and payment references are unique. The constraints prevent concurrent duplicate successes/references; transaction logic must still validate the amount and session state. Multiple pending, failed, or voided attempts are allowed.
- Mobile Money in this backend is a configurable simulation, not a provider integration. `PARKING_CURRENCY` and `SIMULATED_MOBILE_MONEY_SUCCESS_RATE` belong in backend configuration, not in this schema.
- Avoid overlapping effective pricing periods for the same facility and vehicle type; MySQL does not provide a simple exclusion constraint for these ranges.
- Soft-disable users and facilities instead of deleting records used by history. Session registration, slot, vehicle, facility, and payment foreign keys restrict deletion to protect historical records. Audit user/facility references are the exception and are nulled to retain the log.
- Generate password hashes in the backend using a suitable password-hashing library; never insert plaintext passwords or placeholder hashes. Store the deployment's currency consistently in backend configuration because the schema intentionally does not assume a currency.

The script inserts idempotent reference rows using stable sample IDs. It includes `idx_vehicles_created_at` for dashboard and registration-date reports. It does not create accounts, authenticate users, process payments, or implement parking APIs.

### Existing database migration

The fresh-install script creates a unique index on `payments.payment_reference`. If the database was created using an earlier version of the script, inspect and apply [`migrations/20261216_unique_payment_reference.sql`](./migrations/20261216_unique_payment_reference.sql) once before starting the payment API. Its preflight query must return no duplicate non-null references; resolve any duplicates before running the `ALTER TABLE`. Do not run that migration on a fresh install, where the unique constraint already exists.

Existing databases also need [`migrations/20261216_dashboard_vehicle_created_at.sql`](./migrations/20261216_dashboard_vehicle_created_at.sql) once to add the vehicle registration timestamp index used by date-filtered reports. The fresh-install script already includes it.
