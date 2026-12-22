import { brandingCssVariables } from "@DarkAuth/branding";
import { setSiteTitle } from "@DarkAuth/ui";
import { getTheme } from "@DarkAuth/ui/theme";
import { useEffect, useState } from "react";

type BrandingFont = { family?: string; size?: string; weight?: Record<string, string> };
type BrandingConfig = {
  identity?: { title?: string; tagline?: string };
  colors?: Record<string, string>;
  colorsDark?: Record<string, string>;
  wording?: Record<string, string>;
  font?: BrandingFont;
  customCSS?: string;
  logoUrl?: string | null;
  logoUrlDark?: string | null;
  faviconUrl?: string | null;
  faviconUrlDark?: string | null;
  customCssUrl?: string | null;
};

declare global {
  interface Window {
    __APP_CONFIG__?: {
      issuer?: string;
      branding?: BrandingConfig;
      features?: {
        selfRegistrationEnabled?: boolean;
        passwordResetEnabled?: boolean;
        passwordResetLoginLinkEnabled?: boolean;
        passwordResetLoginLinkVisible?: boolean;
      };
    };
  }
}

function updateFavicon(url: string) {
  const links = document.querySelectorAll("link[rel*='icon']");
  links.forEach((l) => {
    l.parentElement?.removeChild(l);
  });
  const link = document.createElement("link");
  link.rel = "icon";
  link.href = url;
  document.head.appendChild(link);
}

function applyCustomCSS(css: string) {
  const existing = document.getElementById("da-custom-css");
  if (existing) existing.parentElement?.removeChild(existing);

  if (css?.trim()) {
    const style = document.createElement("style");
    style.id = "da-custom-css";
    style.textContent = css;
    document.head.appendChild(style);
  }
}

function applyBrandingStylesheet(url: string | null | undefined) {
  const existing = document.getElementById("da-branding-css");
  if (!url) {
    if (existing) existing.parentElement?.removeChild(existing);
    return;
  }
  if (!existing) {
    const link = document.createElement("link");
    link.id = "da-branding-css";
    link.rel = "stylesheet";
    link.href = url;
    document.head.appendChild(link);
    return;
  }
  const link = existing as HTMLLinkElement;
  if (link.href !== url) link.href = url;
}

const brandingVariableNames = Object.keys(brandingCssVariables(undefined, "light"));

function clearInlineBranding() {
  for (const name of brandingVariableNames) document.documentElement.style.removeProperty(name);
}

function applyColorVariables(
  colors: Record<string, string> | undefined,
  colorsDark: Record<string, string> | undefined
) {
  const theme = getTheme();
  const variables = brandingCssVariables(theme === "dark" ? colorsDark : colors, theme);
  for (const [name, value] of Object.entries(variables)) {
    document.documentElement.style.setProperty(name, value);
  }
}

function applyTypography(font: BrandingFont | undefined) {
  if (!font) return;

  const root = document.documentElement;
  if (font.family) root.style.setProperty("--font-sans", font.family);
  if (font.size) {
    document.body.style.fontSize = font.size;
  }
}

export function useBranding() {
  const [, setVersion] = useState(0);

  useEffect(() => {
    const applyFromConfig = () => {
      const cfg = window.__APP_CONFIG__;
      const b = cfg?.branding;
      if (!b) return;

      if (b.identity?.title) setSiteTitle(b.identity.title);

      const theme = document.documentElement.getAttribute("data-da-theme");
      const isDark = theme === "dark";
      const faviconUrl = isDark
        ? b.faviconUrlDark || "/favicon.svg"
        : b.faviconUrl || "/favicon.svg";
      if (faviconUrl) updateFavicon(faviconUrl);

      if (b.customCssUrl) {
        applyBrandingStylesheet(b.customCssUrl);
        clearInlineBranding();
      } else {
        applyBrandingStylesheet(null);
        applyColorVariables(b.colors, b.colorsDark);
        applyTypography(b.font);
        if (b.customCSS) applyCustomCSS(b.customCSS);
      }
    };

    applyFromConfig();
    setVersion((v) => v + 1);

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "attributes" && mutation.attributeName === "data-da-theme") {
          const cfg = window.__APP_CONFIG__;
          const b = cfg?.branding;
          if (!b) return;

          if (!b.customCssUrl) {
            applyColorVariables(b.colors, b.colorsDark);
          }

          const theme = document.documentElement.getAttribute("data-da-theme");
          const isDark = theme === "dark";
          const faviconUrl = isDark
            ? b.faviconUrlDark || "/favicon.svg"
            : b.faviconUrl || "/favicon.svg";
          if (faviconUrl) updateFavicon(faviconUrl);
          setVersion((v) => v + 1);
        }
      }
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-da-theme"],
    });

    return () => {
      observer.disconnect();
    };
  }, []);

  return {
    getText(key: string, fallback: string) {
      return window.__APP_CONFIG__?.branding?.wording?.[key] || fallback;
    },
    getLogoUrl() {
      const branding = window.__APP_CONFIG__?.branding;
      const theme = document.documentElement.getAttribute("data-da-theme");
      const isDark = theme === "dark";
      if (isDark) return branding?.logoUrlDark || "";
      return branding?.logoUrl || "";
    },
    isDefaultLogoUrl(url: string) {
      return url.startsWith("/api/branding/logo");
    },
    getTitle() {
      return window.__APP_CONFIG__?.branding?.identity?.title || "";
    },
    getTagline() {
      return window.__APP_CONFIG__?.branding?.identity?.tagline || "";
    },
  };
}
