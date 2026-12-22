> Historical V1 reference. For current setup, security policy, test evidence and deployment requirements, use ../README.md and V2_RELEASE_AND_OPERATIONS.md.

# QA test plan — E-Office Nova

## What is actually checked in the authoring environment?

- [x] Source directories and project/config files exist.
- [x] TypeScript and TSX **syntax** parsed (29 files, zero diagnostics).
- [x] Database/data model and representative API test cases are written.
- [x] Node workspace-relative path bug was corrected for both `src` and `dist` layouts.
- [ ] `npm install` completed — **blocked by registry/DNS access in authoring environment**.
- [ ] `npm run check` completed successfully with installed dependencies.
- [ ] `npm test` executed and passed end-to-end against SQLite.
- [ ] `npm run build` created a deployable frontend/backend bundle.
- [ ] Browser automation on a running Vite/Node app completed.
- [ ] Cloud deployment live URL and database survival verified.
- [ ] Real SMS / persistent attachment integrations verified.

## Test cases for developer / QA team

| ID | Priority | Scenario | Expected outcome |
| --- | --- | --- | --- |
| QA-01 | P0 | Valid admin login | Secure session cookie; dashboard loads |
| QA-02 | P0 | Invalid credentials | Generic error; no session; count rate-limited |
| QA-03 | P0 | Unauthenticated API access | 401 without data leakage |
| QA-04 | P0 | Mutation without integrity header | 403 |
| QA-05 | P0 | Browser cross-origin mutation | 403 / CORS preflight blocked |
| QA-06 | P0 | Staff SMS OTP (mock in dev) | Single-use code, 5-minute expiry, 5-attempt limit |
| QA-07 | P0 | Mock OTP on production server | Startup/provider guard blocks it |
| QA-08 | P0 | Create inward case | New ID/reference, linked applicant, audit CREATED |
| QA-09 | P0 | Create outward case | Recipient fields saved with OUTWARD direction |
| QA-10 | P0 | Empty/invalid required fields | 422 per field; no DB write |
| QA-11 | P0 | Edit case with current version | Changes persisted, before/after audit recorded |
| QA-12 | P0 | Concurrent stale case update | 409, no silent overwrite |
| QA-13 | P0 | Officer changes case stage | Success, stage audit + SMS outbox item |
| QA-14 | P0 | Staff changes case stage | 403 |
| QA-15 | P0 | Viewer creates/edits a case | 403 |
| QA-16 | P0 | Admin archives case | Disappears from default lists, remains auditable |
| QA-17 | P0 | Reuse existing applicant phone | Case associates with existing applicant, no duplicate |
| QA-18 | P0 | Edit applicant profile | All linked views updated + before/after audit |
| QA-19 | P0 | Admin creates user / changes role | Permissions update + audit history |
| QA-20 | P0 | Disable last active admin | Operation blocked |
| QA-21 | P0 | Disable user with session | Session revoked; next API request denies access |
| QA-22 | P0 | Admin creates/updates category | Options refresh; old/new values audited |
| QA-23 | P0 | Duplicate master-data item | 409; nothing inserted |
| QA-24 | P0 | Upload actual PDF/PNG/JPEG/WebP <=10MB | Stored, metadata recorded; audit UPLOADED |
| QA-25 | P0 | Upload renamed non-PDF / oversized item | Rejected; no malicious file saved |
| QA-26 | P0 | Upload file then download | Authenticated download matches original SHA |
| QA-27 | P0 | Soft-remove note or document | Hidden in UI, removal audited |
| QA-28 | P0 | Verify timestamp, IP, actor role and request ID | Global audit row shows correct metadata |
| QA-29 | P0 | App exits/restarts on free Render | PostgreSQL records preserved |
| QA-30 | P0 | Uploads survive restart with S3 driver | File still accessible; local storage not suitable |
| QA-31 | P1 | Filters/search/pagination | Relevant cases, correct count and next page |
| QA-32 | P1 | Dashboard metrics | Match database count and status values |
| QA-33 | P1 | Notification outbox with SMS disabled | Draft saved; no outbound API call |
| QA-34 | P1 | Twilio provider failure | No false SENT status; error recorded |
| QA-35 | P1 | Navigation repeatedly on phone | React route change, no full document reload |
| QA-36 | P1 | Capsule at 320, 360, 390 and 430px | Safe-area aware, no content obscured |
| QA-37 | P1 | Forms with virtual keyboard iOS/Android | Focused input stays accessible; can submit |
| QA-38 | P1 | Mobile case list/card accessibility | Legible text, touch targets, status controls |
| QA-39 | P1 | Tablet 768px / desktop 1280px | Panels and sidebar reflow correctly |
| QA-40 | P1 | 200% zoom and font scaling | No critical clipping or unreachable buttons |
| QA-41 | P1 | Offline/API outage | Clear actionable failure state |
| QA-42 | P1 | Simulated long API latency | Progress and loading state, no duplicate submits |
| QA-43 | P1 | Switch English/Hindi/Marathi | Navigation translated; identify untranslated screens |
| QA-44 | P1 | Keyboard-only/screen-reader | Logical focus order, labels and dialogs |
| QA-45 | P1 | CSP and security headers | Helmet policy served, no known dangerous inline JS |
| QA-46 | P1 | Origin behind Render proxy | Login/save works using HTTPS and secure cookies |
| QA-47 | P1 | Browser back/forward | SPA route history works and restores selection |
| QA-48 | P1 | Recover from free-host cold start | User sees page after wakeup, no loss of DB data |
| QA-49 | P2 | Handle very long names/remarks | Validation rather than table breakage |
| QA-50 | P2 | Download accessibility / readability | Content-Disposition and fallback naming correct |

**Quality gate:** Do not mark this checklist as passed simply because the test cases are written. Execution evidence (CI logs, screenshots, device matrix, actual environment configuration and deployment URL) must be attached for formal release.
