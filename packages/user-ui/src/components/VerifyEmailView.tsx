import { Alert, Button, LoadingState } from "@DarkAuth/ui";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import apiService from "../services/api";
import AuthFrame from "./AuthFrame";

export default function VerifyEmailView() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("Verifying your email...");
  const [success, setSuccess] = useState(false);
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

  return (
    <AuthFrame title={success ? "Email verified" : "We could not verify your email"}>
      <Alert tone={success ? "success" : "danger"}>{message}</Alert>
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
