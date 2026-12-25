import {
  Alert,
  Button,
  Divider,
  Field,
  Form,
  Input,
  LoadingState,
  PasswordInput,
} from "@DarkAuth/ui";
import { KeyRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useBranding } from "../hooks/useBranding";
import apiService, { type SessionResponse } from "../services/api";
import {
  authenticationStep,
  type ClientAuthenticationRequirements,
} from "../services/authenticationPolicy";
import cryptoService from "../services/crypto";
import { logger } from "../services/logger";
import opaqueService, { type OpaqueLoginState } from "../services/opaque";
import {
  clearPendingUnlock,
  holdPendingPasskeyUnlock,
  holdPendingUnlock,
  unlockOrCreatePasswordArk,
} from "../services/pendingUnlock";
import { saveUnlockedArk } from "../services/unlockedArk";
import {
  browserSupportsWebAuthn,
  getPasskeyCredential,
  serializeAuthenticationResponse,
  unlockPasskeyArk,
} from "../services/webauthn";
import AuthFrame from "./AuthFrame";

export type LoginSession = Omit<SessionResponse, "authenticated" | "sub"> & { sub: string };

interface LoginProps {
  onLogin: (sessionData: LoginSession) => void;
  onSwitchToRegister: () => void;
  clientAuthentication?: ClientAuthenticationRequirements;
  signInMethod?: "verifiedPasskey" | "password";
  onChooseOtherMethod?: () => void;
  preloadClientCheckOnly?: boolean;
  skipClientCheck?: boolean;
  onClientCheckResolved?: () => void;
}

interface FormData {
  email: string;
  password: string;
}

interface FormErrors {
  email?: string;
  password?: string;
  general?: string;
}

export default function Login({
  onLogin,
  onSwitchToRegister,
  clientAuthentication,
  signInMethod,
  onChooseOtherMethod,
  preloadClientCheckOnly = false,
  skipClientCheck = false,
  onClientCheckResolved,
}: LoginProps) {
  const branding = useBranding();
  const [formData, setFormData] = useState<FormData>({
    email: "",
    password: "",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [loading, setLoading] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [clientCheckLoading, setClientCheckLoading] = useState(!skipClientCheck);
  const [clientCheckError, setClientCheckError] = useState<string | null>(null);
  const [federationConnection, setFederationConnection] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [federationLoading, setFederationLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const verifiedPasskeyOnly = signInMethod === "verifiedPasskey";
  const passwordOnly = signInMethod === "password";
  const requireUserVerification =
    verifiedPasskeyOnly || clientAuthentication?.authenticationPolicy === "mfa";
  const passkeyAvailable = !passwordOnly && browserSupportsWebAuthn();
  const showForgotPasswordLink = !!(
    window.__APP_CONFIG__?.features?.passwordResetEnabled ||
    window.__APP_CONFIG__?.features?.passwordResetLoginLinkVisible ||
    window.__APP_CONFIG__?.features?.passwordResetLoginLinkEnabled
  );
  const isPreviewMode = useMemo(() => {
    const url = new URL(window.location.href);
    return (
      url.searchParams.get("da_preview") === "1" || url.pathname.endsWith("/branding/preview.html")
    );
  }, []);

  const activeClientId = useMemo(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const queryClientId = searchParams.get("client_id");
    const appConfig = window as Window & {
      __APP_CONFIG__?: { clientId?: string; auth?: { clientId?: string } };
    };
    return (
      queryClientId ||
      appConfig.__APP_CONFIG__?.clientId ||
      appConfig.__APP_CONFIG__?.auth?.clientId ||
      "user"
    );
  }, []);

  useEffect(() => {
    if (skipClientCheck) {
      setClientCheckLoading(false);
      setClientCheckError(null);
      return;
    }
    if (isPreviewMode) {
      setClientCheckLoading(false);
      setClientCheckError(null);
      return;
    }
    let cancelled = false;
    const checkClient = async () => {
      setClientCheckLoading(true);
      setClientCheckError(null);
      try {
        await apiService.getClientScopeDescriptions(activeClientId, ["openid"]);
        if (!cancelled) {
          setClientCheckError(null);
        }
      } catch (error) {
        if (!cancelled) {
          const message =
            error instanceof Error && error.message.toLowerCase().includes("unknown client")
              ? "Sign-in is unavailable because the configured client does not exist."
              : "Sign-in is unavailable due to client configuration.";
          setClientCheckError(message);
        }
      } finally {
        if (!cancelled) {
          setClientCheckLoading(false);
        }
      }
    };
    checkClient();
    return () => {
      cancelled = true;
    };
  }, [activeClientId, isPreviewMode, skipClientCheck]);

  useEffect(() => {
    if (clientCheckLoading) {
      return;
    }
    onClientCheckResolved?.();
  }, [clientCheckLoading, onClientCheckResolved]);

  const validateForm = (): FormErrors => {
    const newErrors: FormErrors = {};

    if (!formData.email) {
      newErrors.email = "Email is required";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = "Please enter a valid email address";
    }

    if (!formData.password) {
      newErrors.password = "Password is required";
    } else if (formData.password.length < 3) {
      newErrors.password = "Password must be at least 3 characters";
    }

    return newErrors;
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    // Clear specific field error when user starts typing
    if (errors[name as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  useEffect(() => {
    const email = formData.email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFederationConnection(null);
      return;
    }
    let cancelled = false;
    apiService
      .getFederationRoute(email)
      .then((connection) => {
        if (cancelled) return;
        setFederationConnection(connection ? { id: connection.id, name: connection.name } : null);
      })
      .catch(() => {
        if (!cancelled) setFederationConnection(null);
      });
    return () => {
      cancelled = true;
    };
  }, [formData.email]);

  const startFederationLogin = () => {
    if (signInMethod || !federationConnection || loading || passkeyLoading || federationLoading)
      return;
    setFederationLoading(true);
    const returnTo = `${window.location.pathname}${window.location.search}`;
    const params = new URLSearchParams({
      connection_id: federationConnection.id,
      return_to: returnTo,
      client_id: activeClientId,
    });
    window.location.href = `/api/user/federation/oidc/start?${params.toString()}`;
  };

  const handlePasskeyLogin = async () => {
    if (passwordOnly || loading || passkeyLoading || federationLoading) return;
    if (!passkeyAvailable) {
      setErrors({ general: "This browser does not support passkey sign-in." });
      return;
    }
    clearPendingUnlock();
    setPasskeyLoading(true);
    setErrors({});
    let ark: Uint8Array | null = null;
    try {
      const start = await apiService.webAuthnLoginStart(requireUserVerification);
      const credential = await getPasskeyCredential(start.public_key);
      const finish = await apiService.webAuthnLoginFinish({
        challengeId: start.challenge_id,
        response: serializeAuthenticationResponse(credential),
      });
      const session = await apiService.getSession();
      if (session.sub !== finish.sub) throw new Error("The sign-in session changed");
      if (requireUserVerification && !session.passkeyUserVerified) {
        throw new Error(
          "Use a passkey that verifies you with your device PIN, fingerprint, or face."
        );
      }
      if (finish.credential.can_unlock) {
        const step = authenticationStep(clientAuthentication, session);
        if (step === "otp") {
          holdPendingPasskeyUnlock(finish.sub, finish.credential.credential_id);
        } else if (step === "complete") {
          try {
            ark = await unlockPasskeyArk({
              sub: finish.sub,
              credentialId: finish.credential.credential_id,
            });
            if (ark) await saveUnlockedArk(finish.sub, ark);
          } catch (error) {
            logger.warn(error, "Passkey sign-in completed with encryption keys locked");
          }
        }
      }
      onLogin({ ...session, sub: finish.sub, keyState: ark ? "unlocked" : "locked" });
    } catch (error) {
      clearPendingUnlock();
      logger.error(error, "Passkey login failed");
      setErrors({
        general: error instanceof Error ? error.message : "Passkey sign-in failed.",
      });
    } finally {
      if (ark) cryptoService.clearSensitiveData(ark);
      setPasskeyLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifiedPasskeyOnly || loading || passkeyLoading || federationLoading) return;
    clearPendingUnlock();

    const formErrors = validateForm();
    if (Object.keys(formErrors).length > 0) {
      setErrors(formErrors);
      return;
    }

    setLoading(true);
    setErrors({});
    setUnverifiedEmail(null);
    setResendMessage(null);

    let opaqueState: OpaqueLoginState | null = null;
    let sessionKey: Uint8Array | null = null;
    let exportKey: Uint8Array | null = null;
    let ark: Uint8Array | null = null;
    try {
      const loginStart = await opaqueService.startLogin(formData.email, formData.password);
      opaqueState = loginStart.state;
      const loginStartResponse = await apiService.opaqueLoginStart({
        email: formData.email,
        request: loginStart.request,
      });
      const loginFinish = await opaqueService.finishLogin(loginStartResponse.message, opaqueState);
      sessionKey = loginFinish.sessionKey;
      exportKey = loginFinish.exportKey;
      const loginFinishResponse = await apiService.opaqueLoginFinish({
        finish: loginFinish.request,
        sessionId: loginStartResponse.sessionId,
      });
      const session = await apiService.getSession().catch(() => null);
      if (session && session.sub !== loginFinishResponse.sub)
        throw new Error("The sign-in session changed");

      const evidence = {
        ...session,
        otpRequired: session?.otpRequired ?? loginFinishResponse.otpRequired,
        passwordVerified: session?.passwordVerified ?? true,
      };
      const sessionStep = authenticationStep(undefined, evidence);
      if (sessionStep === "otp" || sessionStep === "mfa") {
        holdPendingUnlock(loginFinishResponse.sub, exportKey);
      } else if (sessionStep === "complete") {
        try {
          ark = await unlockOrCreatePasswordArk(loginFinishResponse.sub, exportKey);
          await saveUnlockedArk(loginFinishResponse.sub, ark);
        } catch (error) {
          logger.warn(error, "Post-login key setup failed");
        }
      }
      onLogin({
        ...evidence,
        sub: loginFinishResponse.sub,
        name: session?.name || loginFinishResponse.user?.name || undefined,
        email: session?.email || loginFinishResponse.user?.email || formData.email,
        keyState:
          sessionStep !== "complete"
            ? "locked"
            : ark
              ? "unlocked"
              : (session?.keyState ?? "locked"),
      });
    } catch (error) {
      logger.error(error, "Login failed");

      let errorMessage = "Login failed. Please try again.";
      if (error instanceof Error) {
        const normalizedMessage = error.message.toLowerCase();
        const authError = error as Error & {
          unverified?: boolean;
          resendAllowed?: boolean;
          email?: string;
        };
        if (authError.unverified && authError.resendAllowed) {
          setUnverifiedEmail(authError.email || formData.email);
          errorMessage = "Please verify your email to continue";
          setErrors({ general: errorMessage });
          return;
        }
        if (
          normalizedMessage.includes("not found") ||
          normalizedMessage.includes("authentication") ||
          normalizedMessage.includes("invalid")
        ) {
          errorMessage = "Invalid email or password.";
        } else if (normalizedMessage.includes("network") || normalizedMessage.includes("fetch")) {
          errorMessage = "Network error. Please check your connection and try again.";
        } else {
          errorMessage = error.message;
        }
      }

      setErrors({ general: errorMessage });
    } finally {
      if (opaqueState) opaqueService.clearState(opaqueState);
      const sensitive = [sessionKey, exportKey, ark].filter((value) => value !== null);
      if (sensitive.length) cryptoService.clearSensitiveData(...sensitive);
      setLoading(false);
    }
  };

  if (preloadClientCheckOnly) {
    return null;
  }

  const ready = !clientCheckLoading && !clientCheckError;

  return (
    <AuthFrame
      title={
        verifiedPasskeyOnly
          ? "Sign in with a verified passkey"
          : branding.getText("welcomeBack", "Welcome back")
      }
      description={
        verifiedPasskeyOnly
          ? "Use a passkey that can verify you with your device PIN, fingerprint, or face."
          : passwordOnly
            ? "Sign in with your password, then enter a code from your authenticator app."
            : clientAuthentication?.authenticationPolicy === "mfa"
              ? "Use a verified passkey, or sign in with your password and an authenticator code."
              : undefined
      }
      footer={
        ready && !signInMethod && window.__APP_CONFIG__?.features?.selfRegistrationEnabled ? (
          <>
            {branding.getText("noAccount", "Don't have an account?")}{" "}
            <Button variant="link" onClick={onSwitchToRegister} disabled={loading}>
              {branding.getText("signup", "Sign up")}
            </Button>
          </>
        ) : null
      }
    >
      {clientCheckLoading ? (
        <div data-testid="client-check-loading">
          <LoadingState />
        </div>
      ) : null}
      {clientCheckError ? (
        <div data-testid="client-check-error">
          <Alert tone="danger">{clientCheckError}</Alert>
        </div>
      ) : null}
      {ready ? (
        <Form onSubmit={handleSubmit}>
          {errors.general ? (
            <Alert
              tone="danger"
              action={
                unverifiedEmail ? (
                  <Button
                    variant="secondary"
                    size="compact"
                    loading={resendLoading}
                    onClick={async () => {
                      try {
                        setResendLoading(true);
                        const result = await apiService.resendEmailVerification(unverifiedEmail);
                        setResendMessage(result.message);
                      } catch (error) {
                        setResendMessage(
                          error instanceof Error
                            ? error.message
                            : "Failed to resend verification email"
                        );
                      } finally {
                        setResendLoading(false);
                      }
                    }}
                  >
                    Resend verification email
                  </Button>
                ) : null
              }
            >
              {errors.general}
            </Alert>
          ) : null}
          {verifiedPasskeyOnly ? (
            <>
              {!passkeyAvailable && (
                <Alert tone="warning">This browser does not support passkey sign-in.</Alert>
              )}
              <p>
                To add a passkey, open your DarkAuth Security settings outside this app. If your
                organization already requires a passkey, contact your administrator for help signing
                in.
              </p>
            </>
          ) : (
            <>
              {resendMessage ? <Alert>{resendMessage}</Alert> : null}
              <Field label={branding.getText("email", "Email")} error={errors.email} required>
                <Input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleInputChange}
                  placeholder={branding.getText("emailPlaceholder", "Enter your email")}
                  disabled={loading}
                  autoComplete="email"
                />
              </Field>
              <Field
                label={branding.getText("password", "Password")}
                error={errors.password}
                required
              >
                <PasswordInput
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  placeholder={branding.getText("passwordPlaceholder", "Enter your password")}
                  disabled={loading}
                  autoComplete="current-password"
                />
              </Field>
              {showForgotPasswordLink ? (
                <div>
                  <Button variant="link" asChild>
                    <Link to="/forgot-password">
                      {branding.getText("forgotPassword", "Forgot your password?")}
                    </Link>
                  </Button>
                </div>
              ) : null}
              <Button
                type="submit"
                fullWidth
                loading={loading}
                disabled={passkeyLoading || federationLoading}
              >
                {loading
                  ? branding.getText("signingIn", "Signing in...")
                  : branding.getText("signin", "Sign in")}
              </Button>
            </>
          )}
          {!signInMethod && (federationConnection || passkeyAvailable) ? (
            <Divider>or</Divider>
          ) : null}
          {!signInMethod && federationConnection ? (
            <Button
              variant="secondary"
              fullWidth
              disabled={loading || passkeyLoading}
              loading={federationLoading}
              onClick={startFederationLogin}
            >
              {federationLoading ? "Redirecting..." : `Continue with ${federationConnection.name}`}
            </Button>
          ) : null}
          {passkeyAvailable ? (
            <Button
              variant={verifiedPasskeyOnly ? "primary" : "secondary"}
              fullWidth
              icon={<KeyRound aria-hidden="true" />}
              disabled={loading || federationLoading}
              loading={passkeyLoading}
              onClick={handlePasskeyLogin}
            >
              {passkeyLoading
                ? "Checking passkey..."
                : requireUserVerification
                  ? "Sign in with a verified passkey"
                  : "Sign in with passkey"}
            </Button>
          ) : null}
          {onChooseOtherMethod && (
            <Button
              variant="secondary"
              onClick={onChooseOtherMethod}
              disabled={loading || passkeyLoading}
            >
              Other sign-in methods
            </Button>
          )}
        </Form>
      ) : null}
    </AuthFrame>
  );
}
