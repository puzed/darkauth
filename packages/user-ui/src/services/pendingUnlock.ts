import { unlockOrCreatePasswordArk } from "./accountUnlock";
import apiService from "./api";
import cryptoService from "./crypto";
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
