import type { AdminSetting } from "@/services/api";

export type SettingField = {
  key: string;
  label: string;
  hint?: string;
  kind: "boolean" | "number" | "text" | "password" | "choice" | "json";
  unit?: string;
  min?: number;
  max?: number;
  options?: Array<{ value: string; label: string }>;
  fallback?: unknown;
};

export type SettingGroup = { title: string; description?: string; fields: SettingField[] };
export type SettingSection = { value: string; label: string; groups: SettingGroup[] };

const rateLimits: Array<[string, string]> = [
  ["general", "Everything else"],
  ["auth", "Signing in"],
  ["opaque", "Password checks"],
  ["token", "Tokens"],
  ["otp", "Two-factor codes"],
  ["otp_setup", "Two-factor setup"],
  ["otp_verify", "Two-factor checks"],
  ["otp_disable", "Turning off two-factor"],
  ["otp_regenerate", "New backup codes"],
  ["admin", "Admin panel"],
  ["install", "Install"],
];

export const settingSections: SettingSection[] = [
  {
    value: "accounts",
    label: "Accounts",
    groups: [
      {
        title: "Signing up",
        fields: [
          {
            key: "users.self_registration_enabled",
            label: "Let people sign up",
            hint: "When off, only admins and invitations can add people.",
            kind: "boolean",
          },
          {
            key: "users.require_email_verification",
            label: "Require a verified email address",
            hint: "People confirm their address before they can finish signing in.",
            kind: "boolean",
          },
          {
            key: "email.verification.token_ttl_minutes",
            label: "Verification links last",
            kind: "number",
            unit: "minutes",
            min: 5,
            max: 10080,
          },
          {
            key: "users.prevent_email_enumeration_on_registration",
            label: "Hide whether an address already has an account",
            hint: "Sign-up looks the same for everyone. Needs email verification.",
            kind: "boolean",
          },
        ],
      },
      {
        title: "Forgotten passwords",
        fields: [
          {
            key: "users.password_reset_email_enabled",
            label: "Let people reset their password by email",
            hint: "Set up and turn on email first.",
            kind: "boolean",
            fallback: false,
          },
          {
            key: "users.password_reset_show_login_link",
            label: "Show the forgot password link when signing in",
            kind: "boolean",
            fallback: true,
          },
          {
            key: "users.password_reset_token_ttl_minutes",
            label: "Reset links last",
            kind: "number",
            unit: "minutes",
            min: 5,
            max: 1440,
            fallback: 30,
          },
          {
            key: "users.password_reset_request_cooldown_minutes",
            label: "Wait between reset emails",
            kind: "number",
            unit: "minutes",
            min: 1,
            max: 60,
            fallback: 5,
          },
          {
            key: "users.password_reset_max_requests_per_hour",
            label: "Most reset emails in an hour",
            hint: "For each account",
            kind: "number",
            min: 1,
            max: 20,
            fallback: 3,
          },
        ],
      },
    ],
  },
  {
    value: "email",
    label: "Email",
    groups: [
      {
        title: "Sending email",
        description: "Needed for verification, password resets and invitations.",
        fields: [
          {
            key: "email.from",
            label: "From address",
            hint: "People see this as the sender",
            kind: "text",
          },
          {
            key: "email.transport",
            label: "Send with",
            kind: "choice",
            options: [{ value: "smtp", label: "SMTP" }],
          },
          { key: "email.smtp.host", label: "SMTP server", kind: "text" },
          { key: "email.smtp.port", label: "SMTP port", kind: "number", min: 1, max: 65535 },
          { key: "email.smtp.user", label: "SMTP username", kind: "text" },
          { key: "email.smtp.password", label: "SMTP password", kind: "password" },
          {
            key: "email.smtp.enabled",
            label: "Send email",
            hint: "Fill in everything above first.",
            kind: "boolean",
          },
        ],
      },
    ],
  },
  {
    value: "security",
    label: "Security",
    groups: [
      {
        title: "Two-factor authentication",
        description: "Rules for authenticator codes, stored as JSON.",
        fields: [{ key: "otp", label: "Two-factor rules", kind: "json" }],
      },
      {
        title: "Browser protection",
        fields: [
          {
            key: "security_headers.enabled",
            label: "Send security headers",
            hint: "Leave on unless something in front of DarkAuth adds them.",
            kind: "boolean",
          },
          {
            key: "security_headers.csp",
            label: "Content security policy",
            hint: "Limits what pages may load. A mistake here can break sign-in.",
            kind: "text",
          },
        ],
      },
    ],
  },
  {
    value: "limits",
    label: "Rate limits",
    groups: rateLimits.map(([key, title]) => ({
      title,
      fields: [
        { key: `rate_limits.${key}.enabled`, label: "Limit requests", kind: "boolean" },
        {
          key: `rate_limits.${key}.max_requests`,
          label: "Requests allowed",
          kind: "number",
          min: 1,
          max: 10000,
        },
        {
          key: `rate_limits.${key}.window_minutes`,
          label: "In every",
          kind: "number",
          unit: "minutes",
          min: 1,
          max: 1440,
        },
      ],
    })),
  },
  {
    value: "scim",
    label: "User provisioning",
    groups: [
      {
        title: "People from a company directory",
        description: "Applies to everyone added through SCIM.",
        fields: [
          {
            key: "users.scim.only_provisioned_sign_in",
            label: "Only allow people added through SCIM",
            hint: "Everyone else is refused when they sign in.",
            kind: "boolean",
            fallback: false,
          },
          {
            key: "users.scim.deprovision_action",
            label: "When the directory removes someone",
            kind: "choice",
            options: [
              { value: "suspend", label: "Suspend their account" },
              { value: "delete", label: "Delete their account" },
            ],
            fallback: "suspend",
          },
        ],
      },
      {
        title: "Unlocking encrypted data",
        fields: [
          {
            key: "users.scim.require_key_unlock_for_zk",
            label: "Require an unlock method for encrypted apps",
            kind: "boolean",
            fallback: true,
          },
          {
            key: "users.scim.allow_password_envelopes",
            label: "Allow a password",
            kind: "boolean",
            fallback: true,
          },
          {
            key: "users.scim.allow_passkey_prf_envelopes",
            label: "Allow a passkey",
            kind: "boolean",
            fallback: true,
          },
          {
            key: "users.scim.allow_trusted_device_approval",
            label: "Allow approval from a trusted device",
            kind: "boolean",
            fallback: true,
          },
          {
            key: "users.scim.allow_session_unlock",
            label: "Stay unlocked until they sign out",
            hint: "Shared between tabs in the same browser",
            kind: "boolean",
            fallback: true,
          },
        ],
      },
      {
        title: "Directory groups",
        fields: [
          {
            key: "users.scim.unknown_group_policy",
            label: "When a group has no match",
            kind: "choice",
            options: [
              { value: "ignore", label: "Ignore group" },
              { value: "create", label: "Create group" },
              { value: "reject", label: "Reject update" },
            ],
            fallback: "ignore",
          },
          {
            key: "users.scim.group_role_mappings",
            label: "Group matches",
            hint: "Links directory groups to organizations and roles, stored as JSON.",
            kind: "json",
            fallback: { mappings: [] },
          },
        ],
      },
    ],
  },
  {
    value: "server",
    label: "Server",
    groups: [
      {
        title: "Addresses",
        description: "Changing these can sign everyone out and break connected apps and passkeys.",
        fields: [
          {
            key: "public_origin",
            label: "Public address",
            hint: "Used in links and redirects",
            kind: "text",
          },
          {
            key: "issuer",
            label: "Issuer",
            hint: "Apps check that their tokens come from this address",
            kind: "text",
          },
          {
            key: "rp_id",
            label: "Passkey domain",
            hint: "Passkeys only work on this domain",
            kind: "text",
          },
        ],
      },
      {
        title: "Encrypted app keys",
        description: "Defaults for apps that receive an encrypted key.",
        fields: [
          { key: "zk_delivery.fragment_param", label: "Address parameter", kind: "text" },
          { key: "zk_delivery.jwe_alg", label: "Key algorithm", kind: "text" },
          { key: "zk_delivery.jwe_enc", label: "Content encryption", kind: "text" },
          { key: "zk_delivery.hash_alg", label: "Hash algorithm", kind: "text" },
        ],
      },
      {
        title: "Password protocol",
        description: "Changing these stops existing passwords from working.",
        fields: [
          { key: "opaque.kdf", label: "Key function", kind: "text" },
          { key: "opaque.envelope_mode", label: "Envelope mode", kind: "text" },
        ],
      },
    ],
  },
];

const ownPages = ["branding.", "email.templates."];
const readOnlySettings = ["admin_session.", "user_keys."];
const writableSettings = [
  "rate_limits.",
  "security.",
  "zk_delivery.",
  "opaque.",
  "security_headers.",
  "users.",
  "email.",
  "ui_user.",
  "ui_admin.",
  "ui_demo.",
];
const catalogKeys = new Set(
  settingSections.flatMap((section) =>
    section.groups.flatMap((group) => group.fields.map((field) => field.key))
  )
);

const startsWithAny = (key: string, prefixes: string[]) =>
  prefixes.some((prefix) => key.startsWith(prefix));

export function isReadOnlySetting(setting: AdminSetting): boolean {
  return startsWithAny(setting.key, readOnlySettings);
}

function inferKind({ type, value }: AdminSetting): SettingField["kind"] {
  if (type === "boolean" || typeof value === "boolean") return "boolean";
  if (type === "number" || typeof value === "number") return "number";
  if (type === "string" || typeof value === "string") return "text";
  return "json";
}

export function otherSettings(settings: AdminSetting[]): SettingField[] {
  return settings
    .filter(
      (setting) =>
        !catalogKeys.has(setting.key) &&
        startsWithAny(setting.key, writableSettings) &&
        !startsWithAny(setting.key, ownPages)
    )
    .map((setting) => ({
      key: setting.key,
      label: setting.name?.trim() || setting.key,
      hint: setting.description || undefined,
      kind: inferKind(setting),
    }));
}
