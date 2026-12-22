> Historical V1 reference. For current setup, security policy, test evidence and deployment requirements, use ../README.md and V2_RELEASE_AND_OPERATIONS.md.

# Full-interface language model (English / Hindi / Marathi)

The language selector is available in the citizen portal and office shell, with persisted preference in browser localStorage. Switching language updates the React context and rerenders subscribed screens without reloading the page. Primary UI phrases live in `apps/web/src/i18n.tsx` and `apps/web/src/translations-extra.ts`.

## UI implementation rules

1. All **system-owned** text must be translated: headings, navigation, placeholders, fields, dropdown options, dialogs, validation and errors, status/role/type labels, mobile capsule controls, chart axes, table headers, button text, empty-state messages, audit-event descriptions, SMS templates, report headings, print layouts and accessibility labels.
2. Prefer `const {tr}=useLanguage()` then `tr('Known English source phrase')`. Existing older components also use `<T>Known English phrase</T>` and `trStatic(...)` with a parent subscribed to locale state.
3. Add new English copy to the translation dictionaries with corresponding **reviewed Hindi and Marathi** phrases; no silent English fallback for app-owned text in a finalized release. Audit report and browser automation should assert that system-owned visible text is translated in each route.
4. Store **language-neutral** enum codes in the database: `MINISTER`, `FOR_APPROVAL`, `Received`. Translate them for display; do not store translated status strings as canonical values.
5. Dates should respect the selected language; number/currency grouping and locale-specific formatting should be reviewed across reports and printed letters.
6. The citizen's submitted name, story, address, reference letter, PDF scan, person's designation and official evidence **retain original spelling and wording**. If translated viewing is commissioned, show the translation alongside the original with attribution and human-review status; do not overwrite the authoritative record.
7. Template selection for SMS should use the **citizen's preferred language at submission**; staff session language must not silently change a citizen's SMS language.
8. Check at 320px, 375px, 768px, desktop widths and both light/dark browser environments. Devanagari glyph shaping and text expansion require actual browser/font checks.

## Current verification level

- EN/HI/MR dictionaries and live locale switch: **implemented in source**.
- Critical new route text, statuses, labels and report headings: **localized in source**.
- Legacy UI inline messages and backend/API errors: **additional coverage required**; some data-field names and error text may remain English until a multilingual QA pass.
- Supporting documents and citizen-written fields: **intentionally untranslated** to preserve evidence integrity.
- Translated PDF printing: browser print available, but real Devanagari PDF output must be visually verified on target browsers.

A release cannot be called 100% localized until all routes, error states and exports pass a 3-language visual and screen-reader review.
