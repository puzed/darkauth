import api from "./api";
import cryptoService, { toBase64Url } from "./crypto";
import deviceKeyStore from "./deviceKeyStore";

export async function trustBrowser(sub: string, ark: Uint8Array): Promise<void> {
  const { account_keys } = await api.getKeybag();
  const accountKey = account_keys.find((key) => key.sub === sub && key.status === "active");
  const keyId = accountKey?.key_id ?? (await api.createAccountKey({ version: "v2" })).key_id;
  const { handle, key, approvalPublicJwk } = await deviceKeyStore.createKeyHandle(sub);
  let wrappedKey: Uint8Array | null = null;
  try {
    const envelopeId = `env_${crypto.randomUUID()}`;
    const wrappingAlg = "DarkAuth-DeviceLocal-AESGCM/v2";
    const aad = cryptoService.envelopeAad({
      sub,
      keyId,
      envelopeId,
      type: "trusted_device",
      wrappingAlg,
    });
    wrappedKey = await cryptoService.wrapKeyMaterialWithAesKey(ark, key, aad);
    await api.createKeyEnvelope({
      envelopeId,
      keyId,
      type: "trusted_device",
      label: "This browser",
      wrappingAlg,
      wrappedKey: toBase64Url(wrappedKey),
      aad: toBase64Url(aad),
      metadata: { version: "v2", key_handle: handle },
    });
    await api.createTrustedDevice({
      label: "This browser",
      publicKeyJwk: approvalPublicJwk,
      keyHandle: handle,
      envelopeId,
    });
  } catch (error) {
    await deviceKeyStore.deleteKey(handle).catch(() => {});
    throw error;
  } finally {
    if (wrappedKey) cryptoService.clearSensitiveData(wrappedKey);
  }
}
