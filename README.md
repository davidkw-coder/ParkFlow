<div align="center">

  <img src="frontend/public/parkflow-logo.png" alt="ParkFlow logo" width="88">

  # ParkFlow

  **Parking operations workspace**

  A responsive React application for facility and parking-session workflows.

</div>

---

## Project overview

ParkFlow is a React 19 and Vite frontend prototype for parking teams. It brings facility availability, vehicle entry, active sessions, checkout, activity, and reports into one responsive workspace.

> **Prototype status:** The current `main` branch uses browser-side demo authentication and in-memory sample parking data. It is not connected to a live database or payment provider. Demo credentials below work only in this frontend.

## Try the attendant demo

Use this account on the sign-in page:

| Field | Demo value |
| --- | --- |
| Role | Attendant |
| Email | `attendant@parkflow.demo` |
| Password | `ParkFlow2026!` |

These are public prototype credentials defined in the frontend; they do not create or authenticate a MySQL backend user. Do not reuse the password for any real account. For a real attendant account, use the protected registration flow in the [ParkFlow backend](https://github.com/davidkw-coder/ParkFlow/tree/day2-backend) with an authorized OWNER or MANAGER and assign the attendant to a facility.

## Features

| Workspace | What it demonstrates |
| --- | --- |
| Dashboard | Facility occupancy, current sessions, and recent activity. |
| Parking spaces | Browse slots and inspect their displayed status. |
| Register vehicle | Add a sample active session and assign an available slot. |
| Active sessions | Search and review vehicles in the current sample dataset. |
| Process exit | Demonstrate the checkout screen and simulated payment result. |
| Activity log and reports | Explore sample operational history and filters. |
| Locations | Switch between sample facilities. |
| Team & access | View the prototype's role-based navigation. |

The interface has `Owner`, `Manager`, `Attendant`, and `Cashier` demo profiles. The current demo simulates role-based navigation in the browser; it does not provide backend security enforcement.

## Architecture

```mermaid
flowchart LR
    Staff[Parking staff] --> UI[React and Vite frontend]
    UI --> Auth[Demo authentication]
    UI --> State[In-memory parking context]
    Backend[Separate Express and MySQL backend] -. planned integration .-> UI
```

The backend is maintained in a separate repository on [`day2-backend`](https://github.com/davidkw-coder/ParkFlow/tree/day2-backend). The frontend files in this `main` checkout still use their demo services; the demo login above is not a backend account.

## Run locally

### Requirements

- Node.js 20 or newer
- pnpm

### Install and start

From the repository root, use PowerShell:

```powershell
cd frontend
pnpm install
pnpm dev
```

Open the local URL printed by Vite, typically `http://localhost:5173`.

### Frontend commands

Run these from `frontend/`:

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the Vite development server. |
| `pnpm build` | Create a production build in `dist/`. |
| `pnpm preview` | Preview the production build locally. |
| `pnpm lint` | Run ESLint. |

## Repository structure

```text
ParkFlow/
├── frontend/
│   ├── public/             # Brand assets
│   ├── src/
│   │   ├── components/     # Workspace pages and UI components
│   │   ├── context/        # In-memory parking state
│   │   ├── data/           # Prototype facilities and sample records
│   │   ├── services/       # Demo authentication
│   │   └── App.jsx
│   ├── package.json
│   └── pnpm-lock.yaml
└── README.md
```

## Security and production notes

- The attendant credentials above are intentionally public demo credentials. They are not suitable for production.
- Do not put real passwords, API keys, JWTs, or database credentials in this README or frontend code.
- The current frontend stores no authoritative user permissions; browser-side role navigation is only for demonstrating the interface.
- Checkout is simulated and does not process a real payment.
- A live deployment requires connecting the frontend to the backend API, provisioning real user accounts, configuring CORS and environment variables, and verifying the database-backed workflows.
