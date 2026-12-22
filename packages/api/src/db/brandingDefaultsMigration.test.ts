import {
  defaultDarkSemanticBrandingColors as dark,
  defaultLightSemanticBrandingColors as light,
} from "@DarkAuth/branding";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { createPglite } from "./pglite.ts";

const migrationUrl = new URL(
  "../../drizzle/0041_design_system_branding_defaults.sql",
  import.meta.url
);
const previousDark = {
  brandColor: "#aec1e0",
  primaryBackgroundColor: "#c5d3e8",
  backgroundColor: "#0f172a",
  surfaceColor: "#111827",
  authorizeButtonColor: "#22c55e",
  primaryHover: "#9eb3d6",
};
let directory: string;
let database: Awaited<ReturnType<typeof createPglite>>;

before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "darkauth-branding-migration-"));
  database = await createPglite(directory);
});

after(async () => {
  await database.close();
  await rm(directory, { recursive: true, force: true });
});

async function migrateColors(value: Record<string, string>) {
  await database.client.query(
    "INSERT INTO settings (key, value) VALUES ('branding.colors_dark', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    [value]
  );
  await database.client.exec(await readFile(migrationUrl, "utf8"));
  const result = await database.client.query<{
    value: Record<string, string>;
    default_value: Record<string, string>;
  }>("SELECT value, default_value FROM settings WHERE key = 'branding.colors_dark'");
  return result.rows[0];
}

test("saved colours that still match the previous defaults move to the new ones", async () => {
  const row = await migrateColors(previousDark);
  assert.deepEqual(row?.value, {
    brandColor: dark.brandColor,
    primaryBackgroundColor: dark.primaryBackgroundColor,
    backgroundColor: dark.backgroundColor,
    surfaceColor: dark.surfaceColor,
    authorizeButtonColor: dark.authorizeButtonColor,
  });
  assert.deepEqual(row?.default_value, dark);
});

test("chosen colours are kept, and a customised background keeps its companions", async () => {
  const row = await migrateColors({
    ...previousDark,
    brandColor: "#00ff00",
    backgroundColor: "#001122",
    primaryHover: "#00aa00",
    customToken: "kept",
  });
  assert.deepEqual(row?.value, {
    brandColor: "#00ff00",
    primaryBackgroundColor: dark.primaryBackgroundColor,
    backgroundColor: "#001122",
    surfaceColor: "#111827",
    authorizeButtonColor: dark.authorizeButtonColor,
    primaryHover: "#00aa00",
    customToken: "kept",
  });
});

test("an empty palette and the light defaults are handled", async () => {
  assert.deepEqual((await migrateColors({}))?.value, {});
  const sql = await readFile(migrationUrl, "utf8");
  assert.ok(sql.includes(JSON.stringify(light).replaceAll(":", ": ").replaceAll(",", ", ")));
});

test("untouched wording moves to the new defaults and chosen wording is kept", async () => {
  await database.client.query(
    "INSERT INTO settings (key, value) VALUES ('branding.wording', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    [{ signin: "Continue", authorizeTitle: "Let {app} in", welcomeBack: "Hello" }]
  );
  await database.client.exec(
    await readFile(
      new URL("../../drizzle/0042_design_system_wording_defaults.sql", import.meta.url),
      "utf8"
    )
  );
  const result = await database.client.query<{ value: Record<string, string> }>(
    "SELECT value FROM settings WHERE key = 'branding.wording'"
  );
  assert.deepEqual(result.rows[0]?.value, {
    signin: "Sign in",
    authorizeTitle: "Let {app} in",
    welcomeBack: "Hello",
  });
});
