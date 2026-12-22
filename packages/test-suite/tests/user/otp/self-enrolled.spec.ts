import { expect, type Page, test } from '@playwright/test';
import { base32, totp } from '@DarkAuth/api/src/utils/totp.ts';
import { FIXED_TEST_ADMIN } from '../../../fixtures/testData.js';
import { createUserViaAdmin, getAdminSession } from '../../../setup/helpers/auth.js';
import { installDarkAuth } from '../../../setup/install.js';
import { createTestServers, destroyTestServers, type TestServers } from '../../../setup/server.js';

const user = { email: 'self-enrolled@example.com', name: 'Self Enrolled', password: 'Passw0rd!123' };

async function signIn(page: Page) {
  await page.fill('input[name="email"], input[type="email"]', user.email);
  await page.fill('input[name="password"], input[type="password"]', user.password);
  await page.click('button[type="submit"]');
}

async function enterBackupCode(page: Page, code: string) {
  await page.getByRole('radio', { name: /^Backup code$/i }).click();
  await page.fill('input[placeholder="1234-5678-9ABC"]', code);
  await page.getByRole('button', { name: /^Verify$/i }).click();
}

test.describe('User - OTP - Self-enrolled', () => {
  let servers: TestServers;
  let redirectUri: string;

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'user-otp-self-enrolled' });
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token',
    });
    await createUserViaAdmin(servers, FIXED_TEST_ADMIN, user, { createPersonalOrganization: true });
    const adminSession = await getAdminSession(servers, FIXED_TEST_ADMIN);
    redirectUri = `${servers.userUrl}/callback/otp-app`;
    const created = await fetch(`${servers.adminUrl}/admin/clients`, {
      method: 'POST',
      headers: {
        Cookie: adminSession.cookieHeader,
        Origin: servers.adminUrl,
        'Content-Type': 'application/json',
        'x-csrf-token': adminSession.csrfToken,
      },
      body: JSON.stringify({
        clientId: 'otp-app',
        name: 'OTP App',
        type: 'public',
        tokenEndpointAuthMethod: 'none',
        requirePkce: true,
        zkDelivery: 'none',
        zkRequired: false,
        redirectUris: [redirectUri],
        grantTypes: ['authorization_code', 'refresh_token'],
        responseTypes: ['code'],
        scopes: ['openid', 'profile'],
      }),
    });
    expect(created.ok).toBeTruthy();
  });

  test.afterAll(async () => {
    if (servers) await destroyTestServers(servers);
  });

  test('sign-in asks for a code, keeps the app request, and survives an abandoned replacement', async ({
    page,
  }) => {
    await page.goto(`${servers.userUrl}/`);
    await signIn(page);
    await page.waitForURL(/\/apps/, { timeout: 15000 });
    await page.goto(`${servers.userUrl}/otp/setup`);
    await page.getByRole('button', { name: /show secret/i }).click();
    const secret = await page.locator('text=/^[A-Z2-7]{16,}$/').first().textContent();
    const { code } = totp(base32.decode(secret as string), Math.floor(Date.now() / 1000), 30, 6, 'sha1');
    await page.fill('input[placeholder="123456"]', code);
    await page.getByRole('button', { name: /^Verify$/i }).click();
    const list = page.getByRole('list', { name: 'Backup codes' });
    await expect(list).toBeVisible({ timeout: 15000 });
    const codes = (await list.getByRole('listitem').allTextContents()).map((value) => value.trim());

    await page.goto(`${servers.userUrl}/security`);
    await page.getByText('Two-factor', { exact: true }).first().click();
    await page.getByRole('button', { name: 'Replace authenticator app' }).click();
    await expect(page.getByText('Enter the 6-digit code to verify')).toBeVisible();

    await page.context().clearCookies();
    await page.goto(`${servers.userUrl}/`);
    await signIn(page);
    await page.waitForURL(/\/otp\/verify/, { timeout: 15000 });
    await page.goto(`${servers.userUrl}/security`);
    await page.waitForURL(/\/otp\/verify/, { timeout: 15000 });
    await enterBackupCode(page, codes[0] as string);
    await page.waitForURL(/\/apps/, { timeout: 15000 });

    await page.context().clearCookies();
    const params = new URLSearchParams({
      client_id: 'otp-app',
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid profile',
      state: 'otp-state',
      prompt: 'login',
      code_challenge: 'a'.repeat(43),
      code_challenge_method: 'S256',
    });
    await page.goto(`${servers.userUrl}/api/user/authorize?${params}`);
    await signIn(page);
    await page.waitForURL(/\/otp\/verify\?.*request_id=/, { timeout: 15000 });
    await enterBackupCode(page, codes[1] as string);
    await page.waitForURL(/\/authorize\?.*request_id=/, { timeout: 15000 });
    await expect(
      page.getByRole('heading', { name: /Authorize Application|Continue to/ })
    ).toBeVisible({ timeout: 15000 });
  });
});
