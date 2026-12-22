import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const quoted = /"([A-Z][A-Z_]+)"/g;

test("the audit log filter offers exactly the events the API records", () => {
  const offered = [...readFileSync(join(here, "auditEvents.ts"), "utf8").matchAll(quoted)].map(
    (match) => match[1]
  );
  const apiSource = resolve(here, "../../../api/src");
  const recorded = readdirSync(apiSource, { recursive: true })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
    .flatMap((file) =>
      [...readFileSync(join(apiSource, file), "utf8").matchAll(/eventType: ?"([A-Z_]+)"/g)].map(
        (match) => match[1]
      )
    );
  assert.deepEqual(offered, [...new Set(recorded)].sort());
});
