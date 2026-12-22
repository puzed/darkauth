import { Page, PageHeader, Section } from "@DarkAuth/ui";
import { useLocation } from "react-router";
import AuthFrame from "./AuthFrame";
import OtpFlow from "./OtpFlow";
import UserLayout from "./UserLayout";

const title = "Set up Two-Factor Authentication";
const description = "Scan the QR code with your authenticator app, then enter the code it shows.";

export default function OtpSetupView({
  sessionData,
  onLogout,
}: {
  sessionData: { sub: string; name?: string; email?: string; organizationSlug?: string };
  onLogout: () => void;
}) {
  const location = useLocation();
  const forced = new URLSearchParams(location.search).get("forced") === "1";

  if (forced) {
    return (
      <AuthFrame title={title} description={description}>
        <OtpFlow />
      </AuthFrame>
    );
  }

  return (
    <UserLayout userName={sessionData.name} userEmail={sessionData.email} onLogout={onLogout}>
      <Page>
        <PageHeader title={title} description={description} />
        <Section>
          <OtpFlow />
        </Section>
      </Page>
    </UserLayout>
  );
}
