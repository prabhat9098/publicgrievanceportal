> Historical V1 reference. For current setup, security policy, test evidence and deployment requirements, use ../README.md and V2_RELEASE_AND_OPERATIONS.md.

# Satara Guardian Minister e-Office — proposal traceability

Source: user-provided *Proposal for Implementation of e-Office System, Guardian Minister's Office, Satara District*, pages 2–4. The scope below is grounded in that proposal. Additional implementation details are marked as such and require product-owner acceptance.

| PDF section | User-facing feature | API/storage | Status and caveats |
| --- | --- | --- | --- |
| 4.1 Online citizen application | `/` submit application | `POST /api/public/applications` | Implemented; requires runtime QA and release security review |
| 4.1 Supporting documents | Receipt-screen upload | `POST /api/public/applications/:id/documents`, signature validation, S3 adapter | Implemented; durable object storage not configured |
| 4.1 Auto inward number | Visible on submission receipt | `counters` transactional `IN-SAT-YEAR-#####` | Implemented; high-concurrency test pending |
| 4.1 SMS acknowledgement | SMS outbox entry | `queueSms` / optional Twilio dispatch | Queuing implemented; no real SMS until credentials, DLT/consent/templates |
| 4.1 Application status tracking | `/` Track tab (ID + secret token) | `POST /api/public/track` | Implemented; receipt token must be protected |
| 4.2 Online + physical letters | Staff inward form source field + file upload | `source_type=PHYSICAL/ONLINE/OFFICE`, `documents` | Implemented; staff must upload scans after/with registration |
| 4.2 Auto inward/outward numbering | Inward/outward forms and dispatch | separate transaction counters | Implemented; business numbering policy needs approval |
| 4.2 SMS/email/printed dispatch | Dispatch register & print letter | dispatch APIs; Twilio / Resend adapters | Print ready; external provider delivery requires setup |
| 4.2 Searchable register | `/applications`, `/dispatches` | Search/filter endpoints | Implemented as separate searchable views |
| 4.3 MLA/MP, former members, Corporator, Party Office, others | `/references` form and filters | references table, enum, create/update API | Implemented; reference letter linked to supporting case document |
| 4.3 Reference pendency/disposal | Reference register and `/reports` | case status join / reference grouped report | Implemented summary |
| 4.4 PA / Section / Department officers | `/movements`, `/team` | roles, assignments, movement ledger + acknowledgement | Implemented; detailed authority chain to be approved |
| 4.4 Guardian Minister view-only | Read-only dashboards, records, reports | `MINISTER` role, server-side write restriction | Implemented; complete privilege test pending |
| 4.4 Digital notes/remarks | Application notes, transfer notes | audited notes and movements | Implemented |
| 4.4 Time-bound tracking | Case due date, report overdue | `due_date`, overdue totals | Implemented baseline; escalation/alerts require workflow definition |
| 4.4 Complete audit trail | Application history + global audit | audit_logs on updates and movements | Implemented baseline, not cryptographically WORM |
| 5 Total received/disposed | Dashboard and MIS | overview + report APIs | Implemented |
| 5 Department-wise pendency | `/reports` | department aggregation | Implemented |
| 5 Reference-wise monitoring | `/reports` | reference aggregation | Implemented |
| 5 Urgent/priority cases | Dashboard filters, MIS | urgent totals, priority | Implemented |
| 5 Daily inward/outward | `/reports` daily table | inward cases, outgoing cases, distinct dispatch-generated outward numbers | Implemented aggregation; numbering reconciliation needs testing |
| 5 PDF/Excel reports | `/reports` Print/Save PDF, XLSX and CSV | XLSX export endpoint + browser print | Excel generator unit-tested standalone; PDF uses browser print (no server PDF API) |
| 6 Technology | React + Node + Knex | SQLite/local, PostgreSQL or MySQL URL | **React differs from proposal's Angular**; database MySQL option not production-tested |
| 6 Secured server in India / 256-bit encrypted APIs | Deployment requirement, not a feature | HTTPS headers, secure sessions, storage integrations | **Not satisfied or certified by demo deployment**. India-only infrastructure and precise encryption requirements need approval/verification |
| 7 Timeline/support | Planning requirement | Documentation | Not a claim of delivered training or 12-month maintenance |

**Beyond the PDF, from user instructions:** complete EN/HI/MR localization, mobile floating capsule navigation, audit metadata for every change, React instead of Angular, and an initial free demonstration hosting path. Browser/localization, performance and infrastructure acceptance testing remain open.

## Known launch blockers

1. A dependency installation / successful production build and `npm test` run are pending (authoring environment had no npm network access).
2. Live SMS and email need paid/free provider credentials, verified templates, delivery receipts and local regulatory compliance.
3. Persistent scanned-letter/document storage needs an India-resident S3-compatible store and tested restore.
4. Citizens' private data must not be used on free foreign-region demo infrastructure.
5. Data retention, legal records handling, disposal authority, escalation times, audit immutability, and official roles must be approved by the Guardian Minister's office.
6. Manual three-language QA needs to cover strings, date/number formatting, printing, errors and SMS templates, and must preserve original citizen testimony.
