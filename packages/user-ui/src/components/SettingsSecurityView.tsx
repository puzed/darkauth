import { LoadingState, Page, PageHeader } from "@DarkAuth/ui";
import { useBrowserKeyState } from "../hooks/useBrowserKeyState";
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

export default function SettingsSecurityView({
  sessionData,
  onLogout,
  previewData,
}: {
  sessionData: SettingsSessionData;
  onLogout: () => void;
  previewData?: SettingsSecurityPreviewData;
}) {
  const [keyState, setKeyState] = useBrowserKeyState(
    sessionData.sub,
    previewData ? sessionData.keyState : undefined
  );
  const onUnlocked = () => setKeyState("unlocked");

  return (
    <UserLayout userName={sessionData.name} userEmail={sessionData.email} onLogout={onLogout}>
      <Page>
        <PageHeader
          title="Security"
          description="Manage how you sign in, unlock encrypted apps and recover this account."
        />
        {keyState ? (
          <SettingsSecurity
            key={sessionData.sub}
            onUnlocked={onUnlocked}
            sessionData={{ ...sessionData, keyState }}
            previewData={previewData}
            unlockPanel={
              keyState !== "unlocked" ? (
                <KeyUnlockPanel
                  sub={sessionData.sub}
                  email={sessionData.signInEmail || sessionData.email}
                  onUnlocked={onUnlocked}
                />
              ) : null
            }
          />
        ) : (
          <LoadingState label="Checking encrypted app access" />
        )}
      </Page>
    </UserLayout>
  );
}
