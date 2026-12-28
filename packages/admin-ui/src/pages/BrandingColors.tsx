import {
  colorContrast,
  getSemanticBrandingColorDefaults,
  isHexBrandingColor,
  type SemanticBrandingColorKey,
  type ThemeMode,
} from "@DarkAuth/branding";
import { Alert, Button, Checkbox, ColorInput, IconButton } from "@DarkAuth/ui";
import { Check, ChevronDown, RotateCcw } from "lucide-react";

import styles from "./Branding.module.css";
import { colorFieldGroups } from "./brandingFields";
import { presetColors, presets } from "./brandingPresets";

const fields = colorFieldGroups.flatMap((group) => group.fields);
const mainKeys = ["brandColor", "primaryBackgroundColor", "backgroundColor", "surfaceColor"];
const groups = colorFieldGroups.map((group) => ({
  ...group,
  fields: group.fields.filter((field) => !mainKeys.includes(field.key)),
}));

const pairs: Array<[string, SemanticBrandingColorKey, SemanticBrandingColorKey]> = [
  ["button text", "primaryForegroundColor", "primaryBackgroundColor"],
  ["page text", "textColor", "backgroundColor"],
  ["card text", "textColor", "surfaceColor"],
  ["authorize button text", "authorizeButtonForegroundColor", "authorizeButtonColor"],
  ["selected row text", "selectionForegroundColor", "selectionBackgroundColor"],
  ["input text", "textColor", "inputBackgroundColor"],
  ["icon text", "iconForegroundColor", "iconBackgroundColor"],
];

function valid(value: string) {
  return value.startsWith("#") && isHexBrandingColor(value);
}

export function invalidColor(colors: Record<string, string>) {
  return fields.find((field) => !valid(colors[field.key] || ""));
}

export function BrandingColors({
  mode,
  colors,
  onChange,
  reveal,
  onReveal,
  both,
  onBothChange,
  onPreset,
}: {
  mode: ThemeMode;
  colors: Record<string, string>;
  onChange: (colors: Record<string, string>) => void;
  reveal: SemanticBrandingColorKey | undefined;
  onReveal: () => void;
  both: boolean;
  onBothChange: (both: boolean) => void;
  onPreset: (preset: (typeof presets)[number]) => void;
}) {
  const defaults = getSemanticBrandingColorDefaults(mode);
  const label = mode === "light" ? "Light" : "Dark";
  const inherit = (key: SemanticBrandingColorKey, from: string) =>
    colors[key] === defaults[key] ? from : colors[key] || "";
  const brand = colors.brandColor || "";
  const action = inherit("primaryBackgroundColor", brand);
  const effective: Record<string, string> = {
    ...colors,
    primaryBackgroundColor: action,
    authorizeButtonColor: inherit("authorizeButtonColor", action),
    inputFocusColor: inherit("inputFocusColor", action),
    selectionBorderColor: inherit("selectionBorderColor", action),
    iconForegroundColor: inherit("iconForegroundColor", brand),
  };
  const weak = pairs
    .filter(([, fg, bg]) => (colorContrast(effective[fg] || "", effective[bg] || "") ?? 5) < 4.5)
    .map(([name]) => name);
  const renderColor = (field: (typeof fields)[number]) => {
    const { key } = field;
    const value = effective[key] || "";
    const invalid = !valid(colors[key] || "");
    const reset = defaults[key];
    return (
      <div
        className={styles.colorField}
        key={key}
        ref={
          reveal === key
            ? (row) => {
                if (!row) return;
                const group = row.closest("details");
                if (group) group.open = true;
                row
                  .querySelector<HTMLInputElement>('input[aria-invalid="true"]')
                  ?.focus({ preventScroll: true });
                row.scrollIntoView({ block: "center" });
                onReveal();
              }
            : undefined
        }
      >
        <span title={field.hint}>{field.label}</span>
        <div className={styles.colorControls}>
          <ColorInput
            label={`${label} ${field.label}`}
            value={value}
            invalid={invalid}
            onValueChange={(next) =>
              onChange({
                ...colors,
                [key]:
                  next && !next.startsWith("#") && isHexBrandingColor(next) ? `#${next}` : next,
              })
            }
          />
          <IconButton
            size="compact"
            label={`Reset ${label} ${field.label}`}
            disabled={colors[key] === reset}
            onClick={() => onChange({ ...colors, [key]: reset })}
          >
            <RotateCcw />
          </IconButton>
        </div>
        {invalid && (
          <span className={styles.invalid} role="alert">
            Use #RGB or #RRGGBB.
          </span>
        )}
      </div>
    );
  };
  return (
    <>
      <div className={styles.presets}>
        {presets.map((preset) => {
          const palette = presetColors(preset, mode);
          const active = fields.every(({ key }) => palette[key] === colors[key]);
          return (
            <Button
              key={preset.name}
              variant="ghost"
              className={styles.preset}
              aria-pressed={active}
              onClick={() => onPreset(preset)}
            >
              <span
                className={styles.sample}
                style={{ backgroundColor: palette.backgroundColor }}
                aria-hidden="true"
              >
                <span
                  className={styles.sampleCard}
                  style={{
                    backgroundColor: palette.surfaceColor,
                    color: palette.textColor,
                    borderColor: palette.borderColor,
                  }}
                >
                  <span style={{ backgroundColor: palette.brandColor }} />
                </span>
              </span>
              <span className={styles.presetLabel}>
                {preset.name}
                {active && <Check aria-hidden="true" />}
              </span>
            </Button>
          );
        })}
      </div>
      <Checkbox label="Apply presets to both modes" checked={both} onCheckedChange={onBothChange} />
      <div className={styles.group}>
        <h2>{label} mode colors</h2>
        {fields.filter((field) => mainKeys.includes(field.key)).map(renderColor)}
        {weak.length > 0 && (
          <Alert tone="warning" title="Low contrast">
            Check the {weak.join(", ")}. DarkAuth may adjust text for readability.
          </Alert>
        )}
      </div>
      <div className={styles.more}>
        {groups.map((group) => (
          <details key={group.title}>
            <summary>
              {group.title}
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className={styles.group}>{group.fields.map(renderColor)}</div>
          </details>
        ))}
      </div>
    </>
  );
}
