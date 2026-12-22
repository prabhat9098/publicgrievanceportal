> Historical V1 reference. For current setup, security policy, test evidence and deployment requirements, use ../README.md and V2_RELEASE_AND_OPERATIONS.md.

# Satara Guardian Minister e-Office — React + Node.js full-stack source

This repository contains a mobile-first, multilingual **source-code implementation** of the Guardian Minister's Office, Satara District e-Office workflow. It combines a React/TypeScript single-page frontend, Node.js/Express/TypeScript backend, database schema, sample-data seed, server-side role permissions, audit tracking, tests, deployment config and documentation. The **entire frontend and backend are in this one folder**.

> **Status: working source candidate for a demo; not a certified government-production deployment.** The code has passed source syntax inspection and the custom Excel generator was tested. The authoring environment could not access npm, so a full dependency install, TypeScript typecheck, Vite build, API runtime test, browser test, accessibility/security audit and live deployment remain required. Use fictional data only until those pass.

> **Important proposal differences:** The PDF specifies **Angular + Node.js + MySQL** and **India-only secure hosting**. This implementation uses **React** because the requester subsequently specified React; it supports **MySQL (`mysql2`)**, PostgreSQL and local SQLite through Knex, but MySQL cloud integration has not been tested. A free Render/Neon demonstration deployment **does not establish India-only data residency**. Get written approval for the React substitution and use verified India-region services, backup and security controls for any real deployment. The PDF's “256-bit encrypted APIs” needs a defined TLS/encryption-at-rest specification rather than an unsupported blanket assurance.

## Functional coverage

| Scope | Implemented source behavior |
| --- | --- |
| Citizen applications | Public `/`, registration, application ID + private receipt tracking token, status look-up, supporting PDF/image upload, acknowledgement queued for SMS |
| Inward/outward | Distinct automatic register numbering, scanned physical letter intake, correspondence source, inward/outward application lists and search |
| References | MLA, MP, former MLA/MP, Corporator, Party Office and dignitary categorization, letter document linking, reference monitoring/pendency |
| File movement | PA, Section Officer, Department Officer assignments, transfer notes, due dates, acknowledgements, optimistic version checks, movement history |
| Guardian Minister | Special **MINISTER** role with read-only API enforcement for all mutations, plus dashboard/report access |
| Dispatch | SMS, email and printed correspondence register; printer-friendly letters; Twilio/Resend adapters with environment credentials |
| MIS | Received vs disposed, overdue/priority, department- and reference-wise pendency, daily inward/outward summary, CSV/XLSX and Print/Save PDF |
| Accountability | Mutation audit trail with actor, role, time, IP, request ID, changed data; case history and centralized audit search |
| Multilingual | English, Hindi, Marathi switch on public/office screens; translation dictionaries for labels, navigation, forms, statuses, report labels, navigation controls, SMS acknowledgement templates |
| Mobile usability | Responsive desktop sidebar and **floating capsule mobile tabs**, client-side lazy routes; no page navigation reload |
| Demo records | 28 fictional cases and applicants, reference examples, Satara departments, demo office users |

**Language limitations:** English/Hindi/Marathi dictionaries cover a large portion of the UI, but require final manual translation QA of every route, error message, generated output and runtime state. User-entered names, narrative text, reference numbers, submitted letters and legal evidence retain their original language; they are **never silently machine-translated or rewritten**. An official translation layer would need separate requirements, human review and preserving originals. See `docs/LOCALIZATION_GUIDE.md`.

**Production gaps:** A real SMS provider and consent/India DLT approvals, durable India-resident document storage, email domain verification, localized PDF print review, back-up/restore, security penetration testing, automated browser/accessibility tests, data retention/records lifecycle and operational SLA. Audit logs are application-append-only but not cryptographically tamper-evident or protected from database administrators. Department/record-level permissions need approval for sensitive cases. See `docs/SATARA_REQUIREMENTS_COVERAGE.md`.

## Layout

```text
EOffice_Satara_Fullstack/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── app.ts                # Auth, office admin, inward/outward, file APIs
│   │   │   ├── guardian.ts           # Public portal, refs, movements, dispatch, reports
│   │   │   ├── guardianDb.ts         # Incremental schema and Satara demo data
│   │   │   ├── reportXlsx.ts         # Excel file generation
│   │   │   ├── db.ts                 # Knex, demo records, schema
│   │   │   ├── security.ts           # RBAC, sessions, audit
│   │   │   ├── sms.ts                # SMS provider, OTP, outbox
│   │   │   ├── storage.ts            # Local or S3-compatible document uploads
│   │   │   └── index.ts              # Server lifecycle
│   │   └── test/                     # API integration test source
│   └── web/
│       ├── src/components/          # Shared components, desktop/mobile shells
│       ├── src/pages/               # Citizen + office screens
│       ├── src/i18n.tsx              # Locale context/dictionaries
│       ├── src/translations-extra.ts # More locale strings
│       ├── src/main.tsx              # Lazy routing and permissions
│       └── src/styles.css            # Design system and responsive styling
├── docs/                              # Requirements, i18n, security, QA, deployment
├── .env.example
├── render.yaml                        # Demo hosting blueprint (NOT India-compliant)
├── package.json                       # npm workspaces
└── scripts-setup-demo.mjs
```

## Start locally

Requires **Node.js 22+**, npm 10+, and access to npm registry.

```bash
# 1. Extract this ZIP; open a terminal in the extracted folder.
npm install

# 2. Creates .env from .env.example if not present.
npm run setup:demo

# 3. Runs Node API and React/Vite frontend in development.
npm run dev
```

- Public citizen portal: **http://localhost:5173/**
- Office login: **http://localhost:5173/login**
- Office dashboard: **http://localhost:5173/dashboard** (login required)
- API health endpoint: **http://localhost:4000/api/health**
- Local demo admin email: `demo.admin@eoffice.test`
- Local-only demo admin password from `.env.example`: `Demo@2026!`
- Local demo staff OTP (simulated, not actually sent): use a seeded demo staff phone (`9000000002`, `9000000003`, or the new demo role numbers `9000000011`–`9000000014`) with **Staff OTP**. Mock OTP is **not available in production**.

Public citizen applications create a receipt with a **private tracking token** and a separate application ID. Keep both to track later. SMS delivery is disabled by default; generated acknowledgement entries are visible in the SMS outbox to authorized office staff.

## Validation, build and run a single-server production-style build

```bash
npm run check       # API and frontend TypeScript typechecks
npm test            # API integration tests + frontend typecheck
npm run build       # Outputs apps/web/dist and apps/api/dist
npm start           # Serves API + React from same Node process on port 4000
```

With a build present, open `http://localhost:4000` (citizen portal), `/login` (staff), and `/api/health`.

**If `npm install`, `npm run check` or `npm test` fails, fix the reported error before deploying.** This artifact contains source code; it does not include prebuilt `dist` bundles, `node_modules`, actual SMS messages, or a public website URL.

## Database configuration

- `.env` with no `DATABASE_URL`: local SQLite (`apps/api/data/eoffice.sqlite`). For local evaluation only.
- `DATABASE_URL=postgresql://...`: PostgreSQL through `pg` driver.
- `DATABASE_URL=mysql://...`: MySQL through `mysql2` driver (requires compatibility testing; proposal specifies MySQL).
- `SEED_DEMO=true` only for **fictional demonstration**; it creates sample cases and administrator from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`. A secure first-admin bootstrap and schema migration strategy are required before disabling seeding for a real system.

The demo admin password is used at account creation. Changing the environment variable afterward does not reset the stored password. Do not expose database URLs, OTP peppers, cloud credentials or real passwords in a public repository.

## Demo cloud deployment (not for real government records)

1. Push the extracted folder to a **private GitHub repository** with `package.json` and `render.yaml` at the root.
2. Create a free Neon PostgreSQL database and privately copy its connection string.
3. In Render choose **New → Blueprint** and connect the repository.
4. Enter private `DATABASE_URL` and `SEED_ADMIN_PASSWORD` when prompted; the Blueprint includes `SEED_DEMO=true` and other defaults.
5. Deploy, wait for **Live**, verify `/api/health`, open the assigned HTTPS URL, then log in with the admin password you set.

**Host warning:** Free Render services sleep when inactive, and the local filesystem is ephemeral. Use persistent object storage for documents (see `.env.example`). Render's available regions do not satisfy the proposal's India-only hosting condition; choose India-region hosting and database for a real deployment. No live external account is connected, so this ZIP does **not** create a public URL on its own.

## What else needs real deployment configuration?

- **Real SMS/OTP**: set `SMS_PROVIDER=twilio` with valid `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`, approved templates, and India telecom compliance. Enable `SMS_NOTIFICATIONS_ENABLED=true` only after validation. Client account/provider costs are not included.
- **Email dispatch**: set `RESEND_API_KEY` and `EMAIL_FROM` for a verified sender domain.
- **File uploads**: set `STORAGE_DRIVER=s3` and the S3-compatible bucket/region/credentials. Government information requires verified India storage region, backups and access controls.
- **Secrets**: create a unique high-entropy `OTP_PEPPER` and administrator password; keep secrets in the hosting provider's private environment manager.

## Documentation index

- `docs/SATARA_REQUIREMENTS_COVERAGE.md`: scope-to-feature mapping and limitations.
- `docs/LOCALIZATION_GUIDE.md`: English/Hindi/Marathi rules and QA.
- `docs/DEPLOYMENT_AND_TESTING.md`: test steps, cloud deployment and India-only caveat.
- `docs/SECURITY_AND_RELEASE.md`: existing risk and release checklist.
- `docs/QA_CHECKLIST.md`: baseline 50 manual QA tests to execute in a running browser.

**Licensing and official use:** This is a demonstration implementation. Do not imply endorsement or production approval by the Government of Maharashtra, Guardian Minister's Office or the proposal author. Get official naming, branding, role, workflow, records, privacy, SMS, encryption and hosting requirements signed off before production launch.
