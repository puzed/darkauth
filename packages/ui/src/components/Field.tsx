import { Eye, EyeOff } from "lucide-react";
import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useId,
  useState,
} from "react";
import { cx } from "../cx";
import styles from "./Field.module.css";

type FieldContextValue = {
  id: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
};

const FieldContext = createContext<FieldContextValue | null>(null);

export function useFieldControl(props: {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: ComponentProps<"input">["aria-invalid"];
}) {
  const field = useContext(FieldContext);
  return {
    id: props.id ?? field?.id,
    "aria-describedby": cx(props["aria-describedby"], field?.describedBy) || undefined,
    "aria-invalid": props["aria-invalid"] ?? (field?.invalid || undefined),
    "aria-required": field?.required || undefined,
  };
}

export type FieldProps = {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  optional?: boolean;
  hideLabel?: boolean;
  id?: string;
  className?: string;
  children: ReactNode;
};

export function Field({
  label,
  hint,
  error,
  required = false,
  optional,
  hideLabel,
  id,
  className,
  children,
}: FieldProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = `${controlId}-hint`;
  const errorId = `${controlId}-error`;
  const describedBy = cx(!!hint && hintId, !!error && errorId) || undefined;

  return (
    <FieldContext.Provider value={{ id: controlId, describedBy, invalid: !!error, required }}>
      <div className={cx("da-form-group", styles.field, className)}>
        <label
          htmlFor={controlId}
          className={cx("da-form-label", styles.label, hideLabel && styles.visuallyHidden)}
        >
          {label}
          {optional && <span className={styles.optional}> (optional)</span>}
        </label>
        {children}
        {hint && (
          <div id={hintId} className={styles.hint}>
            {hint}
          </div>
        )}
        {error && (
          <div id={errorId} role="alert" className={cx("da-form-error", styles.error)}>
            {error}
          </div>
        )}
      </div>
    </FieldContext.Provider>
  );
}

export type InputProps = ComponentProps<"input"> & { leading?: ReactNode; trailing?: ReactNode };

export function Input({ className, leading, trailing, ...props }: InputProps) {
  const input = (
    <input
      {...props}
      {...useFieldControl(props)}
      className={cx("da-form-input", styles.control, className)}
    />
  );
  if (!leading && !trailing) return input;
  return (
    <span
      className={cx(
        styles.wrapper,
        !!leading && styles.hasLeading,
        !!trailing && styles.hasTrailing
      )}
    >
      {leading && <span className={styles.leading}>{leading}</span>}
      {input}
      {trailing && <span className={styles.trailing}>{trailing}</span>}
    </span>
  );
}

export function PasswordInput(props: Omit<InputProps, "type" | "trailing">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Input
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          className={styles.reveal}
          aria-label={visible ? "Hide password" : "Show password"}
          disabled={props.disabled}
          onClick={() => setVisible((value) => !value)}
        >
          <Icon size={18} aria-hidden="true" />
        </button>
      }
    />
  );
}

export function Textarea({ className, rows = 4, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      {...props}
      {...useFieldControl(props)}
      rows={rows}
      className={cx("da-form-input", styles.control, styles.textarea, className)}
    />
  );
}

export function CodeInput({
  length = 6,
  className,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { length?: number }) {
  return (
    <Input
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={length}
      spellCheck={false}
      {...props}
      type="text"
      className={cx(styles.code, className)}
    />
  );
}
