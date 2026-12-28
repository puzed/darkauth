import { ActionBar, Alert, Button, Field, Form, PasswordInput } from "@DarkAuth/ui";
import { useState } from "react";
import {
  unlockArkWithExportKey,
  withPasswordProof,
  wrapPasswordKeys,
} from "../services/accountUnlock";
import apiService from "../services/api";
import cryptoService, { sha256Base64Url } from "../services/crypto";
import opaqueService, { type OpaqueRegistrationFinishResult } from "../services/opaque";
import { resolveAccountKeyId } from "../services/sessionUnlock";
import { getUnlockedArk, saveUnlockedArk } from "../services/unlockedArk";
import styles from "./ChangePassword.module.css";

interface ChangePasswordProps {
  sub: string;
  email?: string | null;
  signInEmail?: string | null;
  onSuccess?: () => void;
}

async function changePassword(
  sub: string,
  email: string,
  currentPassword: string,
  newPassword: string
) {
  await withPasswordProof(email, currentPassword, async (exportKey, provePassword) => {
    const { reauth_token } = await provePassword();
    const policy = await apiService.getUnlockPolicy();
    const registration = await opaqueService.startRegistration(newPassword, email);
    let finish: OpaqueRegistrationFinishResult | undefined;
    let ark: Uint8Array | null = null;
    try {
      if (policy.allowPasswordEnvelope) {
        ark = (await getUnlockedArk(sub)) ?? (await unlockArkWithExportKey(sub, exportKey));
      }
      const start = await apiService.passwordChangeStart(registration.request);
      finish = await opaqueService.finishRegistration(
        start.message,
        start.serverPublicKey,
        registration.state,
        start.identityU
      );
      const keys = ark
        ? await wrapPasswordKeys(sub, await resolveAccountKeyId(sub), ark, finish.exportKey)
        : undefined;
      await apiService.passwordChangeFinish(
        finish.request,
        await sha256Base64Url(finish.exportKey),
        reauth_token,
        keys
      );
      if (ark) await saveUnlockedArk(sub, ark);
    } finally {
      opaqueService.clearState(registration.state);
      if (finish) cryptoService.clearSensitiveData(finish.passwordKey, finish.exportKey);
      ark?.fill(0);
    }
  });
}

export default function ChangePassword({
  sub,
  email,
  signInEmail,
  onSuccess,
}: ChangePasswordProps) {
  const [oldPassword, setOldPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (!password || password.length < 12) {
      setError("Password must be at least 12 characters");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    if (!oldPassword) {
      setError("Current password is required");
      return;
    }

    setLoading(true);
    try {
      const currentSignInEmail = signInEmail || email;
      if (!currentSignInEmail) throw new Error("Missing email for verification");
      await changePassword(sub, currentSignInEmail, oldPassword, password);
      setInfo("Password changed.");
      onSuccess?.();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to change password";
      setError(msg === "DarkAuth password is incorrect." ? "Current password is incorrect" : msg);
    } finally {
      setLoading(false);
    }
  };

  const currentError = !!error?.includes("Current password");
  const newError = !!error?.includes("Password must");
  const confirmError = !!error?.includes("match");

  return (
    <Form className={styles.stack} onSubmit={handleSubmit}>
      {error && !currentError && !newError && !confirmError && <Alert tone="danger">{error}</Alert>}
      {info && <Alert tone="success">{info}</Alert>}
      <Field label="Current password" error={currentError ? error : null} required>
        <PasswordInput
          value={oldPassword}
          onChange={(event) => setOldPassword(event.target.value)}
          placeholder="Enter your current password"
          disabled={loading}
          autoComplete="current-password"
        />
      </Field>
      <Field
        label="New password"
        hint="Must be at least 12 characters"
        error={newError ? error : null}
        required
      >
        <PasswordInput
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Create a new password"
          disabled={loading}
          autoComplete="new-password"
        />
      </Field>
      <Field label="Confirm new password" error={confirmError ? error : null} required>
        <PasswordInput
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          placeholder="Enter it again"
          disabled={loading}
          autoComplete="new-password"
        />
      </Field>
      <ActionBar>
        <Button type="submit" loading={loading}>
          {loading ? "Updating password..." : "Update password"}
        </Button>
      </ActionBar>
    </Form>
  );
}
