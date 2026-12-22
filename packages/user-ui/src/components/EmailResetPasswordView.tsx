import { Alert, Button, Field, Form, LoadingState, PasswordInput } from "@DarkAuth/ui";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useBranding } from "../hooks/useBranding";
import apiService from "../services/api";
import { sha256Base64Url } from "../services/crypto";
import opaqueService, { type OpaqueRegistrationState } from "../services/opaque";
import AuthFrame from "./AuthFrame";

const minimumPasswordLength = 12;

export default function EmailResetPasswordView() {
  const branding = useBranding();
  const [searchParams] = useSearchParams();
  const token = useMemo(() => searchParams.get("token") || "", [searchParams]);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [tokenState, setTokenState] = useState<"checking" | "valid" | "invalid">(
    token ? "checking" : "invalid"
  );
  const [maskedEmail, setMaskedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) {
      setTokenState("invalid");
      return;
    }
    setTokenState("checking");
    setMaskedEmail(null);
    setSuccess(false);
    setError(null);
    let cancelled = false;
    apiService
      .getPasswordResetToken(token)
      .then((response) => {
        if (cancelled) return;
        setTokenState(response.valid ? "valid" : "invalid");
        setMaskedEmail(response.email || null);
      })
      .catch(() => {
        if (!cancelled) setTokenState("invalid");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < minimumPasswordLength) {
      setError(`Password must be at least ${minimumPasswordLength} characters`);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    let opaqueState: OpaqueRegistrationState | null = null;
    let passwordKey: Uint8Array | null = null;
    let exportKey: Uint8Array | null = null;
    try {
      setLoading(true);
      setError(null);
      const start = await opaqueService.startRegistration(password, "");
      opaqueState = start.state;
      const startResponse = await apiService.passwordResetStart(token, start.request);
      const finish = await opaqueService.finishRegistration(
        startResponse.message,
        startResponse.serverPublicKey,
        start.state,
        startResponse.identityU
      );
      passwordKey = finish.passwordKey;
      exportKey = finish.exportKey;
      const exportKeyHash = await sha256Base64Url(finish.passwordKey);
      await apiService.passwordResetFinish(token, finish.request, exportKeyHash);
      setSuccess(true);
      setPassword("");
      setConfirmPassword("");
    } catch (eventError) {
      setPassword("");
      setConfirmPassword("");
      setError(eventError instanceof Error ? eventError.message : "Failed to reset password");
    } finally {
      if (opaqueState) opaqueService.clearState(opaqueState);
      if (passwordKey) passwordKey.fill(0);
      if (exportKey) exportKey.fill(0);
      setLoading(false);
    }
  };

  const backToSignIn = (
    <Button variant="link" asChild>
      <Link to="/login">Back to sign in</Link>
    </Button>
  );

  if (tokenState === "checking") {
    return (
      <AuthFrame title="Reset your password">
        <LoadingState label="Checking reset link" />
      </AuthFrame>
    );
  }

  if (tokenState === "invalid") {
    return (
      <AuthFrame title="Reset your password" footer={backToSignIn}>
        <Alert tone="danger">This reset link is invalid or expired.</Alert>
        <Button fullWidth asChild>
          <Link to="/forgot-password">Request a new reset link</Link>
        </Button>
      </AuthFrame>
    );
  }

  if (success) {
    return (
      <AuthFrame title="Password updated">
        <Alert tone="success">
          Your password has been reset. Sign in with your new password to continue.
        </Alert>
        <Button fullWidth asChild>
          <Link to="/login">Back to sign in</Link>
        </Button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title="Reset your password"
      description={maskedEmail ? `Resetting password for ${maskedEmail}` : undefined}
      footer={backToSignIn}
    >
      <Form onSubmit={submit}>
        <Field
          label={branding.getText("password", "Password")}
          hint="Must be at least 12 characters"
          required
        >
          <PasswordInput
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setError(null);
            }}
            placeholder={branding.getText("createPasswordPlaceholder", "Create a strong password")}
            disabled={loading}
            autoComplete="new-password"
          />
        </Field>
        <Field
          label={branding.getText("confirmPassword", "Confirm Password")}
          error={error}
          required
        >
          <PasswordInput
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setError(null);
            }}
            placeholder={branding.getText("confirmPasswordPlaceholder", "Confirm your password")}
            disabled={loading}
            autoComplete="new-password"
          />
        </Field>
        <Button type="submit" fullWidth loading={loading}>
          {loading ? "Updating..." : "Update Password"}
        </Button>
      </Form>
    </AuthFrame>
  );
}
