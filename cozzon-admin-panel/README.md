# CozzoN admin control panel

Use the matching CozzoN backend 0.3.0 and Node.js 22.12 or later. All business data is loaded over the API. Staff access requires a verified account, password and six-digit authenticator code.

## Start locally

1. In the backend directory follow the README to configure an isolated local MySQL database, generate the Prisma client and apply migrations. For a new database, run `npm run db:seed` once with your administrator credentials and authenticator secret. An existing administrator can sign in directly.
2. In that directory run `npm run build`, then start `npm start` and `npm run worker` in separate terminals. Confirm [database readiness](http://127.0.0.1:3000/health/ready).
3. In this directory run `npm ci` once and `npm run dev`. Open [the control panel](http://127.0.0.1:5174). Local requests for `/api/v1` and `/health` go through Vite to the backend on port 3000. If the port differs, copy `.env.example` to `.env` and change `COZZON_API_TARGET`.
4. Use a staff email, password and current time-based code. Reloading checks the admin session using a separate HTTP-only cookie. It expires 30 days after login or earlier if revoked. Sign out ends the server session. My account displays recent sessions and supports revocation.

## Daily operations

- Dashboard and reports use creation dates. Net collections are payments received less refunds. Order CSV exports contain up to 100 records per page.
- Catalogue and inventory cover categories, attributes, products, variants, slabs, promotions, special customer prices, CSV and stock movements. Upload catalogue assets from the media library.
- For manual orders, select a customer, billing and shipping addresses, and variants. Review the server price before confirming. Order details include payments, cancellation, production, fulfilment and documents. Payments and refunds use separate staff permissions.
- Customer, CRM, quotation and booking records open in detail panels. Staff can prepare proofs and manage production. Customer decisions still require customer access.
- Business settings, content, feedback and media have separate workspaces. System health shows worker heartbeat, queue and resource information. Failed tasks can be retried in background jobs.
- A super administrator creates a role before adding a staff member. Select the permissions appropriate to the job. The staff member should save their unique TOTP setup key in their authenticator during enrolment. The panel displays the key during setup only. Use My account to change the initial password.

## Local checks

Run `npm run check` and `npm run build`. The browser test starts the compiled preview server. Use an isolated backend running with development transports and a dedicated test database. The test adds categories, leads, roles and users.

Set `COZZON_API_TARGET` to the isolated API origin, and `CHROME_PATH` to a local Chrome executable or install Playwright Chromium. Set `PANEL_TEST_EMAIL`, `PANEL_TEST_PASSWORD` and a fresh `PANEL_TEST_CODE` for a test super administrator. Set `PANEL_TEST_STAFF_SECRET` and `PANEL_TEST_STAFF_CODE` using a new test-only Base32 authenticator key and its current code. Run `npm test` immediately. Generate fresh values for each run. Keep test variables in the test runner environment.

The source and lockfile support a clean install. A built copy is included in the local package. To serve that copy through the local API proxy, run `npm run preview` after installing dependencies.
