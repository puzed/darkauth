import { ActionBar, Alert, Button, Form, Page, PageHeader, Section, toast } from "@DarkAuth/ui";
import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router";
import BackLink from "@/components/BackLink";
import OrganizationFields, { type OrganizationDraft } from "@/components/OrganizationFields";
import { errorMessage } from "@/lib/attempt";
import adminApiService from "@/services/api";

export default function OrganizationCreate() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<OrganizationDraft>({
    name: "",
    slug: "",
    authenticationPolicy: "default",
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.name.trim()) {
      setError("Enter a name for this organization.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const organization = await adminApiService.createOrganization({
        name: draft.name.trim(),
        slug: draft.slug.trim() || undefined,
        authenticationPolicy: draft.authenticationPolicy,
      });
      toast({ title: "Organization created", tone: "success" });
      navigate(
        organization.organizationId
          ? `/organizations/${encodeURIComponent(organization.organizationId)}`
          : "/organizations"
      );
    } catch (createError) {
      setError(errorMessage(createError));
      setSubmitting(false);
    }
  };

  return (
    <Page narrow>
      <PageHeader
        back={<BackLink to="/organizations">Organizations</BackLink>}
        title="New organization"
        description="Add members once it exists."
      />
      <Section>
        <Form onSubmit={create}>
          {error && <Alert tone="danger">{error}</Alert>}
          <OrganizationFields draft={draft} onChange={setDraft} disabled={submitting} />
          <ActionBar>
            <Button variant="secondary" asChild>
              <Link to="/organizations">Cancel</Link>
            </Button>
            <Button type="submit" loading={submitting}>
              Create organization
            </Button>
          </ActionBar>
        </Form>
      </Section>
    </Page>
  );
}
