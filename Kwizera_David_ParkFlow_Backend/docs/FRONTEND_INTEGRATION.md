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

Errors use `{ "success": false, "message": "...", "errors": [] }` where validation details are present. The current React interface uses mock data and string IDs, while this API uses numeric IDs and snake_case; map these in a frontend adapter. Image references are accepted, but there is no upload endpoint.
