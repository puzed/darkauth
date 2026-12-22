import { Alert, Button } from "@DarkAuth/ui";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import apiService from "../services/api";
import { logger } from "../services/logger";
import { clearAllUnlockedArks } from "../services/unlockedArk";
import AuthFrame from "./AuthFrame";

export default function LogoutView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [signedOut, setSignedOut] = useState(searchParams.get("signed_out") === "1");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const params = useMemo(
    () => ({
      post_logout_redirect_uri: searchParams.get("post_logout_redirect_uri") || undefined,
      client_id: searchParams.get("client_id") || undefined,
      state: searchParams.get("state") || undefined,
    }),
    [searchParams]
  );

  const signOut = async () => {
    try {
      setLoading(true);
      setError(null);
      clearAllUnlockedArks();
      const response = await apiService.endSession(params);
      if (response.redirect_uri) {
        window.location.assign(response.redirect_uri);
        return;
      }
      setSignedOut(true);
    } catch (eventError) {
      logger.error(eventError, "Logout failed");
      setError(eventError instanceof Error ? eventError.message : "Failed to sign out");
      setLoading(false);
    }
  };

  if (signedOut) {
    return (
      <AuthFrame title="Signed out">
        <Alert tone="success">You have been signed out.</Alert>
        <Button fullWidth asChild>
          <Link to="/login">Sign in again</Link>
        </Button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Sign out?" description="You will need to sign in again to use your apps.">
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <Button fullWidth onClick={signOut} loading={loading}>
        {loading ? "Signing out..." : "Sign out"}
      </Button>
      <Button variant="secondary" fullWidth onClick={() => navigate("/apps")} disabled={loading}>
        Cancel
      </Button>
    </AuthFrame>
  );
}
