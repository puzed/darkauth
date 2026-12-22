# Shared design system

Status: completed

## Delivered

- [x] Add `packages/ui` with tokens, components, theme handling, and a gallery.
- [x] Rebuild sign-in, approval, install, user portal, and admin pages on it, and remove both apps' own components.
- [x] Remove the Analytics and Notifications placeholder pages and the unused preview route.
- [x] Keep saved branding, `--da-*` variables, and `da-*` class hooks working.
- [x] Type-check the admin UI in its build.
- [x] Check every page for WCAG A and AA problems in light, dark, and phone sizes.

## Evidence

- Pull requests #199 to #204, plus the finishing change.
- Durable contract: [`../features/design-system.md`](../features/design-system.md).
