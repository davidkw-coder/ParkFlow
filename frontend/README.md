# ParkFlow Frontend

Responsive React 19 and Vite frontend for the ParkFlow parking operations API. The workspace design is retained and operational data is loaded from the Node.js/MySQL backend.

## Run locally

Prerequisites: Node.js 20 or newer, pnpm, and the ParkFlow backend with a configured MySQL database.

```powershell
cd frontend
pnpm install
Copy-Item .env.example .env
# Edit .env if the backend is not at the default URL
pnpm dev
```

The default API URL is `http://localhost:5000/api`; Vite serves the frontend at `http://localhost:5173`. Set the backend `CLIENT_URL=http://localhost:5173` so CORS permits the frontend origin. The frontend checks `GET /api/health` and displays a connection error when the API is unavailable.

Run frontend verification with `pnpm build` and `pnpm lint`.

## Authentication and data

Sign in with an active backend account using its email and password. The returned JWT is sent as a Bearer token on protected requests. The backend provides the profile, role, facilities, and authorization decisions. Logout discards the client token; stateless JWTs remain valid until they expire.

Facilities, slots, active sessions, session reports, dashboard data, audit events, checkout fees, payments, and receipts are loaded from backend endpoints. The UI derives slot display groups from slot numbers because the current backend schema does not store levels or zones. Vehicle photos, make/model, and color are preview/display-only because the API has no upload endpoint or fields for them. Facility creation and slot editing have backend API support but no frontend forms yet. The backend also has no staff listing endpoint, so Team & Access explains that limitation instead of showing sample accounts.

See `../Kwizera_David_ParkFlow_Backend/docs/FRONTEND_INTEGRATION.md` and `docs/openapi.yaml` in the backend for endpoint and payload details.
