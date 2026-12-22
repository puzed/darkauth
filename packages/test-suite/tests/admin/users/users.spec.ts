import { test, expect } from '@playwright/test';
import { createTestServers, destroyTestServers, TestServers } from '../../../setup/server.js';
import { installDarkAuth } from '../../../setup/install.js';
import { FIXED_TEST_ADMIN } from '../../../fixtures/testData.js';
import { ensureAdminDashboard } from '../../../setup/helpers/admin.js';

test.describe('Admin - Users', () => {
  let servers: TestServers;

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'admin-users' });
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token'
    });
  });

  test.afterAll(async () => {
    if (servers) {
      await destroyTestServers(servers);
    }
  });

  test.beforeEach(async ({ page }) => {
    const admin = { email: FIXED_TEST_ADMIN.email, password: FIXED_TEST_ADMIN.password };
    await ensureAdminDashboard(page, servers, admin);
    await page.click('a[href="/users"], button:has-text("Users")');
    await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible();
    await expect(page.getByText('People who can sign in to your apps.')).toBeVisible();
  });

  test('can add a user from Users tab', async ({ page }) => {
    const email = `playwright-user-${Date.now()}@example.com`;
    const name = 'Playwright User';
    await page.getByRole('link', { name: 'Add user' }).first().click();
    await page.waitForURL('**/users/new', { timeout: 10000 });
    await expect(page.getByRole('heading', { name: 'Add user', exact: true })).toBeVisible();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/^Name/).fill(name);
    await page.getByRole('radio', { name: /Create a personal organization/ }).click();
    await page.getByRole('button', { name: 'Add user' }).click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: 'Done' }).click();
    await page.goto(`${servers.adminUrl}/users`);
    await expect(page.getByRole('heading', { name: 'Users', exact: true })).toBeVisible({ timeout: 15000 });
    await expect(page.locator(`text=${email}`)).toBeVisible({ timeout: 15000 });
  });

  test('can delete a user from Users tab', async ({ page }) => {
    const email = `playwright-user-del-${Date.now()}@example.com`;
    const name = 'Delete Me';
    await page.getByRole('link', { name: 'Add user' }).first().click();
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(/^Name/).fill(name);
    await page.getByRole('radio', { name: /Create a personal organization/ }).click();
    await page.getByRole('button', { name: 'Add user' }).click();
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 10000 });
    await page.getByRole('button', { name: 'Done' }).click();
    await page.goto(`${servers.adminUrl}/users`);
    await expect(page.locator(`text=${email}`)).toBeVisible({ timeout: 15000 });
    const row = page.locator('table tr', { hasText: email }).first();
    await row.getByRole('button', { name: /^Actions for/ }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete user' }).click();
    await expect(page.locator(`text=${email}`)).toHaveCount(0, { timeout: 10000 });
  });
});
