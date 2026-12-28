import { ConfirmProvider } from "@DarkAuth/ui";
import {
  Authorize,
  Dashboard,
  LoginView,
  Profile,
  type SettingsSecurityPreviewData,
  SettingsSecurityView,
  UserPortalProvider,
} from "@DarkAuth/user-ui/src/exports";
import type { UserOrganization } from "@DarkAuth/user-ui/src/services/api";
import { defaultUnlockPolicy } from "@DarkAuth/user-ui/src/services/unlockPolicy";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import "@DarkAuth/ui/styles.css";
import { defaultLogoUrl } from "@/lib/defaultLogo";

type BrandingConfig = {
  identity?: { title?: string; tagline?: string };
  colors?: Record<string, string>;
  colorsDark?: Record<string, string>;
  wording?: Record<string, string>;
  font?: { family?: string; size?: string; weight?: Record<string, string>; url?: string | null };
  customCSS?: string;
  logoUrl?: string | null;
  logoUrlDark?: string | null;
  faviconUrl?: string | null;
  faviconUrlDark?: string | null;
  customCssUrl?: string | null;
};

type AppConfig = {
  issuer?: string;
  branding?: BrandingConfig;
};

type Overrides = {
  branding?: Partial<BrandingConfig>;
  theme?: "light" | "dark" | null;
  themeMode?: "inherit" | "light" | "dark" | null;
  defaultTheme?: "light" | "dark" | null;
} | null;

type ThemedWindow = Window & {
  __APP_CONFIG__?: AppConfig;
  __setDaTheme?: (theme: "light" | "dark") => void;
};

type ThemeMessage = { type: "da:theme"; theme: "light" | "dark" };
const isThemeMessage = (v: unknown): v is ThemeMessage => {
  if (typeof v !== "object" || v === null) return false;
  const obj = v as { type?: unknown; theme?: unknown };
  return obj.type === "da:theme" && (obj.theme === "light" || obj.theme === "dark");
};

type BrandingMessage = {
  type: "da:branding";
  payload: {
    branding?: Partial<BrandingConfig>;
    theme?: "light" | "dark" | null;
    themeMode?: "inherit" | "light" | "dark" | null;
    defaultTheme?: "light" | "dark" | null;
  };
};
type PreviewScreen = "login" | "apps" | "security" | "authorize" | "profile";
type AuthorizePreviewVariant = "with-orgs" | "without-orgs" | "no-active-orgs" | "zk-key";
type PreviewScreenMessage = {
  type: "da:preview-screen";
  screen: PreviewScreen;
  authorizeVariant?: AuthorizePreviewVariant;
};

const isBrandingMessage = (v: unknown): v is BrandingMessage => {
  if (typeof v !== "object" || v === null) return false;
  const obj = v as { type?: unknown; payload?: unknown };
  return obj.type === "da:branding" && typeof obj.payload === "object" && obj.payload !== null;
};

const isPreviewScreenMessage = (v: unknown): v is PreviewScreenMessage => {
  if (typeof v !== "object" || v === null) return false;
  const obj = v as { type?: unknown; screen?: unknown; authorizeVariant?: unknown };
  return (
    obj.type === "da:preview-screen" &&
    (obj.screen === "login" ||
      obj.screen === "apps" ||
      obj.screen === "security" ||
      obj.screen === "authorize" ||
      obj.screen === "profile") &&
    (obj.authorizeVariant === undefined ||
      obj.authorizeVariant === "with-orgs" ||
      obj.authorizeVariant === "without-orgs" ||
      obj.authorizeVariant === "no-active-orgs" ||
      obj.authorizeVariant === "zk-key")
  );
};

function decodeBase64Url(input: string) {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padding = (4 - (normalized.length % 4)) % 4;
  return atob(normalized + "=".repeat(padding));
}

function parseOptions() {
  const url = new URL(window.location.href);
  const raw = url.searchParams.get("options");
  const issuer = url.searchParams.get("u");
  if (!raw) return { issuer, overrides: null } as const;
  try {
    return { issuer, overrides: JSON.parse(decodeBase64Url(raw)) } as const;
  } catch {
    try {
      return { issuer, overrides: JSON.parse(decodeURIComponent(raw)) } as const;
    } catch {
      return { issuer, overrides: null } as const;
    }
  }
}

function normalizeBrandingForPreview(branding: BrandingConfig) {
  const fallbackLogo = defaultLogoUrl(branding.colors?.brandColor || "#6600cc");
  const fallbackLogoDark = defaultLogoUrl(branding.colorsDark?.brandColor || "#b794ff");
  const normalizeLogo = (value: string | null | undefined, fallback: string) => {
    if (!value) return fallback;
    if (value.startsWith("/api/branding/logo")) return fallback;
    return value;
  };
  return {
    ...branding,
    logoUrl: normalizeLogo(branding.logoUrl, fallbackLogo),
    logoUrlDark: normalizeLogo(branding.logoUrlDark, fallbackLogoDark),
    customCssUrl: null,
  };
}

function applyBrandingDefaults(_issuer: string | null) {
  const w = window as ThemedWindow;
  const cfg: AppConfig = w.__APP_CONFIG__ || {};
  const current: BrandingConfig = cfg.branding || {};
  w.__APP_CONFIG__ = {
    ...cfg,
    branding: normalizeBrandingForPreview(current),
  };
}

function applyBranding(overrides: Overrides, issuer: string | null) {
  applyBrandingDefaults(issuer);
  if (!overrides) return;
  const w = window as ThemedWindow;
  const cfg: AppConfig = w.__APP_CONFIG__ || {};
  const branding = normalizeBrandingForPreview({
    ...(cfg.branding || {}),
    ...(overrides.branding || {}),
  });
  w.__APP_CONFIG__ = { ...cfg, branding };
  if (branding.customCSS !== undefined || branding.customCssUrl !== undefined) {
    const existingStyle = document.getElementById("da-custom-css");
    if (existingStyle) existingStyle.parentElement?.removeChild(existingStyle);
  }
  const existingSheet = document.getElementById("da-branding-css");
  if (existingSheet) existingSheet.parentElement?.removeChild(existingSheet);
}

function applyThemeBehavior(overrides: Overrides) {
  if (!overrides) return;
  const w = window as ThemedWindow;
  const mode =
    overrides.themeMode === "inherit" ||
    overrides.themeMode === "light" ||
    overrides.themeMode === "dark"
      ? overrides.themeMode
      : "inherit";
  const defaultTheme =
    overrides.defaultTheme === "dark" || overrides.defaultTheme === "light"
      ? overrides.defaultTheme
      : null;
  let followParent = mode === "inherit";
  const setAttr = (t: "light" | "dark") => {
    document.documentElement.setAttribute("data-da-theme", t);
  };
  if (followParent && defaultTheme) setAttr(defaultTheme);
  const originalSet = localStorage.setItem.bind(localStorage);
  localStorage.setItem = ((key: string, value: string) => {
    if (key === "daTheme" && (value === "light" || value === "dark")) followParent = false;
    return originalSet(key, value);
  }) as typeof localStorage.setItem;
  const orig = w.__setDaTheme;
  w.__setDaTheme = (t: "light" | "dark") => {
    followParent = false;
    if (orig) orig(t);
  };
  window.addEventListener("message", (e: MessageEvent) => {
    const d: unknown = e.data;
    if (!isThemeMessage(d)) return;
    if (followParent && (d.theme === "light" || d.theme === "dark")) setAttr(d.theme);
  });
  const theme = overrides.theme === "dark" || overrides.theme === "light" ? overrides.theme : null;
  if (theme && w.__setDaTheme) w.__setDaTheme(theme);
}

const container = document.getElementById("root");
if (!container) throw new Error("Root container not found");
const root = createRoot(container);
const originalGetItem = localStorage.getItem.bind(localStorage);
const originalSetItem = localStorage.setItem.bind(localStorage);
localStorage.getItem = ((key: string) => {
  if (key === "daTheme") return null;
  return originalGetItem(key);
}) as typeof localStorage.getItem;
localStorage.setItem = ((key: string, value: string) => {
  if (key === "daTheme") {
    if (value === "light" || value === "dark") {
      document.documentElement.setAttribute("data-da-theme", value);
      try {
        window.parent?.postMessage(
          { type: "da:theme-changed", theme: value },
          window.location.origin
        );
      } catch {
        return;
      }
    }
    return;
  }
  return originalSetItem(key, value);
}) as typeof localStorage.setItem;
const { issuer, overrides: initialOverrides } = parseOptions();
let overrides = initialOverrides;
let revision = 0;
let previewScreen: PreviewScreen = "login";
let authorizeVariant: AuthorizePreviewVariant = "with-orgs";

const w = window as ThemedWindow;
if (w.__APP_CONFIG__?.branding) {
  w.__APP_CONFIG__ = {
    ...w.__APP_CONFIG__,
    branding: {
      ...w.__APP_CONFIG__.branding,
      customCssUrl: null,
    },
  };
}
applyBrandingDefaults(issuer);

if (initialOverrides) {
  applyThemeBehavior(initialOverrides);
  applyBranding(initialOverrides, issuer);
}

const previewSession = {
  sub: "usr_preview",
  name: "Mark Wylde",
  email: "mark@wylde.net",
  signInEmail: "mark@wylde.net",
  organizationId: "org_puzed",
  organizationSlug: "puzed",
  keyState: "unlocked" as const,
};

const previewOrganizations: UserOrganization[] = [
  {
    organizationId: "org_puzed",
    slug: "puzed",
    name: "Puzed",
    status: "active",
    roles: [
      { key: "admin", name: "Organization Admin" },
      { key: "member", name: "Member" },
    ],
  },
  {
    organizationId: "org_family",
    slug: "family",
    name: "Family",
    status: "active",
    roles: [
      { key: "admin", name: "Organization Admin" },
      { key: "member", name: "Member" },
    ],
  },
];

const inactivePreviewOrganizations: UserOrganization[] = [
  {
    organizationId: "org_archived",
    slug: "archived",
    name: "Archived",
    status: "inactive",
  },
];

const previewSecurityData: SettingsSecurityPreviewData = {
  status: { enabled: true, verified: true, backup_codes_remaining: 8 },
  keybag: {
    account_keys: [{ key_id: "ak_preview", sub: "usr_preview", version: "v2", status: "active" }],
    envelopes: [
      {
        envelope_id: "env_password",
        key_id: "ak_preview",
        sub: "usr_preview",
        type: "password",
        label: "Password",
        wrapping_alg: "OPAQUE-ExportKey-HKDF-SHA256+A256GCM/v2",
        wrapped_key: "",
        aad: "",
      },
      {
        envelope_id: "env_recovery",
        key_id: "ak_preview",
        sub: "usr_preview",
        type: "recovery",
        label: "Recovery key",
        wrapping_alg: "DarkAuth-Recovery-HKDF-SHA256+A256GCM/v2",
        wrapped_key: "",
        aad: "",
      },
    ],
  },
  trustedDevices: [
    {
      device_id: "dev_preview",
      label: "This browser",
      created_at: "2026-07-08T12:00:00Z",
      last_seen_at: "2026-07-08T12:30:00Z",
    },
  ],
  deviceApprovals: [],
  recoveryKeys: [
    {
      recovery_key_id: "rk_preview",
      envelope_id: "env_recovery",
      label: "Recovery key",
      created_at: "2026-07-08T12:00:00Z",
    },
  ],
  passkeys: [
    {
      credential_id: "cred_preview",
      sub: "usr_preview",
      label: "MacBook passkey",
      can_unlock: true,
      prf_supported: true,
      created_at: "2026-07-08T12:00:00Z",
    },
  ],
  unlockPolicy: defaultUnlockPolicy,
  connectedIdentities: [],
  enterpriseSsoRoute: null,
};

function noop() {}

function PreviewApps() {
  return (
    <Dashboard
      sessionData={previewSession}
      onLogout={noop}
      previewKeyState="unlocked"
      previewApps={[
        {
          id: "example-client-1",
          name: "Example Client 1",
          description: "Example application",
          url: "https://client-1.example.com",
          iconMode: "letter",
          iconLetter: "1",
        },
        {
          id: "example-client-2",
          name: "Example Client 2",
          description: "Example application",
          url: "https://client-2.example.com",
          iconMode: "letter",
          iconLetter: "2",
        },
      ]}
    />
  );
}

function PreviewSecurity() {
  return (
    <SettingsSecurityView
      sessionData={previewSession}
      onLogout={noop}
      previewData={previewSecurityData}
    />
  );
}

function authorizeOrganizationsForVariant() {
  if (authorizeVariant === "without-orgs" || authorizeVariant === "zk-key") return [];
  if (authorizeVariant === "no-active-orgs") return inactivePreviewOrganizations;
  return previewOrganizations;
}

function PreviewAuthorize() {
  const isZkKey = authorizeVariant === "zk-key";
  const requireOrganizationSelection = authorizeVariant !== "without-orgs" && !isZkKey;
  return (
    <Authorize
      sessionData={previewSession}
      onLogout={() => {}}
      authRequest={{
        requestId: "req_preview",
        clientName: isZkKey ? "Example Client 1" : "Gitea",
        scopes: ["email", "profile", "openid"],
        hasZk: isZkKey,
        keyDeliveryVersion: isZkKey ? "v2" : undefined,
        deliveredKeyKind: isZkKey ? "client_app_key" : undefined,
        clientKeyScope: requireOrganizationSelection ? "organization" : "account",
        requireOrganizationSelection,
        clientId: isZkKey ? "example-client-1" : "gitea",
        organizationId: "",
        unlockPolicy: defaultUnlockPolicy,
      }}
      previewData={{
        organizations: authorizeOrganizationsForVariant(),
        organizationsLoading: false,
        trustedDeviceCount: 1,
        hasZkDeliveryScope: isZkKey,
      }}
    />
  );
}

function PreviewProfile() {
  return (
    <UserPortalProvider
      value={{
        organizations: previewOrganizations,
        organizationsLoading: false,
        activeOrganizationId: "org_puzed",
        activeOrganizationLabel: "Puzed",
        switchOrganization: async () => {},
        refreshOrganizations: async () => previewOrganizations,
        addCreatedOrganization: noop,
      }}
    >
      <Profile
        sessionData={previewSession}
        onLogout={noop}
        previewProfile={{
          sub: previewSession.sub,
          name: previewSession.name,
          email: previewSession.email,
          emailVerified: true,
          pendingEmail: null,
          pendingEmailSetAt: null,
          signInEmail: previewSession.signInEmail,
        }}
      />
    </UserPortalProvider>
  );
}

function PreviewRoot() {
  if (previewScreen === "apps") return <PreviewApps />;
  if (previewScreen === "security") return <PreviewSecurity />;
  if (previewScreen === "authorize") return <PreviewAuthorize />;
  if (previewScreen === "profile") return <PreviewProfile />;
  return <LoginView />;
}

const render = () => {
  root.render(
    <MemoryRouter key={`preview-${revision}`}>
      <ConfirmProvider>
        <PreviewRoot />
      </ConfirmProvider>
    </MemoryRouter>
  );
};

render();

window.addEventListener("message", (e: MessageEvent) => {
  if (e.origin !== window.location.origin || e.source !== window.parent) return;
  const data: unknown = e.data;
  if (isThemeMessage(data)) {
    if (document.documentElement.getAttribute("data-da-theme") === data.theme) return;
    document.documentElement.setAttribute("data-da-theme", data.theme);
    revision += 1;
    render();
    return;
  }
  if (isPreviewScreenMessage(data)) {
    if (previewScreen === data.screen && authorizeVariant === data.authorizeVariant) return;
    window.scrollTo(0, 0);
    previewScreen = data.screen;
    if (data.authorizeVariant) authorizeVariant = data.authorizeVariant;
    revision += 1;
    render();
    return;
  }
  if (!isBrandingMessage(data)) return;
  overrides = {
    ...(overrides || {}),
    ...data.payload,
    branding: {
      ...(overrides?.branding || {}),
      ...(data.payload.branding || {}),
    },
  };
  applyBranding(overrides, issuer);
  revision += 1;
  render();
});
