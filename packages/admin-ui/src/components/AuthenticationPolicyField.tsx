import { Alert, Field, Select } from "@DarkAuth/ui";
import type { AuthenticationPolicy } from "@/services/api";

const policies: Record<AuthenticationPolicy, { label: string; description: string }> = {
  default: {
    label: "Default",
    description: "Use the account’s usual sign-in requirements.",
  },
  otp: {
    label: "Authenticator code required",
    description: "Require an authenticator app code or a backup code after sign-in.",
  },
  mfa: {
    label: "Multi-factor authentication",
    description: "Require a passkey with user verification, or a password plus a second factor.",
  },
  phishing_resistant: {
    label: "Phishing-resistant authentication",
    description: "Require a passkey with user verification.",
  },
};

const options = Object.entries(policies).map(([value, { label }]) => ({ value, label }));

export default function AuthenticationPolicyField({
  value,
  onChange,
  disabled,
  organization = false,
}: {
  value: AuthenticationPolicy;
  onChange: (policy: AuthenticationPolicy) => void;
  disabled?: boolean;
  organization?: boolean;
}) {
  return (
    <>
      <Field label="Authentication policy" hint={policies[value].description}>
        <Select
          value={value}
          onValueChange={(selected) => onChange(selected as AuthenticationPolicy)}
          options={options}
          disabled={disabled}
        />
      </Field>
      {value === "phishing_resistant" && (
        <Alert tone="warning">
          {organization
            ? "Ask members to create a passkey in Security and test it before this policy takes effect."
            : "People need a passkey with user verification to continue to this app. They can add one in Security."}
        </Alert>
      )}
    </>
  );
}
