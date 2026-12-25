import { Field, FieldGrid, Input } from "@DarkAuth/ui";
import { useState } from "react";
import { slugify } from "@/lib/slug";
import type { AuthenticationPolicy } from "@/services/api";
import AuthenticationPolicyField from "./AuthenticationPolicyField";

export type OrganizationDraft = {
  name: string;
  slug: string;
  authenticationPolicy: AuthenticationPolicy;
};

export default function OrganizationFields({
  draft,
  onChange,
  editing,
  disabled,
}: {
  draft: OrganizationDraft;
  onChange: (draft: OrganizationDraft) => void;
  editing?: boolean;
  disabled?: boolean;
}) {
  const [slugEdited, setSlugEdited] = useState(false);
  return (
    <>
      <FieldGrid>
        <Field label="Name" required>
          <Input
            value={draft.name}
            onChange={(event) =>
              onChange({
                ...draft,
                name: event.target.value,
                slug: editing || slugEdited ? draft.slug : slugify(event.target.value),
              })
            }
            disabled={disabled}
            placeholder="Acme Inc"
          />
        </Field>
        <Field label="Slug" hint="A short name that apps can use">
          <Input
            value={draft.slug}
            onChange={(event) => {
              setSlugEdited(true);
              onChange({ ...draft, slug: event.target.value });
            }}
            disabled={disabled}
            placeholder="acme"
          />
        </Field>
      </FieldGrid>
      <AuthenticationPolicyField
        organization
        value={draft.authenticationPolicy}
        onChange={(authenticationPolicy) => onChange({ ...draft, authenticationPolicy })}
        disabled={disabled}
      />
    </>
  );
}
