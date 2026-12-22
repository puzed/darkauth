import { Alert, Button, EmptyState, Identity, LoadingState, RadioCards } from "@DarkAuth/ui";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import apiService, { type UserOrganization } from "../services/api";
import AuthFrame from "./AuthFrame";

interface SwitchOrgProps {
  sessionData: { sub: string; name?: string; email?: string; organizationId?: string };
  onOrganizationChanged?: (organization: {
    organizationId: string;
    organizationSlug?: string;
  }) => void;
}

function getLocalReturnPath(returnTo: string | null): string | null {
  if (!returnTo) return null;
  if (!returnTo.startsWith("/") || returnTo.startsWith("//")) return null;
  return returnTo;
}

function getRedirectTarget(
  response: { returnTo?: string; return_to?: string; redirectUrl?: string; redirect_url?: string },
  returnTo: string | null
): string {
  return (
    response.redirectUrl ||
    response.redirect_url ||
    response.returnTo ||
    response.return_to ||
    getLocalReturnPath(returnTo) ||
    "/apps"
  );
}

export default function SwitchOrg({ sessionData, onOrganizationChanged }: SwitchOrgProps) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get("return_to");
  const clientId = searchParams.get("client_id") || undefined;
  const requestedOrganizationId = searchParams.get("organization_id") || "";
  const [organizations, setOrganizations] = useState<UserOrganization[]>([]);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState(
    requestedOrganizationId || sessionData.organizationId || ""
  );
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeOrganizations = useMemo(
    () =>
      organizations.filter((organization) =>
        organization.status ? organization.status === "active" : true
      ),
    [organizations]
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiService
      .getOrganizations()
      .then((response) => {
        if (cancelled) return;
        const nextOrganizations = response.organizations || [];
        const nextActiveOrganizations = nextOrganizations.filter((organization) =>
          organization.status ? organization.status === "active" : true
        );
        setOrganizations(nextOrganizations);
        setSelectedOrganizationId((current) => {
          if (current && nextActiveOrganizations.some((org) => org.organizationId === current)) {
            return current;
          }
          return nextActiveOrganizations.length === 1
            ? nextActiveOrganizations[0].organizationId
            : "";
        });
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load your organizations. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async () => {
    if (!selectedOrganizationId) {
      setError("Choose an organization to continue.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await apiService.setSessionOrganization(selectedOrganizationId, {
        returnTo: returnTo || undefined,
        clientId,
      });
      onOrganizationChanged?.(response);
      window.location.href = getRedirectTarget(response, returnTo);
    } catch (err) {
      if (err instanceof Error && err.message.includes("not found")) {
        setError("Your account cannot switch to the selected organization.");
      } else {
        setError(err instanceof Error ? err.message : "Unable to switch organization.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthFrame
      wide
      title="Switch organization"
      description="Choose the active organization connected apps should use for this session."
    >
      <Identity
        label="Signed in as"
        name={sessionData.name || sessionData.email || "Account"}
        detail={sessionData.name ? sessionData.email : undefined}
      />
      {loading ? (
        <LoadingState label="Loading organizations" />
      ) : activeOrganizations.length === 0 ? (
        <EmptyState title="No active organizations">
          Your account is not a member of any active organization.
        </EmptyState>
      ) : (
        <RadioCards
          label="Organizations"
          name="organization_id"
          value={selectedOrganizationId}
          onValueChange={setSelectedOrganizationId}
          options={activeOrganizations.map((organization) => ({
            value: organization.organizationId,
            label: organization.name,
            hint: organization.slug,
          }))}
        />
      )}
      {error && <Alert tone="danger">{error}</Alert>}
      <Button
        fullWidth
        onClick={handleSubmit}
        loading={submitting}
        disabled={loading || activeOrganizations.length === 0 || !selectedOrganizationId}
      >
        {submitting ? "Switching..." : "Switch organization"}
      </Button>
      <Button variant="secondary" fullWidth onClick={() => navigate("/apps")} disabled={submitting}>
        Cancel
      </Button>
    </AuthFrame>
  );
}
