> Historical V1 reference. For current setup, security policy, test evidence and deployment requirements, use ../README.md and V2_RELEASE_AND_OPERATIONS.md.

# Security, privacy and release gates

**This project is not yet approved to store real government or confidential citizen data.** The code implements important safeguards, but formal production readiness needs processes, secure infrastructure, independent testing and real stakeholder approvals.

## Controls included

- Server-authorized roles on every write path (ADMIN / OFFICER / STAFF / VIEWER).
- bcrypt-hashed password authentication, opaque HttpOnly cookie sessions, 8-hour expiration and revocation on account deactivation.
- OTP HMAC digest + server-side expiration and attempt limit. Only development mode permits mock SMS codes in responses.
- Rate-limited login / OTP endpoints and same-origin request integrity checks.
- Input schema validation and HTML/JS-safe React rendering.
- Protected file downloads; server-verified MIME by file signature; 10 MB limit; optional private S3 storage.
- Version-based concurrent edit detection and transactional before/after audit writes.
- Production startup refuses ephemeral SQLite storage.
- Production refuses mock SMS provider.
- No password or OTP pepper needs to be embedded in frontend code.

## Required tasks before live operations

### Identity and authorization

- Add MFA for administrators; consider password reset with identity verification and enforced rotation for compromised credentials.
- Enforce specific permitted **status transitions** and department-based, case-level authorization. Current RBAC is role-wide, and every logged-in role can read cases and applicant profiles.
- Rate-limit verification per account/device/phone, device challenge or captcha for suspected abuse, and monitor account lockout patterns.
- Implement session cleanup, optional idle timeout, administrative revocation and IP/device anomaly detection.

### Personal data and records

- Obtain consent/legal grounds for applicant information. Define access retention and erasure policies, redaction and immutable high-integrity event logs.
- Audit logs currently include original/updated user or applicant fields; establish protection and possible selective redaction for sensitive PII.
- Encrypt backups and storage; enforce TLS, key rotation, least-privilege DB access and confidential environment variables.
- Use durable object storage, virus scanning, size quotas, backups and authenticated access restrictions.
- Verify attachment/document access for every record according to real office permissions.

### SMS delivery

- Add provider account, approved SMS templates, sender verification, delivery receipt webhooks, deduplication and idempotency.
- Ensure recipient consent, allowed hours and local DLT/telecom requirements (India) or applicable jurisdiction.
- Replace the in-process timer with a reliable queue/worker for scale, downtime retries and observability.
- Never run `SMS_PROVIDER=mock` or expose test codes in a public deployment.

### Availability and quality

- Use version-controlled migration scripts with rollback plans (initial schema currently created on startup).
- Introduce automated dependency checks, SAST/DAST, secret scanning, API security tests, SOC monitoring and uptime alerts.
- Back up PostgreSQL with restore drills, implement an RPO/RTO policy and manage expected SMS/hosting service costs.
- Add E2E Cypress/Playwright suites on real browser builds, concurrency/load tests and a proper accessibility audit.
- Carry out a manual security review, third-party penetration test and release signoff by responsible stakeholders.
- Expand English/Hindi/Marathi translations beyond navigation; conduct full content/legal copy review.

## Pre-release smoke test

1. Deploy from a private, tagged Git commit, with a **generated lockfile** committed.
2. Verify database migration output and `/api/health`.
3. Log in as a new admin with the configured strong password; confirm secure cookies.
4. Verify `GET /api/applications` without a valid cookie returns 401.
5. Create an application as STAFF; verify admin can see it, it persists after restart, and audit who/when/before/after is correct.
6. Confirm STAFF status updates and VIEWER write attempts are denied.
7. Test concurrent update conflicts: second save must receive 409 and preserve first update.
8. Verify file upload/download through a private object store survives restart.
9. Send an approved real SMS to a consented test number and verify provider delivery receipt and billing.
10. Audit mobile navigation, focus, dark/light system settings, at least five viewport widths, and production browser console.
11. Rotate keys; test backups/restoration; document incidents/rollback plan.
