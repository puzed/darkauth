import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, "pendingUnlock.ts"), "utf8");

test("new account keys are created only when the server says none exists", () => {
  assert.match(source, /if \(status === 404\) return true;/);
  assert.match(source, /throw error;/);
  assert.doesNotMatch(source, /\.catch\(\(\) => false\)/);
  const guard = source.slice(
    source.indexOf("async function accountHasNoKeyYet"),
    source.indexOf("export async function unlockOrCreatePasswordArk")
  );
  assert.notEqual(guard.indexOf("await apiService.getWrappedDrk();"), -1);
  const creation = source.slice(source.indexOf("export async function unlockOrCreatePasswordArk"));
  const guardCall = creation.indexOf("await accountHasNoKeyYet()");
  const generate = creation.indexOf("cryptoService.generateDRK()");
  assert.notEqual(guardCall, -1);
  assert.ok(guardCall < generate);
});

test("the OTP journey stays in the app so the pending unlock survives", () => {
  const otpVerify = readFileSync(resolve(here, "..", "components", "OtpVerifyView.tsx"), "utf8");
  const otpFlow = readFileSync(resolve(here, "..", "components", "OtpFlow.tsx"), "utf8");
  assert.match(
    otpVerify,
    /navigate\(otpSetupPath\(window\.location\.search\), \{ replace: true \}\)/
  );
  assert.match(
    otpFlow,
    /navigate\(otpVerifyPath\(window\.location\.search\), \{ replace: true \}\)/
  );
  assert.doesNotMatch(otpVerify, /window\.location\.replace\((?:"\/otp\/|otp)/);
  assert.doesNotMatch(otpFlow, /window\.location\.replace\((?:"\/otp\/|otp)/);
  for (const source of [otpVerify, otpFlow]) {
    assert.match(source, /await completePendingUnlock\(attempt\.signal\);/);
  }
});

test("passkey continuation is single use and unlocks only after OTP for the matching subject", async () => {
  const subject = "user-a";
  const credentialId = "owned-passkey";
  const saved = [];
  const assertions = [];
  let session = { authenticated: true, sub: subject, otpVerified: false };
  const api = { getSession: async () => session };
  const module = { exports: {} };
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const dependencies = {
    "../components/KeyUnlockPanel": {},
    "./api": { __esModule: true, default: api },
    "./crypto": { __esModule: true, default: { clearSensitiveData: (bytes) => bytes.fill(0) } },
    "./logger": { logger: { warn() {} } },
    "./unlockedArk": { saveUnlockedArk: async (sub, ark) => saved.push([sub, [...ark]]) },
    "./webauthn": {
      unlockPasskeyArk: async ({ sub, credentialId }) => {
        assertions.push([sub, credentialId]);
        return Uint8Array.from([42]);
      },
    },
  };
  vm.runInNewContext(compiled, {
    module,
    exports: module.exports,
    require: (specifier) => dependencies[specifier],
  });
  const { holdPendingPasskeyUnlock, clearPendingPasskeyUnlock, completePendingUnlock } =
    module.exports;

  holdPendingPasskeyUnlock(subject, credentialId);
  assert.equal(await completePendingUnlock(), false);
  session = { ...session, sub: "user-b", otpVerified: true };
  holdPendingPasskeyUnlock(subject, credentialId);
  assert.equal(await completePendingUnlock(), false);
  session = { ...session, sub: subject };
  assert.equal(await completePendingUnlock(), false);

  holdPendingPasskeyUnlock(subject, credentialId);
  clearPendingPasskeyUnlock();
  assert.equal(await completePendingUnlock(), false);
  assert.deepEqual(assertions, []);
  assert.deepEqual(saved, []);

  holdPendingPasskeyUnlock(subject, credentialId);
  assert.equal(await completePendingUnlock(), true);
  assert.equal(await completePendingUnlock(), false);
  assert.deepEqual(assertions, [[subject, credentialId]]);
  assert.deepEqual(saved, [[subject, [42]]]);
});
