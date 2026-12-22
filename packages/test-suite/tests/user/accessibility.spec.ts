import { test } from '@playwright/test'
import { FIXED_TEST_ADMIN, createTestUser } from '../../fixtures/testData.js'
import {
  auditModes,
  expectAccessible,
  type AuditedRoute,
} from '../../setup/helpers/accessibility.js'
import { ensureSelfRegistrationEnabled } from '../../setup/helpers/admin.js'
import { createUserViaAdmin, establishUserSession } from '../../setup/helpers/auth.js'
import { installDarkAuth } from '../../setup/install.js'
import { createTestServers, destroyTestServers, type TestServers } from '../../setup/server.js'

const publicRoutes: AuditedRoute[] = [
  { path: '/login', ready: 'Welcome back' },
  { path: '/signup', ready: 'Create your account' },
  { path: '/forgot-password', ready: 'Forgot your password?' },
  {
    path: '/reset-password?token=invalid',
    ready: /invalid or expired/,
    knownViolations: ['color-contrast'],
  },
  { path: '/verify-email?token=invalid', ready: /invalid or expired/ },
  { path: '/logout', ready: 'Sign out?' },
]

const accountRoutes: AuditedRoute[] = [
  { path: '/apps', ready: 'Your apps' },
  {
    path: '/security',
    ready: 'Security overview',
    knownViolations: ['color-contrast'],
  },
  { path: '/security/password', ready: 'Current password' },
  {
    path: '/profile',
    ready: 'Account details',
    knownViolations: ['color-contrast'],
  },
  { path: '/otp/setup', ready: 'Enter the 6-digit code to verify:' },
]

test.describe('User accessibility', () => {
  test.describe.configure({ mode: 'default' })

  let servers: TestServers
  const user = { ...createTestUser(), name: 'Accessible User' }

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'user-accessibility' })
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token',
    })
    await ensureSelfRegistrationEnabled(servers, FIXED_TEST_ADMIN)
    await createUserViaAdmin(servers, FIXED_TEST_ADMIN, user, { createPersonalOrganization: true })
  })

  test.afterAll(async () => {
    if (servers) await destroyTestServers(servers)
  })

  for (const mode of auditModes) {
    test(`public pages on ${mode.name}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: mode.colorScheme })
      await page.setViewportSize({ width: mode.width, height: mode.height })
      for (const route of publicRoutes) {
        await test.step(route.path, async () => {
          await page.goto(`${servers.userUrl}${route.path}`)
          await expectAccessible(page, route)
        })
      }
    })

    test(`account pages on ${mode.name}`, async ({ page, context }) => {
      await page.emulateMedia({ colorScheme: mode.colorScheme })
      await page.setViewportSize({ width: mode.width, height: mode.height })
      await establishUserSession(context, servers, user)
      for (const route of accountRoutes) {
        await test.step(route.path, async () => {
          await page.goto(`${servers.userUrl}${route.path}`)
          await expectAccessible(page, route)
        })
      }
    })
  }
})
