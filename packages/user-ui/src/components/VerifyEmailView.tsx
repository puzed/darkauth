import { Alert, Button, Field, Form, Input, LoadingState } from "@DarkAuth/ui";
import { type FormEvent, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import apiService from "../services/api";
import AuthFrame from "./AuthFrame";

export default function VerifyEmailView() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("Verifying your email...");
  const [success, setSuccess] = useState(false);
  const [email, setEmail] = useState("");
  const [resending, setResending] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resent, setResent] = useState<string | null>(null);
  const [nextPath, setNextPath] = useState("/login");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token") || "";
    if (!token) {
      setLoading(false);
      setSuccess(false);
      setMessage("Verification link is invalid or expired");
      return;
    }

    apiService
      .verifyEmailToken(token)
      .then((result) => {
        setSuccess(true);
        setMessage(
          result.purpose === "email_change_verify"
            ? "Your email address was changed. Your account details will refresh the next time you open the portal."
            : "Your email is verified. You can now sign in."
        );
        setNextPath(result.purpose === "email_change_verify" ? "/profile" : "/login");
      })
      .catch((error) => {
        setSuccess(false);
        setMessage(
          error instanceof Error ? error.message : "Verification link is invalid or expired"
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <AuthFrame title="Verifying your email">
        <LoadingState label={message} />
      </AuthFrame>
    );
  }

  const resend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim()) {
      setResendError("Enter your email address.");
      return;
    }
    setResending(true);
    setResendError(null);
    try {
      const result = await apiService.resendEmailVerification(email.trim());
      setResent(result.message);
    } catch (error) {
      setResendError(error instanceof Error ? error.message : "Unable to send a new link.");
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthFrame title={success ? "Email verified" : "We could not verify your email"}>
      <Alert tone={success ? "success" : "danger"}>{message}</Alert>
      {!success &&
        (resent ? (
          <Alert tone="success">{resent}</Alert>
        ) : (
          <Form onSubmit={resend}>
            <Field label="Email" error={resendError} required>
              <Input
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setResendError(null);
                }}
                placeholder="Enter your email"
                autoComplete="email"
                disabled={resending}
              />
            </Field>
            <Button type="submit" fullWidth loading={resending}>
              Send a new link
            </Button>
          </Form>
        ))}
      <Button
        variant={success ? "primary" : "secondary"}
        fullWidth
        onClick={() => navigate(nextPath)}
      >
        {success ? "Continue" : "Back to sign in"}
      </Button>
    </AuthFrame>
  );
}
