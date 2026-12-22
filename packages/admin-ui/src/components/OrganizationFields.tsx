import { Checkbox, Field, FieldGrid, Input } from "@DarkAuth/ui";
import { useState } from "react";
import { slugify } from "@/lib/slug";

export type OrganizationDraft = { name: string; slug: string; forceOtp: boolean };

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
      <Checkbox
        label="Require two-factor authentication"
        hint="Every member must set it up before they can continue."
        checked={draft.forceOtp}
        disabled={disabled}
        onCheckedChange={(forceOtp) => onChange({ ...draft, forceOtp })}
      />
    </>
  );
}
