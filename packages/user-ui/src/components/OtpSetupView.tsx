import { Page, PageHeader, Section } from "@DarkAuth/ui";
import { useLocation } from "react-router";
import AuthFrame from "./AuthFrame";
import OtpFlow from "./OtpFlow";
import SignedInAs from "./SignedInAs";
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
  const params = new URLSearchParams(location.search);
  const forced = params.get("forced") === "1";
  const appName = params.get("require_two_factor") === "1" ? params.get("client_name") : null;

  if (forced) {
    return (
      <AuthFrame
        title={title}
        description={
          appName ? `${appName} requires two-factor authentication. ${description}` : description
        }
      >
        <SignedInAs sessionData={sessionData} onLogout={onLogout} />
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
