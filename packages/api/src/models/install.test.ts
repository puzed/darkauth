import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { Context } from "../types.ts";
import {
  parseClientScopeDefinitions,
  serializeClientScopeDefinitions,
} from "../utils/clientScopes.ts";
import { ensureOrganizationSchema } from "./install.ts";

test("client scope serialization preserves structured entries", () => {
  const scopes = serializeClientScopeDefinitions([
    { key: "openid", description: "Authenticate you" },
    { key: "profile", description: "Access your profile information" },
    { key: "darkauth.users:read", description: "Search and read users from the directory" },
  ]);
  const parsedScopes = parseClientScopeDefinitions(scopes);

  assert.deepEqual(parsedScopes, [
    { key: "openid", description: "Authenticate you" },
    { key: "profile", description: "Access your profile information" },
    { key: "darkauth.users:read", description: "Search and read users from the directory" },
  ]);
});

test("organization setup creates the status type and can run again on restart", async () => {
  const client = await PGlite.create();
  try {
    await client.exec("CREATE TABLE roles (key text, updated_at timestamp)");
    const context = { db: drizzle(client) } as unknown as Context;
    await ensureOrganizationSchema(context);
    await ensureOrganizationSchema(context);
    const result = await client.query(
      "SELECT enum_range(NULL::organization_status)::text AS statuses, to_regclass('organization_members') IS NOT NULL AS members"
    );
    assert.deepEqual(result.rows, [{ statuses: "{active,invited,suspended}", members: true }]);
  } finally {
    await client.close();
  }
});
