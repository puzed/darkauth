import { ActionBar, Alert, Button, Form, Page, PageHeader, Section, toast } from "@DarkAuth/ui";
import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router";
import AdminUserFields, {
  type AdminUserDraft,
  adminUserDraftError,
} from "@/components/AdminUserFields";
import BackLink from "@/components/BackLink";
import TemporaryPasswordDialog, {
  type TemporaryPasswordTarget,
} from "@/components/TemporaryPasswordDialog";
import { errorMessage } from "@/lib/attempt";
import adminApiService from "@/services/api";
import { generatePassword, setAdminPassword } from "@/services/passwords";

export default function AdminUserCreate() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<AdminUserDraft>({ email: "", name: "", role: "read" });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<TemporaryPasswordTarget | null>(null);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const draftError = adminUserDraftError(draft);
    setError(draftError);
    if (draftError) return;
    setSubmitting(true);
    try {
      const admin = await adminApiService.createAdminUser(draft);
      try {
        const password = generatePassword();
        await setAdminPassword(admin.id, password);
        setCreated({ name: admin.email, password });
      } catch {
        toast({
          title: "Admin added without a password",
          description: "Set a temporary password from the list.",
          tone: "warning",
        });
        navigate("/settings/admin-users");
      }
    } catch (createError) {
      setError(errorMessage(createError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Page narrow>
      <PageHeader
        back={<BackLink to="/settings/admin-users">Admin users</BackLink>}
        title="Add admin"
        description="You get a temporary password to share with them."
      />
      <Section>
        <Form onSubmit={create}>
          {error && <Alert tone="danger">{error}</Alert>}
          <AdminUserFields draft={draft} onChange={setDraft} disabled={submitting} />
          <ActionBar>
            <Button variant="secondary" asChild>
              <Link to="/settings/admin-users">Cancel</Link>
            </Button>
            <Button type="submit" loading={submitting}>
              Add admin
            </Button>
          </ActionBar>
        </Form>
      </Section>
      <TemporaryPasswordDialog target={created} onClose={() => navigate("/settings/admin-users")} />
    </Page>
  );
}
