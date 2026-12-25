import { expect, test, type Page } from '@playwright/test'
import { base32, totp } from '@DarkAuth/api/src/utils/totp.ts'
import { createHash, randomBytes } from 'node:crypto'
import { FIXED_TEST_ADMIN } from '../../../fixtures/testData.js'
import { createSecondaryAdmin, ensureAdminDashboard } from '../../../setup/helpers/admin.js'
import {
  createAdminUserViaAdmin,
  createUserViaAdmin,
  getAdminSession,
} from '../../../setup/helpers/auth.js'
import { installDarkAuth } from '../../../setup/install.js'
import { createTestServers, destroyTestServers, type TestServers } from '../../../setup/server.js'

const redirectUri = 'https://app.example.test/callback'
const rootAdmin = { email: FIXED_TEST_ADMIN.email, password: FIXED_TEST_ADMIN.password }

function authorizeUrl(issuer: string, clientId: string) {
  const url = new URL(`${issuer}/authorize`)
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid profile',
    state: clientId,
    code_challenge: createHash('sha256').update(randomBytes(32)).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString()
  return url.toString()
}

async function expectSignedIn(page: Page, clientId: string) {
  await page.waitForURL((url) => url.origin === new URL(redirectUri).origin, { timeout: 20000 })
  const landed = new URL(page.url())
  expect(landed.searchParams.get('state')).toBe(clientId)
  expect(landed.searchParams.get('code')).toBeTruthy()
}

test.describe('User - OTP - Required by a client', () => {
  let servers: TestServers
  let admin: Awaited<ReturnType<typeof createSecondaryAdmin>>

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'user-otp-client-required' })
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token',
    })
    admin = await createSecondaryAdmin()
    await createAdminUserViaAdmin(servers, rootAdmin, admin)
    const session = await getAdminSession(servers, admin)
    for (const [clientId, name] of [
      ['fun-app', 'Fun App'],
      ['vault-app', 'Vault App'],
    ]) {
      const created = await fetch(`${servers.adminUrl}/admin/clients`, {
        method: 'POST',
        headers: {
          Cookie: session.cookieHeader,
          Origin: servers.adminUrl,
          'Content-Type': 'application/json',
          'x-csrf-token': session.csrfToken,
        },
        body: JSON.stringify({
          clientId,
          name,
          type: 'public',
          tokenEndpointAuthMethod: 'none',
          redirectUris: [redirectUri],
          requireOrganizationSelection: false,
        }),
      })
      expect(created.ok).toBe(true)
    }
  })

  test.afterAll(async () => {
    if (servers) await destroyTestServers(servers)
  })

  test('only the client that requires it asks for two-factor', async ({ page, browser }) => {
    test.setTimeout(120000)
    const adminPage = await (await browser.newContext()).newPage()
    await ensureAdminDashboard(adminPage, servers, admin)
    await adminPage.goto(`${servers.adminUrl}/clients/vault-app?tab=sign-in`)
    const setting = adminPage.getByRole('combobox', { name: 'Authentication policy' })
    await expect(setting).toHaveText('Default')
    await setting.click()
    await adminPage.getByRole('option', { name: 'Authenticator code required' }).click()
    const saved = adminPage.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' && response.url().endsWith('/admin/clients/vault-app')
    )
    await adminPage.getByRole('button', { name: 'Save changes' }).click()
    expect((await saved).ok()).toBe(true)
    await adminPage.goto(`${servers.adminUrl}/clients/vault-app?tab=sign-in`)
    await expect(setting).toHaveText('Authenticator code required')
    await adminPage.context().close()

    const user = {
      email: `client-otp-${Date.now()}@example.com`,
      name: 'Client OTP',
      password: 'Passw0rd!123',
    }
    await createUserViaAdmin(servers, rootAdmin, user, { createPersonalOrganization: true })
    await page.route(`${new URL(redirectUri).origin}/**`, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>Signed in</h1>' })
    )
    const signIn = async () => {
      await page.fill('input[type="email"]', user.email)
      await page.fill('input[type="password"]', user.password)
      await page.click('button[type="submit"]')
    }
    const approve = page.getByRole('button', { name: 'Authorize', exact: true })

    await page.goto(authorizeUrl(servers.userUrl, 'fun-app'))
    await signIn()
    await approve.click()
    await expectSignedIn(page, 'fun-app')

    const setup = page.waitForResponse((response) => response.url().endsWith('/otp/setup/init'))
    await page.goto(authorizeUrl(servers.userUrl, 'vault-app'))
    await page.waitForURL(/\/otp\/setup/)
    await expect(page.getByText('Vault App requires two-factor authentication.')).toBeVisible()
    const { secret } = (await (await setup).json()) as { secret: string }
    const currentCode = (offset = 0) =>
      totp(base32.decode(secret), Math.floor(Date.now() / 1000) + offset, 30, 6, 'sha1').code
    await page.getByPlaceholder('123456').fill(currentCode())
    await page.getByRole('button', { name: 'Verify', exact: true }).click()
    await page.getByRole('button', { name: 'Continue' }).click()
    await approve.click()
    await expectSignedIn(page, 'vault-app')

    await page.context().clearCookies()
    await page.goto(authorizeUrl(servers.userUrl, 'vault-app'))
    await signIn()
    await page.waitForURL(/\/otp\/verify/)
    await page.getByPlaceholder('123456').fill(currentCode(30))
    await page.getByRole('button', { name: 'Verify', exact: true }).click()
    await approve.click()
    await expectSignedIn(page, 'vault-app')
  })

  test('signing out mid-request lets another account finish it', async ({ page }) => {
    test.setTimeout(120000)
    const session = await getAdminSession(servers, admin)
    const updated = await fetch(`${servers.adminUrl}/admin/clients/vault-app`, {
      method: 'PUT',
      headers: {
        Cookie: session.cookieHeader,
        Origin: servers.adminUrl,
        'Content-Type': 'application/json',
        'x-csrf-token': session.csrfToken,
      },
      body: JSON.stringify({ requireTwoFactor: true }),
    })
    expect(updated.ok).toBe(true)
    const [first, second] = ['first', 'second'].map((name) => ({
      email: `sign-out-${name}-${Date.now()}@example.com`,
      name: `Sign Out ${name}`,
      password: 'Passw0rd!123',
    }))
    for (const user of [first, second]) {
      await createUserViaAdmin(servers, rootAdmin, user, { createPersonalOrganization: true })
    }
    await page.route(`${new URL(redirectUri).origin}/**`, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>Signed in</h1>' })
    )
    const signIn = async (user: typeof first) => {
      await page.waitForURL(/\/login/)
      await page.fill('input[type="email"]', user.email)
      await page.fill('input[type="password"]', user.password)
      await page.click('button[type="submit"]')
    }
    const signOut = page.getByRole('button', { name: 'Sign out', exact: true })
    const approve = page.getByRole('button', { name: 'Authorize', exact: true })

    await page.goto(servers.userUrl)
    await signIn(first)
    await page.waitForURL(/\/apps/)
    await page.goto(authorizeUrl(servers.userUrl, 'fun-app'))
    await expect(approve).toBeVisible()
    await signOut.click()
    await signIn(second)
    await expect(page.getByText(second.email)).toBeVisible()
    await approve.click()
    await expectSignedIn(page, 'fun-app')

    await page.goto(authorizeUrl(servers.userUrl, 'vault-app'))
    await page.waitForURL(/\/otp\/setup/)
    await expect(page.getByPlaceholder('123456')).toBeVisible()
    await signOut.click()
    await signIn(first)
    await page.waitForURL(/\/otp\/setup/)
    await expect(page.getByText(first.email)).toBeVisible()
    await signOut.click()
    await page.waitForURL(/\/login/)
    expect(new URL(page.url()).searchParams.get('request_id')).toBeTruthy()
  })
})
