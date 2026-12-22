import { randomUUID } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createAccountKey, createKeyEnvelope } from '@DarkAuth/api/src/models/keybag.ts';
import { createTrustedDevice } from '@DarkAuth/api/src/models/trustedDevices.ts';
import { FIXED_TEST_ADMIN } from '../../fixtures/testData.js';
import { installDarkAuth } from '../../setup/install.js';
import { createTestServers, destroyTestServers, type TestServers } from '../../setup/server.js';
import { createUserViaAdmin, getAdminSession } from '../../setup/helpers/auth.js';

const adminCred = {
  email: FIXED_TEST_ADMIN.email,
  password: FIXED_TEST_ADMIN.password,
};

function uniqueId(prefix: string) {
  return `${prefix}-${Date.now()}-${randomUUID()}`;
}

async function chooseFirstOrganization(dialog: Locator, page: Page) {
  await dialog.getByRole('combobox', { name: 'Organization' }).click();
  await page.getByRole('option').first().click();
}

async function confirmDialog(page: Page, name: string) {
  await page.getByRole('alertdialog').getByRole('button', { name }).click();
}

async function addAdminSessionCookies(page: Page, servers: TestServers) {
  const session = await getAdminSession(servers, adminCred);
  const url = new URL(servers.adminUrl);
  await page.context().addCookies(
    session.cookieHeader.split('; ').map((pair) => {
      const index = pair.indexOf('=');
      const name = pair.slice(0, index);
      const value = pair.slice(index + 1);
      return {
        name,
        value,
        domain: url.hostname,
        path: '/',
        secure: true,
        httpOnly: name === '__Host-DarkAuth-Admin',
        sameSite: 'Lax' as const,
      };
    })
  );
}

test.describe.configure({ mode: 'serial' });

test.describe('Admin - user key management UI', () => {
  let servers: TestServers;
  let keyedUserSub = '';

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'admin-user-key-management-ui' });
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token',
    });
    const user = {
      email: `${uniqueId('keyed-user')}@example.com`,
      password: 'Passw0rd!keyed-user',
      name: 'Keyed User',
    };
    const created = await createUserViaAdmin(servers, adminCred, user, {
      createPersonalOrganization: true,
    });
    keyedUserSub = created.sub;
    const context = servers.getContext();
    const keyId = `key-${uniqueId('admin-ui')}`;
    const passwordEnvelopeId = `env-password-${uniqueId('admin-ui')}`;
    const deviceEnvelopeId = `env-device-${uniqueId('admin-ui')}`;
    await createAccountKey(context, { keyId, sub: keyedUserSub });
    await createKeyEnvelope(context, {
      envelopeId: passwordEnvelopeId,
      keyId,
      sub: keyedUserSub,
      type: 'password',
      label: 'Password envelope',
      wrappingAlg: 'test-wrap',
      wrappedKey: Buffer.from('wrapped-password-key'),
      aad: Buffer.from('password-aad'),
      metadata: { version: 'v2' },
    });
    await createKeyEnvelope(context, {
      envelopeId: deviceEnvelopeId,
      keyId,
      sub: keyedUserSub,
      type: 'trusted_device',
      label: 'Trusted browser envelope',
      wrappingAlg: 'test-wrap',
      wrappedKey: Buffer.from('wrapped-device-key'),
      aad: Buffer.from('device-aad'),
      metadata: { version: 'v2' },
    });
    await createTrustedDevice(context, {
      deviceId: `device-${uniqueId('admin-ui')}`,
      sub: keyedUserSub,
      label: 'Browser E2E',
      publicJwk: { kty: 'EC' },
      keyHandle: 'local-key-handle',
      envelopeId: deviceEnvelopeId,
    });
  });

  test.afterAll(async () => {
    if (servers) await destroyTestServers(servers);
  });

  test.beforeEach(async ({ page }) => {
    await addAdminSessionCookies(page, servers);
  });

  test('manages federation connection CRUD controls', async ({ page }) => {
    const suffix = uniqueId('fed');
    const name = `Federation ${suffix}`;
    const updatedName = `${name} Updated`;
    const domain = `${suffix}.example.com`;
    const issuer = `https://${domain}`;

    await page.goto(`${servers.adminUrl}/federation`);
    await expect(page.getByRole('heading', { name: 'Federation' })).toBeVisible();
    await page.getByRole('button', { name: 'New connection' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'New connection' });

    await dialog.getByLabel('Name', { exact: true }).fill(name);
    await chooseFirstOrganization(dialog, page);
    await dialog.getByLabel('Issuer').fill(issuer);
    await dialog.getByLabel('Client ID').fill(`client-${suffix}`);
    await dialog.getByLabel('Client secret', { exact: true }).fill(`secret-${suffix}`);
    await dialog.getByLabel('Email domains').fill(domain);
    await dialog.getByText('Endpoints', { exact: true }).click();
    await dialog.getByLabel('Authorization endpoint').fill(`${issuer}/authorize`);
    await dialog.getByLabel('Token endpoint').fill(`${issuer}/token`);
    await dialog.getByLabel('JWKS URI').fill(`${issuer}/jwks`);
    await dialog.getByText('Accounts and encryption', { exact: true }).click();
    await dialog.getByRole('checkbox', { name: /Create accounts at first sign-in/ }).uncheck();
    await dialog.getByRole('checkbox', { name: /Only allow people added through SCIM/ }).check();
    await dialog.getByRole('checkbox', { name: /Require a password for encrypted data/ }).check();
    await dialog.getByRole('checkbox', { name: /Allow passkeys to unlock/ }).uncheck();
    const createRequest = page.waitForRequest(
      (request) => request.method() === 'POST' && request.url().endsWith('/federation/connections')
    );
    await dialog.getByRole('button', { name: 'Create connection' }).click();
    const createPayload = (await createRequest).postDataJSON();
    expect(createPayload.accountLinkingPolicy).toBe('email_verified');
    expect(createPayload.metadata.darkauth_policy).toEqual({
      jitProvisioning: false,
      requireScimPreProvisioning: true,
      requirePasswordForZk: true,
      allowPasskeyPrf: false,
      allowTrustedDeviceApproval: true,
      allowNonZkKeySetupBypass: true,
    });

    const row = page.locator('tbody tr', { hasText: name }).first();
    await expect(row).toBeVisible();
    await page.getByLabel('Email address to check').fill(`user@${domain}`);
    await page.getByRole('button', { name: 'Check' }).click();
    await expect(page.getByText(`They sign in with ${name}.`)).toBeVisible();

    await row.getByRole('button', { name, exact: true }).click();
    const editDialog = page.getByRole('dialog', { name: 'Edit connection' });
    await editDialog.getByLabel('Name', { exact: true }).fill(updatedName);
    await editDialog.getByRole('checkbox', { name: /^Enabled/ }).uncheck();
    await editDialog.getByRole('button', { name: 'Save changes' }).click();
    const updatedRow = page.locator('tbody tr', { hasText: updatedName }).first();
    await expect(updatedRow).toContainText('Disabled');

    await updatedRow.getByRole('button', { name: /^Actions for/ }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await confirmDialog(page, 'Delete connection');
    await expect(page.locator('tbody tr', { hasText: updatedName })).toHaveCount(0);
  });

  test('manages SCIM token creation and revocation controls', async ({ page }) => {
    const tokenName = `SCIM ${uniqueId('token')}`;

    await page.goto(`${servers.adminUrl}/scim`);
    await expect(page.getByRole('heading', { name: 'SCIM tokens' })).toBeVisible();
    await page.getByRole('button', { name: 'New token' }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name', { exact: true }).fill(tokenName);
    await chooseFirstOrganization(dialog, page);
    await dialog.getByRole('button', { name: 'Create token' }).click();
    await expect(page.getByRole('dialog', { name: 'Copy this token now' })).toContainText(
      /da_scim_\S{20,}/
    );
    await dialog.getByRole('button', { name: 'Done' }).click();
    const row = page.locator('tbody tr', { hasText: tokenName }).first();
    await expect(row).toContainText('Active');
    await row.getByRole('button', { name: `Revoke ${tokenName}` }).click();
    await confirmDialog(page, 'Revoke token');
    await expect(row).toContainText('Revoked');
  });

  test('manages client key delivery controls', async ({ page }) => {
    const clientId = uniqueId('client');
    let lastClient: Record<string, unknown> | null = null;
    const buildClient = (data: Record<string, unknown>) => ({
      clientId: data.clientId,
      name: data.name,
      showOnUserDashboard: data.showOnUserDashboard ?? false,
      dashboardAutoLogin: data.dashboardAutoLogin ?? false,
      dashboardPosition: data.dashboardPosition ?? 0,
      appUrl: data.appUrl ?? null,
      dashboardIconMode: data.dashboardIconMode ?? 'letter',
      dashboardIconEmoji: data.dashboardIconEmoji ?? null,
      dashboardIconLetter: data.dashboardIconLetter ?? 'D',
      type: data.type ?? 'public',
      tokenEndpointAuthMethod: data.tokenEndpointAuthMethod ?? 'none',
      requirePkce: data.requirePkce ?? true,
      zkDelivery: data.zkDelivery ?? 'none',
      zkRequired: data.zkRequired ?? false,
      keyDeliveryVersion: data.keyDeliveryVersion ?? 'v2',
      deliveredKeyKind: data.deliveredKeyKind ?? 'client_app_key',
      clientKeyScope: data.clientKeyScope ?? 'organization',
      allowedJweAlgs: data.allowedJweAlgs ?? [],
      allowedJweEncs: data.allowedJweEncs ?? [],
      redirectUris: data.redirectUris ?? [],
      postLogoutRedirectUris: data.postLogoutRedirectUris ?? [],
      grantTypes: data.grantTypes ?? ['authorization_code'],
      responseTypes: data.responseTypes ?? ['code'],
      scopes: data.scopes ?? [
        { key: 'openid', description: 'Authenticate you' },
        { key: 'profile', description: 'Access your profile information' },
      ],
      allowedZkOrigins: data.allowedZkOrigins ?? [],
      idTokenLifetimeSeconds: data.idTokenLifetimeSeconds ?? null,
      accessTokenLifetimeSeconds: data.accessTokenLifetimeSeconds ?? null,
      refreshTokenLifetimeSeconds: data.refreshTokenLifetimeSeconds ?? null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      clientSecret: data.type === 'confidential' ? 'test-secret' : undefined,
    });
    await page.route(`${servers.adminUrl}/admin/clients`, async (route) => {
      const request = route.request();
      if (request.method() === 'GET') {
        await route.fulfill({
          status: 200,
          json: { clients: lastClient ? [lastClient] : [] },
        });
        return;
      }
      if (request.method() === 'POST') {
        const body = request.postDataJSON() as Record<string, unknown>;
        expect(body.keyDeliveryVersion).toBe('v1-drk');
        expect(body.deliveredKeyKind).toBe('root_key');
        expect(body.clientKeyScope).toBe('account');
        lastClient = buildClient(body);
        await route.fulfill({ status: 201, json: lastClient });
        return;
      }
      await route.fallback();
    });
    await page.route(`${servers.adminUrl}/admin/clients/${clientId}`, async (route) => {
      const request = route.request();
      if (request.method() === 'PUT') {
        const body = request.postDataJSON() as Record<string, unknown>;
        expect(body.keyDeliveryVersion).toBe('v2');
        expect(body.deliveredKeyKind).toBe('client_app_key');
        expect(body.clientKeyScope).toBe('organization');
        lastClient = buildClient({ ...(lastClient || {}), ...body, clientId });
        await route.fulfill({ status: 200, json: lastClient });
        return;
      }
      await route.fallback();
    });

    await page.goto(`${servers.adminUrl}/clients/new`);
    await expect(page.getByRole('heading', { name: 'New client' })).toBeVisible();
    await page.getByLabel('Name', { exact: true }).fill('Admin UI Key Delivery Client');
    await expect(page.getByLabel('Client ID')).toHaveValue('admin-ui-key-delivery-client');
    await page.getByLabel('Client ID').fill(clientId);
    await page.getByRole('tab', { name: 'Sign-in' }).click();
    const scopeKeyInput = page.getByRole('textbox', { name: 'Scope 1', exact: true });
    await scopeKeyInput.fill('custom-scope');
    await expect(scopeKeyInput).toBeFocused();
    await page.keyboard.type('-extra');
    await expect(scopeKeyInput).toHaveValue('custom-scope-extra');
    await page.getByRole('tab', { name: 'Encryption' }).click();
    await page.getByRole('checkbox', { name: 'Send an encrypted app key' }).check();
    await page.getByRole('checkbox', { name: /Refuse sign-in without a key/ }).check();
    await page.getByRole('radio', { name: /Main key/ }).click();
    await page.getByRole('radio', { name: /Account/ }).click();
    const createResponse = page.waitForResponse(
      (response) =>
        response.url().includes('/admin/clients') && response.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Create client' }).click();
    const response = await createResponse;
    expect(response.ok()).toBeTruthy();
  });

  test('shows user key status and revokes unlock records', async ({ page }) => {
    await page.goto(`${servers.adminUrl}/users/${encodeURIComponent(keyedUserSub)}`);
    await expect(page.getByRole('heading', { name: 'Keyed User' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Encryption keys' })).toBeVisible();

    const passwordEnvelopeRow = page
      .getByRole('region', { name: 'Unlock methods' })
      .locator('tbody tr', { hasText: 'Password' })
      .first();
    await expect(passwordEnvelopeRow).toContainText('Active');
    await passwordEnvelopeRow.getByRole('button', { name: /Revoke/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: /Revoke/ }).click();
    await expect(passwordEnvelopeRow).toContainText('Revoked');

    const deviceRow = page
      .getByRole('region', { name: 'Trusted devices' })
      .locator('tbody tr', { hasText: 'Browser E2E' })
      .first();
    await expect(deviceRow).toContainText('Active');
    await deviceRow.getByRole('button', { name: /Revoke/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: /Revoke/ }).click();
    await expect(deviceRow).toContainText('Revoked');
  });
});
