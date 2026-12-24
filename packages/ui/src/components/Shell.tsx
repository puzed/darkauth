import * as Radix from "@radix-ui/react-dialog";
import { Menu as MenuIcon, Monitor, Moon, Sun, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { cx } from "../cx";
import { setThemePreference, useTheme, useThemePreference } from "../theme";
import { usePageTitle } from "../title";
import { IconButton } from "./Button";
import { SegmentedControl } from "./Choice";
import { LoadingState } from "./Feedback";
import { Menu, type MenuItem } from "./Menu";
import styles from "./Shell.module.css";

export function ThemeToggle() {
  const next = useTheme() === "light" ? "dark" : "light";
  const Icon = next === "dark" ? Moon : Sun;
  return (
    <IconButton label={`Switch to ${next} mode`} onClick={() => setThemePreference(next)}>
      <Icon aria-hidden="true" />
    </IconButton>
  );
}

export function ThemeSwitch() {
  return (
    <SegmentedControl
      label="Theme"
      iconOnly
      value={useThemePreference()}
      onValueChange={setThemePreference}
      options={[
        { value: "system", label: "System", icon: <Monitor aria-hidden="true" /> },
        { value: "light", label: "Light", icon: <Sun aria-hidden="true" /> },
        { value: "dark", label: "Dark", icon: <Moon aria-hidden="true" /> },
      ]}
    />
  );
}

export type Brand = { title: string; logoUrl: string; tagline?: string };

function BrandMark({ brand }: { brand: Brand }) {
  return (
    <span className={cx("da-brand", styles.brand)}>
      <span className={cx("da-brand-icon", styles.brandIcon)}>
        <img src={brand.logoUrl} alt="" />
      </span>
      <span className={cx("da-brand-title", styles.brandTitle)}>{brand.title}</span>
    </span>
  );
}

export function AuthShell({
  brand,
  title,
  description,
  footer,
  wide,
  children,
}: {
  brand: Brand;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  children?: ReactNode;
}) {
  usePageTitle(title);
  return (
    <main className={cx("da-app", styles.auth)}>
      <div className={cx("da-container", styles.authCard, wide && styles.authWide)}>
        <div className={cx("da-header", styles.authTop)}>
          <div className={styles.authBrand}>
            <BrandMark brand={brand} />
            {brand.tagline && <span className={styles.tagline}>{brand.tagline}</span>}
          </div>
          <ThemeToggle />
        </div>
        <div className={styles.authHeading}>
          <h1 className="da-auth-title">{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {children}
        {footer && <div className={styles.authFooter}>{footer}</div>}
      </div>
    </main>
  );
}

export function LoadingScreen({ label }: { label?: string }) {
  return (
    <main className={cx("da-app", styles.auth)}>
      <LoadingState label={label} />
    </main>
  );
}

export function Identity({
  label,
  name,
  detail,
  action,
}: {
  label?: string;
  name: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.identity}>
      <span aria-hidden="true" className={styles.avatar}>
        {name.trim().charAt(0).toUpperCase() || "?"}
      </span>
      <div className={styles.identityText}>
        {label && <span className={styles.accountDetail}>{label}</span>}
        <span>{name}</span>
        {detail && <span className={styles.accountDetail}>{detail}</span>}
      </div>
      {action && <div className={styles.identityAction}>{action}</div>}
    </div>
  );
}

export type NavItem = { key: string; label: string; icon?: ReactNode; active?: boolean };
export type NavGroup = { label?: string; items: NavItem[] };
export type RenderLink = (
  item: NavItem,
  props: { className: string; "aria-current"?: "page"; onClick?: () => void; children: ReactNode }
) => ReactNode;

export function AccountMenu({
  name,
  detail,
  items,
  align,
}: {
  name: string;
  detail?: string;
  items: MenuItem[];
  align?: "start" | "end";
}) {
  return (
    <Menu
      align={align}
      items={items}
      header={
        <span className={styles.accountHeader}>
          <strong>{name}</strong>
          {detail && <span>{detail}</span>}
        </span>
      }
      trigger={
        <button type="button" className={styles.account}>
          <span aria-hidden="true" className={styles.avatar}>
            {name.trim().charAt(0).toUpperCase() || "?"}
          </span>
          <span className={styles.accountText}>
            <span>{name}</span> {detail && <span className={styles.accountDetail}>{detail}</span>}
          </span>
        </button>
      }
    />
  );
}

function Navigation({
  groups,
  renderLink,
  label,
  onNavigate,
  className,
}: {
  groups: NavGroup[];
  renderLink: RenderLink;
  label: string;
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={className}>
      {groups.map((group, index) => (
        <div key={group.label ?? index} className={styles.navGroup}>
          {group.label && <span className={styles.navLabel}>{group.label}</span>}
          <ul>
            {group.items.map((item) => (
              <li key={item.key}>
                {renderLink(item, {
                  className: cx(styles.navLink, item.active && styles.navActive),
                  "aria-current": item.active ? "page" : undefined,
                  onClick: onNavigate,
                  children: (
                    <>
                      {item.icon}
                      {item.label}
                    </>
                  ),
                })}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AppShell({
  brand,
  groups,
  renderLink,
  account,
  controls,
  layout,
  children,
}: {
  brand: Brand;
  groups: NavGroup[];
  renderLink: RenderLink;
  account?: ReactNode;
  controls?: ReactNode;
  layout: "topbar" | "sidebar";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const sidebar = layout === "sidebar";

  const drawer = (
    <Radix.Root open={open} onOpenChange={setOpen}>
      <Radix.Trigger asChild>
        <IconButton label="Open menu" className={styles.menuButton}>
          <MenuIcon aria-hidden="true" />
        </IconButton>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Overlay className={styles.overlay} />
        <Radix.Content className={styles.drawer} aria-describedby={undefined}>
          <div className={styles.drawerTop}>
            <Radix.Title className={styles.drawerTitle}>{brand.title}</Radix.Title>
            <Radix.Close asChild>
              <IconButton label="Close menu">
                <X aria-hidden="true" />
              </IconButton>
            </Radix.Close>
          </div>
          <Navigation
            label="Main"
            groups={groups}
            renderLink={renderLink}
            onNavigate={() => setOpen(false)}
            className={styles.sideNav}
          />
          {controls && <div className={styles.drawerControls}>{controls}</div>}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );

  return (
    <div className={cx("da-app", styles.app, sidebar && styles.withSidebar)}>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      {sidebar && (
        <aside className={styles.sidebar}>
          <div className={styles.sidebarBrand}>
            <BrandMark brand={brand} />
            {brand.tagline && <span className={styles.tagline}>{brand.tagline}</span>}
          </div>
          <Navigation
            label="Main"
            groups={groups}
            renderLink={renderLink}
            className={styles.sideNav}
          />
          <div className={styles.sidebarFooter}>
            {controls}
            {account}
          </div>
        </aside>
      )}
      <header className={cx("da-header", styles.topbar)}>
        <div className={styles.topbarInner}>
          <div className={styles.topbarStart}>
            {drawer}
            <BrandMark brand={brand} />
          </div>
          {!sidebar && (
            <Navigation
              label="Main"
              groups={groups}
              renderLink={renderLink}
              className={styles.topNav}
            />
          )}
          <div className={styles.topbarEnd}>
            {!sidebar && <span className={styles.desktopControls}>{controls}</span>}
            {account}
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={styles.main}>
        {children}
      </main>
    </div>
  );
}
