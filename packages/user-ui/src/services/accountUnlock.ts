import api, { type KeyEnvelopeResponse, type PasswordKeysRequest } from "./api";
import cryptoService, { fromBase64Url, sha256Base64Url, toBase64Url } from "./crypto";
import deviceKeyStore from "./deviceKeyStore";
import opaqueService from "./opaque";
import { getUnlockedArk, saveUnlockedArk } from "./unlockedArk";
import { isUnlockMethodAllowed, type UnlockPolicy } from "./unlockPolicy";
import { browserSupportsWebAuthn } from "./webauthn";

const textEncoder = new TextEncoder();

async function deriveV2PasswordWrapKey(exportKey: Uint8Array, sub: string): Promise<Uint8Array> {
  const salt = new Uint8Array(
    await crypto.subtle.digest("SHA-256", textEncoder.encode(`DarkAuth|v2|password|sub=${sub}`))
  );
  const masterKey = await cryptoService.hkdf(exportKey, salt, textEncoder.encode("mk"), 32);
  try {
    return await cryptoService.hkdf(
      masterKey,
      textEncoder.encode("DarkAuth|v2"),
      textEncoder.encode("account-root-wrap"),
      32
    );
  } finally {
    cryptoService.clearSensitiveData(masterKey);
  }
}

function normalizeArk(
  unwrapped: Uint8Array,
  envelope?: Pick<KeyEnvelopeResponse, "sub" | "key_id">
): Uint8Array {
  if (unwrapped.length === 32) return new Uint8Array(unwrapped);
  const decoded = new TextDecoder().decode(unwrapped);
  const parsed = JSON.parse(decoded) as {
    typ?: string;
    version?: string;
    sub?: string;
    key_id?: string;
    ark?: string;
  };
  if (
    parsed.typ !== "DarkAuth-Account-Root-Key" ||
    parsed.version !== "v2" ||
    !parsed.ark ||
    (envelope && (parsed.sub !== envelope.sub || parsed.key_id !== envelope.key_id))
  ) {
    throw new Error("Invalid password envelope plaintext");
  }
  const ark = fromBase64Url(parsed.ark);
  if (ark.length !== 32) throw new Error("Invalid account root key length");
  return ark;
}

export async function wrapPasswordKeys(
  sub: string,
  keyId: string,
  ark: Uint8Array,
  exportKey: Uint8Array
): Promise<PasswordKeysRequest> {
  const envelopeId = `env_${crypto.randomUUID()}`;
  const aad = cryptoService.envelopeAad({
    sub,
    keyId,
    envelopeId,
    type: "password",
    wrappingAlg: "OPAQUE-HKDF-SHA256+A256GCM/v2",
  });
  const legacy = await cryptoService.deriveKeysFromExportKey(exportKey, sub);
  let wrapKey: Uint8Array | undefined;
  try {
    wrapKey = await deriveV2PasswordWrapKey(exportKey, sub);
    return {
      sub,
      key_id: keyId,
      envelope_id: envelopeId,
      wrapped_key: toBase64Url(await cryptoService.wrapKeyMaterial(ark, wrapKey, aad)),
      wrapped_drk: toBase64Url(await cryptoService.wrapDRK(ark, legacy.wrapKey, sub)),
    };
  } finally {
    cryptoService.clearSensitiveData(legacy.masterKey, legacy.wrapKey, legacy.deriveKey);
    wrapKey?.fill(0);
  }
}

export async function setupPasswordKeys(sub: string, exportKey: Uint8Array) {
  const ark = await cryptoService.generateDRK();
  try {
    const keys = await wrapPasswordKeys(sub, `ark_${crypto.randomUUID()}`, ark, exportKey);
    await api.setupPasswordKeys(keys);
    return ark;
  } catch (error) {
    cryptoService.clearSensitiveData(ark);
    throw error;
  }
}

export class PasswordUnlockError extends Error {
  constructor() {
    super(
      "Your password works for sign-in, but it couldn’t open your existing keys. Your keys haven’t changed. Keep any browser that can still read your data signed in."
    );
  }
}

export async function unlockArkWithExportKey(
  sub: string,
  exportKey: Uint8Array
): Promise<Uint8Array | null> {
  const { account_keys, envelopes, allow_legacy_password_fallback } = await api
    .getKeybag()
    .catch(() => {
      throw new Error("Couldn’t load your encryption keys. Please try again.");
    });
  const active = new Set(
    account_keys
      .filter((key) => key.sub === sub && key.status === "active")
      .map((key) => key.key_id)
  );
  const passwords = envelopes
    .filter(
      (envelope) =>
        envelope.sub === sub &&
        active.has(envelope.key_id) &&
        !envelope.revoked_at &&
        envelope.type === "password"
    )
    .sort(
      (a, b) =>
        (b.created_at ?? "").localeCompare(a.created_at ?? "") ||
        b.envelope_id.localeCompare(a.envelope_id)
    );

  const legacy = await cryptoService.deriveKeysFromExportKey(exportKey, sub);
  let wrapKey: Uint8Array | undefined;
  try {
    wrapKey = await deriveV2PasswordWrapKey(exportKey, sub);
    for (const envelope of passwords) {
      for (const key of [wrapKey, legacy.wrapKey]) {
        let plaintext: Uint8Array | undefined;
        try {
          plaintext = await cryptoService.unwrapKeyMaterial(
            fromBase64Url(envelope.wrapped_key),
            key,
            fromBase64Url(envelope.aad)
          );
          return normalizeArk(plaintext, envelope);
        } catch {
        } finally {
          plaintext?.fill(0);
        }
      }
    }
    const empty = !account_keys.length && !envelopes.length;
    if (empty || allow_legacy_password_fallback) {
      let wrappedDrk: string;
      try {
        wrappedDrk = await api.getWrappedDrk();
      } catch (error) {
        if ((error as { status?: number }).status !== 404) {
          throw new Error("Couldn’t load your encryption keys. Please try again.");
        }
        if (empty) return null;
        throw new PasswordUnlockError();
      }
      const ark = await cryptoService
        .unwrapDRK(fromBase64Url(wrappedDrk), legacy.wrapKey, sub)
        .catch(() => null);
      if (ark?.length === 32) return ark;
      ark?.fill(0);
    }
    throw new PasswordUnlockError();
  } finally {
    cryptoService.clearSensitiveData(legacy.masterKey, legacy.wrapKey, legacy.deriveKey);
    wrapKey?.fill(0);
  }
}

export async function unlockOrCreatePasswordArk(
  sub: string,
  exportKey: Uint8Array,
  provePassword?: () => Promise<unknown>
) {
  const policy = await api.getUnlockPolicy();
  if (!policy.allowPasswordEnvelope)
    throw new Error("Password unlock is disabled by your organization.");
  const ark = await unlockArkWithExportKey(sub, exportKey);
  try {
    if (!ark && !isUnlockMethodAllowed(policy, "new_key"))
      throw new Error("Encryption key setup is disabled by your organization.");
    await provePassword?.();
    return ark ?? (await setupPasswordKeys(sub, exportKey));
  } catch (error) {
    ark?.fill(0);
    throw error;
  }
}

export async function unlockArkWithLocalTrustedDevice(sub: string): Promise<Uint8Array | null> {
  const [keybag, devices] = await Promise.all([
    api.getKeybag().catch(() => null),
    api.getTrustedDevices().catch(() => []),
  ]);
  const handleByEnvelopeId = new Map<string, string | null>();
  for (const device of devices) {
    if (device.sub && device.sub !== sub) continue;
    const metadataHandle = device.key_handle_metadata?.key_handle;
    const handle =
      device.key_handle || (typeof metadataHandle === "string" ? metadataHandle : null);
    if (!device.revoked_at && device.envelope_id) {
      handleByEnvelopeId.set(device.envelope_id, handle);
    }
  }
  for (const envelope of keybag?.envelopes ?? []) {
    if (
      envelope.sub !== sub ||
      envelope.revoked_at ||
      envelope.type !== "trusted_device" ||
      !handleByEnvelopeId.has(envelope.envelope_id)
    )
      continue;
    const metadata = envelope.metadata || {};
    const handle =
      typeof metadata.key_handle === "string"
        ? metadata.key_handle
        : typeof metadata.handle === "string"
          ? metadata.handle
          : handleByEnvelopeId.get(envelope.envelope_id) || null;
    if (!handle) continue;
    const localKey = await deviceKeyStore.getKey(handle).catch(() => null);
    if (!localKey) continue;
    let unwrapped: Uint8Array | null = null;
    try {
      unwrapped = await cryptoService.unwrapKeyMaterialWithAesKey(
        fromBase64Url(envelope.wrapped_key),
        localKey,
        fromBase64Url(envelope.aad)
      );
      return normalizeArk(unwrapped, envelope);
    } catch {
    } finally {
      if (unwrapped) cryptoService.clearSensitiveData(unwrapped);
    }
  }
  return null;
}

export async function loadArkFromAvailableLocalUnlocks(
  sub: string,
  policy?: UnlockPolicy
): Promise<Uint8Array | null> {
  const existing = await getUnlockedArk(sub);
  if (existing) return existing;
  const effectivePolicy = policy ?? (await api.getUnlockPolicy().catch(() => null));
  if (!effectivePolicy || !isUnlockMethodAllowed(effectivePolicy, "trusted_device")) return null;
  const trustedArk = await unlockArkWithLocalTrustedDevice(sub);
  if (trustedArk) await saveUnlockedArk(sub, trustedArk);
  return trustedArk;
}

export async function withPasswordProof<T>(
  email: string,
  password: string,
  unlock: (
    exportKey: Uint8Array,
    provePassword: () => ReturnType<typeof api.passwordVerifyFinish>
  ) => Promise<T>
): Promise<T> {
  const started = await opaqueService.startLogin(email, password);
  try {
    const verifyStart = await api.passwordVerifyStart(started.request);
    const finish = await opaqueService
      .finishLogin(verifyStart.message, started.state)
      .catch(() => null);
    if (!finish) throw new Error("DarkAuth password is incorrect.");
    try {
      return await unlock(finish.exportKey, () =>
        api.passwordVerifyFinish(finish.request, verifyStart.sessionId)
      );
    } finally {
      cryptoService.clearSensitiveData(finish.exportKey, finish.sessionKey);
    }
  } finally {
    opaqueService.clearState(started.state);
  }
}

export async function unlockWithPassword(sub: string, email: string, password: string) {
  return withPasswordProof(email, password, (exportKey, provePassword) =>
    unlockOrCreatePasswordArk(sub, exportKey, provePassword)
  );
}

export async function unlockWithRecoveryKey(sub: string, secret: string): Promise<Uint8Array> {
  const recoveryKeys = await api.getRecoveryKeys();
  const active = recoveryKeys.find((key) => (!key.sub || key.sub === sub) && !key.revoked_at);
  if (!active) throw new Error("No recovery key is registered for this account.");

  const invalidKey =
    "That recovery key didn’t work. Check your most recently saved copy and try again.";
  let secretBytes: Uint8Array;
  try {
    secretBytes = fromBase64Url(secret.trim());
  } catch {
    throw new Error(invalidKey);
  }
  let verifier: Uint8Array | null = null;
  let wrapKey: Uint8Array | null = null;
  let unwrapped: Uint8Array | null = null;
  try {
    verifier = await cryptoService.deriveRecoveryVerifier(secretBytes);
    const used = await api
      .recordRecoveryKeyUse(active.recovery_key_id, toBase64Url(verifier))
      .catch((error) => {
        if (error.status === 403) throw new Error(invalidKey);
        throw error;
      });
    const { envelope } = used;
    if (!envelope || used.sub !== sub || envelope.revoked_at) {
      throw new Error("Recovery key envelope is missing.");
    }
    wrapKey = await cryptoService.deriveRecoveryKeyMaterial(secretBytes, sub);
    unwrapped = await cryptoService.unwrapKeyMaterial(
      fromBase64Url(envelope.wrapped_key),
      wrapKey,
      fromBase64Url(envelope.aad)
    );
    return normalizeArk(unwrapped, { sub, key_id: envelope.key_id });
  } finally {
    cryptoService.clearSensitiveData(
      ...[secretBytes, verifier, wrapKey, unwrapped].filter((value) => value !== null)
    );
  }
}

export type BrowserUnlockMethod = "passkey" | "approval" | "password" | "recovery";

export function availableUnlockMethods(
  policy: UnlockPolicy,
  availability: {
    password: boolean;
    passkey: boolean;
    approval: boolean;
    recovery: boolean;
  }
): BrowserUnlockMethod[] {
  const methods: BrowserUnlockMethod[] = [];
  if (availability.passkey && isUnlockMethodAllowed(policy, "passkey")) methods.push("passkey");
  if (availability.approval && isUnlockMethodAllowed(policy, "trusted_device"))
    methods.push("approval");
  if (availability.password && isUnlockMethodAllowed(policy, "password")) methods.push("password");
  if (availability.recovery && isUnlockMethodAllowed(policy, "recovery")) methods.push("recovery");
  return methods;
}

export async function getInteractiveUnlockAvailability(sub: string, policy: UnlockPolicy) {
  const [credentials, devices, recoveryKeys] = await Promise.all([
    policy.allowPasskeyPrfEnvelope && browserSupportsWebAuthn()
      ? api.getWebAuthnCredentials().catch(() => [])
      : [],
    policy.allowTrustedDeviceApproval ? api.getTrustedDevices().catch(() => []) : [],
    policy.allowRecoveryKey ? api.getRecoveryKeys().catch(() => null) : [],
  ]);
  return {
    passkeys: credentials.filter(
      (credential) => credential.sub === sub && credential.can_unlock && !credential.revoked_at
    ),
    recovery:
      recoveryKeys === null ||
      recoveryKeys.some((key) => (!key.sub || key.sub === sub) && !key.revoked_at),
    approval: devices.some(
      (device) =>
        (!device.sub || device.sub === sub) &&
        !device.revoked_at &&
        (device.public_jwk || device.public_key_jwk)?.kty === "EC"
    ),
  };
}

export interface ApprovalContext {
  authorizationRequestId: string;
  clientId: string;
  state: string;
}

export async function requestBrowserApproval(sub: string, context?: ApprovalContext) {
  if (context && !context.clientId) throw new Error("Missing client id for browser approval.");
  const keyPair = await cryptoService.generateECDHKeyPair();
  const publicJwk = await cryptoService.exportPublicKeyJWK(keyPair.publicKey);
  const approval = await api.createDeviceApproval({
    newDevicePublicJwk: publicJwk,
    authorizationRequestId: context?.authorizationRequestId,
    clientId: context?.clientId ?? "user-ui",
    stateHash: await sha256Base64Url(context?.state ?? `key-unlock:${sub}:${crypto.randomUUID()}`),
  });
  const code = approval.verification_code;
  if (!code || !/^\d{6}$/.test(code)) throw new Error("Missing or invalid browser approval code.");
  return {
    requestId: approval.request_id,
    code,
    privateKey: keyPair.privateKey,
    proof: await sha256Base64Url(JSON.stringify(publicJwk)),
  };
}

export async function consumeBrowserApproval(
  sub: string,
  approval: Awaited<ReturnType<typeof requestBrowserApproval>>,
  signal?: AbortSignal
): Promise<Uint8Array | null> {
  const requests = await api.getDeviceApprovals();
  const request = requests.find((entry) => entry.request_id === approval.requestId);
  if (!request || request.status === "expired") throw new Error("The approval request expired.");
  if (request.status === "denied") throw new Error("The approval request was denied.");
  if (request.status !== "approved") return null;
  signal?.throwIfAborted();

  const result = await api.consumeDeviceApproval(approval.requestId, {
    newDeviceProof: approval.proof,
  });
  if (!result.encrypted_approval)
    throw new Error("The approved request did not contain encryption keys.");
  return cryptoService.decryptDeviceApprovalJWE(result.encrypted_approval, approval.privateKey, {
    sub,
    requestId: approval.requestId,
  });
}
