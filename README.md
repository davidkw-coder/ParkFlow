<div align="center">

  <img src="frontend/public/parkflow-logo.png" alt="ParkFlow logo" width="88">
  <h1>ParkFlow</h1>

ParkFlow is a React/Vite parking operations workspace connected to a Node.js, Express, and MySQL REST API. Facilities, slots, sessions, dashboard data, reports, audit events, checkout pricing, payments, and receipts are requested from the backend. The frontend preserves the existing workspace layout and maps backend numeric IDs and snake_case data into its view model.

  **Parking operations workspace**

  A responsive React application for facility and parking-session workflows.

</div>

## Main features

- JWT sign-in and current-user profile from the backend.
- Facility-scoped parking slot and active-session views.
- Vehicle registration and session creation for authorized attendants.
- Backend-calculated checkout and cash or simulated Mobile Money payment.
- Receipt retrieval after successful payment.
- Database-backed dashboard, reports, and audit events.
- Role-specific navigation backed by backend authorization.

The backend does not currently expose staff listing or vehicle photo upload, and it does not store vehicle make/model, slot level, or slot zone. The UI identifies slot groups from slot-number prefixes and labels vehicle photo, make/model, and color as preview/display-only. Facility creation and slot editing have backend API support but no frontend forms yet. Team & Access states that staff listing is unavailable instead of showing demo accounts.

## Run locally (Windows PowerShell)

Prerequisites: Node.js 20+, pnpm, and MySQL.

1. Start MySQL and follow the backend [database setup guide](./Kwizera_David_ParkFlow_Backend/database/README.md). Import `Kwizera_David_ParkFlow_Backend/database/parkflow.sql` only into a fresh database.
2. Configure and start the backend:

   ```powershell
   cd Kwizera_David_ParkFlow_Backend
   Copy-Item .env.example .env
   # Edit .env with local MySQL settings and a private JWT_SECRET.
   pnpm install
   pnpm start
   ```

3. In another PowerShell window configure and start the frontend:

   ```powershell
   cd frontend
   Copy-Item .env.example .env
   pnpm install
   pnpm dev
   ```

The frontend default is `VITE_API_BASE_URL=http://localhost:5000/api`; it expects Vite at `http://localhost:5173`. Set backend `CLIENT_URL=http://localhost:5173`. The UI checks `GET /api/health` and reports an unavailable API instead of falling back to sample operational data.

Create an active OWNER account using the backend's documented secure owner bootstrap process. Additional accounts are managed through the backend registration endpoint. There are no frontend demo credentials.

### Local attendant account

The local development database has a provisioned attendant account:

- **Email:** `attendant@parkflow.example.com`
- **Role:** `ATTENDANT`
- **Facility:** Harbor Center
- **Password:** stored only in the ignored local file `Kwizera_David_ParkFlow_Backend/LOCAL_ATTENDANT_CREDENTIALS.txt`; it is not included in Git or this README.

This account belongs only to the local database used for development. Provision a separate account in any other environment through the authorized registration process.

## Verification

From `frontend/`, run `pnpm build` and `pnpm lint`. Backend automated and database integration commands are documented in [the backend README](./Kwizera_David_ParkFlow_Backend/README.md).

## Documentation

- Backend setup and deployment: [backend README](./Kwizera_David_ParkFlow_Backend/README.md)
- API contract: [OpenAPI](./Kwizera_David_ParkFlow_Backend/docs/openapi.yaml)
- Frontend integration details: [integration guide](./Kwizera_David_ParkFlow_Backend/docs/FRONTEND_INTEGRATION.md)
- Frontend-specific setup and limitations: [frontend README](./frontend/README.md)
