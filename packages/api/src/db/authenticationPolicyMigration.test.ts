import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("authentication policy migration retains existing OTP requirements and defaults", async () => {
  const database = new PGlite();
  try {
    await database.exec(`
      CREATE TABLE clients (id text NOT NULL, require_two_factor boolean NOT NULL);
      CREATE TABLE organizations (id text NOT NULL, force_otp boolean NOT NULL);
      INSERT INTO clients (id, require_two_factor) VALUES ('default', false), ('required', true);
      INSERT INTO organizations (id, force_otp) VALUES ('default', false), ('required', true);
    `);
    const migration = await readFile(
      new URL("../../drizzle/0045_authentication_policy.sql", import.meta.url),
      "utf8"
    );
    await database.exec(migration);
    const expected = [
      { id: "default", authentication_policy: "default", legacy: false },
      { id: "required", authentication_policy: "otp", legacy: true },
    ];
    const clients = await database.query(
      "SELECT id, authentication_policy, require_two_factor AS legacy FROM clients ORDER BY id"
    );
    const organizations = await database.query(
      "SELECT id, authentication_policy, force_otp AS legacy FROM organizations ORDER BY id"
    );
    assert.deepEqual(clients.rows, expected);
    assert.deepEqual(organizations.rows, expected);
  } finally {
    await database.close();
  }
});
