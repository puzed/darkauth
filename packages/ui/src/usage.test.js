import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const packages = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const apps = ["user-ui", "admin-ui"];

function violations(extension, pattern) {
  return apps.flatMap((app) => {
    const files = globSync(`${app}/src/**/*.${extension}`, { cwd: packages });
    assert.ok(files.length > 0, `${app} has no ${extension} files`);
    return files.flatMap((file) =>
      readFileSync(resolve(packages, file), "utf8")
        .split("\n")
        .flatMap((line, index) => (pattern.test(line) ? [`${file}:${index + 1}`] : []))
    );
  });
}

test("apps use library controls instead of their own", () => {
  assert.deepEqual(violations("tsx", /<(button|input|select|textarea|table|dialog)\b/), []);
  assert.deepEqual(violations("tsx", /window\.(alert|confirm|prompt)\(/), []);
  assert.deepEqual(violations("tsx", /from "(@radix-ui|cmdk)/), []);
});

test("app styles use tokens for colours, font sizes, and corners", () => {
  assert.deepEqual(violations("css", /#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch)a?\(/i), []);
  assert.deepEqual(violations("css", /(font-size|border-radius):\s*[\d.]+(px|rem)/), []);
});
