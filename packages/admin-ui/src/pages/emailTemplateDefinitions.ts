import type { EmailTemplateKey } from "@/services/api";

export type TemplateDefinition = {
  key: EmailTemplateKey;
  label: string;
  description: string;
  variables: string[];
};

export const templateDefinitions: TemplateDefinition[] = [
  {
    key: "signup_verification",
    label: "Verify email address",
    description: "Sent when someone signs up and has to confirm their address.",
    variables: ["name", "verification_link"],
  },
  {
    key: "signup_existing_account_notice",
    label: "Account already exists",
    description: "Sent when someone signs up with an address that already has an account.",
    variables: ["name", "recovery_link"],
  },
  {
    key: "verification_resend_confirmation",
    label: "New verification link",
    description: "Tells someone that a new verification email is on its way.",
    variables: ["name"],
  },
  {
    key: "email_change_verification",
    label: "Change of email address",
    description: "Sent to the new address so its owner can confirm it.",
    variables: ["name", "verification_link"],
  },
  {
    key: "password_recovery",
    label: "Password reset",
    description: "Sent when someone asks to reset their password.",
    variables: [
      "name",
      "email",
      "reset_link",
      "recovery_link",
      "expires_minutes",
      "requested_at",
      "ip_hint",
    ],
  },
  {
    key: "admin_test_email",
    label: "Test email",
    description: "Sent when an admin tests the email settings.",
    variables: ["sent_at"],
  },
];

const samples: Record<string, string> = {
  name: "Jane Doe",
  email: "jane@example.com",
  verification_link: "https://auth.example.com/verify",
  recovery_link: "https://auth.example.com/reset",
  reset_link: "https://auth.example.com/reset",
  expires_minutes: "30",
  requested_at: "1 January 2030, 09:00",
  sent_at: "1 January 2030, 09:00",
  ip_hint: "192.0.2.1",
};

export function fillSample(text: string): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) => samples[name] ?? match);
}
