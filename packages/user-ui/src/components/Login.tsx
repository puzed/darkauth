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
import apiService from "../services/api";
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

interface LoginProps {
  onLogin: (sessionData: {
    sub: string;
    name?: string;
    email?: string;
    passwordResetRequired?: boolean;
    keyState?: "locked" | "unlocked" | "setup_required";
    organizationId?: string;
    organizationSlug?: string;
  }) => void;
  onSwitchToRegister: () => void;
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
  const [opaqueState, setOpaqueState] = useState<OpaqueLoginState | null>(null);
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
    if (!federationConnection || loading || passkeyLoading || federationLoading) return;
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
    if (loading || passkeyLoading || federationLoading) return;
    if (!browserSupportsWebAuthn()) {
      setErrors({ general: "This browser does not support passkey sign-in." });
      return;
    }
    clearPendingUnlock();
    setPasskeyLoading(true);
    setErrors({});
    let ark: Uint8Array | null = null;
    try {
      const start = await apiService.webAuthnLoginStart();
      const credential = await getPasskeyCredential(start.public_key);
      const finish = await apiService.webAuthnLoginFinish({
        challengeId: start.challenge_id,
        response: serializeAuthenticationResponse(credential),
      });
      const session = await apiService.getSession();
      if (session.sub !== finish.sub) throw new Error("The sign-in session changed");
      if (finish.credential.can_unlock) {
        const clientRequiresOtp =
          new URLSearchParams(window.location.search).get("require_two_factor") === "1";
        if ((session.otpRequired || clientRequiresOtp) && !session.otpVerified) {
          holdPendingPasskeyUnlock(finish.sub, finish.credential.credential_id);
        } else {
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
      onLogin({
        sub: finish.sub,
        name: session.name,
        email: session.email,
        passwordResetRequired: !!session.passwordResetRequired,
        keyState: ark ? "unlocked" : "locked",
        organizationId: session.organizationId,
        organizationSlug: session.organizationSlug,
      });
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
    if (loading || passkeyLoading || federationLoading) return;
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

    try {
      logger.debug({ email: formData.email }, "[user-ui] login start");
      // Start OPAQUE login
      const loginStart = await opaqueService.startLogin(formData.email, formData.password);
      setOpaqueState(loginStart.state);

      logger.debug({ requestLength: loginStart.request.length }, "[user-ui] login start request");
      // Send login start request to server
      const loginStartResponse = await apiService.opaqueLoginStart({
        email: formData.email,
        request: loginStart.request,
      });
      logger.debug(undefined, "[user-ui] login start response received");

      // Finish OPAQUE login
      const loginFinish = await opaqueService.finishLogin(
        loginStartResponse.message,
        loginStart.state
      );
      logger.debug({ requestLength: loginFinish.request.length }, "[user-ui] login finish payload");

      // Send login finish request to server
      const loginFinishResponse = await apiService.opaqueLoginFinish({
        finish: loginFinish.request,
        sessionId: loginStartResponse.sessionId,
      });
      logger.debug(
        {
          otpRequired: !!loginFinishResponse.otpRequired,
          unverified: !!loginFinishResponse.unverified,
        },
        "[user-ui] login finish response received"
      );

      if (loginFinishResponse.otpRequired) {
        holdPendingUnlock(loginFinishResponse.sub, loginFinish.exportKey);
        opaqueService.clearState(loginStart.state);
        cryptoService.clearSensitiveData(loginFinish.sessionKey, loginFinish.exportKey);
        onLogin({
          sub: loginFinishResponse.sub,
          name: loginFinishResponse.user?.name || undefined,
          email: loginFinishResponse.user?.email || formData.email,
          keyState: "locked",
        });
        return;
      }

      let ark: Uint8Array | null = null;
      try {
        ark = await unlockOrCreatePasswordArk(loginFinishResponse.sub, loginFinish.exportKey);
        await saveUnlockedArk(loginFinishResponse.sub, ark);
      } catch (e) {
        logger.warn(
          e instanceof Error
            ? { name: e.name, message: e.message, stack: e.stack }
            : { detail: String(e) },
          "Post-login key setup failed"
        );
      } finally {
        opaqueService.clearState(loginStart.state);
        cryptoService.clearSensitiveData(
          loginFinish.sessionKey,
          loginFinish.exportKey,
          ...(ark ? [ark] : [])
        );
      }

      const session = await apiService.getSession().catch(() => null);

      onLogin({
        sub: loginFinishResponse.sub,
        name: session?.name || loginFinishResponse.user?.name || undefined,
        email: session?.email || loginFinishResponse.user?.email || formData.email,
        passwordResetRequired: !!session?.passwordResetRequired,
        keyState: "unlocked",
        organizationId: session?.organizationId,
        organizationSlug: session?.organizationSlug,
      });
    } catch (error) {
      logger.error(error, "Login failed");

      // Clear sensitive data on error
      if (opaqueState) {
        opaqueService.clearState(opaqueState);
      }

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
      setLoading(false);
      setOpaqueState(null);
    }
  };

  if (preloadClientCheckOnly) {
    return null;
  }

  const ready = !clientCheckLoading && !clientCheckError;

  return (
    <AuthFrame
      title={branding.getText("welcomeBack", "Welcome back")}
      footer={
        ready && window.__APP_CONFIG__?.features?.selfRegistrationEnabled ? (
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
          <Field label={branding.getText("password", "Password")} error={errors.password} required>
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
          {federationConnection || browserSupportsWebAuthn() ? <Divider>or</Divider> : null}
          {federationConnection ? (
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
          {browserSupportsWebAuthn() ? (
            <Button
              variant="secondary"
              fullWidth
              icon={<KeyRound aria-hidden="true" />}
              disabled={loading || federationLoading}
              loading={passkeyLoading}
              onClick={handlePasskeyLogin}
            >
              {passkeyLoading ? "Checking passkey..." : "Sign in with passkey"}
            </Button>
          ) : null}
        </Form>
      ) : null}
    </AuthFrame>
  );
}
