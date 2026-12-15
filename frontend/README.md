# ParkFlow

Responsive React + Vite sign-in and role-aware workspace shell for Part 2 of the ParkFlow assessment. Authentication is simulated locally; no backend or database is used. Workspace sections other than the dashboard are navigation-ready placeholders for Part 3.

## Run locally

```sh
cd frontend
pnpm install
pnpm dev
```

Run the production build and lint checks with `pnpm build` and `pnpm lint`.

## Mock accounts

All accounts use the password `ParkFlow2026!`. Sign in with an email below or its matching phone number.

| Role | Email | Phone |
| --- | --- | --- |
| Owner | `owner@parkflow.demo` | `+1 415 555 0101` |
| Manager | `manager@parkflow.demo` | `+1 415 555 0102` |
| Attendant | `attendant@parkflow.demo` | `+1 415 555 0103` |
| Cashier | `cashier@parkflow.demo` | `+1 415 555 0104` |

Selecting “Remember me” stores the signed-in account in local storage. Sign out clears it.
