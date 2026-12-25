import { Page, PageHeader } from "@DarkAuth/ui";
import { useEffect, useState } from "react";
import { loadUnlockedArk } from "../services/unlockedArk";
import KeyUnlockPanel from "./KeyUnlockPanel";
import SettingsSecurity, { type SettingsSecurityPreviewData } from "./SettingsSecurity";
import UserLayout from "./UserLayout";

type KeyState = "locked" | "unlocked" | "setup_required";

type SettingsSessionData = {
  sub: string;
  name?: string;
  email?: string;
  signInEmail?: string | null;
  keyState?: KeyState;
  organizationSlug?: string;
};

function resolveKeyState(sessionData: SettingsSessionData): KeyState {
  if (sessionData.keyState === "unlocked") return "unlocked";
  const ark = loadUnlockedArk(sessionData.sub);
  if (!ark) return sessionData.keyState || "locked";
  ark.fill(0);
  return "unlocked";
}

export default function SettingsSecurityView({
  sessionData,
  onLogout,
  previewData,
}: {
  sessionData: SettingsSessionData;
  onLogout: () => void;
  previewData?: SettingsSecurityPreviewData;
}) {
  const [keyState, setKeyState] = useState<KeyState>(() => resolveKeyState(sessionData));

  useEffect(() => {
    setKeyState(resolveKeyState(sessionData));
  }, [sessionData]);

  return (
    <UserLayout userName={sessionData.name} userEmail={sessionData.email} onLogout={onLogout}>
      <Page>
        <PageHeader
          title="Security"
          description="Manage how you sign in, unlock encrypted apps and recover this account."
        />
        <SettingsSecurity
          sessionData={{ ...sessionData, keyState }}
          previewData={previewData}
          unlockPanel={
            keyState !== "unlocked" ? (
              <KeyUnlockPanel
                sub={sessionData.sub}
                email={sessionData.signInEmail || sessionData.email}
                onUnlocked={(session) => setKeyState(session?.keyState || "unlocked")}
              />
            ) : null
          }
        />
      </Page>
    </UserLayout>
  );
}
