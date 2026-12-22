export type ThemeMode = "light" | "dark";

export const semanticBrandingColorKeys = [
  "brandColor",
  "primaryBackgroundColor",
  "primaryForegroundColor",
  "backgroundColor",
  "surfaceColor",
  "surfaceRaisedColor",
  "inputBackgroundColor",
  "inputBorderColor",
  "inputFocusColor",
  "borderColor",
  "textColor",
  "textSecondaryColor",
  "textMutedColor",
  "iconBackgroundColor",
  "iconForegroundColor",
  "selectionBackgroundColor",
  "selectionBorderColor",
  "selectionForegroundColor",
  "authorizeButtonColor",
  "authorizeButtonForegroundColor",
  "warningColor",
  "dangerColor",
] as const;

export type SemanticBrandingColorKey = (typeof semanticBrandingColorKeys)[number];

export type BrandingColors = Record<string, string>;

export const defaultLightSemanticBrandingColors: Record<SemanticBrandingColorKey, string> = {
  brandColor: "#6600cc",
  primaryBackgroundColor: "#6600cc",
  primaryForegroundColor: "#ffffff",
  backgroundColor: "#f7f7f8",
  surfaceColor: "#ffffff",
  surfaceRaisedColor: "#f0f0f2",
  inputBackgroundColor: "#ffffff",
  inputBorderColor: "#85858f",
  inputFocusColor: "#6600cc",
  borderColor: "#e2e2e6",
  textColor: "#18181b",
  textSecondaryColor: "#3f3f47",
  textMutedColor: "#5c5c66",
  iconBackgroundColor: "#f0f0f2",
  iconForegroundColor: "#6600cc",
  selectionBackgroundColor: "#f3ebfd",
  selectionBorderColor: "#6600cc",
  selectionForegroundColor: "#18181b",
  authorizeButtonColor: "#6600cc",
  authorizeButtonForegroundColor: "#ffffff",
  warningColor: "#8a4b00",
  dangerColor: "#b42318",
};

export const defaultDarkSemanticBrandingColors: Record<SemanticBrandingColorKey, string> = {
  brandColor: "#b794ff",
  primaryBackgroundColor: "#b794ff",
  primaryForegroundColor: "#1c0638",
  backgroundColor: "#111113",
  surfaceColor: "#19191c",
  surfaceRaisedColor: "#242428",
  inputBackgroundColor: "#19191c",
  inputBorderColor: "#7a7a86",
  inputFocusColor: "#b794ff",
  borderColor: "#303036",
  textColor: "#f2f2f4",
  textSecondaryColor: "#d0d0d8",
  textMutedColor: "#a9a9b4",
  iconBackgroundColor: "#242428",
  iconForegroundColor: "#b794ff",
  selectionBackgroundColor: "#2b2040",
  selectionBorderColor: "#b794ff",
  selectionForegroundColor: "#f2f2f4",
  authorizeButtonColor: "#b794ff",
  authorizeButtonForegroundColor: "#1c0638",
  warningColor: "#f0b85a",
  dangerColor: "#ff8f85",
};

export function getSemanticBrandingColorDefaults(mode: ThemeMode) {
  return mode === "dark" ? defaultDarkSemanticBrandingColors : defaultLightSemanticBrandingColors;
}

export function normalizeBrandingColors(colors: BrandingColors | undefined, mode: ThemeMode) {
  return { ...getSemanticBrandingColorDefaults(mode), ...(colors || {}) };
}

export function copyKnownBrandingColorsForMode(
  source: BrandingColors,
  target: BrandingColors,
  sourceMode: ThemeMode,
  targetMode: ThemeMode
) {
  const sourceDefaults = getSemanticBrandingColorDefaults(sourceMode);
  const targetDefaults = getSemanticBrandingColorDefaults(targetMode);
  const next = { ...target };
  for (const key of semanticBrandingColorKeys) {
    const sourceValue = source[key];
    next[key] =
      sourceValue === undefined || sourceValue === sourceDefaults[key]
        ? targetDefaults[key]
        : sourceValue;
  }
  return next;
}

export function expandHexColor(value: string) {
  const trimmed = value.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(trimmed)) {
    return trimmed
      .split("")
      .map((char) => `${char}${char}`)
      .join("");
  }
  return trimmed;
}

export function parseHexColor(value: string) {
  const hex = expandHexColor(value);
  if (!/^[0-9a-f]{6}$/i.test(hex)) return null;
  return {
    r: Number.parseInt(hex.slice(0, 2), 16) / 255,
    g: Number.parseInt(hex.slice(2, 4), 16) / 255,
    b: Number.parseInt(hex.slice(4, 6), 16) / 255,
  };
}

export function isHexBrandingColor(value: string) {
  return parseHexColor(value) !== null;
}

export function parseCssColor(value: string): { r: number; g: number; b: number } | null {
  const trimmed = value.trim();
  const hex = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const raw = hex[1] || "";
    if (!raw) return null;
    const expanded =
      raw.length === 3
        ? raw
            .split("")
            .map((part) => part + part)
            .join("")
        : raw;
    return {
      r: Number.parseInt(expanded.slice(0, 2), 16),
      g: Number.parseInt(expanded.slice(2, 4), 16),
      b: Number.parseInt(expanded.slice(4, 6), 16),
    };
  }
  const rgb = trimmed.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i);
  if (!rgb) return null;
  const r = rgb[1] || "";
  const g = rgb[2] || "";
  const b = rgb[3] || "";
  if (!r || !g || !b) return null;
  return {
    r: Math.min(255, Number.parseInt(r, 10)),
    g: Math.min(255, Number.parseInt(g, 10)),
    b: Math.min(255, Number.parseInt(b, 10)),
  };
}

export function channelLuminance(value: number): number {
  const normalized = value / 255;
  if (normalized <= 0.03928) return normalized / 12.92;
  return ((normalized + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: { r: number; g: number; b: number }): number {
  return (
    0.2126 * channelLuminance(color.r) +
    0.7152 * channelLuminance(color.g) +
    0.0722 * channelLuminance(color.b)
  );
}

export function colorContrast(foreground: string, background: string): number | null {
  const fg = parseCssColor(foreground);
  const bg = parseCssColor(background);
  if (!fg || !bg) return null;
  const fgLum = relativeLuminance(fg);
  const bgLum = relativeLuminance(bg);
  const lighter = Math.max(fgLum, bgLum);
  const darker = Math.min(fgLum, bgLum);
  return (lighter + 0.05) / (darker + 0.05);
}

export function readableTextColor(foreground: string, background: string, fallback: string): string {
  const ratio = colorContrast(foreground, background);
  if (ratio !== null && ratio < 4.5) return fallback;
  return foreground;
}

export function bestTextColor(background: string): string {
  const dark = "#111827";
  const light = "#ffffff";
  const darkRatio = colorContrast(dark, background) || 0;
  const lightRatio = colorContrast(light, background) || 0;
  return darkRatio >= lightRatio ? dark : light;
}

const statusPalettes = {
  light: {
    success: "#136c3a",
    successBackground: "#e6f5ec",
    warning: "#8a4b00",
    warningBackground: "#fdf1dc",
    danger: "#b42318",
    dangerBackground: "#fdecea",
  },
  dark: {
    success: "#6fd39a",
    successBackground: "#15301f",
    warning: "#f0b85a",
    warningBackground: "#35260d",
    danger: "#ff8f85",
    dangerBackground: "#3a1a18",
  },
};

function isSafeCssValue(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "" && !/[;{}<>]/.test(value);
}

export function brandingCssVariables(
  colors: BrandingColors | undefined,
  mode: ThemeMode
): Record<string, string> {
  const defaults = getSemanticBrandingColorDefaults(mode);
  const custom = (key: string) => {
    const value = colors?.[key];
    if (!isSafeCssValue(value)) return undefined;
    const fallback = defaults[key as SemanticBrandingColorKey];
    return value.toLowerCase() === fallback ? undefined : value;
  };
  const semantic = (key: SemanticBrandingColorKey) => custom(key) || defaults[key];
  const status = statusPalettes[mode];
  const page = semantic("backgroundColor");
  const surface = semantic("surfaceColor");
  const raised = semantic("surfaceRaisedColor");
  const border = semantic("borderColor");
  const text = readableTextColor(semantic("textColor"), surface, bestTextColor(surface));
  const secondary = readableTextColor(semantic("textSecondaryColor"), surface, text);
  const muted = readableTextColor(semantic("textMutedColor"), surface, secondary);
  const brand = semantic("brandColor");
  const action = custom("primaryBackgroundColor") || brand;
  const actionText = readableTextColor(
    semantic("primaryForegroundColor"),
    action,
    bestTextColor(action)
  );
  const actionHover =
    custom("primaryHoverColor") ||
    custom("primaryHover") ||
    `color-mix(in srgb, ${action} 86%, ${mode === "dark" ? "white" : "black"})`;
  const authorize = custom("authorizeButtonColor") || action;
  const authorizeText = readableTextColor(
    semantic("authorizeButtonForegroundColor"),
    authorize,
    bestTextColor(authorize)
  );
  const focus = custom("inputFocusColor") || action;
  const iconBackground = semantic("iconBackgroundColor");
  const selection =
    custom("selectionBackgroundColor") ||
    (action === defaults.primaryBackgroundColor
      ? defaults.selectionBackgroundColor
      : `color-mix(in srgb, ${action} 14%, ${surface})`);
  const warning = readableTextColor(
    semantic("warningColor"),
    status.warningBackground,
    status.warning
  );
  const danger = readableTextColor(semantic("dangerColor"), status.dangerBackground, status.danger);
  const inputBackground = semantic("inputBackgroundColor");
  const inputBorder = semantic("inputBorderColor");

  return {
    "--da-color-page": page,
    "--da-color-surface": surface,
    "--da-color-surface-raised": raised,
    "--da-color-surface-muted": raised,
    "--da-color-border": border,
    "--da-color-border-strong": inputBorder,
    "--da-color-text": text,
    "--da-color-text-secondary": secondary,
    "--da-color-text-muted": muted,
    "--da-color-brand": brand,
    "--da-color-action": action,
    "--da-color-action-hover": actionHover,
    "--da-color-action-text": actionText,
    "--da-color-link": readableTextColor(action, surface, text),
    "--da-color-focus-ring": focus,
    "--da-color-input-bg": inputBackground,
    "--da-color-input-border": inputBorder,
    "--da-color-input-focus": focus,
    "--da-color-input-placeholder": muted,
    "--da-color-icon-bg": iconBackground,
    "--da-color-icon-text": readableTextColor(
      custom("iconForegroundColor") || brand,
      iconBackground,
      text
    ),
    "--da-color-selection-bg": selection,
    "--da-color-selection-border": custom("selectionBorderColor") || action,
    "--da-color-selection-text": readableTextColor(
      custom("selectionForegroundColor") || text,
      selection,
      bestTextColor(selection)
    ),
    "--da-color-authorize": authorize,
    "--da-color-authorize-text": authorizeText,
    "--da-color-success": status.success,
    "--da-color-success-bg": status.successBackground,
    "--da-color-success-text": mode === "dark" ? "#111113" : "#ffffff",
    "--da-color-warning": warning,
    "--da-color-warning-bg": status.warningBackground,
    "--da-color-danger": danger,
    "--da-color-danger-bg": status.dangerBackground,
    "--da-color-danger-text": bestTextColor(danger),
    "--da-page-bg": page,
    "--da-card-bg": surface,
    "--da-border": border,
    "--da-text": text,
    "--da-text-secondary": secondary,
    "--da-text-muted": muted,
    "--da-primary": action,
    "--da-primary-hover": actionHover,
    "--da-primary-light": selection,
    "--da-input-bg": inputBackground,
    "--da-input-border": inputBorder,
    "--da-input-focus": focus,
    "--da-focus-ring": focus,
    "--da-success": status.success,
    "--da-warning": warning,
    "--da-error": danger,
    "--primary-50": selection,
    "--primary-100": selection,
    "--primary-500": brand,
    "--primary-600": action,
    "--primary-700": actionHover,
    "--primary-button-text": actionText,
    "--gray-50": page,
    "--gray-100": raised,
    "--gray-200": border,
    "--gray-300": border,
    "--gray-400": inputBorder,
    "--gray-500": muted,
    "--gray-600": secondary,
    "--gray-700": secondary,
    "--gray-900": text,
  };
}

export const defaultBrandingFont = {
  family:
    "'Inter Variable', Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  size: "16px",
  weight: { normal: "400", medium: "500", bold: "600" },
};
