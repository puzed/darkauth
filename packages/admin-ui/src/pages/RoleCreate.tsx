import { Alert, Page, PageHeader, toast } from "@DarkAuth/ui";
import { useCallback } from "react";
import { useNavigate } from "react-router";
import BackLink from "@/components/BackLink";
import RoleForm, { type RoleDraft } from "@/components/RoleForm";
import { useResource } from "@/hooks/useResource";
import { errorMessage } from "@/lib/attempt";
import adminApiService from "@/services/api";

const emptyRole: RoleDraft = {
  key: "",
  name: "",
  description: "",
  assignable: true,
  defaultMember: false,
  defaultCreator: false,
  permissionKeys: [],
};

export default function RoleCreate() {
  const navigate = useNavigate();
  const load = useCallback(() => adminApiService.getPermissions(), []);
  const { data: permissions, error } = useResource(load);

  const create = async (draft: RoleDraft) => {
    try {
      await adminApiService.createRole({
        ...draft,
        description: draft.description.trim() || undefined,
      });
      toast({ title: "Role created", tone: "success" });
      navigate("/roles");
      return null;
    } catch (createError) {
      return errorMessage(createError);
    }
  };

  return (
    <Page>
      <PageHeader back={<BackLink to="/roles">Roles</BackLink>} title="New role" />
      {error && <Alert tone="danger">{error}</Alert>}
      <RoleForm
        initial={emptyRole}
        permissions={error ? [] : permissions}
        submitLabel="Create role"
        onSubmit={create}
      />
    </Page>
  );
}
