import { Alert, Button, LoadingScreen } from "@DarkAuth/ui";
import { useEffect, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import api, { type OtpStatusResponse, type SessionResponse } from "../services/api";
import {
  type AuthenticationEvidence,
  authenticationStep,
  type ClientAuthenticationRequirements,
} from "../services/authenticationPolicy";
import { otpSetupPath, otpVerifyPath } from "../services/otpNavigation";
import { browserSupportsWebAuthn } from "../services/webauthn";
import AuthFrame from "./AuthFrame";
import SignedInAs from "./SignedInAs";

export function AuthenticationStep({
  sessionData,
  method,
  onLogout,
  onPasskeySignIn,
  onPasswordOrOtpSignIn,
}: {
  sessionData: { name?: string; email?: string };
  method: "passkey" | "mfa";
  onLogout: () => void;
  onPasskeySignIn: () => void;
  onPasswordOrOtpSignIn?: { label: string; action: () => void };
}) {
  const passkeySupported = browserSupportsWebAuthn();
  return (
    <AuthFrame
      title={method === "passkey" ? "Verified passkey required" : "Complete multi-factor sign-in"}
      description={
        method === "passkey"
          ? "Continue with a passkey that can verify you using your device PIN, fingerprint, or face."
          : "Use a verified passkey or sign in with your password and an authenticator code."
      }
    >
      <SignedInAs sessionData={sessionData} onLogout={onLogout} />
      {passkeySupported ? (
        <Button fullWidth onClick={onPasskeySignIn}>
          Sign out and use a verified passkey
        </Button>
      ) : (
        <Alert tone="warning">This browser does not support passkey sign-in.</Alert>
      )}
      {onPasswordOrOtpSignIn && (
        <Button fullWidth variant="secondary" onClick={onPasswordOrOtpSignIn.action}>
          {onPasswordOrOtpSignIn.label}
        </Button>
      )}
      <p>
        To add a passkey, open your DarkAuth Security settings outside this app. If your
        organization already requires a passkey, contact your administrator for help signing in.
      </p>
    </AuthFrame>
  );
}

function SilentAuthenticationReturn({ search }: { search: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(search);
    const clientId = params.get("client_id");
    const redirectUri = params.get("redirect_uri");
    if (!clientId || !redirectUri) {
      setFailed(true);
      return;
    }
    api
      .restartExpiredAuthorization({
        clientId,
        redirectUri,
        state: params.get("state") ?? undefined,
        error: "login_required",
      })
      .then((url) => {
        if (!cancelled) window.location.href = url;
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [search]);

  return failed ? (
    <AuthFrame
      title="Sign-in required"
      description="Return to the app and sign in again to continue."
    />
  ) : (
    <LoadingScreen />
  );
}

type CurrentSession = AuthenticationEvidence & { sub: string; name?: string; email?: string };

export default function AuthenticationGate({
  children,
  sessionData,
  client,
  onLogout,
  onPasskeySignIn,
  onPasswordSignIn,
  inOtpFlow = false,
}: {
  children: React.ReactNode;
  sessionData: CurrentSession | null;
  client?: ClientAuthenticationRequirements;
  onLogout: () => void;
  onPasskeySignIn: () => void;
  onPasswordSignIn: () => void;
  inOtpFlow?: boolean;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const subject = sessionData?.sub;
  const checkId = `${location.key}:${subject}`;
  const [result, setResult] = useState<{
    checkId: string;
    session: SessionResponse | null;
    status: OtpStatusResponse | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.getSession().catch(() => null), api.getOtpStatus().catch(() => null)]).then(
      ([session, status]) => {
        if (!cancelled) setResult({ checkId, session, status });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [checkId]);

  if (!sessionData || result?.checkId !== checkId) return <LoadingScreen />;

  const session = result.session?.sub === sessionData.sub ? result.session : sessionData;
  const step = authenticationStep(client, session, result.status?.required);
  const params = new URLSearchParams(location.search);
  const silent =
    params.has("request_id") && (params.get("prompt") || "").split(/\s+/).includes("none");
  if (client && silent && step !== "complete") {
    return <SilentAuthenticationReturn search={location.search} />;
  }

  const otpPath =
    result.status && !result.status.enabled
      ? otpSetupPath(location.search)
      : otpVerifyPath(location.search);

  if (step === "passkey" || (step === "mfa" && (!inOtpFlow || !session.passwordVerified))) {
    return (
      <AuthenticationStep
        method={step}
        sessionData={sessionData}
        onLogout={onLogout}
        onPasskeySignIn={onPasskeySignIn}
        onPasswordOrOtpSignIn={
          step === "mfa"
            ? session.passwordVerified
              ? { label: "Use an authenticator app", action: () => navigate(otpPath) }
              : { label: "Sign out and use password and authenticator", action: onPasswordSignIn }
            : undefined
        }
      />
    );
  }
  if (step === "otp" && !inOtpFlow) return <Navigate to={otpPath} replace />;
  return <>{children}</>;
}
