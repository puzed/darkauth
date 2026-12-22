import { AuthShell } from "@DarkAuth/ui";
import { useTheme } from "@DarkAuth/ui/theme";
import type { ReactNode } from "react";
import { getBrandLogoUrl, getBrandTitle } from "@/lib/branding";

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
  useTheme();
  return (
    <AuthShell
      brand={{ title: getBrandTitle(), tagline: "Admin panel", logoUrl: getBrandLogoUrl() }}
      title={title}
      description={description}
      footer={footer}
      wide={wide}
    >
      {children}
    </AuthShell>
  );
}
