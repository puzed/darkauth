import { AccountMenu, AppShell, ThemeToggle, toast } from "@DarkAuth/ui";
import { AppWindow, Building2, Check, LogOut, ShieldCheck, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useBranding } from "../hooks/useBranding";
import { useUserPortal } from "./UserPortalContext";

const navItems = [
  { key: "/apps", label: "Apps", icon: <AppWindow aria-hidden="true" /> },
  { key: "/security", label: "Security", icon: <ShieldCheck aria-hidden="true" /> },
  { key: "/profile", label: "Profile", icon: <UserRound aria-hidden="true" /> },
];

export default function UserLayout({
  userName,
  userEmail,
  onLogout,
  children,
}: {
  userName?: string | null;
  userEmail?: string | null;
  onLogout: () => void;
  children: ReactNode;
}) {
  const branding = useBranding();
  const portal = useUserPortal();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const activeOrganizations =
    portal?.organizations.filter(
      (organization) => !organization.status || organization.status === "active"
    ) || [];

  const switchOrganization = async (organizationId: string) => {
    if (!portal || organizationId === portal.activeOrganizationId) return;
    try {
      await portal.switchOrganization(organizationId);
      toast({ title: "Organization switched" });
    } catch (error) {
      toast({
        title: "Unable to switch organization",
        description: error instanceof Error ? error.message : undefined,
        tone: "danger",
      });
    }
  };

  return (
    <AppShell
      layout="topbar"
      brand={{ title: branding.getTitle(), logoUrl: branding.getLogoUrl() }}
      groups={[
        {
          items: navItems.map((item) => ({
            ...item,
            active: pathname === item.key || pathname.startsWith(`${item.key}/`),
          })),
        },
      ]}
      renderLink={(item, props) => <Link to={item.key} {...props} />}
      controls={<ThemeToggle />}
      account={
        <AccountMenu
          name={userName || userEmail || "Account"}
          detail={portal?.activeOrganizationLabel || userEmail || undefined}
          items={[
            ...activeOrganizations.map((organization, index) => ({
              key: organization.organizationId,
              group: index === 0 ? "Organizations" : undefined,
              label: organization.name,
              icon:
                organization.organizationId === portal?.activeOrganizationId ? (
                  <Check aria-label="Active" />
                ) : (
                  <Building2 aria-hidden="true" />
                ),
              onSelect: () => void switchOrganization(organization.organizationId),
            })),
            {
              key: "profile",
              label: "Profile",
              icon: <UserRound aria-hidden="true" />,
              separated: activeOrganizations.length > 0,
              onSelect: () => navigate("/profile"),
            },
            {
              key: "sign-out",
              label: "Sign out",
              icon: <LogOut aria-hidden="true" />,
              onSelect: onLogout,
            },
          ]}
        />
      }
    >
      {children}
    </AppShell>
  );
}
