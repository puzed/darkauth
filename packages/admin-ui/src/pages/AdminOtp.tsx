import {
  Alert,
  AuthenticatorSetup,
  BackupCodes,
  Button,
  CodeInput,
  DetailList,
  Field,
  Form,
  LoadingState,
  Page,
  PageHeader,
  Section,
} from "@DarkAuth/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import AuthFrame from "@/components/AuthFrame";
import adminApiService from "@/services/api";
import styles from "./AdminOtp.module.css";

type OtpStatus = {
  enabled: boolean;
  pending: boolean;
  verified: boolean;
  created_at?: string | null;
  last_used_at?: string | null;
};

type View = "manage" | "setup" | "verify" | "disable" | "reset" | "backup";
type SetupData = { secret: string; provisioningUri: string };

function formatDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString();
}

function cleanCode(value: string) {
  return value
    .replace(/[^0-9A-Za-z-]/g, "")
    .toUpperCase()
    .slice(0, 14);
}

function isCompleteCode(value: string) {
  return value.replace(/-/g, "").length >= 6;
}

export default function AdminOtp() {
  const location = useLocation();
  const manageRequested = new URLSearchParams(location.search).get("manage") === "1";
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<OtpStatus | null>(null);
  const [view, setView] = useState<View>(manageRequested ? "manage" : "verify");
  const [setupData, setSetupData] = useState<SetupData | null>(null);
  const [setupCode, setSetupCode] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const setupSubmittingRef = useRef(false);
  const verifySubmittingRef = useRef(false);
  const disableSubmittingRef = useRef(false);
  const resetSubmittingRef = useRef(false);

  const load = useCallback(
    async (requestedView?: View) => {
      try {
        setLoading(true);
        setError(null);
        setSetupData(null);
        setBackupCodes(null);
        setSetupCode("");
        setVerifyCode("");
        setDisableCode("");
        setResetCode("");
        const current = await adminApiService.getOwnOtpStatus();
        setStatus(current);
        const nextView: View = requestedView
          ? requestedView
          : current.pending
            ? "setup"
            : current.enabled
              ? manageRequested
                ? "manage"
                : "verify"
              : manageRequested
                ? "manage"
                : "setup";
        setView(nextView);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load OTP status");
      } finally {
        setLoading(false);
      }
    },
    [manageRequested]
  );

  useEffect(() => {
    load();
  }, [load]);

  const startSetup = useCallback(async () => {
    try {
      setError(null);
      const init = await adminApiService.ownOtpSetupInit();
      setSetupData({ secret: init.secret, provisioningUri: init.provisioning_uri });
      setStatus((prev) =>
        prev
          ? { ...prev, enabled: false, pending: true, verified: false }
          : { enabled: false, pending: true, verified: false }
      );
      setView("setup");
      setSetupCode("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start OTP setup");
    }
  }, []);

  useEffect(() => {
    if (!loading && view === "setup" && !setupData) {
      if (status?.pending || (!manageRequested && !status?.enabled)) {
        startSetup();
      }
    }
  }, [loading, status, view, setupData, startSetup, manageRequested]);

  const doSetupVerify = async (input?: string) => {
    const nextCode = (input ?? setupCode).replace(/[^0-9]/g, "").slice(0, 6);
    if (nextCode.length !== 6) return;
    if (setupSubmittingRef.current) return;
    setupSubmittingRef.current = true;
    try {
      setError(null);
      const res = await adminApiService.ownOtpSetupVerify(nextCode);
      setBackupCodes(res.backup_codes || []);
      setStatus((prev) =>
        prev
          ? { ...prev, enabled: true, pending: false, verified: true }
          : { enabled: true, pending: false, verified: true }
      );
      setView("backup");
      setSetupCode("");
      setSetupData(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification failed");
    } finally {
      setupSubmittingRef.current = false;
    }
  };

  const doVerify = async (input?: string) => {
    const nextCode = (input ?? verifyCode).replace(/[^0-9A-Za-z-]/g, "").toUpperCase();
    const raw = nextCode.replace(/[^0-9A-Z-]/g, "");
    if (raw.replace(/-/g, "").length < 6) return;
    if (verifySubmittingRef.current) return;
    verifySubmittingRef.current = true;
    try {
      setError(null);
      await adminApiService.ownOtpVerify(nextCode);
      window.location.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification failed");
    } finally {
      verifySubmittingRef.current = false;
    }
  };

  const doDisable = async () => {
    const raw = disableCode.replace(/\s+/g, "");
    if (raw.length < 6) return;
    if (disableSubmittingRef.current) return;
    disableSubmittingRef.current = true;
    try {
      setError(null);
      await adminApiService.ownOtpDisable(disableCode);
      setDisableCode("");
      await load("manage");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to disable OTP");
    } finally {
      disableSubmittingRef.current = false;
    }
  };

  const doReset = async () => {
    const raw = resetCode.replace(/\s+/g, "");
    if (raw.length < 6) return;
    if (resetSubmittingRef.current) return;
    resetSubmittingRef.current = true;
    try {
      setError(null);
      const init = await adminApiService.ownOtpReset(resetCode);
      setSetupData({ secret: init.secret, provisioningUri: init.provisioning_uri });
      setStatus((prev) =>
        prev
          ? { ...prev, enabled: false, pending: true, verified: false }
          : { enabled: false, pending: true, verified: false }
      );
      setView("setup");
      setResetCode("");
      setBackupCodes(null);
      setSetupCode("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to reset OTP");
    } finally {
      resetSubmittingRef.current = false;
    }
  };

  const showView = (next: View) => {
    setView(next);
    setDisableCode("");
    setResetCode("");
    setError(null);
  };

  const cancel = (
    <Button variant="secondary" onClick={() => showView("manage")}>
      Cancel
    </Button>
  );

  const renderSetup = () =>
    setupData ? (
      <Form
        onSubmit={(event) => {
          event.preventDefault();
          void doSetupVerify();
        }}
      >
        <AuthenticatorSetup provisioningUri={setupData.provisioningUri} secret={setupData.secret} />
        <Field label="Enter the 6-digit code" error={error} required>
          <CodeInput
            value={setupCode}
            onChange={(event) => {
              const nextValue = event.target.value.replace(/[^0-9]/g, "").slice(0, 6);
              setSetupCode(nextValue);
              if (nextValue.length === 6) void doSetupVerify(nextValue);
            }}
            autoFocus
            placeholder="123456"
          />
        </Field>
        <Button type="submit" fullWidth disabled={setupCode.length !== 6}>
          Verify
        </Button>
      </Form>
    ) : error ? (
      <Alert
        tone="danger"
        action={
          <Button variant="secondary" size="compact" onClick={startSetup}>
            Try again
          </Button>
        }
      >
        {error}
      </Alert>
    ) : (
      <LoadingState label="Preparing your QR code" />
    );

  const renderVerify = () => (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        void doVerify();
      }}
    >
      <Field
        label="Authenticator code"
        hint="You can also use a backup code."
        error={error}
        required
      >
        <CodeInput
          length={14}
          value={verifyCode}
          onChange={(event) => {
            const nextValue = cleanCode(event.target.value);
            setVerifyCode(nextValue);
            if (/^[0-9]{6}$/.test(nextValue)) void doVerify(nextValue);
          }}
          inputMode="text"
          autoFocus
          placeholder="123456"
        />
      </Field>
      <Button type="submit" fullWidth disabled={!isCompleteCode(verifyCode)}>
        Verify
      </Button>
    </Form>
  );

  const renderManage = () => (
    <div className={styles.stack}>
      {error && <Alert tone="danger">{error}</Alert>}
      <p>
        {status?.enabled
          ? "Two-factor authentication is enabled"
          : status?.pending
            ? "Two-factor authentication setup is waiting for you to verify a code"
            : "Two-factor authentication is not set up"}
      </p>
      {status?.enabled && (
        <DetailList
          items={[
            { label: "Set up", value: formatDate(status.created_at) || "Unknown" },
            { label: "Last used", value: formatDate(status.last_used_at) || "Never" },
          ]}
        />
      )}
      <div className={styles.actions}>
        {status?.enabled || status?.pending ? (
          <Button variant="secondary" onClick={() => showView("reset")}>
            Set up again
          </Button>
        ) : (
          <Button onClick={startSetup}>Set up two-factor</Button>
        )}
        {status?.enabled && (
          <Button variant="danger" onClick={() => showView("disable")}>
            Turn off
          </Button>
        )}
      </div>
    </div>
  );

  const renderConfirm = (options: {
    title: string;
    description: string;
    value: string;
    onChange: (value: string) => void;
    onConfirm: () => Promise<void>;
    action: string;
    danger?: boolean;
  }) => (
    <Form
      className={styles.stack}
      onSubmit={(event) => {
        event.preventDefault();
        void options.onConfirm();
      }}
    >
      <div>
        <h2 className={styles.heading}>{options.title}</h2>
        <p className={styles.text}>{options.description}</p>
      </div>
      <Field label="Authenticator or backup code" error={error} required>
        <CodeInput
          length={14}
          value={options.value}
          onChange={(event) => options.onChange(cleanCode(event.target.value))}
          inputMode="text"
          placeholder="123456"
        />
      </Field>
      <div className={styles.actions}>
        <Button
          type="submit"
          variant={options.danger ? "danger" : "primary"}
          disabled={!isCompleteCode(options.value)}
        >
          {options.action}
        </Button>
        {cancel}
      </div>
    </Form>
  );

  const renderBackupCodes = () => (
    <div className={styles.stack}>
      <Alert tone="success" title="Save your backup codes">
        Each code works once if you lose your authenticator.
      </Alert>
      <BackupCodes codes={backupCodes || []} />
      <Button
        fullWidth
        onClick={async () => {
          if (manageRequested) {
            setBackupCodes(null);
            await load("manage");
          } else {
            window.location.replace("/");
          }
        }}
      >
        Continue
      </Button>
    </div>
  );

  const renderView = () => {
    if (loading) return <LoadingState />;
    if (view === "setup") return renderSetup();
    if (view === "verify") return renderVerify();
    if (view === "backup") return renderBackupCodes();
    if (view === "disable")
      return renderConfirm({
        title: "Turn off two-factor",
        description: "Your account will be protected by your password alone.",
        value: disableCode,
        onChange: setDisableCode,
        onConfirm: doDisable,
        action: "Turn off",
        danger: true,
      });
    if (view === "reset")
      return renderConfirm({
        title: "Set up again",
        description: "Confirm it is you, then scan a new QR code. Your old codes stop working.",
        value: resetCode,
        onChange: setResetCode,
        onConfirm: doReset,
        action: "Continue",
      });
    return renderManage();
  };

  if (manageRequested) {
    return (
      <Page narrow>
        <PageHeader
          title="Two-Factor Authentication"
          description="Protect your admin account with a code from an authenticator app."
        />
        <Section>
          <div className={styles.panel}>{renderView()}</div>
        </Section>
      </Page>
    );
  }

  return (
    <AuthFrame
      title="Two-Factor Authentication"
      description={
        view === "setup"
          ? "Scan the QR code with your authenticator app, then enter the code it shows."
          : undefined
      }
    >
      {renderView()}
    </AuthFrame>
  );
}
