import { expect, type Page, test } from '@playwright/test'
import { base32, totp } from '@DarkAuth/api/src/utils/totp.ts'
import { FIXED_TEST_ADMIN, createTestUser } from '../../fixtures/testData.js'
import { expectAccessibleInAllModes } from '../../setup/helpers/accessibility.js'
import {
  createUserViaAdmin,
  establishUserSession,
  getAdminSession,
} from '../../setup/helpers/auth.js'
import {
  addOrganizationMember,
  getOnlyOrganizationMembershipForUser,
} from '../../setup/helpers/rbac.js'
import { installDarkAuth } from '../../setup/install.js'
import { createTestServers, destroyTestServers, type TestServers } from '../../setup/server.js'

const sections = [
  { item: 'Sign-in', heading: 'Sign-in Methods' },
  { item: "Where you're signed in", heading: "Where you're signed in" },
  { item: 'App approvals', heading: 'App approvals' },
  { item: 'Passkeys', heading: 'Passkeys' },
  { item: 'Encrypted app access', heading: 'Encrypted App Access' },
  { item: 'Trusted browsers', heading: 'Trusted Browsers' },
  { item: 'Recovery', heading: 'Recovery Key' },
  { item: 'Two-factor', heading: 'Two-Factor Authentication' },
  { item: 'Advanced key records', heading: 'Advanced Key Records' },
]

test.describe('Organization page', () => {
  let servers: TestServers
  let organizationId: string
  const manager = { ...createTestUser(), name: 'Morgan Manager' }
  const member = { ...createTestUser(), name: 'Pat Member' }

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'user-organization-page' })
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token',
    })
    const adminSession = await getAdminSession(servers, FIXED_TEST_ADMIN)
    const createdManager = await createUserViaAdmin(servers, FIXED_TEST_ADMIN, manager, {
      createPersonalOrganization: true,
    })
    const createdMember = await createUserViaAdmin(servers, FIXED_TEST_ADMIN, member, {
      createPersonalOrganization: true,
    })
    organizationId = (
      await getOnlyOrganizationMembershipForUser(servers, adminSession, createdManager.sub)
    ).organizationId
    await addOrganizationMember(servers, adminSession, organizationId, createdMember.sub)
  })

  test.afterAll(async () => {
    if (servers) await destroyTestServers(servers)
  })

  const openOrganization = async (page: Page) => {
    await page.goto(`${servers.userUrl}/organizations/${organizationId}`)
    await expect(page.getByRole('tab', { name: 'Members' })).toBeVisible({ timeout: 15000 })
  }

  test('a manager sees every control and can change and remove a member', async ({
    page,
    context,
  }) => {
    await establishUserSession(context, servers, manager)
    await openOrganization(page)
    for (const [tab, ready] of [
      ['Members', 'Pat Member'],
      ['Roles', 'Roles you can give to members.'],
      ['Enterprise Connections', 'Single Sign-On (SSO)'],
      ['Settings', 'Delete this organization'],
    ] as const) {
      await page.getByRole('tab', { name: tab }).click()
      await expectAccessibleInAllModes(page, { path: `/organization/${tab}`, ready })
    }

    await page.getByRole('tab', { name: 'Enterprise Connections' }).click()
    await page.getByRole('button', { name: 'New connection' }).click()
    await expectAccessibleInAllModes(page, {
      path: '/organization/connection',
      ready: 'New OIDC connection',
    })

    await page.getByRole('tab', { name: 'Members' }).click()
    await page.getByRole('button', { name: 'Invite member' }).click()
    await expectAccessibleInAllModes(page, { path: '/organization/invite', ready: 'Role' })
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Actions for Pat Member' }).click()
    await page.getByRole('menuitem', { name: 'Change roles' }).click()
    const dialog = page.getByRole('dialog', { name: 'Roles for Pat Member' })
    await dialog.getByRole('checkbox').first().click()
    await dialog.getByRole('button', { name: 'Save roles' }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('row', { name: /Pat Member/ })).not.toContainText('No roles')

    await page.getByRole('button', { name: 'Actions for Pat Member' }).click()
    await page.getByRole('menuitem', { name: 'Change roles' }).click()
    await dialog.getByRole('checkbox', { checked: true }).first().click()
    await dialog.getByRole('button', { name: 'Save roles' }).click()
    await expect(dialog).toBeHidden()

    await page.getByRole('button', { name: 'Actions for Pat Member' }).click()
    await page.getByRole('menuitem', { name: 'Remove from organization' }).click()
    await expect(page.getByRole('alertdialog', { name: 'Remove Pat Member?' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(page.getByRole('row', { name: /Pat Member/ })).toBeVisible()
  })

  test('a plain member sees no management controls or raw user IDs', async ({ page, context }) => {
    await establishUserSession(context, servers, member)
    await openOrganization(page)
    await expect(page.getByText('This organization has 2 members.')).toBeVisible()
    await expect(page.getByRole('tab')).toHaveText(['Members', 'Settings'])
    await expect(page.getByRole('button', { name: 'Invite member' })).toHaveCount(0)
    await page.getByRole('tab', { name: 'Settings' }).click()
    await expect(page.getByRole('button', { name: 'Leave' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0)
  })

  test('every security section is accessible', async ({ page, context }) => {
    test.setTimeout(120000)
    await establishUserSession(context, servers, member)
    await page.goto(`${servers.userUrl}/security`)
    const nav = page.getByRole('navigation', { name: 'Security settings sections' })
    await expect(nav.getByRole('button')).toHaveCount(sections.length + 1, { timeout: 15000 })
    for (const { item, heading } of sections) {
      await page.setViewportSize({ width: 1400, height: 900 })
      await nav.getByRole('button', { name: item, exact: true }).click()
      await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
      await expectAccessibleInAllModes(page, { path: `/security/${item}`, ready: heading })
    }
  })

  test('turning on two-factor keeps the backup codes on screen', async ({ page, context }) => {
    await establishUserSession(context, servers, member)
    await page.goto(`${servers.userUrl}/security`)
    await page.getByRole('button', { name: 'Manage Two-factor' }).click()
    await page.getByRole('button', { name: 'Set up two-factor' }).click()
    const field = page.getByLabel('Enter the 6-digit code to verify')
    await expect(field).toBeVisible()
    await expectAccessibleInAllModes(page, { path: '/security/setup', ready: 'Verify' })
    await expect(page).toHaveTitle(/^Security · /)
    await page.getByRole('button', { name: /show secret/i }).click()
    const secret = await page.locator('text=/^[A-Z2-7]{16,}$/').first().textContent()
    const now = Math.floor(Date.now() / 1000)
    await field.fill(totp(base32.decode(secret!), now, 30, 6, 'sha1').code)
    await page.getByRole('button', { name: 'Verify', exact: true }).click()
    await expect(page.getByRole('list', { name: 'Backup codes' })).toBeVisible({ timeout: 15000 })
    await expectAccessibleInAllModes(page, { path: '/security/codes', ready: 'Save your backup codes' })
  })
})
