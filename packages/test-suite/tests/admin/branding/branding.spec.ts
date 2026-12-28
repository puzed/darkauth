import { test, expect } from '@playwright/test';
import { createTestServers, destroyTestServers, TestServers } from '../../../setup/server.js';
import { installDarkAuth } from '../../../setup/install.js';
import { FIXED_TEST_ADMIN } from '../../../fixtures/testData.js';
import { ensureAdminDashboard, createSecondaryAdmin } from '../../../setup/helpers/admin.js';
import { createAdminUserViaAdmin } from '../../../setup/helpers/auth.js';

const colorInput = (
  page: import('@playwright/test').Page,
  label: string,
  mode: 'Light' | 'Dark' = 'Light'
) => page.getByLabel(`${mode} ${label}`, { exact: true });

test.describe('Admin - Branding Settings', () => {
  let servers: TestServers;
  
  let adminCred = { email: FIXED_TEST_ADMIN.email, password: FIXED_TEST_ADMIN.password };

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'admin-branding' });
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token'
    });
    const secondary = await createSecondaryAdmin();
    await createAdminUserViaAdmin(
      servers,
      { email: FIXED_TEST_ADMIN.email, password: FIXED_TEST_ADMIN.password },
      { ...secondary, role: 'write' }
    );
    adminCred = { email: secondary.email, password: secondary.password };
  });
  
  test.afterAll(async () => {
    if (servers) {
      await destroyTestServers(servers);
    }
  });

  test.beforeEach(async ({ page }) => {
    await ensureAdminDashboard(page, servers, adminCred);
    
    await page.click('a[href="/branding"], button:has-text("Branding")');
    await expect(page.getByRole('heading', { name: 'Branding', exact: true })).toBeVisible();
    await expect(page.getByText('Make the sign-in pages and user portal look like yours.')).toBeVisible();
  });

  test('presets update both previews and support undo, redo and single-mode edits', async ({ page }) => {
    const frame = page.frameLocator('iframe[title="Branding Preview"]');
    const submit = frame.locator('button[type="submit"]').first();
    const original = await colorInput(page, 'Brand color').inputValue();
    await page.getByRole('button', { name: 'Ocean' }).click();
    await expect(submit).toHaveCSS('background-color', 'rgb(21, 89, 205)');
    await expect(colorInput(page, 'Primary action')).toHaveValue('#1559cd');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(colorInput(page, 'Brand color')).toHaveValue(original);
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await page.getByRole('button', { name: 'Redo' }).click();
    await page.getByRole('tab', { name: 'Dark' }).click();
    await expect(submit).toHaveCSS('background-color', 'rgb(128, 186, 255)');
    await page.getByRole('checkbox', { name: 'Apply presets to both modes' }).uncheck();
    await page.getByRole('button', { name: 'Forest' }).click();
    await expect(colorInput(page, 'Brand color', 'Dark')).toHaveValue('#63dbb4');
    await page.getByRole('tab', { name: 'Light' }).click();
    await expect(colorInput(page, 'Brand color')).toHaveValue('#1559cd');
    await page.getByRole('button', { name: 'Discard changes' }).click();
    await expect(colorInput(page, 'Brand color')).toHaveValue(original);
  });

  test('saves a typeface and approval wording and renders them after reload', async ({ page }) => {
    const frame = page.frameLocator('iframe[title="Branding Preview"]');
    await page.getByRole('tab', { name: 'Identity' }).click();
    await page.getByRole('combobox', { name: 'Typeface' }).click();
    await page.getByRole('option', { name: 'Georgia' }).click();
    await expect(frame.locator('body')).toHaveCSS('font-family', /Georgia/);
    await page.getByRole('tab', { name: 'Wording' }).click();
    await page.getByRole('radio', { name: 'Approval' }).click();
    await page.getByLabel('Approval title').fill('Connect to {app}');
    await expect(frame.getByText('Connect to Gitea')).toBeVisible();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Branding saved').first()).toBeVisible();
    await page.reload();
    await page.getByRole('radio', { name: 'Approve' }).click();
    await expect(frame.locator('body')).toHaveCSS('font-family', /Georgia/);
    await expect(frame.getByText('Connect to Gitea')).toBeVisible();
  });

  test('finds an invalid advanced color after switching mode and editor tab', async ({ page }) => {
    await page.getByText('Status colors').click();
    await colorInput(page, 'Warning').fill('#12');
    await page.getByRole('tab', { name: 'Dark' }).click();
    await page.getByRole('tab', { name: 'Identity' }).click();
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await page.getByRole('button', { name: 'Fix warning in light mode' }).click();
    await expect(colorInput(page, 'Warning')).toBeFocused();
    await colorInput(page, 'Warning').fill('#663300');
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });

  test('mobile preview keeps unsaved edits and opens at phone size', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.reload();
    await page.getByRole('button', { name: 'Rose' }).click();
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    await expect(page.getByRole('radio', { name: 'Phone' })).toBeChecked();
    await expect(page.frameLocator('iframe').getByText('Welcome back')).toBeVisible();
    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await expect(colorInput(page, 'Brand color')).toHaveValue('#b21b55');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  });

  test('can change brand color for light mode', async ({ page }) => {
    await expect(colorInput(page, 'Brand color')).toBeVisible({ timeout: 10000 });
    const lightColorInput = colorInput(page, 'Brand color');

    await lightColorInput.clear();
    await lightColorInput.fill('#ff0000');

    await page.locator('button:has-text("Save")').first().click();
    await expect(page.getByText('Branding saved').first()).toBeVisible({ timeout: 5000 });

    await page.reload();
    await expect(colorInput(page, 'Brand color')).toBeVisible({ timeout: 10000 });

    await page.waitForTimeout(500);
    const savedLightColorInput = colorInput(page, 'Brand color');
    await expect(savedLightColorInput).toHaveValue('#ff0000');
  });

  test('can change brand color for dark mode', async ({ page }) => {
    await page.getByRole('tab', { name: 'Dark' }).click();
    await expect(colorInput(page, 'Brand color', 'Dark')).toBeVisible({ timeout: 10000 });

    const darkColorInput = colorInput(page, 'Brand color', 'Dark');
    await darkColorInput.clear();
    await darkColorInput.fill('#00ff00');

    await page.locator('button:has-text("Save")').first().click();
    await expect(page.getByText('Branding saved').first()).toBeVisible({ timeout: 5000 });

    await page.reload();
    await page.getByRole('tab', { name: 'Dark' }).click();
    await expect(colorInput(page, 'Brand color', 'Dark')).toBeVisible({ timeout: 10000 });

    await page.waitForTimeout(500);
    const savedDarkColorInput = colorInput(page, 'Brand color', 'Dark');
    await expect(savedDarkColorInput).toHaveValue('#00ff00');
  });

  test('can change both light and dark mode colors', async ({ page }) => {
    await expect(colorInput(page, 'Brand color')).toBeVisible({ timeout: 10000 });
    const lightColorInput = colorInput(page, 'Brand color');
    await lightColorInput.clear();
    await lightColorInput.fill('#0000ff');

    await page.getByRole('tab', { name: 'Dark' }).click();
    await expect(colorInput(page, 'Brand color', 'Dark')).toBeVisible({ timeout: 10000 });
    const darkColorInput = colorInput(page, 'Brand color', 'Dark');
    await darkColorInput.clear();
    await darkColorInput.fill('#ffff00');

    await page.locator('button:has-text("Save")').first().click();
    await expect(page.getByText('Branding saved').first()).toBeVisible({ timeout: 5000 });

    await page.reload();
    await page.getByRole('tab', { name: 'Light' }).click();
    await expect(colorInput(page, 'Brand color')).toBeVisible({ timeout: 10000 });

    await page.waitForTimeout(500);
    const savedLightColorInput = colorInput(page, 'Brand color');
    await expect(savedLightColorInput).toHaveValue('#0000ff');

    await page.getByRole('tab', { name: 'Dark' }).click();
    await expect(colorInput(page, 'Brand color', 'Dark')).toBeVisible({ timeout: 10000 });
    const savedDarkColorInput = colorInput(page, 'Brand color', 'Dark');
    await expect(savedDarkColorInput).toHaveValue('#ffff00');
  });

  test('branding changes are reflected in user UI at localhost:9080', async ({ page, context }) => {
    await expect(colorInput(page, 'Brand color')).toBeVisible({ timeout: 10000 });

    const lightColorInput = colorInput(page, 'Brand color');
    const lightPrimaryBackgroundInput = colorInput(page, 'Primary action');
    await lightColorInput.clear();
    await lightColorInput.fill('#ff00ff');
    await lightPrimaryBackgroundInput.clear();
    await lightPrimaryBackgroundInput.fill('#ff00ff');

    await page.getByRole('tab', { name: 'Dark' }).click();
    await expect(colorInput(page, 'Brand color', 'Dark')).toBeVisible({ timeout: 10000 });
    const darkColorInput = colorInput(page, 'Brand color', 'Dark');
    const darkPrimaryBackgroundInput = colorInput(page, 'Primary action', 'Dark');
    await darkColorInput.clear();
    await darkColorInput.fill('#ff00ff');
    await darkPrimaryBackgroundInput.clear();
    await darkPrimaryBackgroundInput.fill('#ff00ff');

    await page.locator('button:has-text("Save")').first().click();
    await expect(page.getByText('Branding saved').first()).toBeVisible({ timeout: 5000 });

    const userPage = await context.newPage();
    await userPage.goto(`${servers.userUrl}/`);
    await userPage.waitForSelector('input[name="email"], input[type="email"]', { timeout: 10000 });

    const submitButton = userPage.locator('button[type="submit"]').first();
    await expect
      .poll(
        async () =>
          await submitButton.evaluate((element) => window.getComputedStyle(element).backgroundColor),
        { timeout: 15000 }
      )
      .toContain('255');
    const buttonStyles = await submitButton.evaluate((element) => {
      const styles = window.getComputedStyle(element);
      return { backgroundColor: styles.backgroundColor, borderColor: styles.borderColor };
    });
    expect(buttonStyles.backgroundColor).toContain('255');
    await userPage.close();
  });

  test('can use color picker to change colors', async ({ page }) => {
    await expect(colorInput(page, 'Brand color')).toBeVisible({ timeout: 10000 });
    const lightColorInput = colorInput(page, 'Brand color');

    await lightColorInput.clear();
    await lightColorInput.fill('#123456');

    await expect(lightColorInput).toHaveValue('#123456');

    await page.locator('button:has-text("Save")').first().click();
    await expect(page.getByText('Branding saved').first()).toBeVisible({ timeout: 5000 });

    await page.reload();
    await expect(colorInput(page, 'Brand color')).toBeVisible({ timeout: 10000 });

    await page.waitForTimeout(500);
    const savedLightColorInput = colorInput(page, 'Brand color');
    await expect(savedLightColorInput).toHaveValue('#123456');
  });

  test('preview updates in real-time when changing colors', async ({ page }) => {
    await expect(colorInput(page, 'Brand color')).toBeVisible({ timeout: 10000 });

    const lightColorInput = colorInput(page, 'Brand color');
    await lightColorInput.clear();
    await lightColorInput.fill('#ff69b4');

    await page.waitForTimeout(500);

    await expect(lightColorInput).toHaveValue('#ff69b4');

    await page.getByRole('button', { name: 'Reload preview' }).click();
    await page.waitForTimeout(1000);

    await expect(lightColorInput).toHaveValue('#ff69b4');
  });

  test('can upload and save a large logo without corrupting base64 data', async ({ page }) => {
    await expect(colorInput(page, 'Brand color')).toBeVisible({ timeout: 10000 });
    await page.getByRole('tab', { name: 'Identity' }).click();
    const png = Buffer.concat([
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mM88R8AAtUB6C8zHs0AAAAASUVORK5CYII=',
        'base64'
      ),
      Buffer.alloc(200_000, 0),
    ]);
    const expectedLogo = png.toString('base64');

    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'large-logo.png',
      mimeType: 'image/png',
      buffer: png,
    });

    const logoPreview = page.getByAltText('Logo preview');
    await expect(logoPreview).toBeVisible();
    await expect
      .poll(async () => await logoPreview.getAttribute('src'), { timeout: 5000 })
      .toBe(`data:image/png;base64,${expectedLogo}`);

    await page.locator('button:has-text("Save")').first().click();
    await expect(page.getByText('Branding saved').first()).toBeVisible({ timeout: 5000 });

    await page.reload();
    await page.getByRole('tab', { name: 'Identity' }).click();
    await expect(page.getByAltText('Logo preview')).toHaveAttribute(
      'src',
      `data:image/png;base64,${expectedLogo}`
    );
  });

  test('blocks invalid visible color values before save', async ({ page }) => {
    await expect(colorInput(page, 'Brand color')).toBeVisible({ timeout: 10000 });

    await colorInput(page, 'Brand color').fill('not-a-color');

    await expect(page.getByText('Use #RGB or #RRGGBB.')).toBeVisible();
    await expect(page.locator('button:has-text("Save")').first()).toBeDisabled();
  });

  test('authorize preview exposes org and no-org variants in light and dark', async ({ page }) => {
    await page.getByRole('radio', { name: 'Approve' }).click();
    const frame = page.frameLocator('iframe[title="Branding Preview"]');

    await expect(frame.getByText('Choose which organization to use for this sign-in.')).toBeVisible();
    await expect(frame.getByText('Puzed')).toBeVisible();

    await page.getByRole('radio', { name: 'No organizations' }).click();
    await expect(frame.getByText('Choose which organization to use for this sign-in.')).toHaveCount(0);
    await expect(frame.getByText('Permissions')).toBeVisible();

    await page.getByRole('tab', { name: 'Dark' }).click();
    await page.getByRole('radio', { name: 'Encrypted key' }).click();
    await expect(frame.getByText('Example Client 1 would like to:')).toBeVisible();
    await expect(frame.getByText('Encrypted app key', { exact: true })).toBeVisible();

    const buttonColor = await frame.getByRole('button', { name: 'Authorize' }).evaluate((element) => {
      const styles = window.getComputedStyle(element);
      return { backgroundColor: styles.backgroundColor, color: styles.color };
    });
    expect(buttonColor.backgroundColor).not.toBe(buttonColor.color);
  });
});
