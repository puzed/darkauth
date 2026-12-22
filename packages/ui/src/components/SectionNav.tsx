import type { ReactNode } from "react";
import { cx } from "../cx";
import styles from "./SectionNav.module.css";
import { Select } from "./Select";

export function SectionNav<Value extends string>({
  label,
  value,
  onValueChange,
  items,
  children,
}: {
  label: string;
  value: Value;
  onValueChange: (value: Value) => void;
  items: Array<{ value: Value; label: string; icon?: ReactNode }>;
  children: ReactNode;
}) {
  return (
    <div className={styles.layout}>
      <nav aria-label={label} className={styles.nav}>
        {items.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-current={item.value === value ? "true" : undefined}
            onClick={() => onValueChange(item.value)}
            className={cx(styles.item, item.value === value && styles.active)}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </nav>
      <div className={styles.select}>
        <Select
          aria-label={label}
          value={value}
          onValueChange={(next) => onValueChange(next as Value)}
          options={items.map((item) => ({ value: item.value, label: item.label }))}
        />
      </div>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
