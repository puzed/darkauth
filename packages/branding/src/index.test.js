import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bestTextColor,
  brandingCssVariables,
  colorContrast,
  copyKnownBrandingColorsForMode,
  defaultDarkSemanticBrandingColors,
  defaultLightSemanticBrandingColors,
  isHexBrandingColor,
  normalizeBrandingColors,
  readableTextColor,
  semanticBrandingColorKeys,
} from "./index.ts";

test("normalizes missing semantic color keys without removing legacy or unknown keys", () => {
  const colors = normalizeBrandingColors(
    {
      primary: "#123456",
      customToken: "oklch(70% 0.2 120)",
    },
    "light"
  );

  assert.equal(colors.brandColor, defaultLightSemanticBrandingColors.brandColor);
  assert.equal(colors.primary, "#123456");
  assert.equal(colors.customToken, "oklch(70% 0.2 120)");
  for (const key of semanticBrandingColorKeys) assert.ok(colors[key]);
});

test("copies known semantic colors while preserving unknown target keys", () => {
  const copied = copyKnownBrandingColorsForMode(
    {
      ...defaultLightSemanticBrandingColors,
      iconBackgroundColor: "#abcdef",
      targetOnly: "#111111",
    },
    {
      ...defaultDarkSemanticBrandingColors,
      unknownDarkKey: "kept",
    },
    "light",
    "dark"
  );

  assert.equal(copied.brandColor, defaultDarkSemanticBrandingColors.brandColor);
  assert.equal(copied.iconBackgroundColor, "#abcdef");
  assert.equal(copied.unknownDarkKey, "kept");
  assert.equal(copied.targetOnly, undefined);
});

test("validates hex colors accepted by branding controls", () => {
  assert.equal(isHexBrandingColor("#fff"), true);
  assert.equal(isHexBrandingColor("#ffffff"), true);
  assert.equal(isHexBrandingColor("ffffff"), true);
  assert.equal(isHexBrandingColor("white"), false);
  assert.equal(isHexBrandingColor("#ffff"), false);
});

test("chooses readable foregrounds for low contrast combinations", () => {
  assert.equal(readableTextColor("#ffffff", "#ffffff", "#111827"), "#111827");
  assert.equal(readableTextColor("#111827", "#ffffff", "#ffffff"), "#111827");
  assert.equal(bestTextColor("#ffffff"), "#111827");
  assert.equal(bestTextColor("#111827"), "#ffffff");
});

test("default themes meet contrast for text and controls", () => {
  for (const mode of ["light", "dark"]) {
    const v = brandingCssVariables(undefined, mode);
    const text = [
      ["text", "page"],
      ["text-muted", "page"],
      ["text-muted", "surface-raised"],
      ["action-text", "action"],
      ["link", "surface"],
      ["success", "success-bg"],
      ["warning", "warning-bg"],
      ["danger", "danger-bg"],
      ["selection-text", "selection-bg"],
    ];
    for (const [fg, bg] of text) {
      assert.ok(colorContrast(v[`--da-color-${fg}`], v[`--da-color-${bg}`]) >= 4.5, `${mode} ${fg}`);
    }
    assert.ok(colorContrast(v["--da-color-input-border"], v["--da-color-surface"]) >= 3);
  }
});

test("a custom brand colour carries through to actions unless they are set", () => {
  const branded = brandingCssVariables({ brandColor: "#0a7d32" }, "light");
  assert.equal(branded["--da-color-action"], "#0a7d32");
  assert.equal(branded["--da-color-authorize"], "#0a7d32");
  const both = brandingCssVariables(
    { brandColor: "#0a7d32", primaryBackgroundColor: "#123456", authorizeButtonColor: "#ffff00" },
    "light"
  );
  assert.equal(both["--da-color-action"], "#123456");
  assert.equal(both["--da-color-authorize"], "#ffff00");
  assert.equal(both["--da-color-authorize-text"], "#111827");
});

test("colour values cannot break out of a declaration", () => {
  const variables = brandingCssVariables({ brandColor: "red;} body{display:none" }, "light");
  assert.equal(variables["--da-color-brand"], defaultLightSemanticBrandingColors.brandColor);
});
