import { Field, Input, RadioCards } from "@DarkAuth/ui";

export type AdminUserDraft = { email: string; name: string; role: "read" | "write" };

export function adminUserDraftError(draft: AdminUserDraft): string | null {
  if (!draft.email.trim()) return "Enter their email address.";
  if (!draft.name.trim()) return "Enter their name.";
  return null;
}

export default function AdminUserFields({
  draft,
  onChange,
  disabled,
}: {
  draft: AdminUserDraft;
  onChange: (draft: AdminUserDraft) => void;
  disabled?: boolean;
}) {
  return (
    <>
      <Field label="Email" required>
        <Input
          type="email"
          value={draft.email}
          onChange={(event) => onChange({ ...draft, email: event.target.value })}
          placeholder="jane@example.com"
          autoComplete="off"
          disabled={disabled}
        />
      </Field>
      <Field label="Name" required>
        <Input
          value={draft.name}
          onChange={(event) => onChange({ ...draft, name: event.target.value })}
          placeholder="Jane Doe"
          autoComplete="off"
          disabled={disabled}
        />
      </Field>
      <RadioCards
        label="Access"
        value={draft.role}
        onValueChange={(role) => onChange({ ...draft, role })}
        options={[
          { value: "read", label: "Read only", hint: "Can look at everything, but not change it." },
          { value: "write", label: "Can edit", hint: "Can change every setting and all data." },
        ]}
      />
    </>
  );
}
