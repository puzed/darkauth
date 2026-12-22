import * as RadixToast from "@radix-ui/react-toast";
import { AlertTriangle, CheckCircle2, CircleAlert, Info, X } from "lucide-react";
import { type ReactNode, useSyncExternalStore } from "react";
import { cx } from "../cx";
import styles from "./Feedback.module.css";

export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

const toneIcons = {
  neutral: Info,
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: CircleAlert,
};

export function Alert({
  tone = "info",
  title,
  action,
  className,
  children,
}: {
  tone?: Tone;
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const Icon = toneIcons[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cx(tone === "danger" && "da-error-message", styles.alert, styles[tone], className)}
    >
      <Icon size={18} aria-hidden="true" className={styles.alertIcon} />
      <div className={styles.alertBody}>
        {title && <strong>{title}</strong>}
        {children && <div>{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return <span className={cx(styles.badge, styles[tone], className)}>{children}</span>;
}

export function Spinner({ label }: { label?: string }) {
  const circle = <span aria-hidden="true" className={styles.spinner} />;
  if (!label) return circle;
  return (
    <span role="status" aria-label={label}>
      {circle}
    </span>
  );
}

export function Skeleton({ width = "100%", height = "1rem" }: { width?: string; height?: string }) {
  return <span aria-hidden="true" className={styles.skeleton} style={{ width, height }} />;
}

export function LoadingState({ label = "Loading" }: { label?: string }) {
  return (
    <div className={styles.loading}>
      <Spinner label={label} />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      {icon && <span className={styles.emptyIcon}>{icon}</span>}
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

type ToastMessage = { id: number; title: string; description?: string; tone: Tone };

let messages: ToastMessage[] = [];
let nextId = 0;
const listeners = new Set<() => void>();

function publish(next: ToastMessage[]) {
  messages = next;
  for (const listener of listeners) listener();
}

export function toast({
  title,
  description,
  tone = "success",
}: {
  title: string;
  description?: string;
  tone?: Tone;
}) {
  nextId += 1;
  publish([...messages.slice(-2), { id: nextId, title, description, tone }]);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function Toaster() {
  const current = useSyncExternalStore(subscribe, () => messages);
  return (
    <RadixToast.Provider duration={5000}>
      {current.map((message) => {
        const Icon = toneIcons[message.tone];
        return (
          <RadixToast.Root
            key={message.id}
            type={message.tone === "danger" ? "foreground" : "background"}
            duration={message.tone === "danger" ? 10000 : undefined}
            className={styles.toast}
            onOpenChange={(open) => {
              if (!open) publish(messages.filter((item) => item.id !== message.id));
            }}
          >
            <Icon
              size={18}
              aria-hidden="true"
              className={cx(styles.toastIcon, styles[message.tone])}
            />
            <div className={styles.alertBody}>
              <RadixToast.Title className={styles.toastTitle}>{message.title}</RadixToast.Title>
              {message.description && (
                <RadixToast.Description>{message.description}</RadixToast.Description>
              )}
            </div>
            <RadixToast.Close aria-label="Dismiss" className={styles.toastClose}>
              <X size={16} aria-hidden="true" />
            </RadixToast.Close>
          </RadixToast.Root>
        );
      })}
      <RadixToast.Viewport className={styles.toastViewport} />
    </RadixToast.Provider>
  );
}
