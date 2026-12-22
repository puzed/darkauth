import { test } from '@playwright/test'
import { FIXED_TEST_ADMIN } from '../../fixtures/testData.js'
import {
  auditModes,
  expectAccessible,
  expectAccessibleInAllModes,
  type AuditedRoute,
} from '../../setup/helpers/accessibility.js'
import {
  createUserViaAdmin,
  establishAdminSession,
  getAdminSession,
} from '../../setup/helpers/auth.js'
import { installDarkAuth } from '../../setup/install.js'
import { createTestServers, destroyTestServers, type TestServers } from '../../setup/server.js'

const adminRoutes: AuditedRoute[] = [
  { path: '/', ready: 'Recent activity' },
  { path: '/users', ready: 'People who can sign in to your apps.' },
  { path: '/users/new', ready: 'Person' },
  { path: '/organizations', ready: 'New organization' },
  { path: '/organizations/new', ready: 'Create organization' },
  { path: '/roles', ready: 'New role' },
  { path: '/roles/new', ready: 'Who gets it' },
  { path: '/permissions', ready: 'New permission' },
  { path: '/clients', ready: 'New client' },
  { path: '/clients/new', ready: 'Redirect URIs' },
  { path: '/clients/demo-public-client', ready: 'Redirect URIs' },
  { path: '/clients/demo-public-client?tab=sign-in', ready: 'Remember approval' },
  { path: '/clients/demo-public-client?tab=dashboard', ready: 'Show on the Apps page' },
  { path: '/clients/demo-public-client?tab=encryption', ready: 'Send an encrypted app key' },
  { path: '/clients/demo-public-client?tab=advanced', ready: 'How long tokens last' },
  { path: '/federation', ready: 'New connection' },
  { path: '/scim', ready: 'New token' },
  { path: '/keys', ready: 'Rotate key' },
  { path: '/audit', ready: 'Export CSV' },
  { path: '/settings?section=accounts', ready: 'Signing up' },
  { path: '/settings?section=email', ready: 'Sending email' },
  { path: '/settings?section=security', ready: 'Browser protection' },
  { path: '/settings?section=limits', ready: 'Password checks' },
  { path: '/settings?section=scim', ready: 'Unlocking encrypted data' },
  { path: '/settings?section=server', ready: 'Addresses' },
  { path: '/branding', ready: 'Logo and colors' },
  { path: '/settings/admin-users', ready: 'Add admin' },
  { path: '/settings/admin-users/new', ready: 'Read only' },
  { path: '/settings/email-templates', ready: 'Filled in for you:' },
  { path: '/changelog', ready: 'Changes in each DarkAuth release.' },
  { path: '/otp?manage=1', ready: 'Two-factor authentication is enabled' },
  { path: '/reset-password', ready: 'Update password' },
  { path: '/missing', ready: /not found|does not exist/i },
]

test.describe('Admin install and sign-in accessibility', () => {
  let servers: TestServers

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'admin-entry-accessibility' })
  })

  test.afterAll(async () => {
    if (servers) await destroyTestServers(servers)
  })

  test('install and sign-in pages in every mode', async ({ page }) => {
    test.setTimeout(90_000)
    await page.goto(`${servers.adminUrl}/install?token=test-install-token`)
    await expectAccessibleInAllModes(page, { path: '/install', ready: 'Admin user' })
    await page.goto(`${servers.adminUrl}/install?token=wrong`)
    await expectAccessibleInAllModes(page, { path: '/install-invalid', ready: 'Install link invalid' })
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token',
    })
    await page.goto(`${servers.adminUrl}/`)
    await expectAccessibleInAllModes(page, { path: '/sign-in', ready: 'Admin panel' })
    await page.fill('input[name="email"]', FIXED_TEST_ADMIN.email)
    await page.fill('input[name="password"]', FIXED_TEST_ADMIN.password)
    await page.click('button[type="submit"]')
    await page.waitForURL(/\/otp/)
    await expectAccessibleInAllModes(page, { path: '/otp', ready: 'Enter the 6-digit code' })
    await page.goto(`${servers.adminUrl}/error`)
    await expectAccessibleInAllModes(page, { path: '/error', ready: 'Something went wrong' })
  })
})

test.describe('Admin accessibility', () => {
  test.describe.configure({ mode: 'default' })

  let servers: TestServers

  const recordRoutes: AuditedRoute[] = []

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'admin-accessibility' })
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token',
    })
    const { sub } = await createUserViaAdmin(
      servers,
      FIXED_TEST_ADMIN,
      { email: 'record@example.com', password: 'Passw0rd!record', name: 'Record User' },
      { createPersonalOrganization: true }
    )
    const { cookieHeader } = await getAdminSession(servers, FIXED_TEST_ADMIN)
    const list = async (path: string) => {
      const response = await fetch(`${servers.adminUrl}/admin${path}`, {
        headers: { Cookie: cookieHeader, Origin: servers.adminUrl },
      })
      return response.json()
    }
    const [{ organizations }, { roles }, { auditLogs }, { adminUsers }] = await Promise.all([
      list('/organizations'),
      list('/roles'),
      list('/audit-logs?limit=1'),
      list('/admin-users'),
    ])
    const organizationPath = `/organizations/${organizations[0].organizationId || organizations[0].id}`
    recordRoutes.push(
      { path: `/users/${sub}`, ready: 'Email address is verified' },
      { path: organizationPath, ready: 'Enterprise connections' },
      { path: `/roles/${roles[0].id}`, ready: 'Who gets it' },
      { path: `/audit/${auditLogs[0].id}`, ready: 'Event ID' },
      { path: `/settings/admin-users/${adminUsers[0].id}/edit`, ready: 'Delete admin' }
    )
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
      for (const route of [...adminRoutes, ...recordRoutes]) {
        await test.step(route.path, async () => {
          await page.goto(`${servers.adminUrl}${route.path}`)
          await expectAccessible(page, route)
        })
      }
    })
  }
})
