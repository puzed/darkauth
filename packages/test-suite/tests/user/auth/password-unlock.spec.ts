import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { eq } from 'drizzle-orm'
import { compactDecrypt, exportJWK, generateKeyPair } from 'jose'
import { users, wrappedRootKeys } from '@DarkAuth/api/src/db/schema.ts'
import { createClient } from '@DarkAuth/api/src/models/clients.ts'
import { listAccountKeys, listKeyEnvelopes, migrateLegacyWrappedDrkToKeybag, revokeKeyEnvelope } from '@DarkAuth/api/src/models/keybag.ts'
import { setWrappedDrk } from '@DarkAuth/api/src/models/wrappedRootKeys.ts'
import { FIXED_TEST_ADMIN, createTestUser } from '../../../fixtures/testData.js'
import { createUserViaAdmin } from '../../../setup/helpers/auth.js'
import { installDarkAuth } from '../../../setup/install.js'
import { createTestServers, destroyTestServers, type TestServers } from '../../../setup/server.js'

let servers: TestServers
let sub: string
let user: ReturnType<typeof createTestUser>
const redirectUri = 'https://app.example.test/callback'

test.beforeEach(async ({ page }) => {
  servers = await createTestServers({ testName: 'password-unlock' })
  await installDarkAuth({
    adminUrl: servers.adminUrl,
    adminEmail: FIXED_TEST_ADMIN.email,
    adminName: FIXED_TEST_ADMIN.name,
    adminPassword: FIXED_TEST_ADMIN.password,
    installToken: 'test-install-token',
  })
  user = createTestUser()
  const created = await createUserViaAdmin(servers, FIXED_TEST_ADMIN, user, { createPersonalOrganization: true })
  sub = created.sub
  const context = servers.getContext()
  await context.db.update(users).set({ passwordResetRequired: false }).where(eq(users.sub, sub))
  await createClient(context, {
    name: 'Encrypted app', clientId: 'encrypted-app', type: 'public', redirectUris: [redirectUri],
    zkDelivery: 'fragment-jwe', zkRequired: true, clientKeyScope: 'account',
    requireOrganizationSelection: false, rememberConsent: false,
  })
  await page.route(redirectUri + '**', route => route.fulfill({ contentType: 'text/html', body: 'Signed in' }))
})

test.afterEach(async () => {
  if (servers) await destroyTestServers(servers)
})

async function signIn(page: Page, password = user.password) {
  await page.goto(servers.userUrl + '/login')
  await page.locator('input[type=email]').fill(user.email)
  await page.locator('input[type=password]').fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your apps' })).toBeVisible()
}

async function signOut(page: Page) {
  await page.goto(servers.userUrl + '/logout')
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Sign in again' })).toBeVisible()
}

async function authorize(page: Page, unlock?: string | (() => Promise<void>)) {
  const { publicKey, privateKey } = await generateKeyPair('ECDH-ES')
  const query = new URLSearchParams({
    client_id: 'encrypted-app', redirect_uri: redirectUri, response_type: 'code', scope: 'openid profile',
    state: randomBytes(24).toString('base64url'), code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(randomBytes(48)).digest('base64url'),
    zk_pub: Buffer.from(JSON.stringify(await exportJWK(publicKey))).toString('base64url'),
  })
  await page.goto(servers.userUrl + '/authorize?' + query)
  await page.getByRole('button', { name: /^(Authorize|Unlock keys)$/ }).click()
  if (typeof unlock === 'function') {
    await unlock()
  } else if (unlock) {
    await expect(page.getByRole('button', { name: 'Unlock with Password' })).toBeVisible()
    await expect(page.getByText('Create new keys')).toHaveCount(0)
    await page.locator('input[type=password]').fill(unlock)
    await page.getByRole('button', { name: 'Unlock with Password' }).click()
  }
  await expect(page).toHaveURL(/^https:\/\/app\.example\.test\/callback\?.*code=/)
  const jwe = new URLSearchParams(new URL(page.url()).hash.slice(1)).get('darkauth_key_jwe')
  const { plaintext } = await compactDecrypt(jwe!, privateKey)
  const payload = JSON.parse(new TextDecoder().decode(plaintext))
  return createHash('sha256').update(payload.cak).digest('hex')
}

async function forgetBrowserUnlock(page: Page) {
  await page.evaluate(id => localStorage.removeItem('DarkAuth_session_ark:' + id), sub)
}

test('a stale migrated password record cannot hide a usable key after logout', async ({ page }) => {
  await signIn(page)
  const context = servers.getContext()
  await migrateLegacyWrappedDrkToKeybag(context, {
    sub, wrappedDrk: randomBytes(60), updatedAt: new Date('2025-01-01'),
  })
  await context.db.delete(wrappedRootKeys).where(eq(wrappedRootKeys.sub, sub))
  const before = await listKeyEnvelopes(context, sub)
  expect(before).toHaveLength(2)
  await page.route('**/crypto/keybag', async route => {
    const response = await route.fetch()
    const keybag = await response.json()
    keybag.envelopes.sort((a: { created_at: string }, b: { created_at: string }) => a.created_at.localeCompare(b.created_at))
    await route.fulfill({ response, json: keybag })
  })
  await forgetBrowserUnlock(page)
  const original = await authorize(page, user.password)
  await signOut(page)
  await signIn(page)
  expect(await authorize(page)).toBe(original)
  await page.goto(servers.userUrl + '/security')
  await expect(page.getByText('Unlocked here')).toBeVisible()
  await forgetBrowserUnlock(page)
  expect(await authorize(page, user.password)).toBe(original)
  expect(await listKeyEnvelopes(context, sub)).toEqual(before)
  expect(await listAccountKeys(context, sub)).toHaveLength(2)
})

async function changePassword(page: Page, next: string) {
  await page.goto(servers.userUrl + '/security/password')
  await page.getByPlaceholder('Enter your current password').fill(user.password)
  await page.getByPlaceholder('Create a new password').fill(next)
  await page.getByPlaceholder('Enter it again').fill(next)
  await page.getByRole('button', { name: 'Update password' }).click()
}

test('a password change keeps the same app key across sign-ins', async ({ page }) => {
  await signIn(page)
  const original = await authorize(page)
  const next = user.password + '-changed'
  await changePassword(page, next)
  await expect(page.getByText('Unlocked here')).toBeVisible()
  await signOut(page)
  await signIn(page, next)
  expect(await authorize(page)).toBe(original)
  expect(await listAccountKeys(servers.getContext(), sub)).toHaveLength(1)
})

test('a password that cannot open any existing key never offers replacement', async ({ page }) => {
  const context = servers.getContext()
  const wrappedDrk = randomBytes(60)
  await setWrappedDrk(context, sub, wrappedDrk)
  await migrateLegacyWrappedDrkToKeybag(context, { sub, wrappedDrk })
  const before = await listKeyEnvelopes(context, sub)
  await page.route('**/crypto/devices', route => route.fulfill({
    json: { devices: [{ sub, public_jwk: { kty: 'EC' } }] },
  }))
  await signIn(page)
  await page.getByRole('radio', { name: 'Password', exact: true }).click()
  await page.getByLabel('DarkAuth password').fill(user.password)
  await page.getByRole('button', { name: 'Unlock with Password' }).click()
  await expect(page.getByText(/couldn’t open your existing keys/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Request approval' })).toBeVisible()
  await expect(page.getByText('Create new keys')).toHaveCount(0)
  expect(await listKeyEnvelopes(context, sub)).toEqual(before)
})

test('trust prompts for local unlock even if the session says unlocked', async ({ page }) => {
  await signIn(page)
  const session = await page.request.get(servers.userUrl + '/api/user/session')
  expect((await session.json()).keyState).toBe('unlocked')
  await forgetBrowserUnlock(page)
  await page.goto(servers.userUrl + '/security')
  await expect(page.getByText('Locked here')).toBeVisible()
  await page.getByRole('button', { name: /Trusted browsers/i }).first().click()
  const trust = page.getByRole('button', { name: 'Trust this browser', exact: true })
  await trust.click()
  const dialog = page.getByRole('dialog', { name: 'Unlock this browser' })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await trust.click()
  await dialog.locator('input[type=password]').fill('incorrect-password')
  await dialog.getByRole('button', { name: 'Unlock with Password' }).click()
  await expect(dialog.getByText('DarkAuth password is incorrect.')).toBeVisible()
  const devices = async () => (await listKeyEnvelopes(servers.getContext(), sub)).filter(row => row.type === 'trusted_device')
  expect(await devices()).toHaveLength(0)
  await dialog.locator('input[type=password]').fill(user.password)
  await dialog.getByRole('button', { name: 'Unlock with Password' }).click()
  await expect(page.getByText('This browser is trusted', { exact: true })).toBeVisible()
  expect(await devices()).toHaveLength(1)
  await page.getByRole('button', { name: 'Overview' }).click()
  await expect(page.getByText('Unlocked here')).toBeVisible()
})

test('a rejected password envelope leaves the original password and app key usable', async ({ page }) => {
  await signIn(page)
  const original = await authorize(page)
  const context = servers.getContext()
  const before = await listKeyEnvelopes(context, sub)
  const [originalRecord] = before
  assert(originalRecord)
  await page.route('**/password/change/finish', route => {
    const body = route.request().postDataJSON()
    body.password_keys.envelope_id = originalRecord.envelopeId
    return route.continue({ postData: JSON.stringify(body) })
  })
  await changePassword(page, user.password + '-changed')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(await listKeyEnvelopes(context, sub)).toEqual(before)
  await signOut(page)
  await signIn(page)
  expect(await authorize(page)).toBe(original)
})

test('legacy fallback cannot restore a revoked password envelope', async ({ page }) => {
  await signIn(page)
  const context = servers.getContext()
  const [record] = await listKeyEnvelopes(context, sub)
  assert(record)
  await revokeKeyEnvelope(context, record.envelopeId, sub)
  await signOut(page)
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'Encryption keys locked' })).toBeVisible()
  expect(await listKeyEnvelopes(context, sub)).toHaveLength(0)
  expect(await listAccountKeys(context, sub)).toHaveLength(1)
})

test('the portal only attempts a session refresh when it has a refresh cookie', async ({ page }) => {
  let attempts = 0
  page.on('request', request => {
    if (request.url().endsWith('/api/user/token')) attempts++
  })
  await signIn(page)
  expect(attempts).toBe(0)
  await page.context().clearCookies({ name: '__Host-DarkAuth-User' })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Your apps' })).toBeVisible()
  expect(attempts).toBe(1)
  await signOut(page)
  await page.goto(servers.userUrl + '/login')
  await expect(page.locator('input[type=email]')).toBeVisible()
  expect(attempts).toBe(1)
})

test('recovery setup unlocks a locked browser and only replaces a key after confirming its saved copy', async ({ page }) => {
  await signIn(page)
  const original = await authorize(page)
  await page.goto(servers.userUrl + '/security')
  await forgetBrowserUnlock(page)
  await page.reload()
  await page.getByRole('button', { name: 'Set up recovery' }).click()
  await page.getByRole('button', { name: 'Create recovery key' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[type=password]').fill(user.password)
  await dialog.getByRole('button', { name: 'Unlock with Password' }).click()
  const saved = dialog.getByRole('button', { name: 'I’ve saved it' })
  const input = dialog.getByLabel('Confirm recovery key')
  const activate = dialog.getByRole('button', { name: 'Activate recovery key' })
  const keys = async () => (await listKeyEnvelopes(servers.getContext(), sub)).filter(row => row.type === 'recovery').map(row => row.envelopeId)
  const replaced = await dialog.locator('code').innerText()
  await saved.click()
  await expect(input).toBeFocused()
  await input.fill('incomplete')
  await activate.click()
  await expect(dialog.getByText(/keys don’t match/)).toBeVisible()
  expect(await keys()).toHaveLength(0)
  await dialog.getByRole('button', { name: 'Show key again' }).click()
  await saved.click()
  await input.fill(replaced)
  await activate.click()
  const success = page.getByText(/Your recovery key is active/)
  await expect(success).toBeVisible()
  const before = await keys()
  expect(before).toHaveLength(1)
  const replace = page.getByRole('button', { name: 'Replace recovery key' })
  await replace.click()
  await saved.click()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  expect(await keys()).toEqual(before)
  await replace.click()
  const active = await dialog.locator('code').innerText()
  await saved.click()
  await input.fill(active)
  await page.route('**/crypto/recovery-keys', async route => {
    await route.fetch()
    await route.abort()
  }, { times: 1 })
  await dialog.getByRole('button', { name: 'Replace recovery key' }).click()
  await expect(success).toBeVisible()
  expect(await keys()).toHaveLength(1)
  expect(await keys()).not.toEqual(before)
  await forgetBrowserUnlock(page)
  const recovered = await authorize(page, async () => {
    await page.getByRole('radio', { name: 'Recovery key' }).click()
    const unlock = page.getByRole('button', { name: 'Unlock with recovery key' })
    const field = page.locator('input[type=password]')
    await field.fill(replaced)
    await unlock.click()
    await expect(page.getByText(/That recovery key didn’t work/)).toBeVisible()
    await field.fill(active)
    await unlock.click()
  })
  expect(recovered).toBe(original)
})
