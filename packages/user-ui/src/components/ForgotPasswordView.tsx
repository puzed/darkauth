import { Alert, Button, Field, Form, Input } from "@DarkAuth/ui";
import { useState } from "react";
import { Link } from "react-router";
import { useBranding } from "../hooks/useBranding";
import apiService from "../services/api";
import AuthFrame from "./AuthFrame";

const genericMessage = "If an account exists, we sent reset instructions.";

export default function ForgotPasswordView() {
  const branding = useBranding();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email.trim()) {
      setError("Email is required");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid email address");
      return;
    }
    try {
      setLoading(true);
      setError(null);
      await apiService.requestPasswordReset(email);
      setSent(true);
    } catch {
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  const title = branding.getText("forgotPassword", "Forgot your password?");

  if (sent) {
    return (
      <AuthFrame title={title}>
        <Alert tone="success" title="Check your email">
          {genericMessage}
        </Alert>
        <Button variant="secondary" fullWidth asChild>
          <Link to="/login">Back to sign in</Link>
        </Button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title={title}
      description="Enter your email and we will send you a link to reset it."
      footer={
        <>
          Remember your password?{" "}
          <Button variant="link" asChild>
            <Link to="/login">{branding.getText("signin", "Continue")}</Link>
          </Button>
        </>
      }
    >
      <Form onSubmit={submit}>
        <Field label={branding.getText("email", "Email")} error={error} required>
          <Input
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError(null);
            }}
            placeholder={branding.getText("emailPlaceholder", "Enter your email")}
            disabled={loading}
            autoComplete="email"
          />
        </Field>
        <Button type="submit" fullWidth loading={loading}>
          {loading ? "Sending..." : "Send reset instructions"}
        </Button>
      </Form>
    </AuthFrame>
  );
}
