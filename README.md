<div align="center">
  <img src="frontend/public/parkflow-logo.png" alt="ParkFlow logo" width="96">

  # ParkFlow

  **A role-based parking operations workspace**


ParkFlow is a responsive parking management interface for monitoring facilities, managing parking spaces, registering vehicles, processing exits, and reviewing operational activity.

The project is a front-end prototype backed by mock data and browser storage. It demonstrates the complete parking workflow without requiring a server, database, external API, or real payment processor.

## Features

- **Dashboard:** View occupancy, revenue, utilization, and operational trends.
- **Parking spaces:** Browse facilities by location, level, zone, and individual slot.
- **Vehicle registration:** Create an active parking session and assign an available slot.
- **Active sessions:** Search and review vehicles currently in the facility.
- **Exit processing:** Calculate an hourly fee and record a simulated payment.
- **Activity log:** Track vehicle entries, exits, and parking-space updates.
- **Locations:** Switch between Harbor Center, Juniper Hotel, and Westline Medical.
- **Reports:** Review performance and operational summaries.
- **Team access:** View team members and role assignments.
- **Role-based navigation:** Display relevant workspace tools according to the signed-in role.
- **Remembered sign-in:** Store the selected demo account in browser local storage.

## Demo accounts

All demo accounts use the shared password:

```text
ParkFlow2026!
```

| Role | Name | Email | Phone |
| --- | --- | --- | --- |
| Owner | Taylor Brooks | `owner@parkflow.demo` | `+1 415 555 0101` |
| Manager | Priya Shah | `manager@parkflow.demo` | `+1 415 555 0102` |
| Attendant | Alex Morgan | `attendant@parkflow.demo` | `+1 415 555 0103` |
| Cashier | Jordan Lee | `cashier@parkflow.demo` | `+1 415 555 0104` |

Sign in with any email address or matching phone number above. These accounts are demonstration credentials only.

### Role permissions

| Workspace section | Owner | Manager | Attendant | Cashier |
| --- | :---: | :---: | :---: | :---: |
| Dashboard | Yes | Yes | Yes | — |
| Parking spaces | Yes | Yes | Yes | — |
| Active sessions | Yes | Yes | Yes | Yes |
| Register vehicle | — | Yes | Yes | — |
| Process exit | — | Yes | Yes | Yes |
| Activity log | Yes | Yes | — | Yes |
| Locations | Yes | Yes | — | — |
| Reports | Yes | Yes | — | — |
| Team & access | Yes | — | — | — |

## Getting started

### Prerequisites

- Node.js 18 or newer
- pnpm

### Installation

From the repository root:

```powershell
cd frontend
pnpm install
pnpm dev
```

Open the local URL printed by Vite in a browser.

### Available scripts

Run the following commands from the `frontend` directory:

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the local development server |
| `pnpm build` | Create a production build |
| `pnpm preview` | Preview the production build locally |
| `pnpm lint` | Run ESLint checks |

## Mock data behavior

- Three facilities are seeded with sample locations and parking levels.
- Vehicle registration and exit actions update the shared in-browser parking state.
- Occupancy totals, active sessions, reports, dashboards, and activity records are synchronized through a shared React context.
- The parking state resets to the seed data when the page reloads.
- Only the remembered sign-in email is stored in `localStorage`.
- Exit fees are calculated for demonstration purposes; no actual payment is processed.
- Vehicle photos and uploaded session information exist only in memory for the current page session.

## Project structure

```text
ParkFlow/
├── README.md
└── frontend/
    ├── public/
    ├── src/
    │   ├── components/
    │   ├── context/
    │   ├── data/
    │   ├── services/
    │   ├── App.jsx
    │   └── main.jsx
    ├── package.json
    └── pnpm-lock.yaml
```

## Technology

- React 19
- Vite 8
- JavaScript (ES modules)
- CSS
- pnpm
- ESLint

## Security notes

This repository is a demonstration application. Authentication is simulated entirely in the browser, and the shared password is intentionally public for testing. Do not reuse real passwords or enter sensitive customer information.

For a production deployment, replace the mock authentication and in-memory state with:

- Server-side authentication and authorization
- Secure role and permission enforcement
- A persistent database
- Audit logging
- Payment-provider integration
- Environment-based configuration
- Appropriate encryption and privacy controls

## License

No license has been specified for this project.

# ParkFlow

ParkFlow is a parking facility management application with a React/Vite frontend and a Node.js, Express, and MySQL backend.

The final assessment backend is in [`Kwizera_David_ParkFlow_Backend/`](./Kwizera_David_ParkFlow_Backend/). Follow its [setup and deployment guide](./Kwizera_David_ParkFlow_Backend/README.md), review the [OpenAPI contract](./Kwizera_David_ParkFlow_Backend/docs/openapi.yaml), and use the [frontend integration notes](./Kwizera_David_ParkFlow_Backend/docs/FRONTEND_INTEGRATION.md). The frontend is currently a separate Vite application and still uses mock operational data.

## Quick start

1. Start MySQL (XAMPP steps are in the backend [database guide](./Kwizera_David_ParkFlow_Backend/database/README.md)) and import `Kwizera_David_ParkFlow_Backend/database/parkflow.sql` only for a fresh database.
2. In PowerShell, run `cd Kwizera_David_ParkFlow_Backend; Copy-Item .env.example .env`, configure `.env`, and generate a private JWT secret of at least 32 characters.
3. Run `pnpm install`, `pnpm test`, and `pnpm start` from the backend folder.
4. Check `http://localhost:5000/api/health`.

Never commit `.env` or real credentials. See the backend README for owner provisioning, API details, test database requirements, and deployment configuration.
