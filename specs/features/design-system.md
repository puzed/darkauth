# Design system

## Purpose

- `packages/ui` is the only component library for the user and admin UIs. Each control, layout, and message has one component there.
- `pnpm dev:ui-kit` runs the gallery, which shows every component in light and dark.
- `packages/ui/src/usage.test.js` fails when an app adds its own control, browser pop-up, colour, font size, or corner radius.

## Foundations

- Design values are `--da-*` variables in `packages/ui/src/styles/tokens.css`. Saved branding overrides them (see [`branding-and-email.md`](branding-and-email.md)).
- Brand purple is `#6600cc`. Dark mode uses a lighter violet for actions so text on it stays readable.
- Inter is self-hosted. No page loads fonts from another site.
- Behaviour such as focus, keyboard use, and layering comes from Radix. Looks come from CSS Modules.
- Theme is light, dark, or follow the system, stored under `daTheme` and applied as `data-da-theme`.

## Page standards

- Every signed-in page sits in `AppShell` and starts with `PageHeader`: one title, an optional line of description, and at most one primary action.
- Sign-in, approval, and install pages use `AuthShell`.
- A record page is titled with the record's name and links back to its list.
- Lists show a search box, sortable columns, a count, and paging. The record name is the link; other actions are in the row menu.
- Every list has loading, error with retry, no records, and no matches states.
- Fields always have a visible label. Hints explain what to enter; errors say how to fix it and are announced.
- Rarely used options sit under `Disclosure` or on an Advanced tab.
- Deleting, revoking, and turning off protection ask first in the shared confirmation dialog, which names what will happen.
- One-time secrets are shown once with a copy button.
- Results appear as toasts. Errors that block a form stay in the form.
- Wording is short, plain, and in sentence case. Protocol names appear only where an admin has to match them elsewhere.

## Accessibility

- Every page meets WCAG 2.2 A and AA in light, dark, and phone sizes. `tests/user/accessibility.spec.ts`, `tests/admin/accessibility.spec.ts`, and `tests/ui/gallery.spec.ts` check this with no exceptions.
- Everything works by keyboard with a visible focus ring, and focus returns to its starting point when a dialog closes.
- Status is never shown by colour alone.
- Pages do not scroll sideways at 390 px. Wide tables scroll inside their own frame.

## Changing it

1. Add or change the component in `packages/ui/src/components` and export it from `index.ts`.
2. Show it in `packages/ui/gallery`.
3. Use it from the apps. Do not restyle it there.
