import { Button, Identity } from "@DarkAuth/ui";

export default function SignedInAs({
  label = "Signed in as",
  sessionData,
  onLogout,
}: {
  label?: string;
  sessionData: { name?: string; email?: string };
  onLogout: () => void;
}) {
  return (
    <Identity
      label={label}
      name={sessionData.name || sessionData.email || "Account"}
      detail={sessionData.name ? sessionData.email : undefined}
      action={
        <Button variant="link" onClick={onLogout}>
          Sign out
        </Button>
      }
    />
  );
}
