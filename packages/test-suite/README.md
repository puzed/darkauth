# DarkAuth Test Suite

End-to-end test suite for DarkAuth using real databases, real servers, and Playwright.

## Prerequisites

- PostgreSQL server running locally
- Node.js 18+
- All DarkAuth packages built

## Setup

1. Install dependencies:
   ```bash
   pnpm install
   ```

2. Ensure PostgreSQL is running and accessible with the default credentials:
   - Host: localhost:5432
   - User: postgres
   - Password: postgres
   
   Or set custom credentials in environment variables:
   ```bash
   export POSTGRES_HOST=localhost
   export POSTGRES_PORT=5432
   export POSTGRES_USER=your_user
   export POSTGRES_PASSWORD=your_password
   ```

3. Make sure the `@darkauth/api` package is built:
   ```bash
   cd ../api && pnpm build
   ```

## Passkey browser coverage

From `packages/test-suite`, build the apps with `pnpm pretest` and install the Playwright browsers with `pnpm exec playwright install --with-deps chromium firefox webkit`. Run the focused matrix with:

```bash
PW_PASSKEY_MATRIX=1 pnpm exec playwright test tests/user/auth/passkeys.spec.ts --workers=1
```

Chrome's virtual authenticator exercises registration, sign-out, sign-in, local encryption unlock and mandatory two-factor verification. Firefox and WebKit run the fallback journeys alongside Chromium. The WebKit fixture presents an HTTPS origin to the browser for secure cookies and forwards requests to the local test server. The default Playwright configuration still runs the Chromium journeys in CI.

For a release check on real hardware, try a platform passkey, a roaming security key and a password manager in separate browser profiles. Record the browser and provider versions, whether sign-in succeeds, and whether encrypted access works on that profile. Check that cancelling unlock leaves a working sign-in and that manual alternatives remain available. Never include credentials or key material in a test report.

## Running Tests

Run all tests:
```bash
pnpm test
```

Run specific test suites:
```bash
pnpm test:auth
```

Debug tests with headed browser:
```bash
pnpm test:headed
```

Debug tests with Playwright inspector:
```bash
pnpm test:debug
```

## Test Architecture

Each test suite:
1. Creates an isolated PostgreSQL database
2. Starts real HTTP servers using the production code
3. Completes system installation
4. Runs tests against the live system
5. Cleans up servers and database

## Test Isolation

- Each test file gets its own database
- No shared state between test files
- No mocking - all tests use real systems
- Parallel execution safe

## Writing Tests

Tests should:
- Use the `beforeAll`/`afterAll` pattern for setup/cleanup
- Test complete user workflows
- Assert on real UI elements and API responses
- Include both success and failure scenarios