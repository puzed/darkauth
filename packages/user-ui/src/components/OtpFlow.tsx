import {
  Alert,
  AuthenticatorSetup,
  BackupCodes,
  Button,
  CodeInput,
  Field,
  Form,
  LoadingState,
} from "@DarkAuth/ui";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import api from "../services/api";
import { afterOtpPath, otpVerifyPath } from "../services/otpNavigation";
import { clearPendingPasskeyUnlock, completePendingUnlock } from "../services/pendingUnlock";
import styles from "./OtpFlow.module.css";

export default function OtpFlow() {
  const navigate = useNavigate();
  const pendingUnlockAttempt = useRef<AbortController | null>(null);

  useEffect(() => () => pendingUnlockAttempt.current?.abort(), []);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [provisioningUri, setProvisioningUri] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [step, setStep] = useState<"status" | "setup">("status");
  const setupCodeInputRef = useRef<HTMLInputElement | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const s = await api.getOtpStatus();
        if (s.enabled && !s.verified) {
          navigate(otpVerifyPath(window.location.search), { replace: true });
          return;
        }
        if (!s.enabled) {
          const init = await api.otpSetupInit();
          setProvisioningUri(init.provisioning_uri);
          setSecret(init.secret);
          setStep("setup");
          return;
        }
        clearPendingPasskeyUnlock();
        navigate(afterOtpPath(window.location.search), { replace: true });
      } catch (e) {
        clearPendingPasskeyUnlock();
        setError(e instanceof Error ? e.message : "Failed to load OTP status");
      } finally {
        setLoading(false);
      }
    })();
  }, [navigate]);

  useEffect(() => {
    if (step === "setup" && !backupCodes) {
      setupCodeInputRef.current?.focus();
    }
  }, [step, backupCodes]);

  const doSetupVerify = async () => {
    try {
      setError(null);
      const attempt = new AbortController();
      pendingUnlockAttempt.current = attempt;
      const res = await api.otpSetupVerify(code);
      if (attempt.signal.aborted) return;
      await completePendingUnlock(attempt.signal);
      if (attempt.signal.aborted) return;
      setBackupCodes(res.backup_codes || []);
    } catch (e) {
      clearPendingPasskeyUnlock();
      setError(e instanceof Error ? e.message : "Verification failed");
    }
  };

  if (loading) return <LoadingState />;
  if (step === "status" || !provisioningUri || !secret)
    return error ? <Alert tone="danger">{error}</Alert> : null;

  if (backupCodes) {
    return (
      <div className={styles.flow}>
        <Alert tone="success" title="Two-factor authentication is on">
          Save these backup codes somewhere safe. Each one works once if you lose your
          authenticator.
        </Alert>
        <BackupCodes codes={backupCodes} />
        <Button
          fullWidth
          onClick={() => navigate(afterOtpPath(window.location.search), { replace: true })}
        >
          Continue
        </Button>
      </div>
    );
  }

  return (
    <Form
      className={styles.flow}
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length === 6) void doSetupVerify();
      }}
    >
      <AuthenticatorSetup provisioningUri={provisioningUri} secret={secret} />
      <Field label="Enter the 6-digit code to verify" error={error} required>
        <CodeInput
          ref={setupCodeInputRef}
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
          placeholder="123456"
        />
      </Field>
      <Button type="submit" fullWidth disabled={code.length !== 6}>
        Verify
      </Button>
    </Form>
  );
}
