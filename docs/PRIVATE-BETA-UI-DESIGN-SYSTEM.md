# Private Beta UI design system

This guide applies to the organization workbench. It is intentionally built from
the existing Angular and PrimeNG controls rather than introducing a parallel UI
library.

## Foundations

Use the existing `--wb-*` tokens for canvas, ink, readable-muted text, border,
accent, accent-soft, and danger. Do not place literal product colors in feature
styles. Use an 8 px spacing rhythm (4 px only for icon/text relationships), a
12 px control radius, and 40 px minimum interactive control height. Primary
actions use the accent token; destructive actions use the danger token; a
secondary action must never visually compete with the primary action.

## Shared patterns

| Pattern | Required implementation |
| --- | --- |
| Page header | eyebrow, title, concise purpose, and at most one primary action |
| Directory toolbar | search then filters then a clear-filter action; PrimeNG dropdowns use an accessible label |
| Lists and tables | show loading, empty, read-error, and structural/read-only states explicitly |
| Status | use a labelled badge/dot; never encode status with color alone |
| Forms | add and edit forms open in the shared side-drawer pattern; use the shared `wb-resource-form` sections, label-above-field controls, inline errors, and sticky actions; keep values after a business rejection and place a `role=alert` next to the action that failed |
| Confirmation | use an in-app `alertdialog`, never `window.confirm` or `alert` |
| Buttons | one icon per meaning; decorative icons are `aria-hidden`; disabled buttons retain an explanation near the control |

## Responsive, keyboard, and language behavior

Add/edit drawers open from the inline end in English and the inline start in
Arabic, fill the available mobile width, keep Save and Cancel in a sticky footer,
and dismiss with Escape only when no save is in progress. A rejected save leaves
the drawer and its input intact. Destructive confirmations remain in-app
`alertdialog`s rather than becoming drawers.

Resource forms use a two-column `wb-form-grid` only where the drawer has room;
they collapse to one column at 640 px. Full-width descriptions and connection
settings keep their own row. Required markers are presentation for the existing
validators, never a replacement for them. Use `wb-form-section`,
`wb-form-field`, `wb-form-label`, `wb-form-error`, and `wb-form-actions` from
`src/styles.scss` rather than duplicating drawer layout styles in a feature.

All dialogs use `role=dialog` or `role=alertdialog`, a translated accessible
name, visible focus, Escape/Cancel support where the action is dismissible, and
buttons large enough for touch. Toolbars collapse to one column under 560 px.
Text and icon direction follow the application language: Arabic is RTL, English
is LTR. Translation keys—not hard-coded prose—are required for user-visible
labels, errors, confirmation text, and empty states.

## Reference implementations

- Workbench headers/toolbars/status: `src/app/features/systems/` and
  `src/app/features/environments/`.
- Form rejection that preserves input: `TeamsComponent` and `SystemsComponent`.
- Side-drawer create/edit forms: `TeamsComponent`, `SystemsComponent`, and
  `EnvironmentsComponent`.
- Destructive confirmation: `EnvironmentsComponent`.
- Subscription limits/expiry context: `SubscriptionDashboardComponent`.

Before a beta screen is accepted, test the form in Arabic and English, keyboard
navigation, a narrow mobile viewport, a loading state, an empty state, an
authorized mutation, and an authorized business rejection.
