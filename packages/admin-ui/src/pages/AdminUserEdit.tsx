import {
  ActionBar,
  Alert,
  Button,
  DetailList,
  Form,
  Page,
  PageHeader,
  Section,
  useConfirm,
} from "@DarkAuth/ui";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import AdminUserFields, {
  type AdminUserDraft,
  adminUserDraftError,
} from "@/components/AdminUserFields";
import BackLink from "@/components/BackLink";
import PageStatus from "@/components/PageStatus";
import { useResource } from "@/hooks/useResource";
import { attempt } from "@/lib/attempt";
import { formatDateTime } from "@/lib/format";
import adminApiService from "@/services/api";

const back = <BackLink to="/settings/admin-users">Admin users</BackLink>;

export default function AdminUserEdit() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [draft, setDraft] = useState<AdminUserDraft>({ email: "", name: "", role: "read" });
  const [invalid, setInvalid] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const load = useCallback(() => adminApiService.getAdminUser(id), [id]);
  const { data: admin, error, reload } = useResource(load);

  useEffect(() => {
    if (admin) setDraft({ email: admin.email, name: admin.name, role: admin.role });
  }, [admin]);

  if (!admin) return <PageStatus title="Admin user" back={back} error={error} onRetry={reload} />;

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const draftError = adminUserDraftError(draft);
    setInvalid(draftError);
    if (draftError) return;
    setSubmitting(true);
    const saved = await attempt(() => adminApiService.updateAdminUser(id, draft), {
      success: "Admin saved",
      failure: "Unable to save admin",
    });
    if (saved) await reload();
    setSubmitting(false);
  };

  const deleteAdmin = async () => {
    const confirmed = await confirm({
      title: `Delete ${admin.email}?`,
      description: "They can no longer sign in to this admin panel.",
      confirmLabel: "Delete admin",
      danger: true,
    });
    if (!confirmed) return;
    const deleted = await attempt(() => adminApiService.deleteAdminUser(id), {
      success: "Admin deleted",
      failure: "Unable to delete admin",
    });
    if (deleted) navigate("/settings/admin-users");
  };

  return (
    <Page narrow>
      <PageHeader back={back} title={admin.name} description={admin.email} />
      {admin.passwordResetRequired && (
        <Alert tone="warning">They must choose a new password when they next sign in.</Alert>
      )}
      <Section title="Details">
        <Form onSubmit={save}>
          {invalid && <Alert tone="danger">{invalid}</Alert>}
          <AdminUserFields draft={draft} onChange={setDraft} disabled={submitting} />
          <DetailList items={[{ label: "Created", value: formatDateTime(admin.createdAt) }]} />
          <ActionBar>
            <Button type="submit" loading={submitting}>
              Save changes
            </Button>
          </ActionBar>
        </Form>
      </Section>
      <Section
        title="Delete admin"
        description="Removes their access to this admin panel."
        actions={
          <Button variant="danger" onClick={deleteAdmin}>
            Delete admin
          </Button>
        }
      />
    </Page>
  );
}
