> Historical V1 reference. For current setup, security policy, test evidence and deployment requirements, use ../README.md and V2_RELEASE_AND_OPERATIONS.md.

# Technical architecture

```text
            Browser / phone
         React 19 + React Router
        React Query + typed fetch
                 |
       same-origin HTTPS /api
                 |
      Node 22 + Express 5 API
       |       |       |       |
    Auth   Actions  Files   SMS outbox
       |       |       |       |
    Session  Knex   Storage  Twilio adapter
     hash     |     adapter   (opt-in)
       \      |      /
           PostgreSQL
         (Neon on free demo)

Local development: SQLite + local uploads; npm dev runs Vite and API.
Production build: Node serves dist web assets and the API from one host.
```

## Frontend

- Fully client-side React Router navigation. Route components lazy-loaded on demand.
- React Query caches remote API data with a 30-second stale time; mutations invalidate relevant keys.
- CSS-only responsive layout and floating dock. Main breakpoints at 1120px, 720px and 400px; safe-area support.
- Accessible semantic forms and readable focus outlines. Independent keyboard, screen reader, contrast and cross-browser QA is still required.
- Credentials never stored in localStorage; session cookie is HTTP-only and validated on the server.

## Backend

- Zod schemas validate server-side requests and enforce lengths, enum values and ID formats.
- Knex is the SQL abstraction: SQLite file locally, PostgreSQL using `DATABASE_URL` in production.
- `migrate()` sets up all tables on first startup; upgrade to versioned migrations before formal production release.
- Every important change is written to `audit_logs` in the same SQL transaction as the entity update, which prevents successful data changes without matching audit entries.
- Changes store `before_json`, `after_json` and field names, actor ID/name/role, UTC timestamp, IP, user-agent and request ID. Cases also present a history timeline.
- Case editing uses `version` plus an atomic conditional SQL update. Stale edits yield 409 Conflict.
- Audit rows cannot be edited/deleted from API routes. For high assurance, use append-only DB policies/WORM external log replication.
- Authentication: Admin password with bcrypt, staff OTP 6 digits with HMAC pepper, short expiration, limited attempts, single-use challenge. Session cookies store a random opaque token; only SHA-256 of token is persisted.
- CSRF defense: a non-simple custom request header and same-origin `Origin` check. XSS protections include React escapes and Helmet CSP. Test and harden CSP before release.
- File upload: 10 MB in-memory multer, checks magic bytes, stores SHA-256 hash, optional private S3 object store.
- SMS outbox generated on application submission/status changes; sending has a provider adapter. As designed, sending is explicitly opt-in; it cannot incur live SMS charges from sample data by default.

## Data model

`users`, `sessions`, `otp_challenges`, `lookups`, `applicants`, `applications`, `notes`, `documents`, `audit_logs`, `notification_outbox`, `counters`.

For very large datasets, add PostgreSQL full-text search and indexes for common filters, structured pagination cursors, queued work, audit-event partitioning and retention policies. Current implementation uses offset pagination and SQL `LIKE` for modest demo scale.

## Operational model

**Free preview:** Render free single web service + Neon free Postgres. GitHub source deployment. Warm starts depend on traffic and Render policy, and data retention depends on external Postgres. The local filesystem is ephemeral. No provider is connected by this project alone.

**Actual production:** paid reliable instances, multi-AZ Postgres/restore tested, object storage with malware scanning, email/SMS worker queues, monitoring, alerts, backup retention, documented data handling and a penetration-tested release.
