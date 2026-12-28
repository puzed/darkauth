import {
  copyKnownBrandingColorsForMode,
  defaultBrandingFont,
  type ThemeMode,
} from "@DarkAuth/branding";
import {
  Button,
  Field,
  FileInput,
  IconButton,
  Input,
  Page,
  PageHeader,
  SegmentedControl,
  Select,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  toast,
} from "@DarkAuth/ui";
import {
  ArrowLeft,
  Copy,
  Eye,
  Image as ImageIcon,
  Moon,
  Redo2,
  Sun,
  Trash2,
  Undo2,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import PageStatus from "@/components/PageStatus";
import { useResource } from "@/hooks/useResource";
import { attempt } from "@/lib/attempt";
import { encodeFile } from "@/lib/files";
import styles from "./Branding.module.css";
import { BrandingColors, invalidColor } from "./BrandingColors";
import { Preview, type PreviewScreen } from "./BrandingPreview";
import {
  type BrandingDraft,
  type BrandingImage,
  changes,
  imageUrl,
  loadBranding,
  noImage,
  saveBranding,
} from "./brandingDraft";
import { approvalFields, wordingFields } from "./brandingFields";
import { presetColors } from "./brandingPresets";

const modes = ["light", "dark"] as const;
const imageTypes = ["image/png", "image/jpeg", "image/x-icon"];
const fonts = [
  { label: "Inter (default)", value: defaultBrandingFont.family },
  { label: "System", value: "system-ui, sans-serif" },
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Monospace", value: "ui-monospace, monospace" },
];

function ModeFields({
  title,
  mode,
  onChange,
  children,
}: {
  title: string;
  mode: ThemeMode;
  onChange: (mode: ThemeMode) => void;
  children: ReactNode;
}) {
  return (
    <Tabs value={mode} onValueChange={(value) => onChange(value as ThemeMode)}>
      <div className={styles.row}>
        <h2>{title}</h2>
        <TabsList aria-label="Mode" className={styles.mode}>
          <TabsTrigger value="light">
            <Sun size={15} />
            Light
          </TabsTrigger>
          <TabsTrigger value="dark">
            <Moon size={15} />
            Dark
          </TabsTrigger>
        </TabsList>
      </div>
      {modes.map((name) => (
        <TabsContent key={name} value={name} className={styles.controls}>
          {name === mode && children}
        </TabsContent>
      ))}
    </Tabs>
  );
}

function ImageField({
  label,
  image,
  onChange,
}: {
  label: string;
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
      <span>{url ? <img src={url} alt={`${label} preview`} /> : <ImageIcon size={20} />}</span>
      {label}
      <FileInput accept={imageTypes.join(",")} onFile={(file) => void pick(file)}>
        {url ? "Replace" : "Upload"}
        <span className={styles.hidden}> {label.toLowerCase()}</span>
      </FileInput>
      {url && (
        <IconButton
          size="compact"
          label={`Remove ${label.toLowerCase()}`}
          onClick={() => onChange(noImage)}
        >
          <Trash2 />
        </IconButton>
      )}
    </div>
  );
}

export default function Branding() {
  const { data: saved, error, reload } = useResource(loadBranding);
  return saved ? (
    <Editor saved={saved} reload={reload} />
  ) : (
    <PageStatus title="Branding" error={error} onRetry={reload} />
  );
}

function Editor({ saved, reload }: { saved: BrandingDraft; reload: () => Promise<void> }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const mode: ThemeMode = searchParams.get("mode") === "dark" ? "dark" : "light";
  const setMode = useCallback(
    (next: ThemeMode) => setSearchParams({ mode: next }, { replace: true }),
    [setSearchParams]
  );
  const other = mode === "light" ? "dark" : "light";
  const [tab, setTab] = useState("theme");
  const [screen, setScreen] = useState<PreviewScreen>("login");
  const [expanded, setExpanded] = useState(false);
  const [both, setBoth] = useState(true);
  const scrollPosition = useRef(0);
  const [showInvalid, setShowInvalid] = useState(false);
  const togglePreview = () => {
    if (!expanded) scrollPosition.current = window.scrollY;
    setExpanded(!expanded);
    requestAnimationFrame(() => window.scrollTo(0, expanded ? scrollPosition.current : 0));
  };
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState([saved]);
  const [index, setIndex] = useState(0);
  const draft = history[index] ?? saved;
  const look = draft[mode];
  const updates = changes(draft, saved);
  const invalidMode = modes.find((name) => invalidColor(draft[name].colors));
  const invalid = invalidMode && invalidColor(draft[invalidMode].colors);

  useEffect(() => {
    setHistory([saved]);
    setIndex(0);
  }, [saved]);

  const change = (values: Partial<BrandingDraft>) => {
    const next = { ...draft, ...values };
    if (!changes(next, draft).length) return;
    const entries = history.slice(Math.max(0, index - 29), index + 1);
    setHistory([...entries, next]);
    setIndex(entries.length);
  };
  const save = async () => {
    setSaving(true);
    const succeeded = await attempt(() => saveBranding(updates), {
      success: "Branding saved",
      failure: "Unable to save branding",
    });
    if (succeeded) await reload();
    setSaving(false);
  };
  const copyToOther = () => {
    change({
      [other]: {
        ...look,
        colors: copyKnownBrandingColorsForMode(look.colors, draft[other].colors, mode, other),
      },
    });
    toast({ title: `Copied colors and images to ${other} mode` });
  };
  const approval = screen === "authorize";
  const family = draft.font.family || defaultBrandingFont.family;
  const fontOptions = fonts.some((font) => font.value === family)
    ? fonts
    : [...fonts, { label: "Custom font", value: family }];
  return (
    <Page>
      <div className={styles.header}>
        <PageHeader
          title="Branding"
          description="Make the sign-in pages and user portal look like yours."
          actions={
            <>
              <Button
                className={styles.mobilePreview}
                variant="secondary"
                size="compact"
                icon={expanded ? <ArrowLeft /> : <Eye />}
                onClick={togglePreview}
              >
                {expanded ? "Edit" : "Preview"}
              </Button>
              <div className={styles.tools}>
                <IconButton
                  label="Undo"
                  disabled={saving || index === 0}
                  onClick={() => setIndex(index - 1)}
                >
                  <Undo2 />
                </IconButton>
                <IconButton
                  label="Redo"
                  disabled={saving || index === history.length - 1}
                  onClick={() => setIndex(index + 1)}
                >
                  <Redo2 />
                </IconButton>
              </div>
              <Button
                variant="secondary"
                disabled={saving || !updates.length}
                onClick={() => {
                  setHistory([saved]);
                  setIndex(0);
                }}
              >
                <span>
                  Discard<span className={styles.longLabel}> changes</span>
                </span>
              </Button>
              <Button onClick={save} loading={saving} disabled={!!invalid || !updates.length}>
                Save changes
              </Button>
            </>
          }
        />
        {invalid && invalidMode && (
          <div className={styles.invalid} role="alert">
            <Button
              variant="link"
              onClick={() => {
                setMode(invalidMode);
                setTab("theme");
                setExpanded(false);
                setShowInvalid(true);
              }}
            >
              Fix {invalid.label.toLowerCase()} in {invalidMode} mode
            </Button>{" "}
            to save changes.
          </div>
        )}
      </div>
      <div className={styles.columns} data-expanded={expanded}>
        <fieldset className={styles.editor} disabled={saving} aria-label="Branding settings">
          <Tabs
            value={tab}
            onValueChange={(value) => {
              setTab(value);
              if (value === "wording" && !approval) setScreen("login");
            }}
          >
            <TabsList aria-label="Branding settings" className={styles.tabs}>
              <TabsTrigger value="theme">Theme</TabsTrigger>
              <TabsTrigger value="identity">Identity</TabsTrigger>
              <TabsTrigger value="wording">Wording</TabsTrigger>
              <TabsTrigger value="css">CSS</TabsTrigger>
            </TabsList>
            <TabsContent value="theme" className={styles.panel}>
              <ModeFields title="Color presets" mode={mode} onChange={setMode}>
                <BrandingColors
                  mode={mode}
                  colors={look.colors}
                  onChange={(colors) => change({ [mode]: { ...look, colors } })}
                  reveal={showInvalid && mode === invalidMode ? invalid?.key : undefined}
                  onReveal={() => setShowInvalid(false)}
                  both={both}
                  onBothChange={setBoth}
                  onPreset={(preset) => {
                    const apply = (name: ThemeMode) => ({
                      ...draft[name],
                      colors: { ...draft[name].colors, ...presetColors(preset, name) },
                    });
                    change({ [mode]: apply(mode), ...(both ? { [other]: apply(other) } : {}) });
                  }}
                />
                <Button
                  variant="secondary"
                  size="compact"
                  icon={<Copy />}
                  disabled={!!invalid}
                  onClick={copyToOther}
                >
                  Copy colors and images to {other} mode
                </Button>
              </ModeFields>
            </TabsContent>
            <TabsContent value="identity" className={styles.panel}>
              <h2>Brand identity</h2>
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
              <Field label="Typeface">
                <Select
                  value={family}
                  options={fontOptions.map((font) => ({
                    ...font,
                    label: <span style={{ fontFamily: font.value }}>{font.label}</span>,
                  }))}
                  onValueChange={(family) => change({ font: { ...draft.font, family } })}
                />
              </Field>
              <ModeFields title="Images" mode={mode} onChange={setMode}>
                <ImageField
                  label="Logo"
                  image={look.logo}
                  onChange={(logo) => change({ [mode]: { ...look, logo } })}
                />
                <ImageField
                  label="Favicon"
                  image={look.favicon}
                  onChange={(favicon) => change({ [mode]: { ...look, favicon } })}
                />
                <p>Use PNG, JPEG or ICO files up to 2 MB each.</p>
                <Button
                  variant="secondary"
                  size="compact"
                  icon={<Copy />}
                  onClick={() =>
                    change({ [other]: { ...draft[other], logo: look.logo, favicon: look.favicon } })
                  }
                >
                  Copy images to {other} mode
                </Button>
              </ModeFields>
            </TabsContent>
            <TabsContent value="wording" className={styles.panel}>
              <div className={styles.row}>
                <h2>Wording</h2>
                <SegmentedControl
                  label="Edit wording"
                  value={approval ? "authorize" : "login"}
                  onValueChange={setScreen}
                  options={[
                    { value: "login", label: "Sign in" },
                    { value: "authorize", label: "Approval" },
                  ]}
                />
              </div>
              {approval && <p>Use {"{app}"} to insert the requesting app’s name.</p>}
              {(approval ? approvalFields : wordingFields).map((field) => (
                <Field key={field.key} label={field.label}>
                  <Input
                    placeholder={field.fallback}
                    value={draft.wording[field.key] ?? ""}
                    onChange={(event) =>
                      change({ wording: { ...draft.wording, [field.key]: event.target.value } })
                    }
                  />
                </Field>
              ))}
            </TabsContent>
            <TabsContent value="css" className={styles.panel}>
              <h2>Custom CSS</h2>
              <Field
                label="CSS"
                hideLabel
                hint="Use --da- variables and da- classes. These rules apply to both modes."
              >
                <Textarea
                  className={styles.css}
                  rows={16}
                  spellCheck={false}
                  placeholder={".da-button {\n  border-radius: 24px;\n}"}
                  value={draft.customCss}
                  onChange={(event) => change({ customCss: event.target.value })}
                />
              </Field>
            </TabsContent>
          </Tabs>
        </fieldset>
        <Preview
          draft={draft}
          mode={mode}
          onModeChange={setMode}
          screen={screen}
          onScreenChange={setScreen}
          expanded={expanded}
          onExpand={togglePreview}
        />
      </div>
    </Page>
  );
}
