import { ActionBar, Alert, Button, Dialog, Field, Form, Input } from "@DarkAuth/ui";
import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toBase64Url } from "../services/crypto";
import styles from "./SettingsSecurity.module.css";

function generateDraft() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  try {
    return { secret: toBase64Url(bytes), id: `rk_${crypto.randomUUID()}` };
  } finally {
    bytes.fill(0);
  }
}

export function RecoveryKeySetup({
  replacing,
  onCancel,
  onSave,
}: {
  replacing: boolean;
  onCancel: () => void;
  onSave: (secret: string, id: string) => Promise<void>;
}) {
  const [draft] = useState(generateDraft);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [confirming, setConfirming] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (confirming) input.current?.focus();
  }, [confirming]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(draft.secret);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  const save = async () => {
    if (saving) return;
    if (draft.secret !== value.trim()) {
      setError("The keys don’t match. Check that you copied the entire key.");
      input.current?.select();
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave(draft.secret, draft.id);
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Couldn’t activate this key. Try again."
      );
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onCancel();
      }}
      title={confirming ? "Check your saved copy" : "Save your recovery key"}
      description={
        confirming
          ? "Paste the key from your saved copy to make sure you can use it later."
          : "Save this key in a password manager or another private place you can access without this device. You won’t see it again after setup."
      }
    >
      {confirming ? (
        <Form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <Field label="Confirm recovery key" error={error} required>
            <Input
              ref={input}
              type="password"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={saving}
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setError("");
              }}
            />
          </Field>
          {replacing && (
            <Alert tone="warning">
              Replacing your recovery key will disable all previous recovery keys.
            </Alert>
          )}
          <div className={styles.confirmActions}>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setValue("");
                setError("");
                setCopyState("idle");
                setConfirming(false);
              }}
            >
              Show key again
            </Button>
            <Button type="submit" loading={saving} disabled={!value.trim()}>
              {replacing ? "Replace recovery key" : "Activate recovery key"}
            </Button>
          </div>
        </Form>
      ) : (
        <>
          <code className={styles.recoveryKey} dir="ltr">
            {draft.secret}
          </code>
          <Button
            variant="secondary"
            icon={
              copyState === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />
            }
            onClick={copy}
          >
            <span role="status">{copyState === "copied" ? "Copied" : "Copy key"}</span>
          </Button>
          {copyState === "failed" && (
            <Alert>Copy the key manually. Your browser blocked clipboard access.</Alert>
          )}
          {replacing && (
            <p className={styles.text}>Your current key works until you confirm the replacement.</p>
          )}
          <ActionBar>
            <Button variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
            <Button onClick={() => setConfirming(true)}>I’ve saved it</Button>
          </ActionBar>
        </>
      )}
    </Dialog>
  );
}
