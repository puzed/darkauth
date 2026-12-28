import {
  ActionBar,
  Alert,
  AuthenticatorSetup,
  BackupCodes,
  Badge,
  Button,
  CodeInput,
  type ConfirmOptions,
  DetailList,
  Dialog,
  EmptyState,
  Field,
  Form,
  Input,
  ItemList,
  LoadingState,
  RowMenu,
  Section,
  SectionNav,
  useConfirm,
} from "@DarkAuth/ui";
import type { LucideIcon } from "lucide-react";
import {
  AppWindow,
  Fingerprint,
  KeyRound,
  Laptop,
  LifeBuoy,
  ListChecks,
  LockKeyhole,
  MonitorSmartphone,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { loadArkFromAvailableLocalUnlocks } from "../services/accountUnlock";
import api, {
  type ClientConsentResponse,
  type ConnectedIdentityResponse,
  type DeviceApprovalResponse,
  type FederationConnectionRoute,
  type KeybagResponse,
  type RecoveryKeyResponse,
  type SignInResponse,
  type TrustedDeviceResponse,
  type WebAuthnCredentialResponse,
} from "../services/api";
import cryptoService, { fromBase64Url, toBase64Url } from "../services/crypto";
import deviceKeyStore from "../services/deviceKeyStore";
import { resolveAccountKeyId } from "../services/sessionUnlock";
import { trustBrowser } from "../services/trustedBrowser";
import { defaultUnlockPolicy, type UnlockPolicy } from "../services/unlockPolicy";
import {
  createPasskeyCredential,
  derivePasskeyPrfWrapKey,
  evaluatePasskeyPrf,
  getPasskeyPrfResult,
  serializeRegistrationResponse,
} from "../services/webauthn";
import { KeyUnlockFlow } from "./KeyUnlockPanel";
import { RecoveryKeySetup } from "./RecoveryKeySetup";
import styles from "./SettingsSecurity.module.css";
import { useUserPortal } from "./UserPortalContext";

type SecuritySection =
  | "overview"
  | "signin"
  | "sessions"
  | "apps"
  | "passkeys"
  | "unlock"
  | "devices"
  | "recovery"
  | "mfa"
  | "advanced";

export type SettingsSecurityPreviewData = {
  status: {
    enabled: boolean;
    verified: boolean;
    created_at?: string | null;
    last_used_at?: string | null;
    backup_codes_remaining?: number;
    required?: boolean;
  } | null;
  keybag: KeybagResponse | null;
  trustedDevices: TrustedDeviceResponse[];
  deviceApprovals: DeviceApprovalResponse[];
  recoveryKeys: RecoveryKeyResponse[];
  passkeys: WebAuthnCredentialResponse[];
  unlockPolicy: UnlockPolicy;
  connectedIdentities: ConnectedIdentityResponse[];
  enterpriseSsoRoute: FederationConnectionRoute | null;
  signIns?: SignInResponse[];
  consents?: ClientConsentResponse[];
};

function describeUserAgent(userAgent: string | null) {
  if (!userAgent) return "Unknown browser";
  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /OPR\//.test(userAgent)
      ? "Opera"
      : /Firefox\//.test(userAgent)
        ? "Firefox"
        : /Chrome\//.test(userAgent)
          ? "Chrome"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : "Browser";
  const os = /iPhone|iPad/.test(userAgent)
    ? "iOS"
    : /Android/.test(userAgent)
      ? "Android"
      : /Mac OS X/.test(userAgent)
        ? "macOS"
        : /Windows/.test(userAgent)
          ? "Windows"
          : /CrOS/.test(userAgent)
            ? "ChromeOS"
            : /Linux/.test(userAgent)
              ? "Linux"
              : null;
  return os ? `${browser} on ${os}` : browser;
}

export default function SettingsSecurity({
  sessionData,
  previewData,
  unlockPanel,
  onUnlocked,
}: {
  sessionData: {
    sub: string;
    email?: string;
    signInEmail?: string | null;
    keyState?: "locked" | "unlocked" | "setup_required";
  };
  previewData?: SettingsSecurityPreviewData;
  unlockPanel?: ReactNode;
  onUnlocked: () => void;
}) {
  const [loading, setLoading] = useState(!previewData);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(!!previewData);
  const [status, setStatus] = useState<{
    enabled: boolean;
    verified: boolean;
    created_at?: string | null;
    last_used_at?: string | null;
    backup_codes_remaining?: number;
    required?: boolean;
  } | null>(previewData?.status || null);
  const [provisioningUri, setProvisioningUri] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [keybag, setKeybag] = useState<KeybagResponse | null>(previewData?.keybag || null);
  const [trustedDevices, setTrustedDevices] = useState<TrustedDeviceResponse[]>(
    previewData?.trustedDevices || []
  );
  const [deviceApprovals, setDeviceApprovals] = useState<DeviceApprovalResponse[]>(
    previewData?.deviceApprovals || []
  );
  const [deviceActionLoading, setDeviceActionLoading] = useState<string | null>(null);
  const [deviceUnlock, setDeviceUnlock] = useState<"trust" | "approve" | "recovery" | null>(null);
  const [trustDeviceLoading, setTrustDeviceLoading] = useState(false);
  const [currentDevice, setCurrentDevice] = useState<TrustedDeviceResponse | null>(null);
  const [trustedDeviceMessage, setTrustedDeviceMessage] = useState<string | null>(null);
  const [recoveryKeys, setRecoveryKeys] = useState<RecoveryKeyResponse[]>(
    previewData?.recoveryKeys || []
  );
  const [recoverySetup, setRecoverySetup] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [recoveryActionLoading, setRecoveryActionLoading] = useState<string | null>(null);
  const [passkeyActionLoading, setPasskeyActionLoading] = useState<string | null>(null);
  const [passkeyEditor, setPasskeyEditor] = useState<"create" | WebAuthnCredentialResponse | null>(
    null
  );
  const [passkeyName, setPasskeyName] = useState("");
  const [passkeyEditorError, setPasskeyEditorError] = useState<string | null>(null);
  const [passkeyMessage, setPasskeyMessage] = useState<string | null>(null);
  const [passkeys, setPasskeys] = useState<WebAuthnCredentialResponse[]>(
    previewData?.passkeys || []
  );
  const [unlockPolicy, setUnlockPolicy] = useState<UnlockPolicy>(
    previewData?.unlockPolicy || defaultUnlockPolicy
  );
  const [connectedIdentities, setConnectedIdentities] = useState<ConnectedIdentityResponse[]>(
    previewData?.connectedIdentities || []
  );
  const [enterpriseSsoRoute, setEnterpriseSsoRoute] = useState<FederationConnectionRoute | null>(
    previewData?.enterpriseSsoRoute || null
  );
  const [passkeyCompatibility, setPasskeyCompatibility] = useState<{
    webauthn: boolean;
    platformAuthenticator: boolean | null;
  } | null>(null);
  const confirm = useConfirm();
  const [activeSection, setActiveSection] = useState<SecuritySection>("overview");
  const [signIns, setSignIns] = useState<SignInResponse[]>(previewData?.signIns || []);
  const [consents, setConsents] = useState<ClientConsentResponse[]>(previewData?.consents || []);
  const [accessActionLoading, setAccessActionLoading] = useState<string | null>(null);
  const portal = useUserPortal();

  const reload = useCallback(async () => {
    if (previewData) {
      setLoading(false);
      setError(null);
      setBackupCodes(null);
      setStatus(previewData.status);
      setKeybag(previewData.keybag);
      setTrustedDevices(previewData.trustedDevices);
      setDeviceApprovals(previewData.deviceApprovals);
      setRecoveryKeys(previewData.recoveryKeys);
      setPasskeys(previewData.passkeys);
      setUnlockPolicy(previewData.unlockPolicy);
      setConnectedIdentities(previewData.connectedIdentities);
      setEnterpriseSsoRoute(previewData.enterpriseSsoRoute);
      setSignIns(previewData.signIns || []);
      setConsents(previewData.consents || []);
      setProvisioningUri(null);
      setSecret(null);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      setBackupCodes(null);
      const [
        s,
        keys,
        devices,
        approvals,
        recovery,
        credentials,
        policy,
        identities,
        ssoRoute,
        activeSignIns,
        activeConsents,
      ] = await Promise.all([
        api.getOtpStatus(),
        api.getKeybag(),
        api.getTrustedDevices(),
        api.getDeviceApprovals(),
        api.getRecoveryKeys(),
        api.getWebAuthnCredentials(),
        api.getUnlockPolicy(),
        api.getConnectedIdentities().catch(() => []),
        sessionData.email ? api.getFederationRoute(sessionData.email).catch(() => null) : null,
        api.getSignIns(),
        api.getConsents().catch(() => []),
      ]);
      setStatus(s);
      setKeybag(keys);
      setTrustedDevices(devices);
      setDeviceApprovals(approvals);
      setRecoveryKeys(recovery);
      setPasskeys(credentials);
      setUnlockPolicy(policy);
      setConnectedIdentities(identities);
      setEnterpriseSsoRoute(ssoRoute);
      setSignIns(activeSignIns);
      setConsents(activeConsents);
      setLoaded(true);
      setProvisioningUri(null);
      setSecret(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load security settings");
    } finally {
      setLoading(false);
    }
  }, [previewData, sessionData.email]);

  const refreshDeviceApprovals = useCallback(async () => {
    try {
      setDeviceApprovals(await api.getDeviceApprovals());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to refresh device approvals");
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (previewData) return undefined;
    const activeDeviceCount = trustedDevices.filter((device) => !device.revoked_at).length;
    if (loading || activeDeviceCount < 1) return undefined;
    const interval = window.setInterval(() => {
      void api
        .getDeviceApprovals()
        .then(setDeviceApprovals)
        .catch(() => {});
    }, 10000);
    return () => window.clearInterval(interval);
  }, [loading, previewData, trustedDevices]);

  useEffect(() => {
    if (previewData) return;
    let cancelled = false;
    const devicesWithHandle = trustedDevices.filter(
      (device) => !device.revoked_at && device.key_handle
    );
    void Promise.all(
      devicesWithHandle.map((device) =>
        deviceKeyStore.getKey(device.key_handle || "").catch(() => null)
      )
    ).then((keys) => {
      if (!cancelled) setCurrentDevice(devicesWithHandle[keys.findIndex(Boolean)] || null);
    });
    return () => {
      cancelled = true;
    };
  }, [previewData, trustedDevices]);

  useEffect(() => {
    const credentialApi = window.PublicKeyCredential;
    const webauthn =
      typeof credentialApi !== "undefined" && typeof navigator.credentials?.create === "function";
    if (!webauthn) {
      setPasskeyCompatibility({ webauthn: false, platformAuthenticator: null });
      return;
    }
    const platformCheck = credentialApi.isUserVerifyingPlatformAuthenticatorAvailable?.();
    void (platformCheck ?? Promise.resolve(false))
      .catch(() => false)
      .then((platformAuthenticator) =>
        setPasskeyCompatibility({ webauthn, platformAuthenticator })
      );
  }, []);

  const doSetupVerify = async () => {
    try {
      setError(null);
      const res = await api.otpSetupVerify(code);
      setCode("");
      await reload();
      setBackupCodes(res.backup_codes);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification failed");
    }
  };

  const doResetup = async () => {
    try {
      setError(null);
      setBackupCodes(null);
      const init = await api.otpSetupInit();
      setProvisioningUri(init.provisioning_uri);
      setSecret(init.secret);
      setStatus((prev) => (prev ? { ...prev, verified: false } : prev));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Resetup failed");
    }
  };

  const revokeEnvelope = async (envelopeId: string) => {
    try {
      setError(null);
      await api.revokeKeyEnvelope(envelopeId);
      setKeybag(
        (keys) =>
          keys && {
            ...keys,
            envelopes: keys.envelopes.filter((envelope) => envelope.envelope_id !== envelopeId),
          }
      );
      setPasskeys((credentials) =>
        credentials.map((credential) =>
          credential.prf_envelope_id === envelopeId
            ? { ...credential, can_unlock: false, prf_envelope_id: null }
            : credential
        )
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to revoke key");
    }
  };

  const revokeSignIn = async (signInId: string | null) => {
    try {
      setAccessActionLoading(signInId || "others");
      setError(null);
      if (signInId) {
        await api.revokeSignIn(signInId);
      } else {
        await api.revokeOtherSignIns();
      }
      setSignIns(await api.getSignIns());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to sign out");
    } finally {
      setAccessActionLoading(null);
    }
  };

  const revokeConsent = async (clientId: string) => {
    try {
      setAccessActionLoading(clientId);
      setError(null);
      await api.revokeConsent(clientId);
      setConsents(await api.getConsents());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to revoke app approval");
    } finally {
      setAccessActionLoading(null);
    }
  };

  const getUnlockedArk = async () =>
    loadArkFromAvailableLocalUnlocks(sessionData.sub, unlockPolicy);

  const openPasskeyEditor = (editor: "create" | WebAuthnCredentialResponse) => {
    setPasskeyEditor(editor);
    setPasskeyName(editor === "create" ? "" : editor.label || "Passkey");
    setPasskeyEditorError(null);
    setPasskeyMessage(null);
  };

  const enablePasskeyUnlock = async (
    passkey: WebAuthnCredentialResponse,
    ark: Uint8Array,
    prfResult: Uint8Array,
    prfSalt: string
  ) => {
    const keyId = await resolveAccountKeyId(sessionData.sub, true);
    const envelopeId = `env_${crypto.randomUUID()}`;
    const wrappingAlg = "WebAuthn-PRF-HKDF-SHA256+A256GCM/v2";
    const credentialId = passkey.credential_id;
    const aad = cryptoService.envelopeAad({
      sub: sessionData.sub,
      keyId,
      envelopeId,
      type: "passkey_prf",
      wrappingAlg,
    });
    const wrapKey = await derivePasskeyPrfWrapKey({
      prfResult,
      sub: sessionData.sub,
      credentialId,
    });
    let wrappedKey: Uint8Array | null = null;
    try {
      wrappedKey = await cryptoService.wrapKeyMaterial(ark, wrapKey, aad);
      const envelope = await api.createPasskeyPrfEnvelope({
        credentialId,
        keyId,
        envelopeId,
        label: passkey.label,
        wrappingAlg,
        wrappedKey: toBase64Url(wrappedKey),
        aad: toBase64Url(aad),
        prfSalt,
        prfResultConfirmed: true,
        metadata: { version: "v2" },
      });
      setPasskeys((credentials) =>
        credentials.map((credential) =>
          credential.credential_id === credentialId
            ? {
                ...credential,
                prf_supported: true,
                can_unlock: true,
                prf_envelope_id: envelope.envelope_id,
              }
            : credential
        )
      );
      setKeybag((keys) => keys && { ...keys, envelopes: [...keys.envelopes, envelope] });
    } finally {
      cryptoService.clearSensitiveData(wrapKey);
      if (wrappedKey) cryptoService.clearSensitiveData(wrappedKey);
    }
  };

  const registerPasskey = async (label: string) => {
    const start = await api.webAuthnRegisterStart();
    const credential = await createPasskeyCredential(start.public_key);
    const { credential: passkey } = await api.webAuthnRegisterFinish({
      challengeId: start.challenge_id,
      response: serializeRegistrationResponse(credential),
      label,
    });
    setPasskeys((credentials) => [...credentials, passkey]);
    setPasskeyEditor(null);
    setPasskeyMessage("Passkey added for sign-in.");
    const prfResult = getPasskeyPrfResult(credential);
    let ark: Uint8Array | null = null;
    try {
      const extensions = start.public_key.extensions as
        | { prf?: { eval?: { first?: string } } }
        | undefined;
      const prfSalt = extensions?.prf?.eval?.first;
      if (unlockPolicy.allowPasskeyPrfEnvelope && passkey.prf_supported && prfResult && prfSalt) {
        ark = await getUnlockedArk();
        if (ark) {
          await enablePasskeyUnlock(passkey, ark, prfResult, prfSalt);
          setPasskeyMessage("Passkey added for sign-in and encrypted app unlock.");
        }
      }
    } catch {
      setPasskeyMessage(
        "Passkey added for sign-in. Use Set up unlock to try encrypted access again."
      );
    } finally {
      if (ark) cryptoService.clearSensitiveData(ark);
      if (prfResult) cryptoService.clearSensitiveData(prfResult);
    }
  };

  const savePasskey = async () => {
    const label = passkeyName.trim();
    if (!passkeyEditor || !label || passkeyActionLoading) return;
    setPasskeyActionLoading("save");
    setPasskeyEditorError(null);
    setError(null);
    try {
      if (passkeyEditor === "create") {
        await registerPasskey(label);
      } else {
        const renamed = await api.renameWebAuthnCredential(passkeyEditor.credential_id, label);
        setPasskeys((credentials) =>
          credentials.map((credential) =>
            credential.credential_id === renamed.credential_id ? renamed : credential
          )
        );
        setPasskeyEditor(null);
        setPasskeyMessage("Passkey renamed.");
      }
    } catch (e) {
      setPasskeyEditorError(e instanceof Error ? e.message : "Failed to save passkey");
    } finally {
      setPasskeyActionLoading(null);
    }
  };

  const upgradePasskey = async (passkey: WebAuthnCredentialResponse) => {
    let ark: Uint8Array | null = null;
    let prfResult: Uint8Array | null = null;
    try {
      setPasskeyActionLoading(`upgrade:${passkey.credential_id}`);
      setPasskeyMessage(null);
      setError(null);
      ark = await getUnlockedArk();
      if (!ark) throw new Error("Unlock encrypted app access before setting up this passkey.");
      const evaluated = await evaluatePasskeyPrf(passkey.credential_id);
      prfResult = evaluated.prfResult;
      if (!prfResult) {
        setPasskeyMessage(
          "This passkey can sign you in. It couldn’t unlock encrypted apps with this browser or authenticator."
        );
        return;
      }
      await enablePasskeyUnlock(passkey, ark, prfResult, evaluated.prfSalt);
      setPasskeyMessage("This passkey can now unlock encrypted apps.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to set up passkey unlock");
    } finally {
      if (ark) cryptoService.clearSensitiveData(ark);
      if (prfResult) cryptoService.clearSensitiveData(prfResult);
      setPasskeyActionLoading(null);
    }
  };

  const revokePasskey = async (credentialId: string) => {
    try {
      setPasskeyActionLoading(`revoke:${credentialId}`);
      setPasskeyMessage(null);
      setError(null);
      const revoked = await api.revokeWebAuthnCredential(credentialId);
      setPasskeys((credentials) =>
        credentials.filter((credential) => credential.credential_id !== credentialId)
      );
      setKeybag(
        (keys) =>
          keys && {
            ...keys,
            envelopes: keys.envelopes.filter(
              (envelope) => envelope.envelope_id !== revoked.prf_envelope_id
            ),
          }
      );
      setPasskeyMessage("Passkey removed.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to remove passkey");
    } finally {
      setPasskeyActionLoading(null);
    }
  };

  const beginRecoverySetup = async () => {
    setError(null);
    setRecoveryMessage("");
    setRecoveryActionLoading("create");
    try {
      const ark = await getUnlockedArk();
      if (!ark) {
        setDeviceUnlock("recovery");
        return;
      }
      cryptoService.clearSensitiveData(ark);
      setRecoverySetup(true);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Couldn’t check browser access. Try again."
      );
    } finally {
      setRecoveryActionLoading(null);
    }
  };

  const createRecoveryKey = async (secret: string, recoveryKeyId: string) => {
    let ark: Uint8Array | null = null;
    let secretBytes: Uint8Array | null = null;
    let recoveryWrapKey: Uint8Array | null = null;
    let verifier: Uint8Array | null = null;
    let wrappedKey: Uint8Array | null = null;
    try {
      ark = await getUnlockedArk();
      if (!ark) {
        throw new Error("Unlock this browser before creating a recovery key.");
      }
      const keyId = await resolveAccountKeyId(sessionData.sub, true);
      secretBytes = fromBase64Url(secret);
      recoveryWrapKey = await cryptoService.deriveRecoveryKeyMaterial(secretBytes, sessionData.sub);
      verifier = await cryptoService.deriveRecoveryVerifier(secretBytes);
      const envelopeId = `env_${crypto.randomUUID()}`;
      const wrappingAlg = "DarkAuth-Recovery-HKDF-SHA256+A256GCM/v2";
      const aad = cryptoService.envelopeAad({
        sub: sessionData.sub,
        keyId,
        envelopeId,
        type: "recovery",
        wrappingAlg,
      });
      wrappedKey = await cryptoService.wrapKeyMaterial(ark, recoveryWrapKey, aad);
      const created = await api
        .createRecoveryKey({
          recoveryKeyId,
          envelopeId,
          keyId,
          label: "Recovery key",
          wrappingAlg,
          wrappedKey: toBase64Url(wrappedKey),
          aad: toBase64Url(aad),
          verifier: toBase64Url(verifier),
          metadata: { version: "v2" },
          revokeExisting: activeRecoveryKeys.length > 0,
          expectedRecoveryKeyIds: activeRecoveryKeys.map((key) => key.recovery_key_id),
        })
        .catch(async (failure) => {
          const current = await api.getRecoveryKeys().catch(() => null);
          const saved = current?.find((key) => key.recovery_key_id === recoveryKeyId);
          if (saved) return saved;
          if (!current)
            throw new Error(
              "Couldn’t verify activation. Keep your saved copy and try again when you’re online."
            );
          throw failure;
        });
      setRecoveryKeys([created]);
      setRecoverySetup(false);
      setRecoveryMessage("Your recovery key is active. Keep your saved copy private.");
      void api
        .getKeybag()
        .then(setKeybag)
        .catch(() => {});
    } finally {
      const arraysToClear = [ark, secretBytes, recoveryWrapKey, verifier, wrappedKey].filter(
        (value): value is Uint8Array => value instanceof Uint8Array
      );
      if (arraysToClear.length > 0) {
        cryptoService.clearSensitiveData(...arraysToClear);
      }
    }
  };

  const revokeRecoveryKey = async (recoveryKeyId: string) => {
    try {
      setRecoveryMessage("");
      setRecoveryActionLoading(recoveryKeyId);
      setError(null);
      await api.revokeRecoveryKey(recoveryKeyId);
      setRecoveryKeys((keys) => keys.filter((key) => key.recovery_key_id !== recoveryKeyId));
      setRecoveryMessage("Recovery key revoked. This copy can no longer unlock encrypted apps.");
      void api
        .getKeybag()
        .then(setKeybag)
        .catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to revoke recovery key");
    } finally {
      setRecoveryActionLoading(null);
    }
  };

  const revokeTrustedDevice = async (deviceId: string) => {
    try {
      setDeviceActionLoading(deviceId);
      setError(null);
      await api.revokeTrustedDevice(deviceId);
      setTrustedDevices(await api.getTrustedDevices());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to revoke trusted device");
    } finally {
      setDeviceActionLoading(null);
    }
  };

  const trustCurrentDevice = async (unlocked?: Uint8Array) => {
    if (!unlockPolicy.allowTrustedDeviceApproval) {
      setError("Trusted-device approval is disabled by your organization policy.");
      return;
    }
    let ark: Uint8Array | null = null;
    try {
      setTrustDeviceLoading(true);
      setError(null);
      setTrustedDeviceMessage(null);
      ark = unlocked ?? (await getUnlockedArk());
      if (!ark) {
        setDeviceUnlock("trust");
        return;
      }
      onUnlocked();
      await trustBrowser(sessionData.sub, ark);
      const [keysAfterTrust, devicesAfterTrust] = await Promise.all([
        api.getKeybag(),
        api.getTrustedDevices(),
      ]);
      setKeybag(keysAfterTrust);
      setTrustedDevices(devicesAfterTrust);
      setTrustedDeviceMessage("This browser is trusted for encrypted key approvals.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to trust this device");
    } finally {
      if (ark && !unlocked) cryptoService.clearSensitiveData(ark);
      setTrustDeviceLoading(false);
    }
  };

  const denyApproval = async (requestId: string) => {
    try {
      setDeviceActionLoading(requestId);
      setError(null);
      await api.denyDeviceApproval(requestId);
      await refreshDeviceApprovals();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to deny approval request");
    } finally {
      setDeviceActionLoading(null);
    }
  };

  const approveApproval = async (approval: DeviceApprovalResponse) => {
    const requestId = approval.request_id;
    const recipientPublicJwk = approval.new_device_public_jwk;
    if (!recipientPublicJwk) {
      setError("This approval request is missing the new device public key.");
      return;
    }
    const approvingDevice = currentDevice;
    const publicKey = approvingDevice?.public_jwk || approvingDevice?.public_key_jwk;
    if (!approvingDevice || publicKey?.kty !== "EC") {
      setError("No trusted browser with approval proof support is available.");
      return;
    }
    const handle = approvingDevice.key_handle;
    const approvalAad = approval.approval_aad;
    if (!handle || !approvalAad) {
      setError("This approval request cannot be approved by this browser.");
      return;
    }

    let ark: Uint8Array | null = null;
    try {
      setDeviceActionLoading(requestId);
      setError(null);
      ark = await getUnlockedArk();
      if (!ark) {
        setDeviceUnlock("approve");
        return;
      }
      const approvalPrivateKey = await deviceKeyStore.getApprovalPrivateKey(handle);
      if (!approvalPrivateKey) {
        throw new Error(
          "This browser is missing its approval key. Trust it again before approving."
        );
      }
      const encryptedApproval = await cryptoService.createDeviceApprovalJWE(
        ark,
        recipientPublicJwk,
        {
          sub: sessionData.sub,
          requestId,
        }
      );
      const approvalProof = await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        approvalPrivateKey,
        fromBase64Url(approvalAad) as BufferSource
      );
      await api.approveDeviceApproval(requestId, {
        encryptedApproval,
        approvalAad,
        approvalProof: toBase64Url(approvalProof),
        approvedDeviceId: approvingDevice.device_id,
      });
      await refreshDeviceApprovals();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to approve device");
    } finally {
      const arraysToClear = [ark].filter(
        (value): value is Uint8Array => value instanceof Uint8Array
      );
      if (arraysToClear.length > 0) {
        cryptoService.clearSensitiveData(...arraysToClear);
      }
      setDeviceActionLoading(null);
    }
  };

  const confirmThen = async (options: ConfirmOptions, action: () => Promise<void>) => {
    if (await confirm({ ...options, danger: true })) await action();
  };

  const managePassword = (
    <Button variant="secondary" size="compact" asChild>
      <Link to="/security/password">Change password</Link>
    </Button>
  );

  const activeTrustedDevices = trustedDevices.filter((device) => !device.revoked_at);
  const activeEnvelopes = keybag?.envelopes.filter((envelope) => !envelope.revoked_at) ?? [];
  const activePasskeys = passkeys.filter((passkey) => !passkey.revoked_at);
  const unlockPasskeys = activePasskeys.filter((passkey) => passkey.can_unlock);
  const activeRecoveryKeys = recoveryKeys.filter((key) => !key.revoked_at);
  const recoveryCount = activeRecoveryKeys.length;
  const passwordEnvelopeCount = activeEnvelopes.filter(
    (envelope) => envelope.type === "password"
  ).length;
  const unlockMethodCount = [
    unlockPolicy.allowPasswordEnvelope && passwordEnvelopeCount,
    unlockPolicy.allowPasskeyPrfEnvelope && unlockPasskeys.length,
    unlockPolicy.allowTrustedDeviceApproval && activeTrustedDevices.length,
    unlockPolicy.allowRecoveryKey && recoveryCount,
  ].filter(Boolean).length;
  const connectedIdentityCount = connectedIdentities.length;
  const pendingApprovals = deviceApprovals.filter((approval) => {
    const status = approval.status || "pending";
    return status === "pending" || status === "requested";
  });
  const formatDate = (value?: string | null) => {
    if (!value) return "Never";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString();
  };

  const securityRows: Array<{
    id: SecuritySection;
    label: string;
    detail: string;
    state?: string;
    tone: "success" | "warning" | "neutral";
    Icon: LucideIcon;
  }> = [
    {
      id: "signin",
      label: "Sign-in",
      detail: [
        "Password settings",
        activePasskeys.length === 1 ? "1 passkey" : `${activePasskeys.length} passkeys`,
        ...(enterpriseSsoRoute || connectedIdentityCount ? ["Enterprise SSO"] : []),
      ].join(" · "),
      tone: "neutral",
      Icon: LockKeyhole,
    },
    {
      id: "sessions",
      label: "Where you're signed in",
      detail: "See where this account is signed in and end sessions",
      state: `${signIns.length} active`,
      tone: "neutral",
      Icon: MonitorSmartphone,
    },
    {
      id: "apps",
      label: "App approvals",
      detail: "Apps you approved that skip the approval screen",
      state: consents.length ? `${consents.length} approved` : "None",
      tone: "neutral",
      Icon: AppWindow,
    },
    {
      id: "passkeys",
      label: "Passkeys",
      detail: "Sign in faster and optionally unlock encrypted apps",
      state: activePasskeys.length ? `${activePasskeys.length} active` : "Not set",
      tone: activePasskeys.length ? "success" : "warning",
      Icon: Fingerprint,
    },
    {
      id: "unlock",
      label: "Encrypted app access",
      detail:
        unlockMethodCount === 1
          ? "1 unlock method configured"
          : `${unlockMethodCount} unlock methods configured`,
      state:
        sessionData.keyState === "unlocked"
          ? "Unlocked here"
          : sessionData.keyState === "setup_required"
            ? "Setup needed"
            : "Locked here",
      tone: sessionData.keyState === "unlocked" ? "success" : "warning",
      Icon: KeyRound,
    },
    {
      id: "devices",
      label: "Trusted browsers",
      detail: currentDevice
        ? "This browser is trusted"
        : "Browsers that can approve encrypted access",
      state: !unlockPolicy.allowTrustedDeviceApproval
        ? "Disabled by policy"
        : activeTrustedDevices.length
          ? `${activeTrustedDevices.length} trusted`
          : "Not set",
      tone: !unlockPolicy.allowTrustedDeviceApproval
        ? "neutral"
        : activeTrustedDevices.length
          ? "success"
          : "warning",
      Icon: Laptop,
    },
    {
      id: "recovery",
      label: "Recovery",
      detail: "Open encrypted apps if you lose access to your trusted browsers.",
      state: !unlockPolicy.allowRecoveryKey
        ? "Disabled by policy"
        : recoveryCount
          ? "Ready"
          : "Not set",
      tone: !unlockPolicy.allowRecoveryKey ? "neutral" : recoveryCount ? "success" : "warning",
      Icon: LifeBuoy,
    },
    {
      id: "mfa",
      label: "Two-factor",
      detail: "Authenticator app codes",
      state: status?.enabled ? "Enabled" : "Optional",
      tone: status?.enabled ? "success" : "neutral",
      Icon: ShieldCheck,
    },
    {
      id: "advanced",
      label: "Advanced key records",
      detail: "Raw encrypted access records for troubleshooting",
      state: `${activeEnvelopes.length} records`,
      tone: "neutral",
      Icon: SlidersHorizontal,
    },
  ];
  const needsAction = securityRows.filter((row) => row.tone === "warning");
  const upToDate = securityRows.filter((row) => row.tone !== "warning");
  const overviewItems = (rows: typeof securityRows) =>
    rows.map((row) => ({
      key: row.id,
      icon: <row.Icon />,
      title: row.label,
      description: row.detail,
      action: (
        <div className={styles.actions}>
          {row.state && <Badge tone={row.tone}>{row.state}</Badge>}
          <Button
            variant="secondary"
            size="compact"
            aria-label={
              row.id === "recovery" && row.tone === "warning"
                ? "Set up recovery"
                : `Manage ${row.label}`
            }
            onClick={() => setActiveSection(row.id)}
          >
            {row.id === "recovery" && row.tone === "warning" ? "Set up" : "Manage"}
          </Button>
        </div>
      ),
    }));

  if (loading) return <LoadingState label="Loading security settings" />;
  if (!loaded) {
    return (
      <Section title="Security settings are unavailable">
        <Alert tone="danger">{error}</Alert>
        <div>
          <Button variant="secondary" onClick={reload}>
            Try again
          </Button>
        </div>
      </Section>
    );
  }

  const renderSection = () => {
    switch (activeSection) {
      case "signin":
        return (
          <Section
            title="Sign-in Methods"
            description="These prove who you are. Unlocking encrypted apps is managed separately."
          >
            <ItemList
              items={[
                {
                  key: "password",
                  title: "Password sign-in",
                  description:
                    sessionData.signInEmail || sessionData.email
                      ? `Use ${sessionData.signInEmail || sessionData.email} when signing in with a password.`
                      : "Set a password for your DarkAuth account.",
                  action: managePassword,
                },
                {
                  key: "passkeys",
                  title: "Passkeys",
                  description: activePasskeys.length
                    ? `${activePasskeys.length} available for sign-in`
                    : "Add a passkey for fingerprint, face or security key sign-in.",
                  action: (
                    <Button
                      variant="secondary"
                      size="compact"
                      onClick={() => setActiveSection("passkeys")}
                    >
                      Manage passkeys
                    </Button>
                  ),
                },
                {
                  key: "sso",
                  title: "Enterprise SSO",
                  description: enterpriseSsoRoute
                    ? `${enterpriseSsoRoute.name} handles sign-in for your email domain.`
                    : "Your email domain has no enterprise sign-in.",
                },
              ]}
            />
            <h3 className={styles.heading}>Connected identities</h3>
            {connectedIdentityCount > 0 ? (
              <ItemList
                items={connectedIdentities.map((identity) => {
                  const subject = identity.externalSubject || identity.external_subject;
                  return {
                    key: identity.id,
                    title:
                      identity.connectionName ||
                      identity.connection_name ||
                      identity.issuer ||
                      "Enterprise identity",
                    description: [identity.email, subject && `Subject ${subject}`]
                      .filter(Boolean)
                      .join(" · "),
                    action:
                      (identity.emailVerified ?? identity.email_verified) ? (
                        <Badge tone="success">Verified email</Badge>
                      ) : undefined,
                  };
                })}
              />
            ) : (
              <p className={styles.text}>
                Enterprise identities appear here after you sign in through your organization.
              </p>
            )}
          </Section>
        );
      case "sessions":
        return (
          <Section
            title="Where you're signed in"
            description="Signing out ends a browser’s session and locks encrypted access for that session. Browser trust remains active until you revoke it under Trusted browsers."
            actions={
              <Button
                variant="secondary"
                onClick={() =>
                  confirmThen(
                    {
                      title: "Sign out all other browsers?",
                      description:
                        "This ends their sessions. Those browsers will need to sign in again.",
                      confirmLabel: "Sign out all others",
                    },
                    () => revokeSignIn(null)
                  )
                }
                loading={accessActionLoading === "others"}
                disabled={!!accessActionLoading || !signIns.some((signIn) => !signIn.current)}
              >
                Sign out all others
              </Button>
            }
          >
            {signIns.length > 0 ? (
              <ItemList
                items={signIns.map((signIn) => ({
                  key: signIn.id,
                  icon: <MonitorSmartphone />,
                  title: describeUserAgent(signIn.user_agent),
                  description: `Signed in ${formatDate(signIn.created_at)} · Last active ${formatDate(signIn.last_active_at)}`,
                  action: signIn.current ? (
                    <Badge tone="success">This browser</Badge>
                  ) : (
                    <Button
                      variant="secondary"
                      size="compact"
                      onClick={() =>
                        confirmThen(
                          {
                            title: `Sign out ${describeUserAgent(signIn.user_agent)}?`,
                            description:
                              "This ends the browser’s session. It will need to sign in again.",
                            confirmLabel: "Sign out",
                          },
                          () => revokeSignIn(signIn.id)
                        )
                      }
                      loading={accessActionLoading === signIn.id}
                      disabled={!!accessActionLoading}
                    >
                      Sign out
                    </Button>
                  ),
                }))}
              />
            ) : (
              <EmptyState title="No active sign-ins were found" />
            )}
          </Section>
        );
      case "apps":
        return (
          <Section
            title="App approvals"
            description="Approved apps sign you in without asking again. Revoking one signs it out and asks you next time."
          >
            {consents.length > 0 ? (
              <ItemList
                items={consents.map((consent) => {
                  const organization = portal?.organizations.find(
                    (item) => item.organizationId === consent.organization_id
                  );
                  return {
                    key: consent.client_id,
                    icon: <AppWindow />,
                    title: consent.client_name || consent.client_id,
                    description: [
                      consent.scopes.join(", ") || "No additional permissions",
                      organization?.name,
                      `Approved ${formatDate(consent.updated_at)}`,
                    ]
                      .filter(Boolean)
                      .join(" · "),
                    action: (
                      <Button
                        variant="secondary"
                        size="compact"
                        onClick={() => revokeConsent(consent.client_id)}
                        loading={accessActionLoading === consent.client_id}
                        disabled={!!accessActionLoading}
                      >
                        Revoke
                      </Button>
                    ),
                  };
                })}
              />
            ) : (
              <EmptyState title="You have not approved any apps yet" />
            )}
          </Section>
        );
      case "passkeys":
        return (
          <Section
            title="Passkeys"
            description="Use a fingerprint, face or security key to sign in. Compatible passkeys can also unlock encrypted apps."
            actions={
              <Button
                onClick={() => openPasskeyEditor("create")}
                disabled={!!passkeyActionLoading || !passkeyCompatibility?.webauthn}
              >
                Create passkey
              </Button>
            }
          >
            {passkeyMessage && <Alert>{passkeyMessage}</Alert>}
            {activePasskeys.length > 0 ? (
              <ItemList
                items={activePasskeys.map((passkey) => {
                  const label = passkey.label || "Passkey";
                  const canSetUpUnlock =
                    !passkey.can_unlock &&
                    unlockPolicy.allowPasskeyPrfEnvelope &&
                    passkeyCompatibility?.webauthn;
                  return {
                    key: passkey.credential_id,
                    icon: <Fingerprint />,
                    title: label,
                    description: [
                      passkey.can_unlock
                        ? unlockPolicy.allowPasskeyPrfEnvelope
                          ? "Signs you in and unlocks encrypted apps"
                          : "Signs you in · Unlock disabled by policy"
                        : "Signs you in only",
                      passkey.backup_state
                        ? "Backed up by your passkey provider"
                        : passkey.backup_eligible
                          ? "Eligible to sync"
                          : passkey.backup_eligible === false
                            ? "Device-bound"
                            : null,
                      passkey.created_at && `Added ${formatDate(passkey.created_at)}`,
                      passkey.last_used_at
                        ? `Last used ${formatDate(passkey.last_used_at)}`
                        : "Never used",
                    ]
                      .filter(Boolean)
                      .join(" · "),
                    action: (
                      <div className={styles.actions}>
                        {canSetUpUnlock &&
                          (sessionData.keyState === "unlocked" ? (
                            <Button
                              variant="secondary"
                              size="compact"
                              disabled={!!passkeyActionLoading}
                              loading={passkeyActionLoading === `upgrade:${passkey.credential_id}`}
                              onClick={() => upgradePasskey(passkey)}
                              aria-label={`Set up unlock with ${label}`}
                            >
                              Set up unlock
                            </Button>
                          ) : (
                            <Button
                              variant="secondary"
                              size="compact"
                              onClick={() => setActiveSection("unlock")}
                            >
                              Unlock this browser first
                            </Button>
                          ))}
                        <RowMenu
                          label={`Actions for ${label}`}
                          items={[
                            {
                              key: "rename",
                              label: "Rename",
                              disabled: !!passkeyActionLoading,
                              onSelect: () => openPasskeyEditor(passkey),
                            },
                            {
                              key: "remove",
                              label: "Remove",
                              danger: true,
                              disabled: !!passkeyActionLoading,
                              onSelect: () =>
                                confirmThen(
                                  {
                                    title: `Remove ${label}?`,
                                    description: passkey.can_unlock
                                      ? "This passkey will stop working for sign-in and encrypted app unlock. Keep another unlock or recovery method."
                                      : "This passkey will stop working for sign-in.",
                                    confirmLabel: "Remove passkey",
                                  },
                                  () => revokePasskey(passkey.credential_id)
                                ),
                            },
                          ]}
                        />
                      </div>
                    ),
                  };
                })}
              />
            ) : (
              <EmptyState title="No passkeys yet" />
            )}
            <details className={styles.text}>
              <summary>Compatibility details</summary>
              <p>
                {passkeyCompatibility?.webauthn
                  ? "This browser supports passkey sign-in."
                  : "This browser does not appear to support passkey sign-in."}{" "}
                {passkeyCompatibility?.platformAuthenticator
                  ? "This device can store a passkey."
                  : "Use a security key or another device."}
              </p>
              <p>
                Set up unlock checks whether your passkey and browser can unlock encrypted apps. You
                can also use an available password, recovery key or trusted browser.
              </p>
              {!unlockPolicy.allowPasskeyPrfEnvelope && (
                <p>Your organization disabled passkey unlock. Passkey sign-in is available.</p>
              )}
            </details>
          </Section>
        );
      case "unlock":
        return (
          <Section
            title="Encrypted App Access"
            description="You can be signed in while encrypted app access is still locked. Set up more than one way to unlock it."
          >
            {unlockPanel}
            {unlockPolicy.managed && (
              <Alert>
                Your organization manages allowed unlock methods. Password{" "}
                {unlockPolicy.allowPasswordEnvelope ? "is allowed" : "is disabled"}, passkey{" "}
                {unlockPolicy.allowPasskeyPrfEnvelope ? "is allowed" : "is disabled"}, and trusted
                browser approval{" "}
                {unlockPolicy.allowTrustedDeviceApproval ? "is allowed" : "is disabled"}.
              </Alert>
            )}
            <ItemList
              items={[
                {
                  key: "password",
                  title: "Password unlock",
                  description: !unlockPolicy.allowPasswordEnvelope
                    ? "Disabled by your organization."
                    : passwordEnvelopeCount
                      ? "Your password can unlock encrypted app access."
                      : "Password unlock is not set up.",
                  action: managePassword,
                },
                ...(
                  [
                    [
                      "passkeys",
                      "Passkey unlock",
                      unlockPasskeys.length,
                      "passkey",
                      unlockPolicy.allowPasskeyPrfEnvelope,
                    ],
                    [
                      "devices",
                      "Trusted browsers",
                      activeTrustedDevices.length,
                      "browser",
                      unlockPolicy.allowTrustedDeviceApproval,
                    ],
                    [
                      "recovery",
                      "Recovery keys",
                      recoveryCount,
                      "recovery key",
                      unlockPolicy.allowRecoveryKey,
                    ],
                  ] as const
                ).map(([section, title, count, noun, allowed]) => ({
                  key: section,
                  title,
                  description: !allowed
                    ? "Disabled by your organization."
                    : count
                      ? `${count} ${noun}${count === 1 ? "" : "s"}`
                      : "Not set up",
                  action: (
                    <Button
                      variant="secondary"
                      size="compact"
                      aria-label={`Manage ${title}`}
                      onClick={() => setActiveSection(section)}
                    >
                      Manage
                    </Button>
                  ),
                })),
              ]}
            />
          </Section>
        );
      case "recovery":
        return (
          <Section
            title="Recovery Key"
            description="After you sign in, use a recovery key to open encrypted apps if you lose access to your trusted browsers."
            actions={
              unlockPolicy.allowRecoveryKey && (
                <Button
                  onClick={beginRecoverySetup}
                  loading={recoveryActionLoading === "create"}
                  disabled={!!recoveryActionLoading}
                >
                  {recoveryCount ? "Replace recovery key" : "Create recovery key"}
                </Button>
              )
            }
          >
            {!unlockPolicy.allowRecoveryKey ? (
              <Alert tone="warning">Your organization turned off recovery keys.</Alert>
            ) : recoveryMessage ? (
              <Alert tone="success">{recoveryMessage}</Alert>
            ) : (
              <p className={styles.text}>
                Check that you can open older items first. Recovery only covers data you can unlock
                in this browser.
              </p>
            )}
            {recoveryCount > 0 && (
              <ItemList
                items={activeRecoveryKeys.map((recoveryKey) => ({
                  key: recoveryKey.recovery_key_id,
                  icon: <LifeBuoy />,
                  title: recoveryKey.label || "Recovery key",
                  description: `Last used ${formatDate(recoveryKey.last_used_at)} · Added ${formatDate(recoveryKey.created_at)}`,
                  action: (
                    <Button
                      variant="secondary"
                      size="compact"
                      loading={recoveryActionLoading === recoveryKey.recovery_key_id}
                      onClick={() =>
                        confirmThen(
                          {
                            title: "Revoke this recovery key?",
                            description:
                              "This copy will stop working immediately. Make sure you have another way to open encrypted apps.",
                            confirmLabel: "Revoke key",
                          },
                          () => revokeRecoveryKey(recoveryKey.recovery_key_id)
                        )
                      }
                    >
                      Revoke
                    </Button>
                  ),
                }))}
              />
            )}
          </Section>
        );
      case "devices":
        return (
          <>
            <Section
              title="Trusted Browsers"
              description="Trusted browsers can unlock encrypted apps and approve new browsers. Revoking trust leaves that browser signed in. To end its session, use Where you’re signed in."
              actions={
                currentDevice ? (
                  <Badge tone="success">This browser is trusted</Badge>
                ) : (
                  <Button
                    onClick={() => trustCurrentDevice()}
                    loading={trustDeviceLoading}
                    disabled={!unlockPolicy.allowTrustedDeviceApproval}
                  >
                    Trust this browser
                  </Button>
                )
              }
            >
              {!unlockPolicy.allowTrustedDeviceApproval ? (
                <Alert tone="warning">Your organization turned off trusted browser approval.</Alert>
              ) : null}
              {trustedDeviceMessage && <Alert tone="success">{trustedDeviceMessage}</Alert>}
              {activeTrustedDevices.length > 0 ? (
                <ItemList
                  items={activeTrustedDevices.map((device) => ({
                    key: device.device_id,
                    icon: <Laptop />,
                    title:
                      device.device_id === currentDevice?.device_id
                        ? "This browser"
                        : device.label && device.label !== "This browser"
                          ? device.label
                          : "Trusted browser",
                    description: [
                      `Added ${formatDate(device.created_at)}`,
                      `Last used ${formatDate(device.last_used_at)}`,
                    ]
                      .filter(Boolean)
                      .join(" · "),
                    action: (
                      <Button
                        variant="secondary"
                        size="compact"
                        loading={deviceActionLoading === device.device_id}
                        onClick={() =>
                          confirmThen(
                            {
                              title: `Stop trusting ${device.label === "This browser" ? "this browser" : device.label || "this browser"}?`,
                              description:
                                "This browser loses trusted unlock and approval. Use Where you’re signed in to also end its current session.",
                              confirmLabel: "Revoke browser",
                            },
                            () => revokeTrustedDevice(device.device_id)
                          )
                        }
                      >
                        Revoke
                      </Button>
                    ),
                  }))}
                />
              ) : (
                <EmptyState title="No trusted browsers yet" />
              )}
            </Section>
            <Section
              title="Pending Device Approvals"
              description="Approve a request only if the new browser shows the same code."
              actions={
                <Button
                  variant="secondary"
                  onClick={refreshDeviceApprovals}
                  disabled={!!deviceActionLoading}
                >
                  Refresh approvals
                </Button>
              }
            >
              {pendingApprovals.length > 0 &&
                !currentDevice &&
                unlockPolicy.allowTrustedDeviceApproval && (
                  <Alert>
                    Trust this browser to approve requests. Only do this on a device you control.
                  </Alert>
                )}
              {pendingApprovals.length > 0 ? (
                <ItemList
                  items={pendingApprovals.map((approval) => ({
                    key: approval.request_id,
                    title: `Code ${approval.verification_code || "shown on the new browser"}`,
                    description: `${approval.client_id || "New browser"} · Expires ${formatDate(approval.expires_at)}`,
                    action: (
                      <div className={styles.actions}>
                        <Button
                          variant="secondary"
                          size="compact"
                          onClick={() => denyApproval(approval.request_id)}
                          disabled={deviceActionLoading === approval.request_id}
                        >
                          Deny
                        </Button>
                        <Button
                          size="compact"
                          onClick={() => approveApproval(approval)}
                          loading={deviceActionLoading === approval.request_id}
                          disabled={!currentDevice || !unlockPolicy.allowTrustedDeviceApproval}
                        >
                          {currentDevice && sessionData.keyState !== "unlocked"
                            ? "Unlock to approve"
                            : "Approve"}
                        </Button>
                      </div>
                    ),
                  }))}
                />
              ) : (
                <EmptyState title="No approvals are waiting" />
              )}
            </Section>
          </>
        );
      case "mfa":
        return (
          <Section
            title="Two-Factor Authentication"
            description="Ask for a code from an authenticator app when you sign in."
            actions={
              provisioningUri ? null : (
                <Button variant={status?.enabled ? "secondary" : "primary"} onClick={doResetup}>
                  {status?.enabled ? "Replace authenticator app" : "Set up two-factor"}
                </Button>
              )
            }
          >
            {backupCodes && backupCodes.length > 0 ? (
              <>
                <Alert tone="success" title="Save your backup codes">
                  Each code works once if you lose your authenticator.
                </Alert>
                <BackupCodes codes={backupCodes} />
              </>
            ) : provisioningUri && secret ? (
              <Form
                className={styles.setup}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (code.length === 6) void doSetupVerify();
                }}
              >
                <AuthenticatorSetup provisioningUri={provisioningUri} secret={secret} />
                <Field label="Enter the 6-digit code to verify" required>
                  <CodeInput
                    value={code}
                    onChange={(event) =>
                      setCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 6))
                    }
                    placeholder="123456"
                  />
                </Field>
                <Button type="submit" fullWidth disabled={code.length !== 6}>
                  Verify
                </Button>
              </Form>
            ) : status?.enabled && status.verified ? (
              <DetailList
                items={[
                  { label: "Status", value: <Badge tone="success">Enabled</Badge> },
                  { label: "Last used", value: formatDate(status.last_used_at) },
                  ...(typeof status.backup_codes_remaining === "number"
                    ? [{ label: "Backup codes left", value: status.backup_codes_remaining }]
                    : []),
                ]}
              />
            ) : (
              <EmptyState title="Two-factor is off" />
            )}
          </Section>
        );
      case "advanced":
        return (
          <Section
            title="Advanced Key Records"
            description="The encrypted records behind each way of unlocking your apps. Most people never need these."
          >
            {activeEnvelopes.length > 0 ? (
              <ItemList
                items={activeEnvelopes.map((envelope) => ({
                  key: envelope.envelope_id,
                  title: envelope.label || envelope.type,
                  description: `${envelope.type} · ${envelope.wrapping_alg}`,
                  action: (
                    <Button
                      variant="secondary"
                      size="compact"
                      onClick={() =>
                        confirmThen(
                          {
                            title: `Revoke ${envelope.label || envelope.type}?`,
                            description:
                              envelope.type === "passkey_prf"
                                ? "This passkey will still sign you in. To use it for encrypted app access again, set up unlock in Passkeys."
                                : "This way of unlocking stops working. If it is your last one, you lose access to your encrypted data.",
                            confirmLabel: "Revoke record",
                          },
                          () => revokeEnvelope(envelope.envelope_id)
                        )
                      }
                    >
                      Revoke
                    </Button>
                  ),
                }))}
              />
            ) : (
              <EmptyState title="No key records yet" />
            )}
          </Section>
        );
      default:
        return (
          <Section
            title="Security overview"
            description="Review how you sign in, where you’re signed in, and how you can access encrypted apps."
          >
            {needsAction.length > 0 && (
              <>
                <h3 className={styles.heading}>Worth setting up</h3>
                <ItemList items={overviewItems(needsAction)} />
              </>
            )}
            {needsAction.length > 0 && <h3 className={styles.heading}>Account protections</h3>}
            <ItemList items={overviewItems(upToDate)} />
          </Section>
        );
    }
  };

  return (
    <>
      {error && <Alert tone="danger">{error}</Alert>}
      <SectionNav
        label="Security settings sections"
        value={activeSection}
        onValueChange={setActiveSection}
        items={[
          {
            value: "overview" as SecuritySection,
            label: "Overview",
            icon: <ListChecks aria-hidden="true" />,
          },
          ...securityRows.map((row) => ({
            value: row.id,
            label: row.label,
            icon: <row.Icon aria-hidden="true" />,
          })),
        ]}
      >
        {renderSection()}
      </SectionNav>
      {recoverySetup && (
        <RecoveryKeySetup
          replacing={recoveryCount > 0}
          onCancel={() => setRecoverySetup(false)}
          onSave={createRecoveryKey}
        />
      )}
      <Dialog
        open={deviceUnlock !== null}
        onOpenChange={(open) => {
          if (!open) setDeviceUnlock(null);
        }}
        title="Unlock this browser"
        description={
          deviceUnlock === "trust"
            ? "You’re signed in. Unlock your keys to trust this browser and let it approve other browsers. Only continue on a device you control."
            : deviceUnlock === "recovery"
              ? "You’re signed in. Unlock your encrypted apps here to set up a recovery key."
              : "Unlock your encryption keys, then check the code before approving the other browser."
        }
      >
        {deviceUnlock && (
          <KeyUnlockFlow
            sub={sessionData.sub}
            email={sessionData.signInEmail || sessionData.email}
            policy={unlockPolicy}
            deviceAction={deviceUnlock}
            onCancel={() => setDeviceUnlock(null)}
            onUnlocked={async (ark) => {
              setDeviceUnlock(null);
              if (deviceUnlock === "trust") await trustCurrentDevice(ark);
              else {
                onUnlocked();
                if (deviceUnlock === "recovery") setRecoverySetup(true);
              }
            }}
          />
        )}
      </Dialog>
      <Dialog
        open={passkeyEditor !== null}
        onOpenChange={(open) => {
          if (!open && !passkeyActionLoading) setPasskeyEditor(null);
        }}
        title={passkeyEditor === "create" ? "Create passkey" : "Rename passkey"}
      >
        <Form
          onSubmit={(event) => {
            event.preventDefault();
            void savePasskey();
          }}
        >
          <Field
            label="Passkey name"
            hint="Choose a name that helps you recognize it, such as Work laptop."
            error={passkeyEditorError}
            required
          >
            <Input
              value={passkeyName}
              onChange={(event) => setPasskeyName(event.target.value)}
              autoComplete="off"
              maxLength={128}
              disabled={!!passkeyActionLoading}
            />
          </Field>
          <ActionBar>
            <Button
              variant="secondary"
              onClick={() => setPasskeyEditor(null)}
              disabled={!!passkeyActionLoading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!passkeyName.trim()}
              loading={passkeyActionLoading === "save"}
            >
              {passkeyEditor === "create" ? "Create passkey" : "Save name"}
            </Button>
          </ActionBar>
        </Form>
      </Dialog>
    </>
  );
}
