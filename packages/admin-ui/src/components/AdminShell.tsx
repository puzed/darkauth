import { AccountMenu, AppShell, ThemeSwitch } from "@DarkAuth/ui";
import {
  AppWindow,
  Building2,
  FileClock,
  House,
  KeyRound,
  KeySquare,
  LogOut,
  Mail,
  Network,
  Palette,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldCheck,
  Tags,
  UserCog,
  Users,
} from "lucide-react";
import { Link, Outlet, useLocation, useNavigate } from "react-router";
import { getBrandLogoUrl, getBrandTitle } from "@/lib/branding";
import { currentVersion } from "@/lib/releases";

const navigation = [
  { items: [{ title: "Dashboard", url: "/", Icon: House }] },
  {
    label: "Identity",
    items: [
      { title: "Users", url: "/users", Icon: Users },
      { title: "Organizations", url: "/organizations", Icon: Building2 },
      { title: "Roles", url: "/roles", Icon: Tags },
      { title: "Permissions", url: "/permissions", Icon: ShieldCheck },
    ],
  },
  {
    label: "Apps and sign-in",
    items: [
      { title: "Clients", url: "/clients", Icon: AppWindow },
      { title: "Federation", url: "/federation", Icon: Network },
      { title: "SCIM Tokens", url: "/scim", Icon: RefreshCw },
      { title: "Signing Keys", url: "/keys", Icon: KeySquare },
    ],
  },
  {
    label: "System",
    items: [
      { title: "Admin Users", url: "/settings/admin-users", Icon: UserCog },
      { title: "Audit Logs", url: "/audit", Icon: ScrollText },
      { title: "Branding", url: "/branding", Icon: Palette },
      { title: "Email Templates", url: "/settings/email-templates", Icon: Mail },
      { title: "Settings", url: "/settings", Icon: Settings },
    ],
  },
];

export default function AdminShell({
  name,
  email,
  onLogout,
}: {
  name?: string;
  email?: string;
  onLogout: () => void;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const urls = navigation.flatMap((group) => group.items.map((item) => item.url));
  const activeUrl = urls
    .filter((url) => pathname === url || (url !== "/" && pathname.startsWith(`${url}/`)))
    .sort((a, b) => b.length - a.length)[0];

  return (
    <AppShell
      layout="sidebar"
      brand={{
        title: getBrandTitle(),
        logoUrl: getBrandLogoUrl(),
        tagline: currentVersion ? `Admin panel v${currentVersion}` : "Admin panel",
      }}
      groups={navigation.map((group) => ({
        label: group.label,
        items: group.items.map(({ title, url, Icon }) => ({
          key: url,
          label: title,
          icon: <Icon aria-hidden="true" />,
          active: url === activeUrl,
        })),
      }))}
      renderLink={(item, props) => <Link to={item.key} {...props} />}
      controls={<ThemeSwitch />}
      account={
        <AccountMenu
          name={name || email || "Admin"}
          detail={name ? email : undefined}
          items={[
            {
              key: "password",
              label: "Change password",
              icon: <KeyRound aria-hidden="true" />,
              onSelect: () => navigate("/reset-password"),
            },
            {
              key: "two-factor",
              label: "Two-factor authentication",
              icon: <ShieldCheck aria-hidden="true" />,
              onSelect: () => navigate("/otp?manage=1"),
            },
            {
              key: "changelog",
              label: "What's new",
              icon: <FileClock aria-hidden="true" />,
              onSelect: () => navigate("/changelog"),
            },
            {
              key: "sign-out",
              label: "Sign out",
              icon: <LogOut aria-hidden="true" />,
              separated: true,
              onSelect: onLogout,
            },
          ]}
        />
      }
    >
      <Outlet />
    </AppShell>
  );
}
