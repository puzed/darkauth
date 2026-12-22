import { Badge, Page, PageHeader, toast } from "@DarkAuth/ui";
import { useCallback } from "react";
import { useNavigate, useParams } from "react-router";
import BackLink from "@/components/BackLink";
import PageStatus from "@/components/PageStatus";
import RoleForm, { type RoleDraft } from "@/components/RoleForm";
import { useResource } from "@/hooks/useResource";
import { errorMessage } from "@/lib/attempt";
import adminApiService from "@/services/api";

const back = <BackLink to="/roles">Roles</BackLink>;

export default function RoleEdit() {
  const { roleId = "" } = useParams<{ roleId: string }>();
  const navigate = useNavigate();
  const load = useCallback(async () => {
    const [role, permissions] = await Promise.all([
      adminApiService.getRole(roleId),
      adminApiService.getPermissions(),
    ]);
    return { role, permissions };
  }, [roleId]);
  const { data, error, reload } = useResource(load);

  if (!data) return <PageStatus title="Role" back={back} error={error} onRetry={reload} />;
  const { role, permissions } = data;

  const save = async (draft: RoleDraft) => {
    try {
      await adminApiService.updateRole(role.id, {
        name: draft.name,
        description: draft.description.trim() || undefined,
        assignable: draft.assignable,
        defaultMember: draft.defaultMember,
        defaultCreator: draft.defaultCreator,
      });
      await adminApiService.updateRolePermissions(role.id, draft.permissionKeys);
      toast({ title: "Role saved", tone: "success" });
      navigate("/roles");
      return null;
    } catch (saveError) {
      return errorMessage(saveError);
    }
  };

  return (
    <Page>
      <PageHeader
        back={back}
        title={role.name}
        description={role.description}
        actions={role.system && <Badge>Built in</Badge>}
      />
      <RoleForm
        key={role.id}
        editing
        initial={{
          key: role.key,
          name: role.name,
          description: role.description || "",
          assignable: role.assignable === true,
          defaultMember: role.defaultMember === true || role.default_member === true,
          defaultCreator: role.defaultCreator === true || role.default_creator === true,
          permissionKeys:
            role.permissionKeys || role.permissions?.map((permission) => permission.key) || [],
        }}
        permissions={permissions}
        submitLabel="Save changes"
        onSubmit={save}
      />
    </Page>
  );
}
