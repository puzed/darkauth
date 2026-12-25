import { Button, CodeInput, Field, Form, SegmentedControl } from "@DarkAuth/ui";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import api from "../services/api";
import {
  authenticationStep,
  readClientAuthenticationRequirements,
} from "../services/authenticationPolicy";
import { afterOtpPath, otpSetupPath } from "../services/otpNavigation";
import { clearPendingPasskeyUnlock, completePendingUnlock } from "../services/pendingUnlock";
import AuthFrame from "./AuthFrame";
import SignedInAs from "./SignedInAs";

export default function OtpVerifyView({
  sessionData,
  onLogout,
}: {
  sessionData: { name?: string; email?: string };
  onLogout: () => void;
}) {
  const navigate = useNavigate();
  const pendingUnlockAttempt = useRef<AbortController | null>(null);

  useEffect(() => () => pendingUnlockAttempt.current?.abort(), []);

  const [code, setCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    (async () => {
      let statusRequired = false;
      let statusChecked = false;
      try {
        const s = await api.getOtpStatus();
        statusChecked = true;
        statusRequired = !!s.required;
        if (!s.enabled) {
          navigate(otpSetupPath(window.location.search), { replace: true });
          return;
        }
      } catch {}
      try {
        const session = await api.getSession();
        const client = readClientAuthenticationRequirements(
          new URLSearchParams(window.location.search)
        );
        const step = authenticationStep(client, session, statusRequired);
        if (session.otpVerified || (statusChecked && step === "complete")) {
          clearPendingPasskeyUnlock();
          navigate(afterOtpPath(window.location.search), { replace: true });
        }
      } catch {}
    })();
  }, [navigate]);

  useEffect(() => {
    if (useBackup) {
      inputRef.current?.focus();
      return;
    }
    inputRef.current?.focus();
  }, [useBackup]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useBackup && code.length < 6) return;
    if (useBackup && code.length < 14) return;
    setLoading(true);
    setError(null);
    try {
      const attempt = new AbortController();
      pendingUnlockAttempt.current = attempt;
      await api.otpVerify(code);
      if (attempt.signal.aborted) return;
      await completePendingUnlock(attempt.signal);
      if (attempt.signal.aborted) return;
      navigate(afterOtpPath(window.location.search), { replace: true });
    } catch (err) {
      clearPendingPasskeyUnlock();
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame title="Two-Factor Verification">
      <SignedInAs sessionData={sessionData} onLogout={onLogout} />
      <Form ref={formRef} onSubmit={handleSubmit}>
        <SegmentedControl
          label="Verification method"
          value={useBackup ? "backup" : "code"}
          onValueChange={(method) => {
            setCode("");
            setUseBackup(method === "backup");
          }}
          options={[
            { value: "code", label: "Authenticator code" },
            { value: "backup", label: "Backup code" },
          ]}
        />
        <Field
          label={useBackup ? "Enter backup code" : "Enter the code from your authentication app"}
          error={error}
          required
        >
          <CodeInput
            ref={inputRef}
            value={code}
            onChange={(event) => {
              const value = event.target.value;
              if (useBackup) {
                const cleaned = value
                  .replace(/[^0-9A-Za-z]/g, "")
                  .toUpperCase()
                  .slice(0, 12);
                const formatted =
                  cleaned.length <= 4
                    ? cleaned
                    : cleaned.length <= 8
                      ? `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`
                      : `${cleaned.slice(0, 4)}-${cleaned.slice(4, 8)}-${cleaned.slice(8)}`;
                setCode(formatted);
              } else {
                const digits = value.replace(/[^0-9]/g, "").slice(0, 6);
                setCode(digits);
                if (!loading && digits.length === 6) {
                  formRef.current?.requestSubmit();
                }
              }
            }}
            placeholder={useBackup ? "1234-5678-9ABC" : "123456"}
            length={useBackup ? 14 : 6}
            inputMode={useBackup ? "text" : "numeric"}
          />
        </Field>
        <Button
          type="submit"
          fullWidth
          loading={loading}
          disabled={
            (!useBackup && code.length < 6) || (useBackup && code.replace(/-/g, "").length < 12)
          }
        >
          Verify
        </Button>
      </Form>
    </AuthFrame>
  );
}
