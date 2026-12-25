import { Alert, Button, cx, ItemList, LoadingState, RadioCards } from "@DarkAuth/ui";
import { Building2, Check, KeyRound, Mail, User } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useBranding } from "../hooks/useBranding";
import { loadArkFromAvailableLocalUnlocks, withPasswordProof } from "../services/accountUnlock";
import apiService, { type UserOrganization } from "../services/api";
import cryptoService, { fromBase64Url, sha256Base64Url, toBase64Url } from "../services/crypto";
import { logger } from "../services/logger";
import { resolveAccountKeyId } from "../services/sessionUnlock";
import { defaultUnlockPolicy, type UnlockPolicy } from "../services/unlockPolicy";
import AuthFrame from "./AuthFrame";
import styles from "./Authorize.module.css";
import { KeyUnlockFlow } from "./KeyUnlockPanel";
import SignedInAs from "./SignedInAs";

interface ScopeInfo {
  scope: string;
  description: string;
  textKey?: string;
}

const SCOPE_DESCRIPTIONS: Record<string, ScopeInfo> = {
  openid: {
    scope: "openid",
    description: "Authenticate you",
    textKey: "scopeOpenid",
  },
  profile: {
    scope: "profile",
    description: "Access your profile information",
    textKey: "scopeProfile",
  },
  email: {
    scope: "email",
    description: "Access your email address",
    textKey: "scopeEmail",
  },
  offline_access: {
    scope: "offline_access",
    description: "Maintain access when you are offline",
    textKey: "scopeOffline",
  },
};

interface AuthorizeProps {
  authRequest: {
    requestId: string;
    clientName: string;
    scopes: string[];
    scopeDescriptions?: Record<string, string>;
    hasZk: boolean;
    keyDeliveryVersion?: "v1-drk" | "v2";
    deliveredKeyKind?: "root_key" | "client_app_key";
    clientKeyScope?: "account" | "organization";
    requireOrganizationSelection?: boolean;
    clientId?: string;
    redirectUri?: string;
    state?: string;
    zkPub?: string;
    organizationId?: string;
    autoFinalize?: boolean;
    prompt?: string;
    unlockPolicy?: UnlockPolicy;
  };
  sessionData: {
    sub: string;
    name?: string;
    email?: string;
    signInEmail?: string | null;
    organizationId?: string;
    organizationSlug?: string;
    keyState?: "locked" | "unlocked" | "setup_required";
  };
  onLogout: () => void;
  onRecoverWithOldPassword?: () => void;
  previewData?: {
    organizations?: UserOrganization[];
    organizationsLoading?: boolean;
    trustedDeviceCount?: number;
    hasZkDeliveryScope?: boolean;
  };
}

const scopeIcons: Record<string, ReactNode> = {
  profile: <User />,
  email: <Mail />,
};

export default function Authorize({
  authRequest,
  sessionData,
  onLogout,
  onRecoverWithOldPassword: _onRecoverWithOldPassword,
  previewData,
}: AuthorizeProps) {
  const branding = useBranding();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlockVisible, setUnlockVisible] = useState(false);
  const [keyUnlocked, setKeyUnlocked] = useState(sessionData.keyState === "unlocked");
  const [organizations, setOrganizations] = useState<UserOrganization[]>(
    previewData?.organizations || []
  );
  const [organizationsLoading, setOrganizationsLoading] = useState(
    previewData?.organizationsLoading ?? !previewData
  );
  const [unlockPolicy, setUnlockPolicy] = useState<UnlockPolicy | null>(
    previewData
      ? (authRequest.unlockPolicy ?? defaultUnlockPolicy)
      : (authRequest.unlockPolicy ?? null)
  );
  const [policyError, setPolicyError] = useState(false);
  const autoFinalizeStartedRef = useRef(false);
  const [autoFinalizing, setAutoFinalizing] = useState(!!authRequest.autoFinalize && !previewData);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState(
    authRequest.organizationId || sessionData.organizationId || ""
  );
  const permissionsId = useId();
  const unlockId = useId();
  const appName = authRequest.clientName || "Application";
  const explicitOrganizationId = authRequest.organizationId || "";
  const sessionOrganizationId = sessionData.organizationId || "";
  const requireOrganizationSelection = authRequest.requireOrganizationSelection !== false;
  const hasZkDeliveryScope =
    previewData?.hasZkDeliveryScope ??
    (authRequest.hasZk && new URL(window.location.href).searchParams.has("zk_pub"));
  const activeOrganizations = organizations.filter((organization) =>
    organization.status ? organization.status === "active" : true
  );
  const selectedOrganization = activeOrganizations.find(
    (organization) => organization.organizationId === selectedOrganizationId
  );
  const noActiveOrganizations =
    requireOrganizationSelection && !organizationsLoading && activeOrganizations.length === 0;
  const selectedOrganizationLocked = !!explicitOrganizationId;
  const showOrganizationSummary =
    requireOrganizationSelection &&
    (activeOrganizations.length === 1 || selectedOrganizationLocked);
  const keyLockedForZk = authRequest.hasZk && !keyUnlocked;
  useEffect(() => {
    if (previewData) {
      const nextOrganizations = previewData.organizations || [];
      const nextActiveOrganizations = nextOrganizations.filter((organization) =>
        organization.status ? organization.status === "active" : true
      );
      setOrganizations(nextOrganizations);
      setOrganizationsLoading(previewData.organizationsLoading ?? false);
      setUnlockPolicy(authRequest.unlockPolicy || defaultUnlockPolicy);
      setError(null);
      setUnlockVisible(false);
      setSelectedOrganizationId(() => {
        if (!requireOrganizationSelection) return "";
        if (
          explicitOrganizationId &&
          nextActiveOrganizations.some((org) => org.organizationId === explicitOrganizationId)
        ) {
          return explicitOrganizationId;
        }
        if (
          sessionOrganizationId &&
          nextActiveOrganizations.some((org) => org.organizationId === sessionOrganizationId)
        ) {
          return sessionOrganizationId;
        }
        return nextActiveOrganizations.length === 1
          ? nextActiveOrganizations[0].organizationId
          : "";
      });
      return;
    }
    if (!requireOrganizationSelection) {
      setOrganizations([]);
      setOrganizationsLoading(false);
      setSelectedOrganizationId("");
      return;
    }
    let cancelled = false;
    setOrganizationsLoading(true);
    apiService
      .getOrganizations()
      .then((response) => {
        if (cancelled) return;
        const nextOrganizations = response.organizations || [];
        setOrganizations(nextOrganizations);
        const nextActiveOrganizations = nextOrganizations.filter((organization) =>
          organization.status ? organization.status === "active" : true
        );
        setSelectedOrganizationId((current) => {
          if (explicitOrganizationId) return explicitOrganizationId;
          if (current && nextActiveOrganizations.some((org) => org.organizationId === current)) {
            return current;
          }
          if (
            sessionOrganizationId &&
            nextActiveOrganizations.some((org) => org.organizationId === sessionOrganizationId)
          ) {
            return sessionOrganizationId;
          }
          return nextActiveOrganizations.length === 1
            ? nextActiveOrganizations[0].organizationId
            : "";
        });
      })
      .catch((error) => {
        logger.warn(error, "Failed to load organizations for authorization");
        if (!cancelled) {
          setError("Unable to load your organizations. Please try again.");
        }
      })
      .finally(() => {
        if (!cancelled) setOrganizationsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    authRequest.unlockPolicy,
    explicitOrganizationId,
    previewData,
    requireOrganizationSelection,
    sessionOrganizationId,
  ]);

  useEffect(() => {
    if (previewData || !authRequest.hasZk) return;
    let cancelled = false;
    apiService
      .getUnlockPolicy()
      .then((policy) => {
        if (!cancelled) setUnlockPolicy(policy);
      })
      .catch(() => {
        if (!cancelled && !authRequest.unlockPolicy) setPolicyError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [authRequest.hasZk, authRequest.unlockPolicy, previewData]);

  const getScopeInfo = (scope: string): ScopeInfo => {
    const info = SCOPE_DESCRIPTIONS[scope];
    if (info) {
      const customDescription = authRequest.scopeDescriptions?.[scope];
      return {
        ...info,
        description:
          customDescription ||
          (info.textKey ? branding.getText(info.textKey, info.description) : info.description),
      };
    }
    const customDescription = authRequest.scopeDescriptions?.[scope];
    return {
      scope,
      description: customDescription || `Access your ${scope} information`,
    };
  };

  const interpolateText = (text: string, values: Record<string, string>) => {
    return text.replace(/\{(\w+)\}/g, (match, key) => values[key] || match);
  };

  const authorizeTitle = interpolateText(branding.getText("authorizeTitle", "Continue to {app}"), {
    app: appName,
  });
  const authorizeDescription = interpolateText(
    branding.getText("authorizeDescription", "Review what this app can access before continuing."),
    { app: appName }
  );
  const signedInAs = branding.getText("signedInAs", "Signed in as");

  const expiredRequestMessage = `This sign-in request expired. Return to ${appName} and try again.`;

  const silentRequest = new Set((authRequest.prompt || "").split(/\s+/).filter(Boolean)).has(
    "none"
  );

  const returnRequestToApp = async (
    error: "invalid_request" | "interaction_required" | "consent_required" | "login_required"
  ) => {
    const url = new URL(window.location.href);
    const clientId = url.searchParams.get("client_id") || authRequest.clientId || "";
    const redirectUri = url.searchParams.get("redirect_uri") || "";
    if (!clientId || !redirectUri) return false;
    try {
      const redirectUrl = await apiService.restartExpiredAuthorization({
        clientId,
        redirectUri,
        state: url.searchParams.get("state") || undefined,
        error,
      });
      window.location.href = redirectUrl;
      return true;
    } catch (failure) {
      logger.warn(failure, "Could not return the authorization request to the app");
      return false;
    }
  };

  const submitAuthorization = async (request: {
    approve: boolean;
    automatic?: boolean;
    drkHash?: string;
    zkKeyHash?: string;
  }) => {
    try {
      return await apiService.authorize({
        requestId: authRequest.requestId,
        ...request,
        organizationId: requireOrganizationSelection
          ? selectedOrganizationId || undefined
          : undefined,
      });
    } catch (error) {
      const detail =
        error instanceof Error
          ? `${error.message} ${(error as Error & { description?: string }).description || ""}`
          : "";
      if (/expired|not found/i.test(detail)) throw new Error(expiredRequestMessage);
      throw error;
    }
  };

  const createZkDelivery = async (ark: Uint8Array) => {
    const url = new URL(window.location.href);
    const zkPubParam = url.searchParams.get("zk_pub");
    const clientId = url.searchParams.get("client_id") || "";
    if (!zkPubParam || !clientId) {
      throw new Error("Missing zero-knowledge delivery request");
    }
    const zkPubJwk = JSON.parse(new TextDecoder().decode(fromBase64Url(zkPubParam)));
    const keyDeliveryVersion = authRequest.keyDeliveryVersion === "v1-drk" ? "v1-drk" : "v2";

    if (keyDeliveryVersion === "v1-drk") {
      const jwe = await cryptoService.createDrkJWE(ark, zkPubJwk, sessionData.sub, clientId);
      return {
        fragmentName: "drk_jwe",
        drkHash: await sha256Base64Url(jwe),
        jwe,
      } as const;
    }

    const keyId = await resolveAccountKeyId(sessionData.sub);
    const scopedOrganizationId =
      authRequest.clientKeyScope === "account" || !requireOrganizationSelection
        ? undefined
        : selectedOrganizationId || undefined;
    const cak = await cryptoService.deriveClientAppKey(ark, {
      sub: sessionData.sub,
      keyId,
      clientId,
      organizationId: scopedOrganizationId,
      audience: clientId,
    });
    try {
      const now = Math.floor(Date.now() / 1000);
      const payload = {
        typ: "DarkAuth-Client-Key",
        version: "v2",
        sub: sessionData.sub,
        client_id: clientId,
        aud: clientId,
        ...(scopedOrganizationId ? { org_id: scopedOrganizationId } : {}),
        request_id: authRequest.requestId,
        state_hash: await sha256Base64Url(authRequest.state || ""),
        redirect_uri_hash: await sha256Base64Url(authRequest.redirectUri || ""),
        key_id: keyId,
        key_kind: "client_app_key",
        cak: toBase64Url(cak),
        iat: now,
        exp: now + 120,
      } as const;
      const jwe = await cryptoService.createClientKeyJWE(payload, zkPubJwk);
      return {
        fragmentName: "darkauth_key_jwe",
        zkKeyHash: await sha256Base64Url(jwe),
        jwe,
      } as const;
    } finally {
      cryptoService.clearSensitiveData(cak);
    }
  };

  const finalizeWithZk = async (ark: Uint8Array, automatic = false) => {
    const delivery = await createZkDelivery(ark);
    const authResponse = await submitAuthorization({
      approve: true,
      automatic,
      drkHash: "drkHash" in delivery ? delivery.drkHash : undefined,
      zkKeyHash: "zkKeyHash" in delivery ? delivery.zkKeyHash : undefined,
    });
    const redirectUrl = new URL(authResponse.redirectUrl);
    redirectUrl.hash = `${delivery.fragmentName}=${encodeURIComponent(delivery.jwe)}`;
    window.location.href = redirectUrl.toString();
  };

  const storePasswordEnvelope = async (ark: Uint8Array, wrapKey: Uint8Array) => {
    const accountKey = await apiService.createAccountKey({ version: "v2" });
    const wrappingAlg = "OPAQUE-HKDF-SHA256+A256GCM/v2";
    const envelopeId = `env_${crypto.randomUUID()}`;
    const aad = cryptoService.envelopeAad({
      sub: sessionData.sub,
      keyId: accountKey.key_id,
      envelopeId,
      type: "password",
      wrappingAlg,
    });
    const wrappedArk = await cryptoService.wrapKeyMaterial(ark, wrapKey, aad);
    await apiService.createKeyEnvelope({
      envelopeId,
      keyId: accountKey.key_id,
      type: "password",
      label: "Password",
      wrappingAlg,
      wrappedKey: toBase64Url(wrappedArk),
      aad: toBase64Url(aad),
      metadata: { version: "v2" },
    });
    return accountKey.key_id;
  };

  const showUnlockStep = async () => {
    setKeyUnlocked(false);
    if (silentRequest && (await returnRequestToApp("interaction_required"))) return true;
    setUnlockVisible(true);
    return false;
  };

  const handleAuthorize = async (approve: boolean, auto = false): Promise<boolean> => {
    if (approve && noActiveOrganizations) {
      setError("Your account is not a member of any active organization.");
      return false;
    }
    if (
      approve &&
      requireOrganizationSelection &&
      activeOrganizations.length > 1 &&
      !selectedOrganizationId
    ) {
      setError("Choose which organization to use for this sign-in.");
      return false;
    }
    if (previewData) {
      if (approve && keyLockedForZk) setUnlockVisible(true);
      return false;
    }

    setLoading(true);
    setError(null);

    try {
      if (approve && authRequest.hasZk) {
        const policy = unlockPolicy ?? (await apiService.getUnlockPolicy().catch(() => null));
        if (!unlockPolicy && policy) setUnlockPolicy(policy);
        if (policy?.requireKeyUnlockForZk !== false && sessionData.keyState !== "unlocked") {
          const session = await apiService.getSession().catch(() => null);
          if (session?.keyState !== "unlocked") return await showUnlockStep();
        }
        const ark = await loadArkFromAvailableLocalUnlocks(sessionData.sub, policy ?? undefined);
        if (!ark) return await showUnlockStep();
        try {
          setKeyUnlocked(true);
          await finalizeWithZk(ark, auto);
          return true;
        } finally {
          cryptoService.clearSensitiveData(ark);
        }
      }

      const authResponse = await submitAuthorization({ approve, automatic: auto });
      logger.info({ requestId: authRequest.requestId, approve }, "[Authorize] finalize without ZK");
      window.location.href = authResponse.redirectUrl;
      return true;
    } catch (error) {
      if (silentRequest && error instanceof Error && error.message === "login_required") {
        if (await returnRequestToApp("login_required")) return true;
      }
      if (auto && error instanceof Error && error.message === "consent_required") {
        return silentRequest && (await returnRequestToApp("consent_required"));
      }
      logger.error(error, "Authorization failed");

      let errorMessage = "Authorization failed. Please try again.";
      if (error instanceof Error) {
        if (error.message === expiredRequestMessage) {
          if (await returnRequestToApp("invalid_request")) return true;
          errorMessage = expiredRequestMessage;
        } else if (explicitOrganizationId && error.message.toLowerCase().includes("organization")) {
          errorMessage = "Your account cannot sign in with the selected organization.";
        } else if (
          "code" in error &&
          (error as Error & { code?: string }).code === "ORG_CONTEXT_REQUIRED"
        ) {
          errorMessage = "Choose which organization to use for this sign-in.";
        } else if (error.message.includes("ORG_CONTEXT_REQUIRED")) {
          errorMessage = "Choose which organization to use for this sign-in.";
        } else if (error.message.includes("network") || error.message.includes("fetch")) {
          errorMessage = "Network error. Please check your connection and try again.";
        } else if ((error as Error & { description?: string }).description) {
          errorMessage = (error as Error & { description?: string }).description as string;
        } else if (error.message.includes("invalid")) {
          errorMessage = "Invalid authorization request. Please restart the login process.";
        } else {
          errorMessage = error.message;
        }
      }

      setError(errorMessage);
      return false;
    } finally {
      setLoading(false);
      logger.debug(
        { requestId: authRequest.requestId, approve },
        "[Authorize] handleAuthorize finished"
      );
    }
  };

  useEffect(() => {
    if (
      !authRequest.autoFinalize ||
      previewData ||
      organizationsLoading ||
      loading ||
      autoFinalizeStartedRef.current
    ) {
      return;
    }
    autoFinalizeStartedRef.current = true;
    handleAuthorize(true, true).then((redirected) => {
      if (!redirected) setAutoFinalizing(false);
    });
  });

  const generateNewKeys = (email: string, password: string) =>
    withPasswordProof(email, password, async (exportKey, provePassword) => {
      const keys = await cryptoService.deriveKeysFromExportKey(exportKey, sessionData.sub);
      let drk: Uint8Array | null = null;
      try {
        await provePassword();
        drk = await cryptoService.generateDRK();
        const wrappedDrk = await cryptoService.wrapDRK(drk, keys.wrapKey, sessionData.sub);
        await apiService.putWrappedDrk(toBase64Url(wrappedDrk));
        await storePasswordEnvelope(drk, keys.wrapKey);
        try {
          const kp = await cryptoService.generateECDHKeyPair();
          const pub = await cryptoService.exportPublicKeyJWK(kp.publicKey);
          await apiService.putEncPublicJwk(pub);
          const privJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
          const wrappedPriv = await cryptoService.wrapEncPrivateJwkWithDrk(privJwk, drk);
          await apiService.putWrappedEncPrivateJwk(wrappedPriv);
        } catch (error) {
          logger.warn(error, "Failed to refresh encryption keys");
        }
        return drk.slice();
      } finally {
        cryptoService.clearSensitiveData(keys.masterKey, keys.wrapKey, keys.deriveKey);
        if (drk) cryptoService.clearSensitiveData(drk);
      }
    });

  if (autoFinalizing) {
    return (
      <AuthFrame title={`Returning to ${appName}...`}>
        <LoadingState label={`Returning to ${appName}`} />
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      wide
      title={authorizeTitle}
      description={authorizeDescription}
      footer={`By continuing, you allow ${authRequest.clientName} to access the requested information. You can revoke this access later.`}
    >
      <SignedInAs label={signedInAs} sessionData={sessionData} onLogout={onLogout} />

      {requireOrganizationSelection &&
        (organizationsLoading ? (
          <LoadingState label="Loading organizations" />
        ) : noActiveOrganizations ? (
          <Alert tone="warning">Your account is not a member of any active organization.</Alert>
        ) : showOrganizationSummary ? (
          <section aria-label="Organization">
            <ItemList
              items={[
                {
                  key: "organization",
                  icon: <Building2 />,
                  title: selectedOrganization?.name || "Selected organization",
                  description: selectedOrganizationLocked
                    ? `${appName} requested this organization for sign-in.`
                    : "This organization will be used for this sign-in.",
                },
              ]}
            />
          </section>
        ) : (
          <RadioCards
            label="Organization"
            hint="Choose which organization to use for this sign-in."
            name="organization_id"
            value={selectedOrganizationId}
            onValueChange={setSelectedOrganizationId}
            options={activeOrganizations.map((organization) => {
              const roles = organization.roles
                ?.map((role) => role.name || role.key)
                .filter((role): role is string => !!role);
              return {
                value: organization.organizationId,
                label: organization.name,
                hint: roles && roles.length > 0 ? roles.join(", ") : organization.slug,
              };
            })}
          />
        ))}

      <section className="da-authorize-scopes" aria-labelledby={permissionsId}>
        <h2 id={permissionsId} className={styles.heading}>
          Permissions
        </h2>
        {authRequest.scopes.length === 0 && !hasZkDeliveryScope ? (
          <p className={styles.text}>No additional permissions requested.</p>
        ) : (
          <ItemList
            items={[
              ...(hasZkDeliveryScope
                ? [
                    {
                      key: "encrypted-app-key",
                      icon: <KeyRound />,
                      title: "Encrypted app key",
                      description: `Share an encrypted app key with ${appName}`,
                      className: "da-authorize-scope",
                    },
                  ]
                : []),
              ...authRequest.scopes.map((scope) => ({
                key: scope,
                icon: scopeIcons[scope] || <Check />,
                title: getScopeInfo(scope).description,
                className: "da-authorize-scope",
              })),
            ]}
          />
        )}
      </section>

      {error && <Alert tone="danger">{error}</Alert>}

      {unlockVisible && (
        <section className={styles.panel} aria-labelledby={unlockId}>
          <h2 id={unlockId} className={styles.heading}>
            Unlock encrypted app access
          </h2>
          <p className={styles.text}>Unlock your encryption keys to continue to {appName}.</p>
          {unlockPolicy ? (
            <KeyUnlockFlow
              key={`${sessionData.sub}:${authRequest.requestId}`}
              sub={sessionData.sub}
              email={sessionData.signInEmail || sessionData.email}
              policy={unlockPolicy}
              previewApproval={previewData ? !!previewData.trustedDeviceCount : undefined}
              approvalContext={{
                authorizationRequestId: authRequest.requestId,
                clientId:
                  new URL(window.location.href).searchParams.get("client_id") ||
                  authRequest.clientId ||
                  "",
                state: authRequest.state || "",
              }}
              onCreateKeys={generateNewKeys}
              onUnlocked={async (ark) => {
                setKeyUnlocked(true);
                await finalizeWithZk(ark);
              }}
            />
          ) : policyError ? (
            <Alert tone="danger">
              Could not load your encryption unlock policy. Reload to try again.
            </Alert>
          ) : (
            <LoadingState label="Loading encryption unlock policy" />
          )}
        </section>
      )}

      <div className={cx("da-authorize-actions", styles.actions)}>
        {!unlockVisible && (
          <Button
            variant="authorize"
            fullWidth
            onClick={() => handleAuthorize(true)}
            loading={loading}
            disabled={
              organizationsLoading ||
              noActiveOrganizations ||
              (activeOrganizations.length > 1 && !selectedOrganizationId)
            }
          >
            {loading
              ? branding.getText("authorizing", "Authorizing...")
              : keyLockedForZk
                ? "Unlock keys"
                : branding.getText("authorize", "Continue")}
          </Button>
        )}
        <Button
          variant="secondary"
          fullWidth
          onClick={() => handleAuthorize(false)}
          disabled={loading}
        >
          {loading
            ? branding.getText("processing", "Processing...")
            : branding.getText("deny", "Deny")}
        </Button>
      </div>
    </AuthFrame>
  );
}
