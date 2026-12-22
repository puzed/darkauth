import * as Radix from "@radix-ui/react-dropdown-menu";
import { MoreHorizontal } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { cx } from "../cx";
import { IconButton } from "./Button";
import styles from "./Menu.module.css";

export type MenuItem = {
  key: string;
  group?: string;
  label: ReactNode;
  icon?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  separated?: boolean;
  onSelect: () => void;
};

export function Menu({
  trigger,
  header,
  items,
  align = "end",
}: {
  trigger: ReactNode;
  header?: ReactNode;
  items: MenuItem[];
  align?: "start" | "center" | "end";
}) {
  const selected = useRef<(() => void) | null>(null);
  const runSelected = () => {
    const action = selected.current;
    selected.current = null;
    if (action) window.setTimeout(action);
  };

  return (
    <Radix.Root>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          align={align}
          sideOffset={6}
          className={styles.content}
          onCloseAutoFocus={runSelected}
        >
          {header && <Radix.Label className={styles.header}>{header}</Radix.Label>}
          {items.map((item) => (
            <div key={item.key} role="none">
              {item.separated && <Radix.Separator className={styles.separator} />}
              {item.group && <Radix.Label className={styles.group}>{item.group}</Radix.Label>}
              <Radix.Item
                disabled={item.disabled}
                onSelect={() => {
                  selected.current = item.onSelect;
                }}
                className={cx(styles.item, item.danger && styles.danger)}
              >
                {item.icon}
                {item.label}
              </Radix.Item>
            </div>
          ))}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

export function RowMenu({ label, items }: { label: string; items: MenuItem[] }) {
  return (
    <Menu
      items={items}
      trigger={
        <IconButton label={label} size="compact">
          <MoreHorizontal aria-hidden="true" />
        </IconButton>
      }
    />
  );
}
