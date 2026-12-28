import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import cryptoImplementation, { fromBase64Url, toBase64Url } from "./crypto.ts";
import { defaultUnlockPolicy, isUnlockMethodAllowed } from "./unlockPolicy.ts";

const source = readFileSync(new URL("./accountUnlock.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function loadService({
  api = {},
  cryptoService = cryptoImplementation,
  getKey = async () => null,
  existing = null,
} = {}) {
  const module = { exports: {} };
  const saved = [];
  const imports = {
    "./api": { __esModule: true, default: api },
    "./crypto": { __esModule: true, default: cryptoService, fromBase64Url, toBase64Url },
    "./deviceKeyStore": { __esModule: true, default: { getKey } },
    "./opaque": {},
    "./unlockedArk": {
      getUnlockedArk: async () => existing,
      saveUnlockedArk: async (sub, ark) => saved.push({ sub, ark }),
    },
    "./unlockPolicy": { isUnlockMethodAllowed },
    "./webauthn": { browserSupportsWebAuthn: () => true },
  };
  vm.runInNewContext(compiled, {
    module,
    exports: module.exports,
    TextEncoder,
    TextDecoder,
    crypto,
    Uint8Array,
    require: (name) => imports[name],
  });
  return { ...module.exports, saved };
}

test("available unlock choices prefer usable passkey, then approval and manual recovery", () => {
  const { availableUnlockMethods } = loadService();
  const available = { passkey: true, approval: true, recovery: true, password: true };
  assert.deepEqual(Array.from(availableUnlockMethods(defaultUnlockPolicy, available)), [
    "passkey",
    "approval",
    "password",
    "recovery",
  ]);
  assert.deepEqual(
    Array.from(
      availableUnlockMethods(
        {
          ...defaultUnlockPolicy,
          allowPasswordEnvelope: false,
          allowPasskeyPrfEnvelope: false,
          allowTrustedDeviceApproval: false,
        },
        available
      )
    ),
    ["recovery"]
  );
});

test("recovery is offered only with an active key for this account", async () => {
  const keys = [{ sub: "other" }, { sub: "user", revoked_at: "yesterday" }];
  const { getInteractiveUnlockAvailability, availableUnlockMethods } = loadService({
    api: {
      getWebAuthnCredentials: async () => [],
      getTrustedDevices: async () => [],
      getRecoveryKeys: async () => keys,
    },
  });
  const choices = async () => {
    const { recovery } = await getInteractiveUnlockAvailability("user", defaultUnlockPolicy);
    return Array.from(availableUnlockMethods(defaultUnlockPolicy, { recovery, password: true }));
  };
  assert.deepEqual(await choices(), ["password"]);
  keys.push({ sub: "user" });
  assert.deepEqual(await choices(), ["password", "recovery"]);
});

test("failed availability requests leave manual options usable", async () => {
  const failed = async () => {
    throw new Error("network unavailable");
  };
  const { getInteractiveUnlockAvailability, availableUnlockMethods } = loadService({
    api: { getWebAuthnCredentials: failed, getTrustedDevices: failed, getRecoveryKeys: failed },
  });
  const available = await getInteractiveUnlockAvailability("user", defaultUnlockPolicy);
  assert.deepEqual(
    Array.from(
      availableUnlockMethods(defaultUnlockPolicy, {
        passkey: available.passkeys.length > 0,
        approval: available.approval,
        recovery: available.recovery,
        password: true,
      })
    ),
    ["password", "recovery"]
  );
});

test("local unlock returns already-open keys ahead of network and local trusted browser checks", async () => {
  const existing = new Uint8Array(32);
  const { loadArkFromAvailableLocalUnlocks, saved } = loadService({ existing });
  assert.equal(await loadArkFromAvailableLocalUnlocks("user"), existing);
  assert.deepEqual(saved, []);
});

test("missing local key or policy falls through without storing an ARK", async () => {
  const calls = [];
  const api = {
    getUnlockPolicy: async () => {
      throw new Error("network unavailable");
    },
    getTrustedDevices: async () => [{ envelope_id: "env", key_handle: "handle" }],
    getKeybag: async () => ({
      envelopes: [{ sub: "user", type: "trusted_device", envelope_id: "env" }],
    }),
  };
  const { loadArkFromAvailableLocalUnlocks, saved } = loadService({
    api,
    getKey: async (handle) => {
      calls.push(handle);
      return null;
    },
  });
  assert.equal(await loadArkFromAvailableLocalUnlocks("user"), null);
  assert.deepEqual(calls, []);
  assert.equal(await loadArkFromAvailableLocalUnlocks("user", defaultUnlockPolicy), null);
  assert.deepEqual(calls, ["handle"]);
  assert.deepEqual(saved, []);
});

test("browser approval waits for explicit status before consuming the request", async () => {
  const calls = [];
  let status = "pending";
  const { consumeBrowserApproval } = loadService({
    api: {
      getDeviceApprovals: async () => [{ request_id: "req", status }],
      consumeDeviceApproval: async (requestId, { newDeviceProof }) => {
        calls.push([requestId, newDeviceProof]);
        return { encrypted_approval: "jwe" };
      },
    },
    cryptoService: {
      decryptDeviceApprovalJWE: async () => new Uint8Array(32),
    },
  });
  const approval = { requestId: "req", proof: "proof", privateKey: {} };
  assert.equal(await consumeBrowserApproval("user", approval), null);
  assert.deepEqual(calls, []);
  status = "denied";
  await assert.rejects(consumeBrowserApproval("user", approval), /approval request was denied/);
  assert.deepEqual(calls, []);
  status = "approved";
  assert.equal((await consumeBrowserApproval("user", approval)).length, 32);
  assert.deepEqual(calls, [["req", "proof"]]);
});

test("local unlock checks every usable envelope after a stale browser key", async () => {
  const tested = [];
  const api = {
    getTrustedDevices: async () => [
      { envelope_id: "revoked", key_handle: "revoked", revoked_at: "2026-12-01" },
      { envelope_id: "stale", key_handle: "stale" },
      { envelope_id: "usable", key_handle: "usable" },
    ],
    getKeybag: async () => ({
      envelopes: ["revoked", "stale", "usable"].map((id) => ({
        sub: "user",
        type: "trusted_device",
        envelope_id: id,
        wrapped_key: "AA",
        aad: "AA",
        metadata: { key_handle: id },
      })),
    }),
  };
  const plaintext = new Uint8Array(32).fill(12);
  const { loadArkFromAvailableLocalUnlocks, saved } = loadService({
    api,
    getKey: async (handle) => {
      tested.push(handle);
      return handle;
    },
    cryptoService: {
      unwrapKeyMaterialWithAesKey: async (_ciphertext, key) => {
        if (key === "stale") throw new Error("No usable key");
        return plaintext;
      },
      clearSensitiveData: (array) => array.fill(0),
    },
  });
  const result = await loadArkFromAvailableLocalUnlocks("user", defaultUnlockPolicy);
  assert.deepEqual(tested, ["stale", "usable"]);
  assert.equal(result[0], 12);
  assert.deepEqual(saved, [{ sub: "user", ark: result }]);
  assert.equal(plaintext[0], 0);
});

test("password unlock skips stale records, supports old v2 writers and keeps the latest usable key", async () => {
  const sub = "user";
  const exportKey = crypto.getRandomValues(new Uint8Array(32));
  const legacy = await cryptoImplementation.deriveKeysFromExportKey(exportKey, sub);
  const current = await cryptoImplementation.generateDRK();
  const older = await cryptoImplementation.generateDRK();
  const keybag = {
    account_keys: [
      { sub, key_id: "legacy", status: "active" },
      { sub, key_id: "current", status: "active" },
      { sub, key_id: "rotated", status: "rotated" },
    ],
    envelopes: [],
  };
  const { unlockArkWithExportKey, wrapPasswordKeys } = loadService({
    api: { getKeybag: async () => keybag },
  });
  const envelope = async (keyId, ark, date) => {
    const keys = await wrapPasswordKeys(sub, keyId, ark, exportKey);
    const aad = cryptoImplementation.envelopeAad({
      sub,
      keyId,
      envelopeId: keys.envelope_id,
      type: "password",
      wrappingAlg: "OPAQUE-HKDF-SHA256+A256GCM/v2",
    });
    return { ...keys, sub, type: "password", aad: toBase64Url(aad), created_at: date };
  };
  const valid = await envelope("current", current, "2026-09-01");
  valid.wrapped_key = toBase64Url(
    await cryptoImplementation.wrapKeyMaterial(current, legacy.wrapKey, fromBase64Url(valid.aad))
  );
  const stale = await envelope("current", older, "2026-12-01");
  stale.wrapped_key = toBase64Url(crypto.getRandomValues(new Uint8Array(60)));
  const revoked = await envelope("current", older, "2026-12-02");
  keybag.envelopes = [
    stale,
    await envelope("legacy", older, "2026-01-01"),
    { ...revoked, revoked_at: "2026-12-03" },
    { ...revoked, sub: "other" },
    await envelope("rotated", older, "2026-12-04"),
    valid,
  ];
  assert.deepEqual(await unlockArkWithExportKey(sub, exportKey), current);
  keybag.envelopes.reverse();
  assert.deepEqual(await unlockArkWithExportKey(sub, exportKey), current);
});

test("only an empty keybag and missing legacy record permit initial key setup", async () => {
  const sub = "user";
  const exportKey = crypto.getRandomValues(new Uint8Array(32));
  const creations = [];
  const api = {
    getUnlockPolicy: async () => defaultUnlockPolicy,
    getKeybag: async () => {
      throw new Error("offline");
    },
    setupPasswordKeys: async (keys) => creations.push(keys),
  };
  const { unlockOrCreatePasswordArk } = loadService({ api });
  const unlock = () => unlockOrCreatePasswordArk(sub, exportKey);
  await assert.rejects(unlock, /Couldn’t load/);
  api.getKeybag = async () => ({
    account_keys: [{ sub, key_id: "key", status: "active" }],
    envelopes: [],
  });
  await assert.rejects(unlock, /existing keys/);
  api.getKeybag = async () => ({ account_keys: [], envelopes: [] });
  api.getWrappedDrk = async () => {
    throw Object.assign(new Error(), { status: 503 });
  };
  await assert.rejects(unlock, /Couldn’t load/);
  api.getWrappedDrk = async () => {
    throw Object.assign(new Error(), { status: 404 });
  };
  api.getUnlockPolicy = async () => ({ ...defaultUnlockPolicy, allowNewKeySetup: false });
  await assert.rejects(unlock, /setup is disabled/);
  api.getUnlockPolicy = async () => defaultUnlockPolicy;
  await assert.rejects(
    () =>
      unlockOrCreatePasswordArk(sub, exportKey, async () => {
        throw new Error("verification failed");
      }),
    /verification failed/
  );
  assert.equal(creations.length, 0);
  const ark = await unlock();
  assert.equal(creations.length, 1);
  api.getWrappedDrk = async () => creations[0].wrapped_drk;
  assert.deepEqual(await unlock(), ark);
  api.getKeybag = async () => ({
    account_keys: [{ sub, key_id: "key", status: "active" }],
    envelopes: [],
    allow_legacy_password_fallback: true,
  });
  assert.deepEqual(await unlock(), ark);
  api.getWrappedDrk = async () => {
    throw Object.assign(new Error(), { status: 404 });
  };
  await assert.rejects(unlock, /existing keys/);
  assert.equal(creations.length, 1);
});
