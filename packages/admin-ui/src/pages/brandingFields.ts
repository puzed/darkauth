import type { SemanticBrandingColorKey } from "@DarkAuth/branding";

type ColorField = { key: SemanticBrandingColorKey; label: string; hint: string };

export const colorFieldGroups: Array<{ title: string; fields: ColorField[] }> = [
  {
    title: "Brand and actions",
    fields: [
      { key: "brandColor", label: "Brand color", hint: "Logo fallback, brand accents, and marks." },
      {
        key: "primaryBackgroundColor",
        label: "Primary action",
        hint: "Primary buttons, focus rings, and active controls.",
      },
      {
        key: "primaryForegroundColor",
        label: "Primary action text",
        hint: "Text shown on primary action buttons.",
      },
      {
        key: "authorizeButtonColor",
        label: "Authorize button",
        hint: "Approve consent and trusted-browser confirmation buttons.",
      },
      {
        key: "authorizeButtonForegroundColor",
        label: "Authorize button text",
        hint: "Text shown on authorize buttons.",
      },
    ],
  },
  {
    title: "Surfaces and text",
    fields: [
      { key: "backgroundColor", label: "Page background", hint: "Outer page background." },
      { key: "surfaceColor", label: "Card background", hint: "Main panels and cards." },
      {
        key: "surfaceRaisedColor",
        label: "Raised surface",
        hint: "Account panels, secondary rows, and nested surfaces.",
      },
      {
        key: "inputBackgroundColor",
        label: "Input background",
        hint: "Text fields and password fields.",
      },
      {
        key: "inputBorderColor",
        label: "Input border",
        hint: "Text field borders.",
      },
      {
        key: "inputFocusColor",
        label: "Input focus",
        hint: "Focused text field borders and rings.",
      },
      { key: "borderColor", label: "Border", hint: "Panel, input, and row borders." },
      { key: "textColor", label: "Text", hint: "Primary page text." },
      { key: "textSecondaryColor", label: "Secondary text", hint: "Descriptions and metadata." },
      { key: "textMutedColor", label: "Muted text", hint: "Footnotes and less prominent labels." },
    ],
  },
  {
    title: "Authorize details",
    fields: [
      { key: "iconBackgroundColor", label: "Icon background", hint: "Initial and scope chips." },
      {
        key: "iconForegroundColor",
        label: "Icon text",
        hint: "Text inside initial and scope chips.",
      },
      {
        key: "selectionBackgroundColor",
        label: "Selected row",
        hint: "Selected organization and choice rows.",
      },
      {
        key: "selectionBorderColor",
        label: "Selected row border",
        hint: "Selected and focused choice borders.",
      },
      {
        key: "selectionForegroundColor",
        label: "Selected row text",
        hint: "Text inside selected rows.",
      },
    ],
  },
  {
    title: "Status colors",
    fields: [
      { key: "warningColor", label: "Warning", hint: "Warning states and notices." },
      { key: "dangerColor", label: "Danger", hint: "Destructive actions and error states." },
    ],
  },
];

export const wordingFields = [
  { key: "welcomeBack", label: "Welcome title", fallback: "Welcome back" },
  { key: "email", label: "Email label", fallback: "Email" },
  { key: "emailPlaceholder", label: "Email placeholder", fallback: "Enter your email" },
  { key: "password", label: "Password label", fallback: "Password" },
  {
    key: "passwordPlaceholder",
    label: "Password placeholder",
    fallback: "Enter your password",
  },
  { key: "signin", label: "Submit button", fallback: "Sign in" },
  { key: "signingIn", label: "Loading button", fallback: "Signing in..." },
  { key: "forgotPassword", label: "Forgot password link", fallback: "Forgot your password?" },
  { key: "noAccount", label: "No account prompt", fallback: "Don't have an account?" },
  { key: "signup", label: "Sign up link", fallback: "Sign up" },
] as const;

export const approvalFields = [
  { key: "authorizeTitle", label: "Approval title", fallback: "Continue to {app}" },
  { key: "authorizeDescription", label: "Description", fallback: "{app} would like to:" },
  { key: "signedInAs", label: "Account label", fallback: "Signed in as" },
  { key: "authorize", label: "Approve button", fallback: "Authorize" },
  { key: "deny", label: "Deny button", fallback: "Deny" },
  { key: "authorizing", label: "Loading button", fallback: "Authorizing..." },
] as const;
