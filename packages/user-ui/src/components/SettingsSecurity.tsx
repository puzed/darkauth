import {
  Alert,
  AuthenticatorSetup,
  BackupCodes,
  Badge,
  Button,
  Checkbox,
  CodeInput,
  type ConfirmOptions,
  Copyable,
  DetailList,
  EmptyState,
  Field,
  Form,
  ItemList,
  LoadingState,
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
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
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
import { defaultUnlockPolicy, type UnlockPolicy } from "../services/unlockPolicy";
import {
  createPasskeyCredential,
  derivePasskeyPrfWrapKey,
  getPasskeyPrfResult,
  passkeyPrfEnabled,
  serializeRegistrationResponse,
} from "../services/webauthn";
import { loadArkFromAvailableLocalUnlocks } from "./KeyUnlockPanel";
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
}: {
  sessionData: {
    sub: string;
    email?: string;
    keyState?: "locked" | "unlocked" | "setup_required";
  };
  previewData?: SettingsSecurityPreviewData;
}) {
  const [loading, setLoading] = useState(!previewData);
  const [error, setError] = useState<string | null>(null);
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
  const [trustDeviceLoading, setTrustDeviceLoading] = useState(false);
  const [trustedDeviceMessage, setTrustedDeviceMessage] = useState<string | null>(null);
  const [recoveryKeys, setRecoveryKeys] = useState<RecoveryKeyResponse[]>(
    previewData?.recoveryKeys || []
  );
  const [recoverySecret, setRecoverySecret] = useState<string | null>(null);
  const [recoverySecretSaved, setRecoverySecretSaved] = useState(false);
  const [recoveryActionLoading, setRecoveryActionLoading] = useState<string | null>(null);
  const [passkeyActionLoading, setPasskeyActionLoading] = useState(false);
  const [passkeyRevokeLoading, setPasskeyRevokeLoading] = useState<string | null>(null);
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
    conditionalMediation: boolean | null;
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
        api.getKeybag().catch(() => null),
        api.getTrustedDevices(),
        api.getDeviceApprovals(),
        api.getRecoveryKeys().catch(() => []),
        api.getWebAuthnCredentials().catch(() => []),
        api.getUnlockPolicy().catch(() => defaultUnlockPolicy),
        api.getConnectedIdentities().catch(() => []),
        sessionData.email ? api.getFederationRoute(sessionData.email).catch(() => null) : null,
        api.getSignIns().catch(() => []),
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
    const credentialApi = window.PublicKeyCredential as
      | (typeof PublicKeyCredential & {
          isConditionalMediationAvailable?: () => Promise<boolean>;
        })
      | undefined;
    const webauthn =
      typeof credentialApi !== "undefined" && typeof navigator.credentials?.create === "function";
    if (!webauthn) {
      setPasskeyCompatibility({
        webauthn: false,
        platformAuthenticator: null,
        conditionalMediation: null,
      });
      return;
    }
    Promise.all([
      credentialApi.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false) ??
        Promise.resolve(false),
      credentialApi.isConditionalMediationAvailable?.().catch(() => false) ??
        Promise.resolve(false),
    ]).then(([platformAuthenticator, conditionalMediation]) => {
      setPasskeyCompatibility({
        webauthn: true,
        platformAuthenticator,
        conditionalMediation,
      });
    });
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
      setKeybag(await api.getKeybag());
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

  const getOrCreateAccountKeyId = async () => {
    const keys = keybag ?? (await api.getKeybag());
    const active = keys.account_keys.find((key) => key.status === "active");
    if (active) return active.key_id;
    const accountKey = await api.createAccountKey({ version: "v2" });
    return accountKey.key_id;
  };

  const getUnlockedArk = async () => loadArkFromAvailableLocalUnlocks(sessionData.sub);

  const registerPasskey = async () => {
    let ark: Uint8Array | null = null;
    let prfResult: Uint8Array | null = null;
    let wrapKey: Uint8Array | null = null;
    let wrappedKey: Uint8Array | null = null;
    try {
      setPasskeyActionLoading(true);
      setPasskeyMessage(null);
      setError(null);
      const start = await api.webAuthnRegisterStart();
      const credential = await createPasskeyCredential(start.public_key);
      const finish = await api.webAuthnRegisterFinish({
        challengeId: start.challenge_id,
        response: serializeRegistrationResponse(credential),
        label: "Passkey",
      });
      prfResult = getPasskeyPrfResult(credential);
      const credentialId = finish.credential.credential_id;
      if (
        finish.credential.prf_supported &&
        passkeyPrfEnabled(credential) &&
        prfResult &&
        unlockPolicy.allowPasskeyPrfEnvelope
      ) {
        ark = await getUnlockedArk();
        if (ark) {
          const keyId = await getOrCreateAccountKeyId();
          const envelopeId = `env_${crypto.randomUUID()}`;
          const wrappingAlg = "WebAuthn-PRF-HKDF-SHA256+A256GCM/v2";
          const aad = cryptoService.envelopeAad({
            sub: sessionData.sub,
            keyId,
            envelopeId,
            type: "passkey_prf",
            wrappingAlg,
          });
          wrapKey = await derivePasskeyPrfWrapKey({
            prfResult,
            sub: sessionData.sub,
            credentialId,
          });
          wrappedKey = await cryptoService.wrapKeyMaterial(ark, wrapKey, aad);
          const prfSalt = start.public_key.extensions
            ? String(
                (
                  start.public_key.extensions as {
                    prf?: { eval?: { first?: string } };
                  }
                ).prf?.eval?.first || ""
              )
            : "";
          if (!prfSalt) {
            throw new Error("Passkey PRF setup did not include a server salt.");
          }
          await api.createPasskeyPrfEnvelope({
            credentialId,
            keyId,
            envelopeId,
            label: "Passkey",
            wrappingAlg,
            wrappedKey: toBase64Url(wrappedKey),
            aad: toBase64Url(aad),
            prfSalt,
            prfResultConfirmed: true,
            metadata: { version: "v2" },
          });
          setPasskeyMessage("Passkey registered for sign-in and encryption unlock.");
        } else {
          setPasskeyMessage(
            "Passkey registered for sign-in. Unlock this browser to add key unlock."
          );
        }
      } else if (!unlockPolicy.allowPasskeyPrfEnvelope && prfResult) {
        setPasskeyMessage(
          "Passkey registered for sign-in. Your organization disabled passkey encryption unlock."
        );
      } else {
        setPasskeyMessage(
          "Passkey registered for sign-in. This authenticator did not return PRF unlock material."
        );
      }
      const [keysAfterRegister, passkeysAfterRegister] = await Promise.all([
        api.getKeybag().catch(() => null),
        api.getWebAuthnCredentials().catch(() => []),
      ]);
      setKeybag(keysAfterRegister);
      setPasskeys(passkeysAfterRegister);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to register passkey");
    } finally {
      const arraysToClear = [ark, prfResult, wrapKey, wrappedKey].filter(
        (value): value is Uint8Array => value instanceof Uint8Array
      );
      if (arraysToClear.length > 0) {
        cryptoService.clearSensitiveData(...arraysToClear);
      }
      setPasskeyActionLoading(false);
    }
  };

  const revokePasskey = async (credentialId: string) => {
    try {
      setPasskeyRevokeLoading(credentialId);
      setPasskeyMessage(null);
      setError(null);
      await api.revokeWebAuthnCredential(credentialId);
      const [keysAfterRevoke, passkeysAfterRevoke] = await Promise.all([
        api.getKeybag().catch(() => null),
        api.getWebAuthnCredentials().catch(() => []),
      ]);
      setKeybag(keysAfterRevoke);
      setPasskeys(passkeysAfterRevoke);
      setPasskeyMessage("Passkey revoked.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to revoke passkey");
    } finally {
      setPasskeyRevokeLoading(null);
    }
  };

  const createRecoveryKey = async () => {
    let ark: Uint8Array | null = null;
    let secretBytes: Uint8Array | null = null;
    let recoveryWrapKey: Uint8Array | null = null;
    let verifier: Uint8Array | null = null;
    let wrappedKey: Uint8Array | null = null;
    try {
      setRecoveryActionLoading("create");
      setRecoverySecret(null);
      setRecoverySecretSaved(false);
      setError(null);
      ark = await getUnlockedArk();
      if (!ark) {
        throw new Error("Unlock this browser before creating a recovery key.");
      }
      const keyId = await getOrCreateAccountKeyId();
      secretBytes = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(32)));
      const secret = toBase64Url(secretBytes);
      recoveryWrapKey = await cryptoService.deriveRecoveryKeyMaterial(secretBytes, sessionData.sub);
      verifier = await cryptoService.deriveRecoveryVerifier(secretBytes);
      const recoveryKeyId = `rk_${crypto.randomUUID()}`;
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
      await api.createRecoveryKey({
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
      });
      setRecoverySecret(secret);
      const [keysAfterCreate, recoveryAfterCreate] = await Promise.all([
        api.getKeybag(),
        api.getRecoveryKeys(),
      ]);
      setKeybag(keysAfterCreate);
      setRecoveryKeys(recoveryAfterCreate);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create recovery key");
    } finally {
      const arraysToClear = [ark, secretBytes, recoveryWrapKey, verifier, wrappedKey].filter(
        (value): value is Uint8Array => value instanceof Uint8Array
      );
      if (arraysToClear.length > 0) {
        cryptoService.clearSensitiveData(...arraysToClear);
      }
      setRecoveryActionLoading(null);
    }
  };

  const revokeRecoveryKey = async (recoveryKeyId: string) => {
    try {
      setRecoveryActionLoading(recoveryKeyId);
      setError(null);
      await api.revokeRecoveryKey(recoveryKeyId);
      const [keysAfterRevoke, recoveryAfterRevoke] = await Promise.all([
        api.getKeybag(),
        api.getRecoveryKeys(),
      ]);
      setKeybag(keysAfterRevoke);
      setRecoveryKeys(recoveryAfterRevoke);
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

  const trustCurrentDevice = async () => {
    if (!unlockPolicy.allowTrustedDeviceApproval) {
      setError("Trusted-device approval is disabled by your organization policy.");
      return;
    }
    let ark: Uint8Array | null = null;
    let wrappedKey: Uint8Array | null = null;
    let handle: string | null = null;
    try {
      setTrustDeviceLoading(true);
      setError(null);
      setTrustedDeviceMessage(null);
      ark = await getUnlockedArk();
      if (!ark) {
        throw new Error("Unlock this browser before trusting this device.");
      }
      const keyId = await getOrCreateAccountKeyId();
      const localKey = await deviceKeyStore.createKeyHandle(sessionData.sub);
      handle = localKey.handle;
      const envelopeId = `env_${crypto.randomUUID()}`;
      const wrappingAlg = "DarkAuth-DeviceLocal-AESGCM/v2";
      const aad = cryptoService.envelopeAad({
        sub: sessionData.sub,
        keyId,
        envelopeId,
        type: "trusted_device",
        wrappingAlg,
      });
      wrappedKey = await cryptoService.wrapKeyMaterialWithAesKey(ark, localKey.key, aad);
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
        publicKeyJwk: localKey.approvalPublicJwk,
        keyHandle: handle,
        envelopeId,
      });
      const [keysAfterTrust, devicesAfterTrust] = await Promise.all([
        api.getKeybag(),
        api.getTrustedDevices(),
      ]);
      setKeybag(keysAfterTrust);
      setTrustedDevices(devicesAfterTrust);
      setTrustedDeviceMessage("This browser is trusted for encrypted key approvals.");
    } catch (e) {
      if (handle) {
        await deviceKeyStore.deleteKey(handle).catch(() => {});
      }
      setError(e instanceof Error ? e.message : "Failed to trust this device");
    } finally {
      const arraysToClear = [ark, wrappedKey].filter(
        (value): value is Uint8Array => value instanceof Uint8Array
      );
      if (arraysToClear.length > 0) {
        cryptoService.clearSensitiveData(...arraysToClear);
      }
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
    const approvingDevice = trustedDevices.find(
      (device) => !device.revoked_at && (device.public_jwk || device.public_key_jwk)?.kty === "EC"
    );
    if (!approvingDevice) {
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
        throw new Error("Unlock this browser before approving another device.");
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
  const recoveryEnvelopes = activeEnvelopes.filter((envelope) => envelope.type === "recovery");
  const activeRecoveryKeys = recoveryKeys.filter((key) => !key.revoked_at);
  const passwordEnvelopeCount = activeEnvelopes.filter(
    (envelope) => envelope.type === "password"
  ).length;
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
    state: string;
    tone: "success" | "warning" | "neutral";
    Icon: LucideIcon;
  }> = [
    {
      id: "signin",
      label: "Sign-in",
      detail: "Password, SSO, and connected identities",
      state: connectedIdentityCount || enterpriseSsoRoute ? "Configured" : "Password",
      tone: "success",
      Icon: LockKeyhole,
    },
    {
      id: "sessions",
      label: "Where you're signed in",
      detail: "Browsers signed in to this account",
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
      detail: "Control how this browser unlocks zero-knowledge app keys",
      state: sessionData.keyState === "unlocked" ? "Ready" : "Locked",
      tone: sessionData.keyState === "unlocked" ? "success" : "warning",
      Icon: KeyRound,
    },
    {
      id: "devices",
      label: "Trusted browsers",
      detail: "Approve encrypted access on a new browser",
      state: activeTrustedDevices.length ? `${activeTrustedDevices.length} trusted` : "Not set",
      tone: activeTrustedDevices.length ? "success" : "warning",
      Icon: Laptop,
    },
    {
      id: "recovery",
      label: "Recovery",
      detail: "Recover encrypted access when other methods are unavailable",
      state: activeRecoveryKeys.length || recoveryEnvelopes.length ? "Ready" : "Not set",
      tone: activeRecoveryKeys.length || recoveryEnvelopes.length ? "success" : "warning",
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
          <Badge tone={row.tone}>{row.state}</Badge>
          <Button
            variant="secondary"
            size="compact"
            aria-label={`Manage ${row.label}`}
            onClick={() => setActiveSection(row.id)}
          >
            Manage
          </Button>
        </div>
      ),
    }));

  if (loading) return <LoadingState label="Loading security settings" />;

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
                  description: sessionData.email
                    ? `Enabled for ${sessionData.email}.`
                    : "Available when this account has a DarkAuth email identity.",
                  action: managePassword,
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
            description="Signing out a browser ends its session and locks its encrypted app access."
            actions={
              <Button
                variant="secondary"
                onClick={() => revokeSignIn(null)}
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
                      onClick={() => revokeSignIn(signIn.id)}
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
            description="Sign in with your fingerprint, face or a security key. A passkey that supports passkey unlock can open encrypted apps too."
            actions={
              <Button
                onClick={registerPasskey}
                loading={passkeyActionLoading}
                disabled={!passkeyCompatibility?.webauthn}
              >
                {passkeyActionLoading ? "Creating..." : "Create passkey"}
              </Button>
            }
          >
            {passkeyMessage && <Alert>{passkeyMessage}</Alert>}
            {activePasskeys.length > 0 ? (
              <ItemList
                items={activePasskeys.map((passkey) => ({
                  key: passkey.credential_id,
                  icon: <Fingerprint />,
                  title: passkey.label || "Passkey",
                  description: [
                    passkey.can_unlock
                      ? "Signs you in and unlocks encrypted apps"
                      : "Signs you in only",
                    `Last used ${formatDate(passkey.last_used_at)}`,
                    `Added ${formatDate(passkey.created_at)}`,
                  ].join(" · "),
                  action: (
                    <Button
                      variant="secondary"
                      size="compact"
                      loading={passkeyRevokeLoading === passkey.credential_id}
                      onClick={() =>
                        confirmThen(
                          {
                            title: `Remove ${passkey.label || "this passkey"}?`,
                            description: "You can no longer sign in with it.",
                            confirmLabel: "Remove passkey",
                          },
                          () => revokePasskey(passkey.credential_id)
                        )
                      }
                    >
                      Remove
                    </Button>
                  ),
                }))}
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
                Unlock support is confirmed when you create the passkey. Without it, use your
                password, a recovery key or a trusted browser to open encrypted apps.
              </p>
              {!unlockPolicy.allowPasskeyPrfEnvelope && (
                <p>Your organization allows passkey sign-in but not passkey unlock.</p>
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
                  description: passwordEnvelopeCount
                    ? "Your password can unlock encrypted app access."
                    : "Your password cannot unlock encrypted app access yet.",
                  action: managePassword,
                },
                ...(
                  [
                    ["passkeys", "Passkey unlock", unlockPasskeys.length, "passkey"],
                    ["devices", "Trusted browsers", activeTrustedDevices.length, "browser"],
                    [
                      "recovery",
                      "Recovery keys",
                      activeRecoveryKeys.length || recoveryEnvelopes.length,
                      "recovery key",
                    ],
                  ] as const
                ).map(([section, title, count, noun]) => ({
                  key: section,
                  title,
                  description: count ? `${count} ${noun}${count === 1 ? "" : "s"}` : "Not set up",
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
            description="A recovery key opens your encrypted apps if you lose every other way in. Keep it somewhere safe."
            actions={
              <Button onClick={createRecoveryKey} loading={recoveryActionLoading === "create"}>
                {activeRecoveryKeys.length > 0 ? "Rotate recovery key" : "Create recovery key"}
              </Button>
            }
          >
            {recoverySecret && (
              <Alert tone="warning" title="Save this recovery key now. It will not be shown again.">
                <div className={styles.stack}>
                  <Copyable value={recoverySecret} label="recovery key" />
                  <Checkbox
                    label="I saved this recovery key somewhere safe."
                    checked={recoverySecretSaved}
                    onCheckedChange={setRecoverySecretSaved}
                  />
                  <div>
                    <Button
                      variant="secondary"
                      disabled={!recoverySecretSaved}
                      onClick={() => setRecoverySecret(null)}
                    >
                      Done
                    </Button>
                  </div>
                </div>
              </Alert>
            )}
            {activeRecoveryKeys.length > 0 ? (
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
                            description: "The saved key stops working.",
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
            ) : (
              <EmptyState
                title={
                  recoveryEnvelopes.length > 0
                    ? "A recovery key is registered for this account"
                    : "No recovery key yet"
                }
              />
            )}
          </Section>
        );
      case "devices":
        return (
          <>
            <Section
              title="Trusted Browsers"
              description="A trusted browser can approve encrypted app access for a new one."
              actions={
                <Button
                  onClick={trustCurrentDevice}
                  loading={trustDeviceLoading}
                  disabled={
                    sessionData.keyState !== "unlocked" || !unlockPolicy.allowTrustedDeviceApproval
                  }
                >
                  {trustDeviceLoading ? "Trusting..." : "Trust this browser"}
                </Button>
              }
            >
              {!unlockPolicy.allowTrustedDeviceApproval ? (
                <Alert tone="warning">Your organization turned off trusted browser approval.</Alert>
              ) : sessionData.keyState !== "unlocked" ? (
                <Alert tone="warning">Unlock encryption keys before trusting this browser.</Alert>
              ) : null}
              {trustedDeviceMessage && <Alert tone="success">{trustedDeviceMessage}</Alert>}
              {activeTrustedDevices.length > 0 ? (
                <ItemList
                  items={activeTrustedDevices.map((device) => ({
                    key: device.device_id,
                    icon: <Laptop />,
                    title: device.label || "Trusted browser",
                    description: `Last used ${formatDate(device.last_used_at)} · Added ${formatDate(device.created_at)}`,
                    action: (
                      <Button
                        variant="secondary"
                        size="compact"
                        loading={deviceActionLoading === device.device_id}
                        onClick={() =>
                          confirmThen(
                            {
                              title: `Stop trusting ${device.label || "this browser"}?`,
                              description: "It can no longer approve encrypted app access.",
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
                        >
                          Approve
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
                              "This way of unlocking stops working. If it is your last one, you lose access to your encrypted data.",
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
          <Section title="Security overview">
            {needsAction.length > 0 && (
              <>
                <h3 className={styles.heading}>Worth setting up</h3>
                <ItemList items={overviewItems(needsAction)} />
              </>
            )}
            {needsAction.length > 0 && <h3 className={styles.heading}>Everything else</h3>}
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
    </>
  );
}
