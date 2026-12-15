# ParkFlow

Responsive React + Vite ParkFlow workspace with mock authentication, dashboard, parking spaces, vehicle registration, active sessions, vehicle exit, activity log, locations, reports, and team access. Authentication and parking data are simulated in the browser; no backend, payment service, or database is used.

The shared parking context seeds three fictional facilities with 420 spaces, 252 active sessions, completed history, and activity records. Registration and exit actions update the same slots, sessions, location totals, dashboard metrics, reports, and activity log. The supplied silver Hyundai Tucson image is used in the sample session data. Parking state resets on page reload; only remembered sign-in is stored in local storage.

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

Selecting "Remember me" stores the signed-in account in local storage. Sign out clears it. Vehicle photos are optional and retained only in memory for the current page session. Vehicle exit uses a simulated hourly fee and payment selection; no real payment is processed.
