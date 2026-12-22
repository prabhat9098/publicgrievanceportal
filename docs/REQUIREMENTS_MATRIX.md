> Historical V1 reference. For current setup, security policy, test evidence and deployment requirements, use ../README.md and V2_RELEASE_AND_OPERATIONS.md.

# Source workflow mapping — original E-Office → Nova

The original source ZIP contained independent HTML pages with JavaScript and a PHP API integration. The new build is an original React SPA and Node.js API, with all private data kept in a database instead of only browser local storage.

| Source screen / requirement | Nova implementation | Notes / acceptance test |
| --- | --- | --- |
| `index.html` admin and staff login | `/login` (email/password + staff mobile OTP) | HTTP-only sessions. Real SMS requires provider credentials. |
| `dashboard.html` office dashboard | `/dashboard` | Counts, case chart, status breakdown, recent cases and activity from DB. |
| `applications.html` inward records | `/applications` | Search, filters, responsive table/cards, pagination. |
| `applicationform.html` inward form | `/applications/new` | Capture applicant, metadata, department, optional attachment. |
| `outWardForm.html` outgoing document | `/applications/outward` | Outward recipient/reference/date fields. |
| `UserTypeApplications.html` applicant-type records | `/applications` plus applicant type filter/model | Type is stored with each application. Separate legacy page is consolidated. |
| `UserTypeApplicationform.html` classified request | New application form with applicant-type dropdown | Same DB validation and audits. |
| `userdata.html` users and applicants | `/applicants`, `/applicants/:id` | Searchable profiles and linked applications. |
| `adduser.html` office team | `/team` | Admin create/change roles and active state. |
| `CategoryManagement.html` categories | `/master-data` | Admin manages categories, departments and applicant types. |
| Request stage / status changes | `/applications/:id` | Officer/admin status update; version-based conflict check. |
| New requirement: trace every mutation | `/audit` and case timeline | Before/after changes, user, source IP, user agent, timestamps, request ID. |
| New requirement: mobile navigation without reload | React Router + floating capsule dock | Five-slot bottom nav with central add action; route transitions stay in SPA. |
| New requirement: fast UX | Lazy page imports + React Query | Query caching and debounced search. Measure performance on deployed device. |
| New requirement: SMS OTP and notifications | `/api/auth/otp/*`, `/notifications` | Twilio adapter, outbox; disabled until configured. |
| New requirement: free cloud demo | `render.yaml` + Neon DB configuration | Cloud accounts/credentials are user-supplied. |
| Original language choices English/Hindi/Marathi | Language selector and navigation dictionary | **Partial translation only.** Complete form and validation translations remain. |

## Decisions and gaps that need business-owner approval

1. Official logo/name, public-sector branding, approved fonts and final color palette.
2. Exact administrative stages and transition rules; current baseline: Received → In Progress → Reviewed → Completed / Rejected.
3. Definition of who can see or amend cases outside their own department and whether applicants can self-serve.
4. Required legal fields for applications, outbound letters, statutory tracking deadlines, escalations, retention and e-signatures.
5. Whether attachments must require a formal evidence register and removal approvals.
6. SMS sender, vendor, jurisdiction-specific DLT and service-message templates.
7. Multi-office / organization tenancy and the official language translation glossary.

The new project is a robust functional baseline; these approvals are necessary before representing it as a final government-compliant production system.
