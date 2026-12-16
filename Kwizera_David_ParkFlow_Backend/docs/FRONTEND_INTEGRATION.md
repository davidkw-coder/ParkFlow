# Frontend integration

Run the API on `http://localhost:5000` by default. Configure the Vite frontend with `VITE_API_BASE_URL=http://localhost:5000/api` and set backend `CLIENT_URL` to the exact frontend origin (default `http://localhost:5173`). Multiple comma separated origins are supported.

## Authentication

Call `POST /auth/login` with `{ "email": "...", "password": "..." }`. Store `data.accessToken` in the client session and send `Authorization: Bearer <token>` on protected requests. `GET /auth/me` returns the current database-backed user and assigned facilities. Logout is client-side token disposal; issued JWTs remain valid until expiry, and the API does not revoke them.

## API groups

- `/auth`: login, controlled user registration, profile, logout
- `/facilities`, `/slots`: facility and parking inventory
- `/vehicles`, `/sessions`: vehicle entry and active sessions/search
- `/sessions/:id/checkout`, `/payments`: pricing, payment, and receipt
- `/dashboard/overview`, `/reports/*`, `/audit-logs`: scoped operational data
- `/health`: unauthenticated API and database status

Protected requests use assigned facility scope. IDs are MySQL numeric IDs. List APIs may return `data.items` and `data.pagination`; resource APIs return `data` objects. Fields are snake_case. Vehicle registration requires `registration_number`, `vehicle_type`, `facility_id`, and `slot_id`. Checkout returns the server-calculated amount; payment must submit that amount and a session ID/method. Never calculate or trust fees in the browser.

```js
const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/facilities`, {
  headers: { Authorization: `Bearer ${token}` },
});
const payload = await response.json();
```

Errors use `{ "success": false, "message": "...", "errors": [] }` where validation details are present. The React frontend now uses the `VITE_API_BASE_URL` client and maps database IDs and snake_case response properties into the existing view model. Only the server decides access: the frontend sends the Bearer token returned by login and uses `/auth/me` to restore the current profile. Logout discards the browser token; JWTs remain valid until expiry.

The frontend requests facilities, slots, active sessions, session reports, dashboard overview, audit logs, revenue reports, checkout fees, payments, and successful-payment receipts. Vehicle registration is available to the ATTENDANT role. Checkout is available to OWNER, MANAGER, and CASHIER; backend role and facility checks remain authoritative.

The backend does not expose staff listing or vehicle-photo upload, and its current schema does not store vehicle make/model, slot level, or slot zone. The UI labels its photo/model/color values as preview/display-only and groups slots by slot-number prefix for its existing map layout. Facility creation and slot editing endpoints exist, but corresponding frontend forms are not present. `GET /api/health` is used to show when the API/database is unavailable; the frontend does not substitute mock operational data.
