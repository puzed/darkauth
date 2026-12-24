import { EmptyState, LoadingState, Page, PageHeader, Toolbar } from "@DarkAuth/ui";
import { ArrowUpRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import apiService from "../services/api";
import { logger } from "../services/logger";
import { loadUnlockedArk } from "../services/unlockedArk";
import styles from "./Dashboard.module.css";
import KeyUnlockPanel from "./KeyUnlockPanel";
import UserLayout from "./UserLayout";

type KeyState = "locked" | "unlocked" | "setup_required";

interface SessionData {
  sub: string;
  name?: string;
  email?: string;
  signInEmail?: string | null;
  keyState?: KeyState;
  organizationSlug?: string;
}

interface App {
  id: string;
  name: string;
  description?: string;
  url?: string;
  logoUrl?: string;
  iconMode?: "letter" | "emoji" | "upload";
  iconEmoji?: string;
  iconLetter?: string;
  iconUrl?: string;
}

interface DashboardProps {
  sessionData: SessionData;
  onLogout: () => void;
  previewApps?: App[];
  previewKeyState?: KeyState;
}

function resolveKeyState(sessionData: SessionData): KeyState {
  return sessionData.keyState === "unlocked" || loadUnlockedArk(sessionData.sub)
    ? "unlocked"
    : sessionData.keyState || "locked";
}

function appInitial(app: App) {
  if (app.iconMode === "letter" && app.iconLetter) return app.iconLetter.slice(0, 1).toUpperCase();
  return app.name.slice(0, 1).toUpperCase();
}

function AppIcon({ app }: { app: App }) {
  if (app.iconMode === "upload" && app.iconUrl) {
    return <img src={app.iconUrl} alt="" />;
  }
  if (app.logoUrl) {
    return <img src={app.logoUrl} alt="" />;
  }
  if (app.iconMode === "emoji" && app.iconEmoji) {
    return <span>{app.iconEmoji}</span>;
  }
  return <span>{appInitial(app)}</span>;
}

export default function Dashboard({
  sessionData,
  onLogout,
  previewApps,
  previewKeyState,
}: DashboardProps) {
  const [apps, setApps] = useState<App[]>(previewApps || []);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(!previewApps);
  const [keyState, setKeyState] = useState<KeyState>(
    previewKeyState || resolveKeyState(sessionData)
  );

  const loadUserApps = useCallback(async () => {
    try {
      const response = await apiService.getUserApps();
      setApps(response.apps || []);
    } catch (error) {
      logger.error(error, "Failed to load apps");
      setApps([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (previewApps) {
      setApps(previewApps);
      setLoading(false);
      return;
    }
    loadUserApps();
  }, [loadUserApps, previewApps]);

  useEffect(() => {
    setKeyState(previewKeyState || resolveKeyState(sessionData));
  }, [previewKeyState, sessionData]);

  const filteredApps = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return apps;
    return apps.filter((app) =>
      `${app.name} ${app.description || ""}`.toLowerCase().includes(normalized)
    );
  }, [apps, query]);

  return (
    <UserLayout userName={sessionData.name} userEmail={sessionData.email} onLogout={onLogout}>
      <Page>
        <PageHeader title="Your apps" />
        {keyState !== "unlocked" ? (
          <KeyUnlockPanel
            sub={sessionData.sub}
            email={sessionData.signInEmail || sessionData.email}
            onUnlocked={(session) => setKeyState(session?.keyState || "unlocked")}
          />
        ) : null}
        {apps.length >= 7 ? (
          <Toolbar search={query} onSearchChange={setQuery} searchLabel="Search apps" />
        ) : null}
        {loading ? (
          <LoadingState label="Loading apps" />
        ) : filteredApps.length > 0 ? (
          <section className={styles.appGrid} aria-label="Available apps">
            {filteredApps.map((app) => {
              const content = (
                <>
                  <span className={styles.icon} aria-hidden="true">
                    <AppIcon app={app} />
                  </span>
                  <span className={styles.copy}>
                    <strong>{app.name}</strong>
                    {app.description ? <span>{app.description}</span> : null}
                  </span>
                </>
              );
              return app.url ? (
                <a
                  key={app.id}
                  href={app.url}
                  className={styles.tile}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {content}
                  <ArrowUpRight size={18} aria-hidden="true" className={styles.open} />
                </a>
              ) : (
                <div key={app.id} className={styles.tile}>
                  {content}
                </div>
              );
            })}
          </section>
        ) : (
          <EmptyState title={query ? "No apps match your search" : "No apps available"}>
            {query
              ? "Try a different search term."
              : "Apps assigned to this account will appear here."}
          </EmptyState>
        )}
      </Page>
    </UserLayout>
  );
}
