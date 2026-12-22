import { brandingCssVariables } from "@DarkAuth/branding";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("./styles/tokens.css", import.meta.url), "utf8");

function declarations(marker) {
  const start = css.indexOf("{", css.indexOf(marker));
  const body = css.slice(start + 1, css.indexOf("}", start));
  return new Map(
    [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((match) => [match[1], match[2]])
  );
}

for (const mode of ["light", "dark"]) {
  test(`${mode} tokens match the default branding`, () => {
    const tokens = declarations(`[data-da-theme="${mode}"]`);
    for (const [name, value] of Object.entries(brandingCssVariables(undefined, mode))) {
      assert.equal(tokens.get(name), value, name);
    }
  });
}
