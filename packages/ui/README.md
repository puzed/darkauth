# DarkAuth UI kit

Shared design system for the user and admin UIs.

- Run the kitchen sink with `pnpm dev:ui-kit`, then open http://localhost:5175.
- Import components from `@DarkAuth/ui`, the theme switch from `@DarkAuth/ui/theme`, and styles once from `@DarkAuth/ui/styles.css`.
- Use the `--da-*` tokens in `src/styles/tokens.css`. Do not add colours, font sizes, or radii in an app.
- Add a missing component here, with an example in `gallery/`, instead of in an app.
- Page standards are in `specs/features/design-system.md`. `src/usage.test.js` fails when an app adds its own controls or colours.
- Browser tests are in `packages/test-suite/tests/ui`.
