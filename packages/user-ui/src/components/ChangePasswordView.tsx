import { Page, PageHeader, Section } from "@DarkAuth/ui";
import { useNavigate } from "react-router";
import ChangePassword from "./ChangePassword";
import UserLayout from "./UserLayout";

export default function ChangePasswordView({
  sessionData,
  onLogout,
}: {
  sessionData: {
    sub: string;
    email?: string | null;
    signInEmail?: string | null;
    name?: string | null;
  };
  onLogout: () => void;
}) {
  const navigate = useNavigate();

  return (
    <UserLayout userName={sessionData.name} userEmail={sessionData.email} onLogout={onLogout}>
      <Page narrow>
        <PageHeader
          title="Change password"
          description="Your current password is needed to keep your encrypted apps unlocked."
        />
        <Section>
          <ChangePassword
            sub={sessionData.sub}
            email={sessionData.email}
            signInEmail={sessionData.signInEmail}
            onSuccess={() => navigate("/security")}
          />
        </Section>
      </Page>
    </UserLayout>
  );
}
