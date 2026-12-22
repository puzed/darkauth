import * as RadixCheckbox from "@radix-ui/react-checkbox";
import * as RadixRadio from "@radix-ui/react-radio-group";
import { Check, Minus } from "lucide-react";
import { type ReactNode, useId } from "react";
import { cx } from "../cx";
import styles from "./Choice.module.css";

export function Checkbox({
  label,
  hint,
  checked,
  onCheckedChange,
  disabled,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean | "indeterminate";
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cx(styles.checkboxRow, className)}>
      <RadixCheckbox.Root
        id={id}
        checked={checked}
        disabled={disabled}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        className={styles.checkbox}
      >
        <RadixCheckbox.Indicator className={styles.checkboxIndicator}>
          {checked === "indeterminate" ? (
            <Minus size={14} strokeWidth={3} aria-hidden="true" />
          ) : (
            <Check size={14} strokeWidth={3} aria-hidden="true" />
          )}
        </RadixCheckbox.Indicator>
      </RadixCheckbox.Root>
      <div>
        <label htmlFor={id} className={styles.checkboxLabel}>
          {label}
        </label>
        {hint && (
          <div id={`${id}-hint`} className={styles.hint}>
            {hint}
          </div>
        )}
      </div>
    </div>
  );
}

export type ChoiceOption<Value extends string = string> = {
  value: Value;
  label: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
};

type ChoiceGroupProps<Value extends string> = {
  label: string;
  value: Value | undefined;
  onValueChange: (value: Value) => void;
  options: Array<ChoiceOption<Value>>;
  className?: string;
};

export function RadioCards<Value extends string>({
  label,
  hint,
  name,
  value,
  onValueChange,
  options,
  hideLabel,
  className,
}: ChoiceGroupProps<Value> & { name?: string; hint?: ReactNode; hideLabel?: boolean }) {
  const id = useId();
  return (
    <fieldset className={cx(styles.cards, className)}>
      <legend className={hideLabel ? styles.visuallyHidden : styles.legend}>{label}</legend>
      {hint && <div className={styles.hint}>{hint}</div>}
      {options.map((option) => (
        <label
          key={option.value}
          className={cx(styles.card, option.disabled && styles.cardDisabled)}
        >
          <input
            type="radio"
            name={name ?? id}
            value={option.value}
            checked={value === option.value}
            disabled={option.disabled}
            onChange={() => onValueChange(option.value)}
            aria-describedby={option.hint ? `${id}-${option.value}-hint` : undefined}
            className={styles.radio}
          />
          <span className={styles.cardText}>
            <span className={styles.cardLabel}>{option.label}</span>
            {option.hint && (
              <span id={`${id}-${option.value}-hint`} aria-hidden="true" className={styles.hint}>
                {option.hint}
              </span>
            )}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function SegmentedControl<Value extends string>({
  label,
  value,
  onValueChange,
  options,
  iconOnly,
  className,
}: ChoiceGroupProps<Value> & { iconOnly?: boolean }) {
  return (
    <RadixRadio.Root
      aria-label={label}
      orientation="horizontal"
      value={value ?? null}
      onValueChange={(next) => onValueChange(next as Value)}
      className={cx(styles.segments, className)}
    >
      {options.map((option) => (
        <RadixRadio.Item
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          aria-label={iconOnly ? String(option.label) : undefined}
          title={iconOnly ? String(option.label) : undefined}
          className={styles.segment}
        >
          {option.icon}
          {!iconOnly && option.label}
        </RadixRadio.Item>
      ))}
    </RadixRadio.Root>
  );
}
