> Historical V1 reference. For current setup, security policy, test evidence and deployment requirements, use ../README.md and V2_RELEASE_AND_OPERATIONS.md.

# Nova visual design system

## Vision

A civic back-office workspace that feels composed, credible and modern: premium clarity without decoration that obscures information. The intended experience is fast to scan on a workstation and effortless to operate with one thumb on a phone.

## Foundation

| Token | Value | Usage |
| --- | --- | --- |
| Background | `#f7f8fc` | Light workspace canvas |
| Surface | `#ffffff` | Panels, cards, forms |
| Ink | `#18213a` | Main reading text |
| Muted | `#8a95a9` | Secondary labels and metadata |
| Brand | `#6968e9` | Active navigation, primary actions |
| Brand dark | `#5658d9` | Interactive gradients and hover |
| Divider | `#ebedf4` | Delicate UI separation |
| Card radius | `18px` | Confident, friendly corners |
| Type: headings | Manrope 600–800 | Navigation hierarchy and strong labels |
| Type: UI | DM Sans 400–700 | Legible forms and tables |

Fonts load from Google Fonts when available, with system fallbacks. Government IT deployments may self-host approved open-font assets; don't redistribute unlicensed fonts.

## Layout behavior

**Wide desktop (>1120px):** 270px permanent sidebar, horizontal topbar, data tables, card grids, secondary task panels.

**Tablet (721–1120px):** dashboard cards reflow; the sidebar is replaced by compact mobile-style navigation when needed.

**Phone (<=720px):** tight content padding, 2-column KPI tiles, single-column data cards and forms, a dark translucent floating **five-position capsule** over the bottom safe area. Home, cases, central create, applicants and More are one-tap. A secondary bottom sheet reveals other navigation. Route navigation happens without full page refresh.

**Small phone (<=400px):** smaller typography and dock target adjustments while preserving touch accessibility. Verify effective touch targets of at least ~44×44px where possible.

## Interaction conventions

1. New / submit / save: purple gradient primary actions.
2. Secondary / back: neutral white or subtle outlined actions.
3. Dangerous archive/remove: separate confirmation dialogs.
4. Success and failure: ephemeral toast with plain-language next steps.
5. Forms: visible labels, helper hints, explicit required fields, native keyboard modes for phone/PIN/OTP.
6. Search: debounced API fetching with cache keys and pagination reset on filter changes.
7. Every mutation writes an audit record. Human-readable before→after appears in case timeline and the global audit panel.
8. Mobile: keep interaction targets near thumb reach, respect safe areas, scroll content above fixed dock, use native browser link semantics wherever possible.

## UX quality gates before external client acceptance

- Usability review on real Android and iOS devices (small phones and larger tablets), Chrome, Firefox and Safari.
- Visual regression screenshots for 360px, 390px, 768px, 1280px and 1600px widths.
- Lighthouse performance/accessibility audit on a deployed build, keyboard-only navigation, focus order and VoiceOver/TalkBack sessions.
- Validate fast repeated navigation, empty/search/error/loading states, varying browser zoom and reduced motion.
- Localization copy review by native Hindi/Marathi readers once full translation is completed.

The design system is defined and implemented in `apps/web/src/styles.css`; the code is the canonical visual implementation, not an editable Figma file.
