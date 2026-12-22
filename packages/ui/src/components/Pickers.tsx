import { Upload } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "../cx";
import { Input } from "./Field";
import styles from "./Pickers.module.css";

const hexColor = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function fullHex(value: string): string {
  if (!hexColor.test(value)) return "#000000";
  return value.length === 4 ? `#${[...value.slice(1)].map((part) => part + part).join("")}` : value;
}

export function ColorInput({
  value,
  onValueChange,
  label,
  invalid,
  disabled,
}: {
  value: string;
  onValueChange: (value: string) => void;
  label: string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className={styles.color}>
      <input
        type="color"
        aria-label={`${label} picker`}
        value={fullHex(value)}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.value)}
        className={styles.swatch}
      />
      <Input
        aria-label={label}
        aria-invalid={invalid || undefined}
        value={value}
        disabled={disabled}
        maxLength={7}
        spellCheck={false}
        onChange={(event) => onValueChange(event.target.value)}
      />
    </div>
  );
}

export function FileInput({
  children,
  accept,
  onFile,
  disabled,
}: {
  children: ReactNode;
  accept?: string;
  onFile: (file: File) => void;
  disabled?: boolean;
}) {
  return (
    <label className={cx(styles.file, disabled && styles.disabled)}>
      <Upload size={16} aria-hidden="true" />
      {children}
      <input
        type="file"
        accept={accept}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}
