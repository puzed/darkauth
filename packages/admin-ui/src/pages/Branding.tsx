import {
  colorContrast,
  copyKnownBrandingColorsForMode,
  getSemanticBrandingColorDefaults,
  isHexBrandingColor,
  normalizeBrandingColors,
  type SemanticBrandingColorKey,
  type ThemeMode,
} from "@DarkAuth/branding";
import {
  ActionBar,
  Alert,
  Button,
  ColorInput,
  Disclosure,
  Field,
  FieldGrid,
  FileInput,
  Input,
  Page,
  PageHeader,
  Section,
  SegmentedControl,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from "@DarkAuth/ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import PageStatus from "@/components/PageStatus";
import { useResource } from "@/hooks/useResource";
import { attempt } from "@/lib/attempt";
import { defaultLogoUrl } from "@/lib/defaultLogo";
import { encodeFile } from "@/lib/files";
import adminApiService from "@/services/api";
import styles from "./Branding.module.css";
import { colorFieldGroups, wordingFields } from "./brandingFields";

type PreviewScreen = "login" | "apps" | "security" | "authorize" | "profile";
type AuthorizeVariant = "with-orgs" | "without-orgs" | "no-active-orgs" | "zk-key";
type BrandingImage = { data: string | null; mimeType: string | null };
type BrandingLook = {
  colors: Record<string, string>;
  logo: BrandingImage;
  favicon: BrandingImage;
};
type BrandingDraft = {
  identity: { title: string; tagline: string };
  light: BrandingLook;
  dark: BrandingLook;
  wording: Record<string, string>;
  font: unknown;
  customCss: string;
};

const modes = ["light", "dark"] as const;
const modeLabels = { light: "Light", dark: "Dark" };
const imageTypes = ["image/png", "image/jpeg", "image/x-icon"];
const noImage: BrandingImage = { data: null, mimeType: null };

const colorFields = colorFieldGroups.flatMap((group) => group.fields);
const mainColorKeys: string[] = ["brandColor", "primaryBackgroundColor"];

const contrastPairs: Array<[string, SemanticBrandingColorKey, SemanticBrandingColorKey]> = [
  ["Button text", "primaryForegroundColor", "primaryBackgroundColor"],
  ["Page text", "textColor", "backgroundColor"],
  ["Authorize button text", "authorizeButtonForegroundColor", "authorizeButtonColor"],
  ["Selected row text", "selectionForegroundColor", "selectionBackgroundColor"],
  ["Input text", "textColor", "inputBackgroundColor"],
  ["Icon text", "iconForegroundColor", "iconBackgroundColor"],
];

function imageUrl(image: BrandingImage): string | null {
  return image.data && image.mimeType ? `data:${image.mimeType};base64,${image.data}` : null;
}

function invalidColors(colors: Record<string, string>) {
  return colorFields.filter((field) => !isHexBrandingColor(colors[field.key] || ""));
}

function weakContrast(colors: Record<string, string>): string[] {
  return contrastPairs
    .filter(([, foreground, background]) => {
      const ratio = colorContrast(colors[foreground] || "", colors[background] || "");
      return ratio !== null && ratio < 4.5;
    })
    .map(([label]) => label.toLowerCase());
}

async function loadBranding(): Promise<BrandingDraft> {
  const { settings } = await adminApiService.getSettings();
  const values = new Map(settings.map((setting) => [setting.key, setting.value]));
  const read = <Value,>(key: string, fallback: Value) =>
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
    font: read("font", null),
    customCss: read("custom_css", ""),
  };
}

async function saveBranding(draft: BrandingDraft) {
  const updates: Array<[string, unknown]> = [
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
  if (draft.font) updates.push(["font", draft.font]);
  for (const [key, value] of updates) {
    await adminApiService.updateSetting(`branding.${key}`, value);
  }
}

function ColorField({
  mode,
  colorKey,
  label,
  hint,
  value,
  onChange,
}: {
  mode: ThemeMode;
  colorKey: SemanticBrandingColorKey;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const defaultValue = getSemanticBrandingColorDefaults(mode)[colorKey];
  return (
    <div className={styles.colorField}>
      <div>
        <strong>{label}</strong>
        <p>{hint}</p>
      </div>
      <div className={styles.colorControls}>
        <ColorInput
          label={`${modeLabels[mode]} ${label}`}
          value={value}
          onValueChange={onChange}
          invalid={!isHexBrandingColor(value)}
        />
        <Button
          variant="ghost"
          size="compact"
          aria-label={`Reset ${modeLabels[mode]} ${label}`}
          disabled={value === defaultValue}
          onClick={() => onChange(defaultValue)}
        >
          Reset
        </Button>
      </div>
      {!isHexBrandingColor(value) && (
        <p role="alert" className={styles.invalid}>
          Use #RGB or #RRGGBB.
        </p>
      )}
    </div>
  );
}

function ImageField({
  label,
  hint,
  image,
  onChange,
}: {
  label: string;
  hint: string;
  image: BrandingImage;
  onChange: (image: BrandingImage) => void;
}) {
  const url = imageUrl(image);
  const pick = (file: File) =>
    attempt(
      async () => {
        if (!imageTypes.includes(file.type)) throw new Error("Choose a PNG, JPEG or ICO file.");
        if (file.size > 2 * 1024 * 1024) throw new Error("Choose an image smaller than 2 MB.");
        onChange(await encodeFile(file));
      },
      { failure: "Unable to use this image" }
    );

  return (
    <div className={styles.imageField}>
      <div>
        <strong>{label}</strong>
        <p>{hint}</p>
      </div>
      {url && <img src={url} alt={`${label} preview`} />}
      <div className={styles.imageActions}>
        <FileInput accept={imageTypes.join(",")} onFile={(file) => void pick(file)}>
          {url ? "Replace" : "Choose"} {label.toLowerCase()}
        </FileInput>
        {url && (
          <Button
            variant="ghost"
            size="compact"
            aria-label={`Remove ${label.toLowerCase()}`}
            onClick={() => onChange(noImage)}
          >
            Remove
          </Button>
        )}
      </div>
    </div>
  );
}

function LookFields({
  mode,
  look,
  onChange,
}: {
  mode: ThemeMode;
  look: BrandingLook;
  onChange: (values: Partial<BrandingLook>) => void;
}) {
  const weak = weakContrast(look.colors);
  const renderColor = (field: (typeof colorFields)[number]) => (
    <ColorField
      key={field.key}
      mode={mode}
      colorKey={field.key}
      label={field.label}
      hint={field.hint}
      value={look.colors[field.key] || ""}
      onChange={(value) => onChange({ colors: { ...look.colors, [field.key]: value } })}
    />
  );

  return (
    <div className={styles.look}>
      <ImageField
        label="Logo"
        hint="Shown above the sign-in form"
        image={look.logo}
        onChange={(logo) => onChange({ logo })}
      />
      <ImageField
        label="Favicon"
        hint="Shown in the browser tab"
        image={look.favicon}
        onChange={(favicon) => onChange({ favicon })}
      />
      {colorFields.filter((field) => mainColorKeys.includes(field.key)).map(renderColor)}
      {weak.length > 0 && (
        <Alert tone="warning" title="Some text is hard to read">
          Make the difference stronger for: {weak.join(", ")}.
        </Alert>
      )}
      <Disclosure title="All colors" description="Fine-tune every part of the page">
        {colorFieldGroups.map((group) => (
          <div key={group.title} className={styles.colorGroup}>
            <h3>{group.title}</h3>
            {group.fields.filter((field) => !mainColorKeys.includes(field.key)).map(renderColor)}
          </div>
        ))}
      </Disclosure>
    </div>
  );
}

function Preview({
  draft,
  mode,
  onModeChange,
}: {
  draft: BrandingDraft;
  mode: ThemeMode;
  onModeChange: (mode: ThemeMode) => void;
}) {
  const [width, setWidth] = useState<"phone" | "desktop">("phone");
  const [screen, setScreen] = useState<PreviewScreen>("login");
  const [authorizeVariant, setAuthorizeVariant] = useState<AuthorizeVariant>("with-orgs");
  const [version, setVersion] = useState(() => Date.now());
  const frame = useRef<HTMLIFrameElement>(null);
  const issuer = window.__APP_CONFIG__?.issuer || window.location.origin;

  const payload = useMemo(() => {
    const faviconUrl = imageUrl(draft.light.favicon);
    const faviconUrlDark = imageUrl(draft.dark.favicon);
    return {
      branding: {
        identity: draft.identity,
        colors: draft.light.colors,
        colorsDark: draft.dark.colors,
        wording: draft.wording,
        font: draft.font,
        customCSS: draft.customCss,
        logoUrl:
          imageUrl(draft.light.logo) ?? defaultLogoUrl(draft.light.colors.brandColor || "#6600cc"),
        logoUrlDark:
          imageUrl(draft.dark.logo) ?? defaultLogoUrl(draft.dark.colors.brandColor || "#b794ff"),
        ...(faviconUrl ? { faviconUrl } : {}),
        ...(faviconUrlDark ? { faviconUrlDark } : {}),
      },
      defaultTheme: mode,
      theme: mode,
      themeMode: "inherit" as const,
    };
  }, [draft, mode]);

  const send = useCallback(() => {
    const target = frame.current?.contentWindow;
    if (!target) return;
    const { origin } = window.location;
    target.postMessage({ type: "da:theme", theme: mode }, origin);
    target.postMessage({ type: "da:branding", payload }, origin);
    target.postMessage({ type: "da:preview-screen", screen, authorizeVariant }, origin);
  }, [authorizeVariant, mode, payload, screen]);

  useEffect(() => {
    const timer = window.setTimeout(send, 0);
    return () => window.clearTimeout(timer);
  }, [send]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== frame.current?.contentWindow) return;
      const data = event.data as { type?: string; theme?: unknown } | null;
      if (data?.type !== "da:theme-changed") return;
      if (data.theme === "light" || data.theme === "dark") onModeChange(data.theme);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onModeChange]);

  return (
    <Section
      title="Preview"
      description="Shows your changes before you save them."
      actions={
        <Button variant="ghost" size="compact" onClick={() => setVersion(Date.now())}>
          Reload preview
        </Button>
      }
    >
      <div className={styles.previewControls}>
        <SegmentedControl
          label="Preview screen"
          value={screen}
          onValueChange={setScreen}
          options={[
            { value: "login", label: "Sign in" },
            { value: "authorize", label: "Approve" },
            { value: "apps", label: "Apps" },
            { value: "profile", label: "Profile" },
            { value: "security", label: "Security" },
          ]}
        />
        <SegmentedControl
          label="Preview size"
          value={width}
          onValueChange={setWidth}
          options={[
            { value: "phone", label: "Phone" },
            { value: "desktop", label: "Desktop" },
          ]}
        />
        {screen === "authorize" && (
          <SegmentedControl
            label="Approve screen"
            value={authorizeVariant}
            onValueChange={setAuthorizeVariant}
            options={[
              { value: "with-orgs", label: "Organizations" },
              { value: "without-orgs", label: "No organizations" },
              { value: "no-active-orgs", label: "None active" },
              { value: "zk-key", label: "Encrypted key" },
            ]}
          />
        )}
      </div>
      <iframe
        ref={frame}
        title="Branding Preview"
        src={`/branding/preview.html?u=${encodeURIComponent(issuer)}&da_preview=1&v=${version}`}
        onLoad={send}
        data-width={width}
        className={styles.frame}
      />
    </Section>
  );
}

export default function Branding() {
  const [searchParams, setSearchParams] = useSearchParams();
  const mode: ThemeMode = searchParams.get("mode") === "dark" ? "dark" : "light";
  const setMode = useCallback(
    (next: ThemeMode) => setSearchParams({ mode: next }, { replace: true }),
    [setSearchParams]
  );
  const { data: saved, error, reload } = useResource(loadBranding);
  const [draft, setDraft] = useState<BrandingDraft | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => setDraft(saved), [saved]);

  if (!draft) return <PageStatus title="Branding" error={error} onRetry={reload} />;

  const change = (values: Partial<BrandingDraft>) =>
    setDraft((current) => current && { ...current, ...values });
  const other: ThemeMode = mode === "light" ? "dark" : "light";
  const invalid = modes.filter((name) => invalidColors(draft[name].colors).length > 0);

  const save = async () => {
    setSaving(true);
    const succeeded = await attempt(() => saveBranding(draft), {
      success: "Branding saved",
      failure: "Unable to save branding",
    });
    if (succeeded) await reload();
    setSaving(false);
  };

  const copyToOther = () => {
    change({
      [other]: {
        colors: copyKnownBrandingColorsForMode(
          draft[mode].colors,
          draft[other].colors,
          mode,
          other
        ),
        logo: draft[mode].logo,
        favicon: draft[mode].favicon,
      },
    });
    toast({ title: `Copied to ${other} mode` });
  };

  return (
    <Page>
      <PageHeader
        title="Branding"
        description="Make the sign-in pages and user portal look like yours."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => setDraft(saved)}
              disabled={saving || draft === saved}
            >
              Discard changes
            </Button>
            <Button
              onClick={save}
              loading={saving}
              disabled={invalid.length > 0 || draft === saved}
            >
              Save changes
            </Button>
          </>
        }
      />
      <div className={styles.columns}>
        <div className={styles.fields}>
          <Section title="Name">
            <FieldGrid>
              <Field label="Title">
                <Input
                  value={draft.identity.title}
                  onChange={(event) =>
                    change({ identity: { ...draft.identity, title: event.target.value } })
                  }
                />
              </Field>
              <Field label="Tagline" optional>
                <Input
                  value={draft.identity.tagline}
                  onChange={(event) =>
                    change({ identity: { ...draft.identity, tagline: event.target.value } })
                  }
                />
              </Field>
            </FieldGrid>
          </Section>
          <Section title="Logo and colors">
            <Tabs value={mode} onValueChange={(next) => setMode(next as ThemeMode)}>
              <TabsList aria-label="Mode">
                {modes.map((name) => (
                  <TabsTrigger key={name} value={name}>
                    {modeLabels[name]}
                  </TabsTrigger>
                ))}
              </TabsList>
              {modes.map((name) => (
                <TabsContent key={name} value={name}>
                  <LookFields
                    mode={name}
                    look={draft[name]}
                    onChange={(values) => change({ [name]: { ...draft[name], ...values } })}
                  />
                </TabsContent>
              ))}
            </Tabs>
            <ActionBar>
              <Button variant="secondary" size="compact" onClick={copyToOther}>
                Copy to {other} mode
              </Button>
            </ActionBar>
          </Section>
          <Disclosure title="Wording" description="Change the words on the sign-in page">
            {wordingFields.map((field) => (
              <Field key={field.key} label={field.label}>
                <Input
                  value={draft.wording[field.key] || ""}
                  onChange={(event) =>
                    change({ wording: { ...draft.wording, [field.key]: event.target.value } })
                  }
                />
              </Field>
            ))}
          </Disclosure>
          <Disclosure title="Custom CSS" description="For anything the options above cannot do">
            <Field
              label="CSS"
              hint="Use the --da- variables and da- class names. Other names may change."
            >
              <Textarea
                rows={12}
                value={draft.customCss}
                onChange={(event) => change({ customCss: event.target.value })}
                spellCheck={false}
              />
            </Field>
          </Disclosure>
        </div>
        <div className={styles.preview}>
          <Preview draft={draft} mode={mode} onModeChange={setMode} />
        </div>
      </div>
    </Page>
  );
}
