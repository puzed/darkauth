import {
  ActionBar,
  Alert,
  Button,
  Checkbox,
  Field,
  FieldGrid,
  Form,
  Input,
  LoadingState,
  Section,
  Toolbar,
} from "@DarkAuth/ui";
import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { plural } from "@/lib/format";
import { slugify } from "@/lib/slug";
import type { Permission } from "@/services/api";
import styles from "./RoleForm.module.css";

export type RoleDraft = {
  key: string;
  name: string;
  description: string;
  assignable: boolean;
  defaultMember: boolean;
  defaultCreator: boolean;
  permissionKeys: string[];
};

export default function RoleForm({
  initial,
  permissions,
  editing,
  submitLabel,
  onSubmit,
}: {
  initial: RoleDraft;
  permissions: Permission[] | null;
  editing?: boolean;
  submitLabel: string;
  onSubmit: (draft: RoleDraft) => Promise<string | null>;
}) {
  const [draft, setDraft] = useState(initial);
  const [keyEdited, setKeyEdited] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const change = (values: Partial<RoleDraft>) => setDraft((current) => ({ ...current, ...values }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.name.trim() || !draft.key.trim()) {
      setError(draft.name.trim() ? "Enter a key for this role." : "Enter a name for this role.");
      return;
    }
    setSubmitting(true);
    setError(await onSubmit(draft));
    setSubmitting(false);
  };

  const term = search.trim().toLowerCase();
  const shown = permissions?.filter((permission) =>
    `${permission.key} ${permission.description}`.toLowerCase().includes(term)
  );

  return (
    <Form onSubmit={submit}>
      {error && <Alert tone="danger">{error}</Alert>}
      <Section title="Details">
        <FieldGrid>
          <Field label="Name" required>
            <Input
              value={draft.name}
              onChange={(event) =>
                change({
                  name: event.target.value,
                  ...(editing || keyEdited ? {} : { key: slugify(event.target.value, "_") }),
                })
              }
              disabled={submitting}
              placeholder="Billing manager"
            />
          </Field>
          <Field
            label="Key"
            hint={editing ? "Cannot be changed" : "What your apps see. Cannot be changed later."}
            required={!editing}
          >
            <Input
              value={draft.key}
              onChange={(event) => {
                setKeyEdited(true);
                change({ key: event.target.value });
              }}
              readOnly={editing}
              disabled={submitting}
              placeholder="billing_manager"
            />
          </Field>
        </FieldGrid>
        <Field label="Description" optional>
          <Input
            value={draft.description}
            onChange={(event) => change({ description: event.target.value })}
            disabled={submitting}
            placeholder="Manages invoices and payment details"
          />
        </Field>
      </Section>
      <Section title="Who gets it">
        <Checkbox
          label="Organization managers can assign it"
          checked={draft.assignable}
          disabled={submitting}
          onCheckedChange={(assignable) => change({ assignable })}
        />
        <Checkbox
          label="Give it to every new member"
          checked={draft.defaultMember}
          disabled={submitting}
          onCheckedChange={(defaultMember) => change({ defaultMember })}
        />
        <Checkbox
          label="Give it to whoever creates an organization"
          checked={draft.defaultCreator}
          disabled={submitting}
          onCheckedChange={(defaultCreator) => change({ defaultCreator })}
        />
      </Section>
      <Section
        title="Permissions"
        description={`${plural(draft.permissionKeys.length, "permission")} selected`}
      >
        {!permissions || !shown ? (
          <LoadingState label="Loading permissions" />
        ) : permissions.length === 0 ? (
          <p className={styles.note}>
            There are no permissions yet. Create them under Permissions.
          </p>
        ) : (
          <>
            {permissions.length > 12 && (
              <Toolbar
                search={search}
                onSearchChange={setSearch}
                searchLabel="Search permissions"
              />
            )}
            {shown.length === 0 && <p className={styles.note}>No permissions match.</p>}
            <div className={styles.permissions}>
              {shown.map((permission) => (
                <Checkbox
                  key={permission.key}
                  label={permission.key}
                  hint={permission.description}
                  checked={draft.permissionKeys.includes(permission.key)}
                  disabled={submitting}
                  onCheckedChange={(checked) =>
                    change({
                      permissionKeys: checked
                        ? [...draft.permissionKeys, permission.key]
                        : draft.permissionKeys.filter((key) => key !== permission.key),
                    })
                  }
                />
              ))}
            </div>
          </>
        )}
      </Section>
      <ActionBar>
        <Button variant="secondary" asChild>
          <Link to="/roles">Cancel</Link>
        </Button>
        <Button type="submit" loading={submitting}>
          {submitLabel}
        </Button>
      </ActionBar>
    </Form>
  );
}
