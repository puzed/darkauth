import { Button } from "@DarkAuth/ui";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

export default function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Button variant="link" asChild>
      <Link to={to}>
        <ArrowLeft size={16} aria-hidden="true" /> {children}
      </Link>
    </Button>
  );
}
