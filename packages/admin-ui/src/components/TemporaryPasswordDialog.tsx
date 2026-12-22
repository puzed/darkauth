import { ActionBar, Alert, Button, Copyable, Dialog } from "@DarkAuth/ui";
import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/attempt";
import { generatePassword } from "@/services/passwords";

export type TemporaryPasswordTarget = {
  name: string;
  setPassword?: (password: string) => Promise<void>;
  password?: string;
};

export default function TemporaryPasswordDialog({
  target,
  onClose,
}: {
  target: TemporaryPasswordTarget | null;
  onClose: () => void;
}) {
  const [createdPassword, setCreatedPassword] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(target);
  if (target) latest.current = target;
  const name = latest.current?.name;
  const password = latest.current?.password ?? createdPassword;

  useEffect(() => {
    if (!target) return;
    setCreatedPassword(null);
    setError(null);
  }, [target]);

  const create = async () => {
    if (!target?.setPassword) return;
    const next = generatePassword();
    setSubmitting(true);
    setError(null);
    try {
      await target.setPassword(next);
      setCreatedPassword(next);
    } catch (createError) {
      setError(errorMessage(createError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={!!target}
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
      title={password ? "Temporary password" : `Set a temporary password for ${name}?`}
      description={
        password
          ? `Share this with ${name}. It is shown once, and they must change it when they sign in.`
          : "Their current password stops working straight away. You get a new password to share with them."
      }
      footer={
        <ActionBar>
          {password ? (
            <Button onClick={onClose}>Done</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button onClick={create} loading={submitting}>
                Create password
              </Button>
            </>
          )}
        </ActionBar>
      }
    >
      {error && <Alert tone="danger">{error}</Alert>}
      {password && <Copyable value={password} label="temporary password" />}
    </Dialog>
  );
}
