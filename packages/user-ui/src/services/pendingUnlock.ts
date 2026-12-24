import { unlockArkWithExportKey } from "../components/KeyUnlockPanel";
import apiService from "./api";
import cryptoService, { toBase64Url } from "./crypto";
import { logger } from "./logger";
import { saveUnlockedArk } from "./unlockedArk";
import { unlockPasskeyArk } from "./webauthn";

type PendingUnlock = { sub: string; exportKey: Uint8Array } | { sub: string; credentialId: string };

let pending: PendingUnlock | null = null;

export function clearPendingUnlock(): void {
  if (pending && "exportKey" in pending) cryptoService.clearSensitiveData(pending.exportKey);
  pending = null;
}

export function clearPendingPasskeyUnlock(): void {
  if (pending && "credentialId" in pending) clearPendingUnlock();
}

export function holdPendingUnlock(sub: string, exportKey: Uint8Array): void {
  clearPendingUnlock();
  pending = { sub, exportKey: new Uint8Array(exportKey) };
}

export function holdPendingPasskeyUnlock(sub: string, credentialId: string): void {
  clearPendingUnlock();
  pending = { sub, credentialId };
}

export async function completePendingUnlock(signal?: AbortSignal): Promise<boolean> {
  const current = pending;
  pending = null;
  if (!current) return false;
  let ark: Uint8Array | null = null;
  try {
    const session = await apiService.getSession();
    if (!session.authenticated || !session.otpVerified || session.sub !== current.sub) return false;
    ark =
      "credentialId" in current
        ? await unlockPasskeyArk({ sub: current.sub, credentialId: current.credentialId, signal })
        : await unlockOrCreatePasswordArk(current.sub, current.exportKey);
    signal?.throwIfAborted();
    if (!ark) return false;
    await saveUnlockedArk(current.sub, ark);
    return true;
  } catch (error) {
    logger.warn(error, "Pending unlock after OTP failed");
    return false;
  } finally {
    if ("exportKey" in current) cryptoService.clearSensitiveData(current.exportKey);
    if (ark) cryptoService.clearSensitiveData(ark);
  }
}

async function accountHasNoKeyYet(): Promise<boolean> {
  try {
    await apiService.getWrappedDrk();
    return false;
  } catch (error) {
    const status = (error as Error & { status?: number }).status;
    if (status === 404) return true;
    throw error;
  }
}

export async function unlockOrCreatePasswordArk(sub: string, exportKey: Uint8Array) {
  if (!(await accountHasNoKeyYet())) return unlockArkWithExportKey(sub, exportKey);
  const keys = await cryptoService.deriveKeysFromExportKey(exportKey, sub);
  const drk = await cryptoService.generateDRK();
  try {
    const wrappedDrk = await cryptoService.wrapDRK(drk, keys.wrapKey, sub);
    await apiService.putWrappedDrk(toBase64Url(wrappedDrk));
    const accountKey = await apiService.createAccountKey({ version: "v2" });
    const wrappingAlg = "OPAQUE-HKDF-SHA256+A256GCM/v2";
    const envelopeId = `env_${crypto.randomUUID()}`;
    const aad = cryptoService.envelopeAad({
      sub,
      keyId: accountKey.key_id,
      envelopeId,
      type: "password",
      wrappingAlg,
    });
    const wrappedEnvelopeDrk = await cryptoService.wrapKeyMaterial(drk, keys.wrapKey, aad);
    await apiService.createKeyEnvelope({
      envelopeId,
      keyId: accountKey.key_id,
      type: "password",
      label: "Password",
      wrappingAlg,
      wrappedKey: toBase64Url(wrappedEnvelopeDrk),
      aad: toBase64Url(aad),
      metadata: { version: "v2" },
    });
    return drk;
  } catch (error) {
    cryptoService.clearSensitiveData(drk);
    throw error;
  } finally {
    cryptoService.clearSensitiveData(keys.masterKey, keys.wrapKey, keys.deriveKey);
  }
}
