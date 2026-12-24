import { createHash } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { eq } from 'drizzle-orm'
import { initOtp, verifyOtpSetup } from '@DarkAuth/api/src/models/otp.ts'
import { base32, totp } from '@DarkAuth/api/src/utils/totp.ts'
import { users } from '@DarkAuth/api/src/db/schema.ts'
import { FIXED_TEST_ADMIN, createTestUser } from '../../../fixtures/testData.js'
import { createUserViaAdmin } from '../../../setup/helpers/auth.js'
import { installDarkAuth } from '../../../setup/install.js'
import { createTestServers, destroyTestServers, type TestServers } from '../../../setup/server.js'

let servers: TestServers
let browserUrl: string

test.beforeEach(async ({ browserName }) => {
  servers = await createTestServers({ testName: 'passkey-browser' })
  browserUrl = browserName === 'webkit' ? servers.userUrl.replace('http:', 'https:') : servers.userUrl
  await installDarkAuth({
    adminUrl: servers.adminUrl,
    adminEmail: FIXED_TEST_ADMIN.email,
    adminName: FIXED_TEST_ADMIN.name,
    adminPassword: FIXED_TEST_ADMIN.password,
    installToken: 'test-install-token',
  })
})

test.beforeEach(async ({ browserName, page }) => {
  if (browserName !== 'webkit') return
  await page.route(browserUrl + '/**', async route => {
    const request = route.request()
    const response = await route.fetch({
      url: request.url().replace(browserUrl, servers.userUrl),
      headers: { origin: servers.userUrl },
      maxRedirects: 0,
    })
    await route.fulfill({ response })
  })
})

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'wait' })
  if (servers) await destroyTestServers(servers)
})

async function passwordSignIn(page: Page, openLogin = true) {
  const user = createTestUser()
  const created = await createUserViaAdmin(servers, FIXED_TEST_ADMIN, user, { createPersonalOrganization: true })
  await servers.getContext().db.update(users).set({ passwordResetRequired: false }).where(eq(users.sub, created.sub))
  if (openLogin) await page.goto(browserUrl + '/login')
  await page.locator('input[type=email]').fill(user.email)
  await page.locator('input[type=password]').fill(user.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/apps/)
  await expect(page.getByRole('heading', { name: 'Your apps' })).toBeVisible()
  return { sub: created.sub, user }
}

test('password sign-in works in a browser without WebAuthn', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'PublicKeyCredential', { value: undefined })
  })
  await passwordSignIn(page)
  await page.goto(browserUrl + '/security')
  await page.getByRole('button', { name: /Passkeys/i }).first().click()
  await expect(page.getByRole('button', { name: 'Create passkey' })).toBeDisabled()
})

test('password sign-in remains available after cancelling the passkey prompt', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'credentials', {
      value: { get: () => Promise.reject(new DOMException('Cancelled', 'NotAllowedError')) },
    })
  })
  await page.goto(browserUrl + '/login')
  await page.getByRole('button', { name: 'Sign in with passkey' }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await passwordSignIn(page, false)
})

test.describe('Virtual authenticators', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Chromium provides virtual authenticator controls')

  for (const { hasPrf, otp } of [
    { hasPrf: false, otp: false },
    { hasPrf: true, otp: false },
    { hasPrf: true, otp: true },
  ]) {
    test(`passkey sign-in with a ${hasPrf ? 'PRF-capable' : 'sign-in-only'} authenticator${otp ? ' and OTP' : ''}`, async ({ page, browser }) => {
      test.setTimeout(60000)
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('WebAuthn.enable')
      await cdp.send('WebAuthn.addVirtualAuthenticator', {
        options: {
          protocol: 'ctap2',
          ctap2Version: 'ctap2_1',
          transport: 'internal',
          hasResidentKey: true,
          hasUserVerification: true,
          isUserVerified: true,
          automaticPresenceSimulation: true,
          hasPrf,
        },
      })
      if (otp) {
        await page.addInitScript(() => {
          const create = navigator.credentials.create.bind(navigator.credentials)
          navigator.credentials.create = options => {
            const extensions = options?.publicKey?.extensions
            if (extensions?.prf) extensions.prf = {}
            return create(options)
          }
        })
      }
      const { sub, user } = await passwordSignIn(page)
      await page.goto(browserUrl + '/security')
      await page.getByRole('button', { name: /Passkeys/i }).first().click()
      await page.getByRole('button', { name: 'Create passkey' }).click()
      const editor = page.getByRole('dialog')
      await editor.getByLabel('Passkey name').fill('Work computer')
      await editor.getByRole('button', { name: 'Create passkey' }).click()
      await expect(page.getByText('Work computer', { exact: true })).toBeVisible()
      if (otp) {
        await page.getByRole('button', { name: 'Actions for Work computer' }).click()
        await page.getByText('Rename', { exact: true }).click()
        await editor.getByLabel('Passkey name').fill('Office computer')
        await editor.getByRole('button', { name: 'Save name' }).click()
        await page.getByRole('button', { name: 'Set up unlock with Office computer' }).click()
      }
      await expect(page.getByText(hasPrf ? /Signs you in and unlocks encrypted apps/ : /Signs you in only/)).toBeVisible()
      let backupCode: string | undefined
      if (otp) {
        const { secret } = await initOtp(servers.getContext(), 'user', sub)
        const { code } = totp(base32.decode(secret), Math.floor(Date.now() / 1000), 30, 6, 'sha1')
        const { backupCodes } = await verifyOtpSetup(servers.getContext(), 'user', sub, code)
        backupCode = backupCodes[0]
      }
      await page.goto(browserUrl + '/logout')
      await page.getByRole('button', { name: 'Sign out', exact: true }).click()
      await page.getByRole('link', { name: 'Sign in again' }).click()
      await page.getByRole('button', { name: 'Sign in with passkey' }).click()
      if (otp) {
        await expect(page.getByRole('heading', { name: 'Two-Factor Verification' })).toBeVisible()
        await page.getByText('Backup code', { exact: true }).click()
        await page.getByPlaceholder('1234-5678-9ABC').fill(backupCode!)
        await page.getByRole('button', { name: 'Verify', exact: true }).click()
      }
      await expect(page).toHaveURL(/\/apps/)
      await expect(page.getByRole('heading', { name: 'Your apps' })).toBeVisible()
      const session = await page.request.get(servers.userUrl + '/api/user/session')
      expect(await session.json()).toMatchObject({ sub, keyState: hasPrf ? 'unlocked' : 'locked' })
      if (hasPrf) return
      const trusted = await browser.newPage()
      try {
        await trusted.goto(browserUrl + '/login')
        await trusted.locator('input[type=email]').fill(user.email)
        await trusted.locator('input[type=password]').fill(user.password)
        await trusted.getByRole('button', { name: 'Sign in', exact: true }).click()
        await expect(trusted.getByRole('heading', { name: 'Your apps' })).toBeVisible()
        await trusted.goto(browserUrl + '/security')
        await trusted.getByRole('button', { name: /Trusted browsers/i }).first().click()
        await trusted.getByRole('button', { name: 'Trust this browser', exact: true }).click()
        await expect(trusted.getByText('This browser is trusted', { exact: true })).toBeVisible()
        await page.reload()
        const created = page.waitForResponse(response =>
          response.url().endsWith('/crypto/device-approvals') && response.request().method() === 'POST'
        )
        await page.getByRole('button', { name: 'Request approval' }).click()
        const { approval } = await (await created).json()
        const code = await page.getByText(/^\d{6}$/).innerText({ timeout: 5000 })
        expect(approval.verification_code).toBe(code)
        expect(approval.verification_code_hash).toBe(createHash('sha256').update(code).digest('base64url'))
        await trusted.getByRole('button', { name: 'Refresh approvals' }).click()
        await expect(trusted.getByText('Code ' + code, { exact: true })).toBeVisible()
        await trusted.getByRole('button', { name: 'Approve', exact: true }).click()
        await expect(page.getByRole('button', { name: 'Trust this browser and continue' })).toBeVisible({ timeout: 10000 })
        await page.getByRole('button', { name: 'Continue', exact: true }).click()
        await expect(page.getByRole('heading', { name: 'Encryption keys locked' })).toHaveCount(0)
        await page.goto(browserUrl + '/security')
        await page.getByRole('button', { name: /Trusted browsers/i }).first().click()
        await expect(page.getByRole('button', { name: 'Trust this browser', exact: true })).toBeVisible()
      } finally {
        await trusted.close()
      }
    })
  }
})
