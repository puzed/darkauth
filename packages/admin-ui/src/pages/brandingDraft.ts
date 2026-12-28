import { defaultBrandingFont, normalizeBrandingColors, type ThemeMode } from "@DarkAuth/branding";
import adminApiService from "@/services/api";
import { wordingFields } from "./brandingFields";
export type BrandingImage = { data: string | null; mimeType: string | null };
export type BrandingLook = {
  colors: Record<string, string>;
  logo: BrandingImage;
  favicon: BrandingImage;
};
export type BrandingDraft = {
  identity: { title: string; tagline: string };
  light: BrandingLook;
  dark: BrandingLook;
  wording: Record<string, string>;
  font: typeof defaultBrandingFont;
  customCss: string;
};

export const noImage: BrandingImage = { data: null, mimeType: null };

export function imageUrl(image: BrandingImage): string | null {
  return image.data && image.mimeType ? `data:${image.mimeType};base64,${image.data}` : null;
}

export async function loadBranding(): Promise<BrandingDraft> {
  const { settings } = await adminApiService.getSettings();
  const values = new Map(settings.map((setting) => [setting.key, setting.value]));
  const read = <Value>(key: string, fallback: Value) =>
    (values.get(`branding.${key}`) as Value | null | undefined) || fallback;
  const look = (mode: ThemeMode, suffix: string): BrandingLook => ({
    colors: normalizeBrandingColors(read(`colors${suffix}`, {}), mode),
    logo: { ...noImage, ...read(`logo${suffix}`, noImage) },
    favicon: { ...noImage, ...read(`favicon${suffix}`, noImage) },
  });
  const wording = read<Record<string, string>>("wording", {});
  return {
    identity: { title: "", tagline: "", ...read("identity", {}) },
    light: look("light", ""),
    dark: look("dark", "_dark"),
    wording: {
      ...wording,
      ...Object.fromEntries(
        wordingFields.map((field) => [field.key, wording[field.key] || field.fallback])
      ),
    },
    font: { ...defaultBrandingFont, ...read("font", {}) },
    customCss: read("custom_css", ""),
  };
}

function settings(draft: BrandingDraft): [string, unknown][] {
  return [
    ["font", draft.font],
    ["identity", draft.identity],
    ["colors", draft.light.colors],
    ["colors_dark", draft.dark.colors],
    ["custom_css", draft.customCss],
    ["logo", draft.light.logo],
    ["logo_dark", draft.dark.logo],
    ["favicon", draft.light.favicon],
    ["favicon_dark", draft.dark.favicon],
    ["wording", draft.wording],
  ];
}
export function changes(draft: BrandingDraft, saved: BrandingDraft) {
  const previous = new Map(settings(saved));
  return settings(draft).filter(
    ([key, value]) =>
      value !== previous.get(key) && JSON.stringify(value) !== JSON.stringify(previous.get(key))
  );
}

export async function saveBranding(updates: [string, unknown][]) {
  for (const [key, value] of updates) {
    await adminApiService.updateSetting(`branding.${key}`, value);
  }
}
