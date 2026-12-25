import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(new URL("./KeyUnlockPanel.tsx", import.meta.url), "utf8");

test("approval saves the unlocked key before offering explicit browser trust", () => {
  const save = source.indexOf("await saveUnlockedArk(sub, ark)");
  const complete = source.indexOf("setApprovalComplete(true)", save);
  assert.ok(save >= 0 && complete > save);
  assert.match(source, /if \(trust && policy\.allowTrustedDeviceApproval && !browserTrusted\)/);
  assert.match(source, /onClick=\{\(\) => completeApproval\(false\)\}/);
  assert.match(source, /onClick=\{\(\) => completeApproval\(true\)\}/);
  assert.equal(source.match(/await trustBrowser\(/g)?.length, 1);
});

test("leaving browser approval cancels polling and ignores a late response", () => {
  assert.match(
    source,
    /await consumeBrowserApproval\(sub, approval, polling\.signal\);[\s\S]*?if \(polling\.signal\.aborted\) return;[\s\S]*?await saveUnlockedArk/
  );
  assert.match(source, /polling\.abort\(\);\s+window\.clearTimeout\(timeout\)/);
  assert.match(source, /setApproval\(null\);\s+setChoice/);
});
