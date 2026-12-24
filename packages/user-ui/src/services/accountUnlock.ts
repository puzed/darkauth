import api, { type KeyEnvelopeResponse } from "./api";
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

async function unwrapPasswordEnvelopeWithKey(
  envelope: KeyEnvelopeResponse,
  exportKey: Uint8Array
): Promise<Uint8Array> {
  let v2WrapKey: Uint8Array | null = null;
  let legacyKeys: Awaited<ReturnType<typeof cryptoService.deriveKeysFromExportKey>> | null = null;
  try {
    v2WrapKey = await deriveV2PasswordWrapKey(exportKey, envelope.sub);
    const unwrapped = await cryptoService.unwrapKeyMaterial(
      fromBase64Url(envelope.wrapped_key),
      v2WrapKey,
      fromBase64Url(envelope.aad)
    );
    try {
      return normalizeArk(unwrapped, envelope);
    } finally {
      cryptoService.clearSensitiveData(unwrapped);
    }
  } catch (firstError) {
    try {
      legacyKeys = await cryptoService.deriveKeysFromExportKey(exportKey, envelope.sub);
      const unwrapped = await cryptoService.unwrapKeyMaterial(
        fromBase64Url(envelope.wrapped_key),
        legacyKeys.wrapKey,
        fromBase64Url(envelope.aad)
      );
      try {
        return normalizeArk(unwrapped, envelope);
      } finally {
        cryptoService.clearSensitiveData(unwrapped);
      }
    } catch {
      throw firstError;
    }
  } finally {
    const arraysToClear = [
      v2WrapKey,
      legacyKeys?.masterKey,
      legacyKeys?.wrapKey,
      legacyKeys?.deriveKey,
    ].filter((value): value is Uint8Array => value instanceof Uint8Array);
    if (arraysToClear.length > 0) cryptoService.clearSensitiveData(...arraysToClear);
  }
}

export async function unlockArkWithExportKey(
  sub: string,
  exportKey: Uint8Array
): Promise<Uint8Array> {
  const keybag = await api.getKeybag().catch(() => null);
  const passwordEnvelope = keybag?.envelopes.find(
    (envelope) => envelope.sub === sub && !envelope.revoked_at && envelope.type === "password"
  );
  if (passwordEnvelope) {
    return unwrapPasswordEnvelopeWithKey(passwordEnvelope, exportKey);
  }
  const legacyKeys = await cryptoService.deriveKeysFromExportKey(exportKey, sub);
  try {
    return await cryptoService.unwrapDRK(
      fromBase64Url(await api.getWrappedDrk()),
      legacyKeys.wrapKey,
      sub
    );
  } finally {
    cryptoService.clearSensitiveData(
      legacyKeys.masterKey,
      legacyKeys.wrapKey,
      legacyKeys.deriveKey
    );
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
  unlock: (exportKey: Uint8Array, provePassword: () => Promise<unknown>) => Promise<T>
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
  return withPasswordProof(email, password, async (exportKey, provePassword) => {
    const ark = await unlockArkWithExportKey(sub, exportKey).catch(() => {
      throw new Error(
        "Your password is correct, but it did not unlock your encryption keys. Choose another unlock method."
      );
    });
    try {
      await provePassword();
      return ark;
    } catch (error) {
      cryptoService.clearSensitiveData(ark);
      throw error;
    }
  });
}

export async function unlockWithRecoveryKey(sub: string, secret: string): Promise<Uint8Array> {
  const recoveryKeys = await api.getRecoveryKeys();
  const active = recoveryKeys.find((key) => (!key.sub || key.sub === sub) && !key.revoked_at);
  if (!active) throw new Error("No recovery key is registered for this account.");

  const secretBytes = fromBase64Url(secret.trim());
  let verifier: Uint8Array | null = null;
  let wrapKey: Uint8Array | null = null;
  let unwrapped: Uint8Array | null = null;
  try {
    verifier = await cryptoService.deriveRecoveryVerifier(secretBytes);
    const used = await api.recordRecoveryKeyUse(active.recovery_key_id, toBase64Url(verifier));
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

export type BrowserUnlockMethod = "passkey" | "approval" | "password" | "recovery" | "new_key";

export function availableUnlockMethods(
  policy: UnlockPolicy,
  availability: {
    password: boolean;
    passkey: boolean;
    approval: boolean;
    recovery: boolean;
    newKey: boolean;
  }
): BrowserUnlockMethod[] {
  const methods: BrowserUnlockMethod[] = [];
  if (availability.passkey && isUnlockMethodAllowed(policy, "passkey")) methods.push("passkey");
  if (availability.approval && isUnlockMethodAllowed(policy, "trusted_device"))
    methods.push("approval");
  if (availability.password && isUnlockMethodAllowed(policy, "password")) methods.push("password");
  if (availability.recovery && isUnlockMethodAllowed(policy, "recovery")) methods.push("recovery");
  if (availability.newKey && isUnlockMethodAllowed(policy, "new_key")) methods.push("new_key");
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
  const value = crypto.getRandomValues(new Uint32Array(1))[0];
  const code = String(value % 1000000).padStart(6, "0");
  const approval = await api.createDeviceApproval({
    newDevicePublicJwk: publicJwk,
    authorizationRequestId: context?.authorizationRequestId,
    clientId: context?.clientId ?? "user-ui",
    stateHash: await sha256Base64Url(context?.state ?? `key-unlock:${sub}:${crypto.randomUUID()}`),
    verificationCodeHash: await sha256Base64Url(code),
  });
  return {
    requestId: approval.request_id,
    code: approval.verification_code || code,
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
