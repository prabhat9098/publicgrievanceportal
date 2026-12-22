# Public Grievance Portal — V3
Complete React + TypeScript / Node Express / Knex source. Original color palette, Manrope and DM Sans fonts, public portal, sidebar and mobile dock retained. This release improves workflow and security; it is a **tested local/staging candidate, not yet approved for real citizen data**.

## Windows CMD: run from a fresh extracted folder
1. Install Node.js 22 LTS or 24 LTS (64-bit). Verify `node -v` and `npm -v`. Use Windows Command Prompt (not PowerShell).
2. Extract the ZIP to a normal writable path, then in CMD:
```cmd
cd /d "C:\Users\WIN\Downloads\Public_Grievance_Portal_V3"
npm ci
npm run setup:demo
npm run dev
```
Open http://localhost:5173/ for citizen portal, http://localhost:5173/login for staff. API is http://localhost:4000/api/health. The terminal must stay open. Ctrl+C stops it.
If port 4000/5173 is occupied, stop the old Public Grievance Portal process. If native better-sqlite3 install fails, use Node LTS x64 and install Visual Studio Build Tools C++ workload and Python if compilation is necessary. Do not bypass dependency errors with --force.

### Demo sign in
- Admin email `demo.admin@grievance.test`, password `Demo@2026!` (local demo only).
- Staff `9000000002`; officer `9000000003`; minister `9000000011`; PA `9000000012`; section officer `9000000013`; department officer `9000000014`. Enter the on-screen development OTP.
- Citizen application requests an OTP; use the displayed development code. No real SMS is required in mock mode.
- New staff: Admin → Team management → Add team member. Staff enter their registered mobile and verify OTP. No unrestricted public staff registration. Confirm identity and mobile number before creating or enabling staff.

### Verify / production-style local build
Stop the dev server first, then:
```cmd
npm run check
npm test
npm run i18n:check
npm run build
npm start
```
Open http://localhost:4000/login. This is a compiled frontend and API served together, but still uses the development .env and mock SMS. To test administrator MFA locally, set `ADMIN_MFA=true` in .env, restart, and log in with password then the displayed development OTP. The setup script never overwrites an existing .env.

## Temporary online demo (Windows CMD)
Stop any older servers on port 4000. In the extracted project directory:
```cmd
npm ci
npm run build
npm run demo:live
```
Install cloudflared from https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/ and open a second CMD:
```cmd
cloudflared tunnel --url http://127.0.0.1:4000
```
Share the HTTPS trycloudflare.com URL printed by cloudflared with your authorized reviewers. The browser asks for username **demo** and the random access password printed in the first terminal. Then use the separate demo admin account or mock staff OTP. Do not share the password publicly. Both terminals must remain open and connected; Ctrl+C stops the tunnel and server. Each new demo starts with a fresh fictional database and independent attachments in an OS temporary directory, deleted on normal shutdown. It never uses the normal local database. If interrupted uncleanly, remove the leftover grievance-demo-* temporary directory yourself. Do not upload actual citizen records; no live SMS, production antivirus or backup service is used. Quick Tunnels are not permanent hosting. Tunnel operation depends on your PC/network and is not guaranteed.

## Files and modules
- `apps/web/src`: original theme, React screens, responsive layout and translations.
- `apps/api/src`: Express API, access policy, sessions, OTP, application and related registers, database migration, SMS delivery and private files.
- `apps/api/test`: original workflow tests and V2 security regression tests.
- `package-lock.json`: pinned dependency graph; use npm ci.
- `.env.example`: local demo defaults; **never copy demo credentials into production**.
- `docs/V2_RELEASE_AND_OPERATIONS.md`: authoritative release notes, production prerequisites, limitations and backup instructions. Older docs are preserved for reference; use V2 instructions wherever they differ.
- `docs/SATARA_REQUIREMENTS_COVERAGE.md`: original requirements coverage matrix (historical; V2 notes supersede).
- `render.yaml`: illustrative deployment template, not a government-ready deployment.

## Upgrading an existing installation
Back up the database and uploaded files first. Keep the existing .env. Extract separately; replace source, not data. Copy or restore database and file storage to the configured locations; local default is apps/api/data. Run npm ci, npm run build and npm start. Incremental migration adds the new fields and table on startup. Old sessions require a new sign-in (cookie renamed); old OTPs expire and need a fresh request. If you have an older local demo .env, set SEED_ADMIN_EMAIL=demo.admin@grievance.test; the known demo admin email is migrated without resetting its password. Do not change real account emails. Test restoration and migrate a staging copy before touching production. Do not enable demo seeding against a real database.

## Deployment
See the V2 operations guide. Production startup rejects demo data, mock SMS, local file storage, missing scanner or missing secret configuration. Live deployment also requires a real database and secure India-based infrastructure approved by the office, DLT-approved SMS arrangements, separate backup / restore and independent security assessment.

## V3 validation and limitations
The public form now accepts optional supporting documents before final submission. Legacy JSON application creation and supplemental document uploads remain available. Database changes and initial documents are committed together, with best-effort storage cleanup on failure. Submission retries with the same private token recover the existing receipt. A crash between external file storage and database commit can still leave orphan files; production storage reconciliation is required.
Automated validation: TypeScript checks, frontend/backend build, static translation check (535 keys, zero static issues), 18 backend tests including document rollback and retry, and local temporary-demo authentication/health smoke checks. Windows CMD and the external Quick Tunnel have not been executed from a Windows PC here. Full visual regression testing, real SMS/DLT, scanner, PostgreSQL/MySQL and live private storage, backup/restore, accessibility and independent security acceptance remain to be performed. This archive is not a production authorization.
