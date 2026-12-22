import { expect, test } from '@playwright/test';
import { FIXED_TEST_ADMIN } from '../../fixtures/testData.js';
import { createSecondaryAdmin } from '../../setup/helpers/admin.js';
import {
  createAdminUserViaAdmin,
  createUserViaAdmin,
  getAdminSession,
} from '../../setup/helpers/auth.js';
import { installDarkAuth } from '../../setup/install.js';
import { createTestServers, destroyTestServers, type TestServers } from '../../setup/server.js';

test.describe('API - admin record lookup', () => {
  test.describe.configure({ mode: 'default' });

  let servers: TestServers;
  let reader: Awaited<ReturnType<typeof createSecondaryAdmin>>;

  const get = async (path: string, admin = FIXED_TEST_ADMIN) => {
    const { cookieHeader } = await getAdminSession(servers, admin);
    return fetch(`${servers.adminUrl}/admin${path}`, {
      headers: { Cookie: cookieHeader, Origin: servers.adminUrl },
    });
  };

  test.beforeAll(async () => {
    servers = await createTestServers({ testName: 'admin-record-lookup' });
    await installDarkAuth({
      adminUrl: servers.adminUrl,
      adminEmail: FIXED_TEST_ADMIN.email,
      adminName: FIXED_TEST_ADMIN.name,
      adminPassword: FIXED_TEST_ADMIN.password,
      installToken: 'test-install-token',
    });
    reader = await createSecondaryAdmin();
    await createAdminUserViaAdmin(servers, FIXED_TEST_ADMIN, { ...reader, role: 'read' });
  });

  test.afterAll(async () => {
    if (servers) await destroyTestServers(servers);
  });

  test('returns one user to any admin and hides it from others', async () => {
    const user = { email: 'lookup@example.com', password: 'Passw0rd!lookup', name: 'Lookup User' };
    const { sub } = await createUserViaAdmin(servers, FIXED_TEST_ADMIN, user, {
      createPersonalOrganization: true,
    });
    const found = await get(`/users/${sub}`, reader);
    expect(found.status).toBe(200);
    expect(await found.json()).toMatchObject({ sub, email: user.email, name: user.name });
    expect((await get('/users/missing-user')).status).toBe(404);
    expect((await fetch(`${servers.adminUrl}/admin/users/${sub}`)).status).toBe(401);
  });

  test('returns one admin only to admins who can edit', async () => {
    const list = (await (await get('/admin-users')).json()) as {
      adminUsers: Array<{ id: string; email: string }>;
    };
    const target = list.adminUsers.find((admin) => admin.email === reader.email);
    const found = await get(`/admin-users/${target?.id}`);
    expect(found.status).toBe(200);
    expect(await found.json()).toMatchObject({ id: target?.id, email: reader.email, role: 'read' });
    expect((await get(`/admin-users/${target?.id}`, reader)).status).toBe(403);
    expect((await get('/admin-users/00000000-0000-4000-8000-000000000000')).status).toBe(404);
  });
});
