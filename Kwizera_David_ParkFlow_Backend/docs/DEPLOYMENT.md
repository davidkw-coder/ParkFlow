# Deployment preparation

Deployment has not been performed. No deployment URL is configured.

## Production checklist

1. Provision a supported MySQL 8.0.16+ database (or a verified compatible MariaDB release) and a least-privilege application account. Apply `database/parkflow.sql` only to a new database. For existing installations, inspect `database/migrations/` and apply only the migrations not already present after their preflight checks.
2. Store environment variables in the hosting platform's secret/configuration manager. Required settings: `NODE_ENV=production`, `PORT`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET` (at least 32 bytes, generated securely), and `CLIENT_URL` (exact HTTPS origin). Configure `JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`, `PARKING_CURRENCY`, and `SIMULATED_MOBILE_MONEY_SUCCESS_RATE` as appropriate. Never set `TEST_DB_*` to the production service.
3. Build the release from the committed `day2-backend` branch with Node.js 20+ and pnpm 12, then run `pnpm install --prod --frozen-lockfile` and start it with `pnpm start` (`node src/server.js`).
4. Terminate TLS at the platform ingress or a trusted reverse proxy. Keep Helmet enabled and configure CORS only for the frontend origin(s). The default in-memory auth rate limit is per process; a multi-instance deployment should use a shared rate-limit store. Configure proxy trust only for known proxy hops.
5. Provision the initial OWNER using the documented `pnpm bootstrap:owner` trusted local process. Do not expose provisioning credentials in deployment logs or repository files.
6. Verify `GET /api/health` returns 200 and reports the database as connected. Confirm that the expected frontend origin passes preflight and that an unapproved origin is rejected. Run production smoke checks with authorized test accounts before opening traffic.

Health checks reveal only application, environment, database connectivity status, and timestamp. They do not report host or credential details. Database backups, TLS, secret rotation, monitoring, and migration execution remain the deployer's responsibility.
