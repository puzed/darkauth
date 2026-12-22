import {
  ActionBar,
  Button,
  Field,
  Form,
  Page,
  PageHeader,
  PasswordInput,
  Section,
  toast,
} from "@DarkAuth/ui";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import AuthFrame from "@/components/AuthFrame";
import adminApiService from "@/services/api";
import { sha256Base64Url } from "@/services/hash";
import adminOpaqueService from "@/services/opaque";

export default function ResetPassword({ forced = false }: { forced?: boolean }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    (async () => {
      try {
        const s = await adminApiService.getAdminSession();
        if (s?.email) setEmail(s.email);
      } catch {}
    })();
  }, []);

  const submit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!password || password.length < 3) {
      setError("Password must be at least 3 characters");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    try {
      setSubmitting(true);
      if (email) {
        try {
          const loginStart = await adminOpaqueService.startLogin(email, password);
          const serverStart = await adminApiService.adminOpaqueLoginStart({
            email,
            request: loginStart.request,
          });
          try {
            await adminOpaqueService.finishLogin(serverStart.message, loginStart.state);
            setError("New password cannot be your current password");
            setSubmitting(false);
            return;
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            if (
              !msg.toLowerCase().includes("incorrect") &&
              !msg.toLowerCase().includes("password")
            ) {
              throw e;
            }
          }
        } catch (_e) {}
      }
      const start = await adminOpaqueService.startRegistration(password);
      const startResp = await adminApiService.adminPasswordChangeStart(start.request);
      const finish = await adminOpaqueService.finishRegistration(
        startResp.message,
        startResp.serverPublicKey,
        start.state,
        startResp.identityU
      );
      const exportKeyHash = await sha256Base64Url(finish.passwordKey);
      await adminApiService.adminPasswordChangeFinish(finish.request, exportKeyHash);
      toast({ title: "Password updated", tone: "success" });
      await adminApiService.getAdminSession();
      window.location.href = "/";
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to change password");
    } finally {
      setSubmitting(false);
    }
  };

  const fields = (
    <>
      <Field label="New password" required>
        <PasswordInput
          name="password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setError(null);
          }}
          placeholder="Enter a new password"
          disabled={submitting}
          autoComplete="new-password"
        />
      </Field>
      <Field label="Confirm password" error={error} required>
        <PasswordInput
          name="confirmPassword"
          value={confirm}
          onChange={(event) => {
            setConfirm(event.target.value);
            setError(null);
          }}
          placeholder="Enter it again"
          disabled={submitting}
          autoComplete="new-password"
        />
      </Field>
    </>
  );
  const submitButton = (
    <Button type="submit" fullWidth={forced} loading={submitting}>
      Update password
    </Button>
  );

  if (forced) {
    return (
      <AuthFrame
        title="Choose a new password"
        description="You need a new password before you can continue."
      >
        <Form onSubmit={submit}>
          {fields}
          {submitButton}
        </Form>
      </AuthFrame>
    );
  }

  return (
    <Page narrow>
      <PageHeader title="Change password" description="For your own admin account." />
      <Section>
        <Form onSubmit={submit}>
          {fields}
          <ActionBar>
            <Button variant="secondary" disabled={submitting} onClick={() => navigate("/")}>
              Cancel
            </Button>
            {submitButton}
          </ActionBar>
        </Form>
      </Section>
    </Page>
  );
}
