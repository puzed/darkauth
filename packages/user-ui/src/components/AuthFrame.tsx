import { AuthShell } from "@DarkAuth/ui";
import type { ReactNode } from "react";
import { useBranding } from "../hooks/useBranding";

export default function AuthFrame({
  title,
  description,
  footer,
  wide,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  children?: ReactNode;
}) {
  const branding = useBranding();
  return (
    <AuthShell
      brand={{
        title: branding.getTitle(),
        tagline: branding.getTagline(),
        logoUrl: branding.getLogoUrl(),
      }}
      title={title}
      description={description}
      footer={footer}
      wide={wide}
    >
      {children}
    </AuthShell>
  );
}
