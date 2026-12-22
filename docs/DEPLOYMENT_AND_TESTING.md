> Historical V1 reference. For current setup, security policy, test evidence and deployment requirements, use ../README.md and V2_RELEASE_AND_OPERATIONS.md.

# Setup, testing and release sequence

## Developer start

```
npm install
npm run setup:demo
npm run dev
```

- React citizen portal: `http://localhost:5173`
- React office login: `http://localhost:5173/login`
- Express health endpoint: `http://localhost:4000/api/health`

### Test + build

```
npm run check
npm test
npm run build
npm start
```

After building, the Express server serves the React dist directory at `/`. Confirm `/citizen`, `/login`, `/dashboard`, `/applications`, `/references`, `/movements`, `/dispatches`, `/reports` all work; refresh a deep route to verify fallback routing.

## Security/functional test scenarios

1. Admin password login; cookie/session present; logout clears session.
2. Officer mock OTP (development only) and all office roles including MINISTER.
3. Create citizen request; confirm receipt, unique inward number, duplicate-blocking logic and private tracking.
4. Create staff inward with `PHYSICAL` source; attach a scanned PDF. Verify the corresponding record, filename and byte-level download.
5. Add MLA/MP/EX_MLA/EX_MP/CORPORATOR/PARTY_OFFICE/DIGNITARY references; select an existing letter in application documents; search by reference type and name.
6. Transfer file from PA to Section Officer; require acknowledgement by receiving officer. Ensure a simultaneous transfer returns 409 and previous movement is preserved.
7. Print a dispatch, mark it printed, create SMS and email dispatch and verify provider-disabled messages do not claim delivery.
8. MIS summaries, date filters, department/reference pending cases, daily inward/outward, UTF-8 CSV/XLSX, Print/Save PDF in Hindi/Marathi.
9. Minister can read cases/reports but **all POST/PATCH/DELETE operations return 403**.
10. Edit a case note, applicant, user role or lookup: audit actor/time/IP/diff visible.
11. Change language mid-form on desktop and phone; all system copy updates with no document reload; original citizen prose stays as entered.
12. Verify 320px/375px/390px phone screens, floating navigation capsule, keyboard focus, long Devanagari copy and colour contrast.

## Free demo hosting

1. Upload source (not the ZIP) to a private GitHub repository with package.json and render.yaml in repository root.
2. Create free Neon PostgreSQL database; securely copy its connection string.
3. On Render, create a Blueprint from `render.yaml`, set `DATABASE_URL` and `SEED_ADMIN_PASSWORD` as private environment variables.
4. Deploy, confirm build logs and `/api/health`, open `/login` and create/read/update a fictional application.
5. Display the host-assigned public URL to the client **only after** verification. A URL is not included with this source ZIP.

**This is demo-only deployment.** Free Render service sleeps when idle, local uploads are ephemeral, and Render/Neon regions are **not a verified India-only secure hosting solution**. Real Guardian Minister office records must be hosted in approved India regions with confirmed data residency, encryption in transit and at rest, backup/restore, access separation, monitoring and an approved SLA.

## Production release blockers

- Full npm install/typecheck/build/API integration/visual test on network-enabled system.
- Security review and penetration test, CSRF/CORS/cookie policy, rate limiting, automated scanning, confidential-file access checks, incident response.
- Schema migration versioning/rollback; load/stampede testing for registration counters; proper indexes.
- India-resident durable storage and tested backups; signed data processing and retention agreements.
- Official authority matrix: ministers, PAs, sections, departments, approvals, escalations, transfers, SLA deadlines.
- Real SMS/email credentials, approvals, verified sender, costs, retries, delivery status handling.
- Real human QA of translations, accessibility, low-end Android devices, screen readers, export/printing and public messaging.
