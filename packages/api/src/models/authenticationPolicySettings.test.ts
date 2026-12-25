import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createPglite } from "../db/pglite.ts";
import type { Context } from "../types.ts";
import { createClient, getClient, listClients, updateClient } from "./clients.ts";
import {
  createOrganizationAdmin,
  getOrganizationAdmin,
  listOrganizationsAdmin,
  updateOrganizationAdmin,
} from "./rbacAdmin.ts";

test("explicit authentication policies survive legacy and unrelated API updates", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "darkauth-authentication-policy-"));
  const { db, close } = await createPglite(directory);
  const context = { db, services: {} } as Context;
  try {
    const clientId = "vault";
    const client = await createClient(context, {
      clientId,
      name: "Vault",
      type: "public",
      requireTwoFactor: true,
    });
    assert.equal(client.authenticationPolicy, "otp");
    assert.equal(client.requireTwoFactor, true);

    await updateClient(context, clientId, { authenticationPolicy: "phishing_resistant" });
    await updateClient(context, clientId, { requireTwoFactor: false, name: "Updated Vault" });
    await updateClient(context, clientId, { requireTwoFactor: true });
    const clients = await listClients(context, { search: "Updated Vault" });
    assert.equal(clients.clients[0]?.authenticationPolicy, "phishing_resistant");
    assert.equal(clients.clients[0]?.requireTwoFactor, false);

    await updateClient(context, clientId, { authenticationPolicy: "otp" });
    assert.equal((await getClient(context, clientId))?.requireTwoFactor, true);
    await updateClient(context, clientId, { requireTwoFactor: false });
    assert.equal((await getClient(context, clientId))?.authenticationPolicy, "default");

    const organization = await createOrganizationAdmin(context, {
      name: "Engineering",
      slug: "engineering",
      forceOtp: true,
    });
    assert.equal(organization.authenticationPolicy, "otp");
    assert.equal(organization.forceOtp, true);

    await updateOrganizationAdmin(context, organization.id, { authenticationPolicy: "mfa" });
    await updateOrganizationAdmin(context, organization.id, {
      forceOtp: false,
      name: "Updated Engineering",
    });
    await updateOrganizationAdmin(context, organization.id, { forceOtp: true });
    const organizations = await listOrganizationsAdmin(context, {
      page: 1,
      limit: 10,
      search: "Updated Engineering",
    });
    assert.equal(organizations.organizations[0]?.authenticationPolicy, "mfa");
    assert.equal(organizations.organizations[0]?.forceOtp, false);

    await updateOrganizationAdmin(context, organization.id, { authenticationPolicy: "otp" });
    const detail = await getOrganizationAdmin(context, organization.id);
    assert.equal(detail.organization.authenticationPolicy, "otp");
    assert.equal(detail.organization.forceOtp, true);
    const reset = await updateOrganizationAdmin(context, organization.id, { forceOtp: false });
    assert.equal(reset.authenticationPolicy, "default");
    assert.equal(reset.forceOtp, false);
  } finally {
    await close();
    await rm(directory, { recursive: true, force: true });
  }
});
