import * as RadixAlert from "@radix-ui/react-alert-dialog";
import * as Radix from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from "react";
import { cx } from "../cx";
import { Button, IconButton } from "./Button";
import styles from "./Dialog.module.css";

function useReturnFocus(open: boolean) {
  const origin = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) origin.current = document.activeElement as HTMLElement | null;
  wasOpen.current = open;
  return (event: Event) => {
    event.preventDefault();
    if (origin.current?.isConnected) origin.current.focus();
  };
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  footer,
  size = "standard",
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  size?: "standard" | "wide";
  children?: ReactNode;
}) {
  const returnFocus = useReturnFocus(open);
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay className={styles.overlay} />
        <Radix.Content
          onCloseAutoFocus={returnFocus}
          className={cx(styles.content, size === "wide" && styles.wide)}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <div className={styles.header}>
            <Radix.Title className={styles.title}>{title}</Radix.Title>
            <Radix.Close asChild>
              <IconButton label="Close" size="compact">
                <X aria-hidden="true" />
              </IconButton>
            </Radix.Close>
          </div>
          {description && (
            <Radix.Description className={styles.description}>{description}</Radix.Description>
          )}
          {children && <div className={styles.body}>{children}</div>}
          {footer && <div className={styles.footer}>{footer}</div>}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

export type ConfirmOptions = {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
};

const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [open, setOpen] = useState(false);
  const returnFocus = useReturnFocus(open);
  const resolver = useRef<((confirmed: boolean) => void) | null>(null);

  const settle = useCallback((confirmed: boolean) => {
    resolver.current?.(confirmed);
    resolver.current = null;
    setOpen(false);
  }, []);

  const confirm = useCallback(
    (next: ConfirmOptions) => {
      settle(false);
      setOptions(next);
      setOpen(true);
      return new Promise<boolean>((resolve) => {
        resolver.current = resolve;
      });
    },
    [settle]
  );

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <RadixAlert.Root
        open={open}
        onOpenChange={(next) => {
          if (!next) settle(false);
        }}
      >
        <RadixAlert.Portal>
          <RadixAlert.Overlay className={styles.overlay} />
          <RadixAlert.Content
            onCloseAutoFocus={returnFocus}
            className={styles.content}
            {...(options?.description ? {} : { "aria-describedby": undefined })}
          >
            <RadixAlert.Title className={styles.title}>{options?.title}</RadixAlert.Title>
            {options?.description && (
              <RadixAlert.Description className={styles.description}>
                {options.description}
              </RadixAlert.Description>
            )}
            <div className={styles.footer}>
              <RadixAlert.Cancel asChild>
                <Button variant="secondary">{options?.cancelLabel || "Cancel"}</Button>
              </RadixAlert.Cancel>
              <Button variant={options?.danger ? "danger" : "primary"} onClick={() => settle(true)}>
                {options?.confirmLabel || "Confirm"}
              </Button>
            </div>
          </RadixAlert.Content>
        </RadixAlert.Portal>
      </RadixAlert.Root>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm requires ConfirmProvider");
  return confirm;
}
