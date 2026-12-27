# Testing and verification — 0.3.0

Run npm ci, npm run db:generate, npm run check, npm run lint, npm test, npm run test:coverage and npm run build. Integration tests require RUN_DB_TESTS=1, NODE_ENV=test, distinct test JWT secrets, a test encryption key, development payment/mail configuration and a database URL ending in /cozzon_test. Install FFmpeg and set FFMPEG_PATH to exercise video upload. Never run automated test writes against the configured production database.

## Admin release verification

The companion panel test uses the compiled Vite build, a local Fastify server and an isolated MySQL schema. Its setup and required environment variables are in the admin panel README. The database suite covers the additional staff profile, role denial, customer lookup, address list, product variants and manual price preview endpoints. SMTP authentication was verified separately. A provider inbox delivery check requires a designated recipient.

The updated backend passed TypeScript, ESLint, compilation and all nine tests across four suites on isolated MySQL. The latest V8 coverage was 65.19% statements, 56.31% branches, 58.69% functions and 74.77% lines. The local test server used a fresh schema for migration verification. A second local development schema upgraded from the first migration and passed staff sign-in and database readiness through the panel proxy.

Chrome visited 26 admin routes without an unexpected API failure. The browser test added a category, a lead, a restricted role and a staff account. It confirmed that the employee could open the CRM on mobile, could not retrieve the staff list (403), and received 401 after sign-out. The admin build passed type checking. npm audit reported zero vulnerabilities in both lockfiles at verification time.

The configured SMTP account accepted secure authentication. Message delivery to a designated test inbox and test-mode Razorpay account verification remain outstanding.

The figures below describe the previous 0.2.0 baseline.

## Latest local results (Vitest 5.1.2)

| Verification | Result |
|---|---|
| TypeScript strict build and check | Passed |
| ESLint | Passed |
| Prisma client generation and schema validation | Passed |
| MySQL 8.4 migration deploy and migration status | Three migrations applied; schema up to date |
| Vitest | 4 suites, 9 tests passed |
| Source coverage | Lines 78.44%, statements 67.99%, branches 58.31%, functions 60.98% |
| Production and development dependency audit | Zero reported vulnerabilities after patched Vitest upgrade |
| FFmpeg video upload, conversion, download and deletion | Passed |
| Preflight database, disk, storage and FFmpeg | Passed |
| Nginx configuration syntax | Passed in official stable Nginx container |
| Bash deploy and backup script syntax | Passed |
| Backup archive and restored file checksums, record counts | Passed |

Integration scenarios cover authentication including verification-email delivery through local transport, denial for invalid tokens, TOTP/refresh replay, RBAC denial, CSV import/export, active promotions, catalogue filtering, guest cart consumption, accepted negotiated quotation PDF and conversion, idempotent checkout/capture, production artwork proof approvals, partial cancellation with production disposition/refund, receipts and tax invoices, correction PDFs, shipments, feedback moderation, lead activities/follow-up/conversion, reporting and private media access. The provider-boundary test simulates the external Razorpay API and verifies real HMAC bytes, durable failed-event storage, recovery by receipt, concurrent duplicate replay and late-capture reconciliation. Queue claim and abandoned-job recovery are tested. No live service credentials were used.

The newer Vitest release changes instrumentation and reports lower coverage than the earlier 0.1.0 tooling for the same style of code. Coverage is the latest observed measurement, not exhaustive proof of all business branches.

Remaining release verification requires actual test-mode Razorpay/SMTP credentials, configured VPS TLS/permissions, accountant review and independent security/failure testing. See IMPLEMENTATION_STATUS.md.

