import {
  ActionBar,
  Alert,
  Button,
  Field,
  Form,
  LoadingState,
  PasswordInput,
  RadioCards,
  Section,
  Select,
} from "@DarkAuth/ui";
import { useEffect, useId, useRef, useState } from "react";
import {
  type ApprovalContext,
  availableUnlockMethods,
  type BrowserUnlockMethod,
  consumeBrowserApproval,
  getInteractiveUnlockAvailability,
  PasswordUnlockError,
  requestBrowserApproval,
  unlockWithPassword,
  unlockWithRecoveryKey,
} from "../services/accountUnlock";
import api from "../services/api";
import cryptoService from "../services/crypto";
import { trustBrowser } from "../services/trustedBrowser";
import { getUnlockedArk, saveUnlockedArk } from "../services/unlockedArk";
import type { UnlockPolicy } from "../services/unlockPolicy";
import { unlockPasskeyArk } from "../services/webauthn";
import styles from "./KeyUnlockPanel.module.css";

interface KeyUnlockPanelProps {
  sub: string;
  email?: string | null;
  onUnlocked: () => void;
}

interface UnlockFlowProps {
  sub: string;
  email?: string | null;
  policy: UnlockPolicy;
  approvalContext?: ApprovalContext;
  deviceAction?: "trust" | "approve" | "recovery";
  onCancel?: () => void;
  previewApproval?: boolean;
  onUnlocked: (ark: Uint8Array) => void | Promise<void>;
}

type Approval = Awaited<ReturnType<typeof requestBrowserApproval>>;
type Availability = Awaited<ReturnType<typeof getInteractiveUnlockAvailability>>;

const methodLabels: Record<BrowserUnlockMethod, string> = {
  passkey: "Passkey",
  approval: "Approval from another browser",
  password: "Password",
  recovery: "Recovery key",
};

const actionLabels: Record<BrowserUnlockMethod, string> = {
  passkey: "Use passkey",
  approval: "Request approval",
  password: "Unlock with Password",
  recovery: "Unlock with recovery key",
};

export function KeyUnlockFlow({
  sub,
  email,
  policy,
  approvalContext,
  deviceAction,
  onCancel,
  previewApproval,
  onUnlocked,
}: UnlockFlowProps) {
  const methodId = useId();
  const onUnlockedRef = useRef(onUnlocked);
  onUnlockedRef.current = onUnlocked;
  const activeRef = useRef<AbortController | null>(null);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [choice, setChoice] = useState<BrowserUnlockMethod>();
  const [credentialId, setCredentialId] = useState("");
  const [secret, setSecret] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approval, setApproval] = useState<Approval | null>(null);
  const [approvalComplete, setApprovalComplete] = useState(false);
  const [browserTrusted, setBrowserTrusted] = useState(false);

  useEffect(() => {
    const lifetime = new AbortController();
    activeRef.current = lifetime;
    const load = async () => {
      if (previewApproval !== undefined) {
        setAvailability({ passkeys: [], recovery: true, approval: previewApproval });
        return;
      }
      const available = await getInteractiveUnlockAvailability(sub, policy);
      if (!lifetime.signal.aborted) setAvailability(available);
    };
    void load().catch((failure) => {
      if (!lifetime.signal.aborted) {
        setAvailability({ passkeys: [], recovery: true, approval: false });
        setError(
          failure instanceof Error ? failure.message : "Could not check encryption unlock methods."
        );
      }
    });
    return () => {
      lifetime.abort();
    };
  }, [policy, previewApproval, sub]);

  useEffect(() => {
    if (!approval || !policy.allowTrustedDeviceApproval) return;
    const polling = new AbortController();
    let timeout: number;
    let attempts = 0;
    const poll = async () => {
      try {
        const ark = await consumeBrowserApproval(sub, approval, polling.signal);
        if (ark) {
          try {
            if (polling.signal.aborted) return;
            await saveUnlockedArk(sub, ark);
            if (polling.signal.aborted) return;
            setApproval(null);
            setApprovalComplete(true);
          } finally {
            cryptoService.clearSensitiveData(ark);
          }
          return;
        }
        if (polling.signal.aborted) return;
        if (++attempts < 41) {
          timeout = window.setTimeout(poll, 3000);
          return;
        }
        setError("Approval timed out. Try again or choose another unlock method.");
      } catch (failure) {
        if (polling.signal.aborted) return;
        setError(failure instanceof Error ? failure.message : "Browser approval failed.");
      }
      setApproval(null);
    };
    void poll();
    return () => {
      polling.abort();
      window.clearTimeout(timeout);
    };
  }, [approval, policy.allowTrustedDeviceApproval, sub]);

  if (!availability) return <LoadingState label="Checking encryption unlock methods" />;

  const methods = availableUnlockMethods(policy, {
    passkey: availability.passkeys.length > 0,
    approval: availability.approval,
    recovery: availability.recovery,
    password: !!email,
  });
  const preferred =
    deviceAction && methods[0] === "approval" && methods.includes("password")
      ? "password"
      : methods[0];
  const method = choice && methods.includes(choice) ? choice : preferred;
  const passkey =
    availability.passkeys.find((entry) => entry.credential_id === credentialId) ??
    availability.passkeys[0];

  const offerTrust = policy.allowTrustedDeviceApproval && !browserTrusted && !deviceAction;

  const runUnlock = async (event: React.FormEvent) => {
    event.preventDefault();
    const signal = activeRef.current?.signal;
    if (!method || loading || previewApproval !== undefined || !signal || signal.aborted) return;
    setLoading(true);
    setError(null);
    let ark: Uint8Array | null = null;
    try {
      switch (method) {
        case "approval": {
          const requested = await requestBrowserApproval(sub, approvalContext);
          if (!signal.aborted) setApproval(requested);
          return;
        }
        case "passkey":
          ark = await unlockPasskeyArk({ sub, credentialId: passkey.credential_id, signal });
          if (!ark)
            throw new Error(
              "This passkey did not unlock your encryption keys. Choose another method."
            );
          break;
        case "password":
          if (!email || !secret) throw new Error("Enter your DarkAuth password.");
          ark = await unlockWithPassword(sub, email, secret);
          break;
        case "recovery":
          if (!secret.trim()) throw new Error("Enter your recovery key.");
          ark = await unlockWithRecoveryKey(sub, secret);
          break;
      }
      if (signal.aborted) return;
      await saveUnlockedArk(sub, ark);
      if (signal.aborted) return;
      setSecret("");
      await onUnlockedRef.current(ark);
    } catch (failure) {
      if (signal.aborted) return;
      if (failure instanceof PasswordUnlockError) {
        setSecret("");
        setChoice(methods.find((option) => option !== "password"));
      }
      setError(failure instanceof Error ? failure.message : "Encryption unlock failed.");
    } finally {
      if (ark) cryptoService.clearSensitiveData(ark);
      if (!signal.aborted) setLoading(false);
    }
  };

  const completeApproval = async (trust: boolean) => {
    const signal = activeRef.current?.signal;
    if (loading || !signal || signal.aborted) return;
    setLoading(true);
    setError(null);
    let ark: Uint8Array | null = null;
    try {
      ark = await getUnlockedArk(sub);
      if (!ark) {
        setApprovalComplete(false);
        throw new Error("Unlock this browser again to continue.");
      }
      if (trust && policy.allowTrustedDeviceApproval && !browserTrusted) {
        await trustBrowser(sub, ark);
        if (!signal.aborted) setBrowserTrusted(true);
      }
      if (!signal.aborted) await onUnlockedRef.current(ark);
    } catch (failure) {
      if (!signal.aborted)
        setError(failure instanceof Error ? failure.message : "Could not continue after approval.");
    } finally {
      if (ark) cryptoService.clearSensitiveData(ark);
      if (!signal.aborted) setLoading(false);
    }
  };

  return (
    <div className={styles.details}>
      {error && <Alert tone="danger">{error}</Alert>}
      {policy.managed && (
        <p className={styles.text}>
          Your organization manages which encryption unlock methods are available.
        </p>
      )}
      {approvalComplete ? (
        <>
          <Alert tone="success">Approved. Encryption keys unlocked for this sign-in.</Alert>
          <ActionBar>
            <Button
              variant={offerTrust ? "secondary" : "primary"}
              onClick={() => completeApproval(false)}
              disabled={loading}
            >
              {deviceAction === "trust" ? "Trust this browser" : "Continue"}
            </Button>
            {offerTrust && (
              <Button onClick={() => completeApproval(true)} loading={loading}>
                Trust this browser and continue
              </Button>
            )}
          </ActionBar>
        </>
      ) : approval && policy.allowTrustedDeviceApproval ? (
        <>
          <h3 className={styles.heading}>Approve from a trusted browser</h3>
          <p className={styles.text}>
            Open Security on a trusted browser and check that this code matches before approving.
          </p>
          <div className={styles.code}>{approval.code}</div>
          <p role="status" className={styles.text}>
            Waiting for approval from another browser…
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              setApproval(null);
              setChoice(methods.find((option) => option !== "approval"));
            }}
          >
            {methods.length > 1 ? "Choose another method" : "Cancel request"}
          </Button>
        </>
      ) : method ? (
        <Form onSubmit={runUnlock}>
          {methods.length > 1 && (
            <RadioCards
              label="Unlock method"
              name={methodId}
              value={method}
              onValueChange={(value) => {
                if (loading) return;
                setChoice(value as BrowserUnlockMethod);
                setSecret("");
                setError(null);
              }}
              options={methods.map((value) => ({ value, label: methodLabels[value] }))}
            />
          )}
          {method === "passkey" && availability.passkeys.length > 1 && (
            <Field label="Passkey">
              <Select
                value={passkey.credential_id}
                onValueChange={setCredentialId}
                disabled={loading}
                options={availability.passkeys.map((entry, index) => ({
                  value: entry.credential_id,
                  label: entry.label || `Passkey ${index + 1}`,
                }))}
              />
            </Field>
          )}
          {(method === "password" || method === "recovery") && (
            <Field label={method === "recovery" ? "Recovery key" : "DarkAuth password"} required>
              <PasswordInput
                value={secret}
                onChange={(event) => setSecret(event.target.value)}
                autoComplete={method === "recovery" ? "off" : "current-password"}
                disabled={loading}
                required
              />
            </Field>
          )}
          <ActionBar>
            {onCancel && (
              <Button variant="secondary" type="button" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button type="submit" loading={loading}>
              {actionLabels[method]}
            </Button>
          </ActionBar>
        </Form>
      ) : (
        <Alert tone="warning">No encryption unlock methods are available for this account.</Alert>
      )}
    </div>
  );
}

export default function KeyUnlockPanel({ sub, email, onUnlocked }: KeyUnlockPanelProps) {
  const [policy, setPolicy] = useState<UnlockPolicy | null>(null);
  const [policyError, setPolicyError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getUnlockPolicy()
      .then((value) => {
        if (!cancelled) setPolicy(value);
      })
      .catch(() => {
        if (!cancelled) setPolicyError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Section
      title="Encryption keys locked"
      description="Unlock your encryption keys to access encrypted apps and manage your keys."
    >
      {policy ? (
        <KeyUnlockFlow key={sub} sub={sub} email={email} policy={policy} onUnlocked={onUnlocked} />
      ) : policyError ? (
        <Alert tone="danger">
          Could not load your encryption unlock policy. Reload to try again.
        </Alert>
      ) : (
        <LoadingState label="Loading encryption unlock policy" />
      )}
    </Section>
  );
}
