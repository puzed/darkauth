import type { ThemeMode } from "@DarkAuth/branding";
import { IconButton, SegmentedControl } from "@DarkAuth/ui";
import { Expand, Monitor, RotateCw, Shrink, Smartphone } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./Branding.module.css";
import { type BrandingDraft, imageUrl } from "./brandingDraft";
export type PreviewScreen = "login" | "apps" | "security" | "authorize" | "profile";
type AuthorizeVariant = "with-orgs" | "without-orgs" | "no-active-orgs" | "zk-key";
export function Preview({
  draft,
  screen,
  onScreenChange,
  expanded,
  onExpand,
  mode,
  onModeChange,
}: {
  draft: BrandingDraft;
  screen: PreviewScreen;
  onScreenChange: (screen: PreviewScreen) => void;
  expanded: boolean;
  onExpand: () => void;
  mode: ThemeMode;
  onModeChange: (mode: ThemeMode) => void;
}) {
  const [width, setWidth] = useState<"phone" | "desktop">(() =>
    window.innerWidth <= 640 ? "phone" : "desktop"
  );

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
        logoUrl: imageUrl(draft.light.logo),
        logoUrlDark: imageUrl(draft.dark.logo),
        faviconUrl,
        faviconUrlDark,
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

  const viewport = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width: available, height } = entry.contentRect;
      if (!available || !height) return;
      const minWidth =
        width === "phone" ? 390 : screen === "login" || screen === "authorize" ? 720 : 1080;
      setScale(
        width === "phone"
          ? Math.min(1, available / minWidth)
          : Math.min(1, available / minWidth, Math.max(0.7, height / 680))
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [width, screen]);

  return (
    <section aria-label="Live preview" className={styles.preview}>
      <div className={styles.previewControls}>
        <SegmentedControl
          label="Preview screen"
          value={screen}
          onValueChange={onScreenChange}
          options={[
            { value: "login", label: "Sign in" },
            { value: "authorize", label: "Approve" },
            { value: "apps", label: "Apps" },
            { value: "profile", label: "Profile" },
            { value: "security", label: "Security" },
          ]}
        />
        <div className={styles.tools}>
          <SegmentedControl
            iconOnly
            label="Preview size"
            value={width}
            onValueChange={setWidth}
            options={[
              { value: "desktop", label: "Desktop", icon: <Monitor /> },
              { value: "phone", label: "Phone", icon: <Smartphone /> },
            ]}
          />

          <IconButton label="Reload preview" size="compact" onClick={() => setVersion(Date.now())}>
            <RotateCw />
          </IconButton>
          <IconButton
            className={styles.expand}
            label={expanded ? "Back to editor" : "Expand preview"}
            size="compact"
            onClick={onExpand}
          >
            {expanded ? <Shrink /> : <Expand />}
          </IconButton>
        </div>
      </div>
      {screen === "authorize" && (
        <SegmentedControl
          className={styles.variants}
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

      <div ref={viewport} className={styles.viewport} data-width={width}>
        <iframe
          ref={frame}
          title="Branding Preview"
          src={`/branding/preview.html?u=${encodeURIComponent(issuer)}&da_preview=1&v=${version}`}
          onLoad={send}
          style={{
            width: `${100 / scale}%`,
            height: `${100 / scale}%`,
            transform: `scale(${scale})`,
          }}
          className={styles.frame}
        />
      </div>
    </section>
  );
}
