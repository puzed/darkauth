import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
export type ThemePreference = Theme | "system";

const THEME_KEY = "daTheme";
const THEME_ATTRIBUTE = "data-da-theme";
const PREVIOUS_ADMIN_THEME_KEY = "DarkAuth_admin_theme";

const isTheme = (value: unknown): value is Theme => value === "light" || value === "dark";

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function getThemePreference(): ThemePreference {
  const stored = readStorage(THEME_KEY) ?? readStorage(PREVIOUS_ADMIN_THEME_KEY);
  return isTheme(stored) ? stored : "system";
}

export function getTheme(): Theme {
  const current = document.documentElement.getAttribute(THEME_ATTRIBUTE);
  return isTheme(current) ? current : systemTheme();
}

function applyTheme(preference: ThemePreference): void {
  const theme = preference === "system" ? systemTheme() : preference;
  document.documentElement.setAttribute(THEME_ATTRIBUTE, theme);
}

export function setThemePreference(preference: ThemePreference): void {
  try {
    localStorage.setItem(THEME_KEY, preference);
  } catch {}
  applyTheme(preference);
  for (const listener of preferenceListeners) listener();
}

export function initTheme(): void {
  applyTheme(getThemePreference());
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (getThemePreference() === "system") applyTheme("system");
  });
  window.addEventListener("storage", (event) => {
    if (event.key === THEME_KEY) applyTheme(getThemePreference());
  });
}

const preferenceListeners = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: [THEME_ATTRIBUTE],
  });
  preferenceListeners.add(onChange);
  return () => {
    observer.disconnect();
    preferenceListeners.delete(onChange);
  };
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, getThemePreference);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getTheme);
}
