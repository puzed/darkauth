import { expect, test, type Page } from '@playwright/test'
import { compactDecrypt, importJWK } from 'jose'
import { createHash, randomBytes, webcrypto } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { FIXED_TEST_ADMIN } from '../../fixtures/testData.js'
import { createSecondaryAdmin, ensureSelfRegistrationEnabled } from '../../setup/helpers/admin.js'
import { createAdminUserViaAdmin, getAdminSession } from '../../setup/helpers/auth.js'
import { installDarkAuth } from '../../setup/install.js'
import { createTestServers, destroyTestServers, type TestServers } from '../../setup/server.js'

const clientId = 'demo-public-client'
const webRedirect = 'https://web.example.test/callback'
const landingPage =
  '<script>window.landed = location.href</script><h1>Signed in</h1>'

const base64Url = (value: Uint8Array | string) => Buffer.from(value).toString('base64url')
const sha256 = (value: string) => createHash('sha256').update(value).digest('base64url')

async function startFlow(issuer: string, redirectUri: string, prompt?: string) {
  const pair = (await webcrypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
    'deriveBits',
  ])) as CryptoKeyPair
  const publicJwk = await webcrypto.subtle.exportKey('jwk', pair.publicKey)
  const privateJwk = await webcrypto.subtle.exportKey('jwk', pair.privateKey)
  const verifier = base64Url(randomBytes(32))
  const state = base64Url(randomBytes(16))
  const url = new URL(`${issuer}/authorize`)
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid profile',
    state,
    code_challenge: sha256(verifier),
    code_challenge_method: 'S256',
    zk_pub: base64Url(JSON.stringify(publicJwk)),
    ...(prompt ? { prompt } : {}),
  }).toString()

  const exchange = (code: string, exchangeRedirectUri = redirectUri) =>
    fetch(`${issuer}/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: clientId,
        redirect_uri: exchangeRedirectUri,
        code_verifier: verifier,
      }),
    })

  const deliveredKey = async (landed: URL) => {
    expect(landed.searchParams.get('state')).toBe(state)
    const token = await exchange(landed.searchParams.get('code') as string)
    expect(token.status).toBe(200)
    expect(landed.hash).toMatch(/^#darkauth_key_jwe=[\w.-]+$/)
    const jwe = landed.hash.slice('#darkauth_key_jwe='.length)
    expect(((await token.json()) as { zk_key_hash: string }).zk_key_hash).toBe(sha256(jwe))
    const key = await importJWK({ ...privateJwk, key_ops: undefined } as never, 'ECDH-ES')
    const { plaintext } = await compactDecrypt(jwe, key as never)
    return (JSON.parse(Buffer.from(plaintext).toString()) as { cak: string }).cak
  }

  return { url: url.toString(), exchange, deliveredKey }
}

async function landing(page: Page) {
  await expect(page.getByRole('heading', { name: 'Signed in' })).toBeVisible({ timeout: 20000 })
  return new URL(await page.evaluate(() => (window as unknown as { landed: string }).landed))
}

test.describe('Native redirects', () => {
  let servers: TestServers
  let listener: Server
  let loopbackRedirect = ''

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'native-redirects' })
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token',
    })
    const admin = await createSecondaryAdmin()
    await createAdminUserViaAdmin(
      servers,
      { email: FIXED_TEST_ADMIN.email, password: FIXED_TEST_ADMIN.password },
      admin
    )
    await ensureSelfRegistrationEnabled(servers, admin)
    const session = await getAdminSession(servers, admin)
    const updated = await fetch(`${servers.adminUrl}/admin/clients/${clientId}`, {
      method: 'PUT',
      headers: {
        Cookie: session.cookieHeader,
        Origin: servers.adminUrl,
        'Content-Type': 'application/json',
        'x-csrf-token': session.csrfToken,
      },
      body: JSON.stringify({
        redirectUris: [webRedirect, 'http://127.0.0.1/account/callback'],
        requireOrganizationSelection: false,
        keyDeliveryVersion: 'v2',
        deliveredKeyKind: 'client_app_key',
        clientKeyScope: 'account',
      }),
    })
    expect(updated.ok).toBe(true)
    listener = createServer((_request, response) => {
      response.setHeader('content-type', 'text/html')
      response.end(landingPage)
    })
    await new Promise<void>((resolve) => listener.listen(0, '127.0.0.1', resolve))
    loopbackRedirect = `http://127.0.0.1:${(listener.address() as AddressInfo).port}/account/callback`
  })

  test.afterAll(async () => {
    listener?.close()
    if (servers) await destroyTestServers(servers)
  })

  test('a loopback sign-in works on any port and always asks for approval', async ({ page }) => {
    test.setTimeout(90000)
    await page.route('https://web.example.test/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: landingPage })
    )
    const password = `User${base64Url(randomBytes(12))}!1`
    await page.goto(`${servers.userUrl}/signup`)
    await page.fill('input[name="name"]', 'Native User')
    await page.fill('input[name="email"]', `native-${Date.now()}@example.com`)
    await page.fill('input[name="password"]', password)
    await page.fill('input[name="confirmPassword"]', password)
    await page.click('button[type="submit"]')
    await expect(page.getByRole('heading', { name: 'Your apps' })).toBeVisible({ timeout: 30000 })
    const approve = page.getByRole('button', { name: 'Authorize', exact: true })

    const web = await startFlow(servers.userUrl, webRedirect)
    await page.goto(web.url)
    await approve.click()
    const accountKey = await web.deliveredKey(await landing(page))

    const silentWeb = await startFlow(servers.userUrl, webRedirect, 'none')
    await page.goto(silentWeb.url)
    expect(await silentWeb.deliveredKey(await landing(page))).toBe(accountKey)

    const silentNative = await startFlow(servers.userUrl, loopbackRedirect, 'none')
    await page.goto(silentNative.url)
    const refused = await landing(page)
    expect(refused.searchParams.get('error')).toBe('consent_required')
    expect(refused.hash).toBe('')

    const forged = await startFlow(servers.userUrl, loopbackRedirect)
    await page.goto(forged.url)
    await expect(approve).toBeVisible()
    const forgedUrl = new URL(page.url())
    forgedUrl.searchParams.set('auto_finalize', '1')
    const finalized = page.waitForResponse((response) =>
      response.url().endsWith('/authorize/finalize')
    )
    await page.goto(forgedUrl.toString())
    expect((await finalized).status()).toBe(400)
    await expect(approve).toBeEnabled()
    await approve.click()
    expect(await forged.deliveredKey(await landing(page))).toBe(accountKey)

    const native = await startFlow(servers.userUrl, loopbackRedirect)
    await page.goto(native.url)
    await approve.click()
    const landed = await landing(page)
    const otherPort = await native.exchange(
      landed.searchParams.get('code') as string,
      'http://127.0.0.1/account/callback'
    )
    expect(otherPort.status).toBe(400)

    const localhost = await startFlow(
      servers.userUrl,
      loopbackRedirect.replace('127.0.0.1', 'localhost')
    )
    expect((await fetch(localhost.url, { redirect: 'manual' })).status).toBe(400)
  })
})
