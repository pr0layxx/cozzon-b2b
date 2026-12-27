# CozzoN local workspace

Open [CozzoN Admin](http://127.0.0.1:5174) while the API, worker and admin preview are running. Use a staff email, password and current time-based six-digit code. Sign in with the administrator to open Staff & roles. Create a role, select its permissions, then enrol each employee with a separate authenticator key.

Open the [buyer storefront](http://127.0.0.1:5175) for shopping and the [storefront guide](./cozzon-b2b-frontend/README.md) for catalogue setup.

## Restart this workspace on Windows

1. Start the configured MySQL service. Keep the backend, panel and frontend folders beside the PowerShell launcher.
2. Run `pwsh -NoProfile -File .\Start-CozzoN.ps1` in this directory. The launcher checks readiness, starts the background worker, and binds the panel to loopback. Keep the console open. Ctrl+C stops the four application processes.
3. Open the URL above. Check System health once the worker has had time to complete a scheduled task.

## New local installation

Install Node.js 22.12 or newer, MySQL 8.4 or newer and FFmpeg. Follow the backend README to create a private local .env, generate Prisma, apply migrations and bootstrap a first administrator. Start the API and worker on the same database. On other operating systems the two project READMEs describe the individual commands.

The backend folder contains version 0.3.0. The panel folder contains React source, Playwright tests and the Vite build. Credentials, business records, uploads, test databases and dependency directories are excluded from the portable archive.

## Local verification

The backend passed TypeScript, ESLint, build and the MySQL suite. The panel passed TypeScript and the Vite build. The browser scenario exercised staff login, navigation, catalogue and CRM writes, role creation, staff enrolment, mobile menus, permission denial and revoked sessions. The results are recorded in the backend testing guide.

Before using live transactions, confirm test-provider results and review tax and invoicing settings with your accountant. CozzoN records invoice corrections and payment reconciliation as separate operations.
