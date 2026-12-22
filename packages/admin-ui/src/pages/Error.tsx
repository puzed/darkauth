import { Button } from "@DarkAuth/ui";
import AuthFrame from "@/components/AuthFrame";

export default function ErrorPage() {
  return (
    <AuthFrame
      title="Something went wrong"
      description="The server could not complete that request. Try again in a moment."
    >
      <Button fullWidth asChild>
        <a href="/">Return to the admin panel</a>
      </Button>
    </AuthFrame>
  );
}
