import { getSemanticBrandingColorDefaults, type ThemeMode } from "@DarkAuth/branding";

type Palette = [accent: string, page: string, surface: string, text: string, border: string];
type Preset = { name: string; light?: Palette; dark?: Palette };

export const presets: Preset[] = [
  { name: "Default" },
  {
    name: "Ocean",
    light: ["#1559cd", "#e7f1ff", "#ffffff", "#112d53", "#c1d6f2"],
    dark: ["#80baff", "#091526", "#102440", "#e3f0ff", "#294763"],
  },
  {
    name: "Forest",
    light: ["#047254", "#e2f3eb", "#fcfffd", "#10382e", "#bfdcd0"],
    dark: ["#63dbb4", "#091c19", "#112d27", "#def8ed", "#2b4c44"],
  },
  {
    name: "Rose",
    light: ["#b21b55", "#fce8ef", "#fffafb", "#50142c", "#f0c8d7"],
    dark: ["#ff95bb", "#24101a", "#381827", "#ffe4f0", "#602e44"],
  },
  {
    name: "Amber",
    light: ["#a14109", "#fff0d9", "#fffdf8", "#48210c", "#efd3b1"],
    dark: ["#ffb468", "#22160d", "#352317", "#ffeed9", "#553b25"],
  },
  {
    name: "Mono",
    light: ["#111111", "#ededed", "#ffffff", "#171717", "#d6d6d6"],
    dark: ["#ffffff", "#0c0c0c", "#191919", "#fafafa", "#393939"],
  },
];

export function presetColors(preset: Preset, mode: ThemeMode) {
  const defaults = getSemanticBrandingColorDefaults(mode);
  const palette = preset[mode];
  if (!palette) return defaults;
  const [brandColor, backgroundColor, surfaceColor, textColor, borderColor] = palette;
  return {
    ...defaults,
    brandColor,
    backgroundColor,
    surfaceColor,
    textColor,
    borderColor,
    inputBackgroundColor: surfaceColor,
    surfaceRaisedColor: backgroundColor,
    iconBackgroundColor: backgroundColor,
  };
}
