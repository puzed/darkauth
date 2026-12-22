import { Slot, Slottable } from "@radix-ui/react-slot";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "../cx";
import styles from "./Button.module.css";
import { Spinner } from "./Feedback";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "authorize" | "link";

export type ButtonProps = ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: "standard" | "compact";
  fullWidth?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  asChild?: boolean;
};

export function Button({
  variant = "primary",
  size = "standard",
  fullWidth,
  loading,
  icon,
  asChild,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: ButtonProps) {
  const classes = cx(
    "da-button",
    `da-button-${variant}`,
    styles.button,
    styles[variant],
    variant !== "link" && styles[size],
    fullWidth && styles.fullWidth,
    className
  );
  const leading = loading ? <Spinner /> : icon;
  if (asChild) {
    return (
      <Slot {...props} className={classes}>
        {leading}
        <Slottable>{children}</Slottable>
      </Slot>
    );
  }
  return (
    <button
      {...props}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {leading}
      {children}
    </button>
  );
}

export type IconButtonProps = Omit<ButtonProps, "children" | "icon" | "fullWidth"> & {
  label: string;
  children: ReactNode;
};

export function IconButton({
  label,
  variant = "ghost",
  className,
  children,
  ...props
}: IconButtonProps) {
  return (
    <Button
      title={label}
      {...props}
      variant={variant}
      aria-label={label}
      className={cx(styles.icon, className)}
    >
      {children}
    </Button>
  );
}
