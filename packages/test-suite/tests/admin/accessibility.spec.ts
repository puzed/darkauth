import { test } from '@playwright/test'
import { FIXED_TEST_ADMIN } from '../../fixtures/testData.js'
import {
  auditModes,
  expectAccessible,
  type AuditedRoute,
} from '../../setup/helpers/accessibility.js'
import { establishAdminSession } from '../../setup/helpers/auth.js'
import { installDarkAuth } from '../../setup/install.js'
import { createTestServers, destroyTestServers, type TestServers } from '../../setup/server.js'

const adminRoutes: AuditedRoute[] = [
  {
    path: '/',
    ready: 'Admin Dashboard',
    knownViolations: ['color-contrast'],
  },
  { path: '/users', ready: 'User Management' },
  { path: '/users/new', ready: 'User Information' },
  { path: '/organizations', ready: 'Organization Management' },
  { path: '/organizations/new', ready: 'Organization Details' },
  { path: '/roles', ready: 'Role Management' },
  { path: '/roles/new', ready: 'Role Details' },
  { path: '/permissions', ready: 'Permission Management' },
  { path: '/clients', ready: 'Client Applications' },
  {
    path: '/clients/new',
    ready: 'Identity & Access',
    knownViolations: ['button-name', 'label'],
  },
  {
    path: '/clients/demo-public-client',
    ready: 'Identity & Access',
    knownViolations: ['button-name', 'label'],
  },
  { path: '/federation', ready: 'Enterprise Connections' },
  { path: '/scim', ready: 'Bearer Tokens' },
  { path: '/keys', ready: 'Signing Key Management' },
  {
    path: '/audit',
    ready: 'Audit Events',
    knownViolations: ['button-name'],
  },
  {
    path: '/settings',
    ready: 'Configure your application settings organized by category',
    knownViolations: ['label'],
  },
  {
    path: '/branding',
    ready: 'Brand and actions',
    knownViolations: ['label'],
  },
  { path: '/settings/admin-users', ready: 'Manage administrator accounts and their permissions' },
  { path: '/settings/admin-users/new', ready: 'Admin User Details' },
  { path: '/settings/email-templates', ready: 'Available Variables' },
  {
    path: '/otp?manage=1',
    ready: 'Two-factor authentication is enabled',
    knownViolations: ['color-contrast'],
  },
  { path: '/reset-password', ready: 'Update your password' },
]

test.describe('Admin accessibility', () => {
  test.describe.configure({ mode: 'default' })

  let servers: TestServers

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'admin-accessibility' })
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token',
    })
  })

  test.afterAll(async () => {
    if (servers) await destroyTestServers(servers)
  })

  for (const mode of auditModes) {
    test(`admin pages on ${mode.name}`, async ({ page, context }) => {
      test.setTimeout(90_000)
      await page.emulateMedia({ colorScheme: mode.colorScheme })
      await page.setViewportSize({ width: mode.width, height: mode.height })
      await establishAdminSession(context, servers, FIXED_TEST_ADMIN)
      for (const route of adminRoutes) {
        await test.step(route.path, async () => {
          await page.goto(`${servers.adminUrl}${route.path}`)
          await expectAccessible(page, route)
        })
      }
    })
  }
})
