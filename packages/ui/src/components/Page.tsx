import { type FormEventHandler, type ReactNode, type Ref, useId } from "react";
import { cx } from "../cx";
import { usePageTitle } from "../title";
import styles from "./Page.module.css";

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return <div className={cx(styles.page, narrow && styles.narrow)}>{children}</div>;
}

export function PageHeader({
  title,
  count,
  description,
  actions,
  back,
}: {
  title: ReactNode;
  count?: number;
  description?: ReactNode;
  actions?: ReactNode;
  back?: ReactNode;
}) {
  usePageTitle(title);
  return (
    <header className={styles.header}>
      <div className={styles.heading}>
        {back && <div className={styles.back}>{back}</div>}
        <div className={styles.titleRow}>
          <h1>{title}</h1>
          {count !== undefined && <span className={styles.count}>{count.toLocaleString()}</span>}
        </div>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}

export function Section({
  title,
  description,
  actions,
  flush,
  className,
  children,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  flush?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={title ? id : undefined} className={cx(styles.section, className)}>
      {(title || actions) && (
        <div className={styles.sectionHeader}>
          <div className={styles.heading}>
            {title && <h2 id={id}>{title}</h2>}
            {description && <p>{description}</p>}
          </div>
          {actions && <div className={styles.actions}>{actions}</div>}
        </div>
      )}
      {children && <div className={cx(styles.sectionBody, flush && styles.flush)}>{children}</div>}
    </section>
  );
}

export function Form({
  ref,
  onSubmit,
  children,
  className,
}: {
  ref?: Ref<HTMLFormElement>;
  onSubmit: FormEventHandler<HTMLFormElement>;
  children: ReactNode;
  className?: string;
}) {
  return (
    <form ref={ref} noValidate onSubmit={onSubmit} className={cx(styles.form, className)}>
      {children}
    </form>
  );
}

export function FieldGrid({ children }: { children: ReactNode }) {
  return <div className={styles.fieldGrid}>{children}</div>;
}

export function ActionBar({ children, sticky }: { children: ReactNode; sticky?: boolean }) {
  return <div className={cx(styles.actionBar, sticky && styles.sticky)}>{children}</div>;
}

export function Divider({ children }: { children: ReactNode }) {
  return <div className={styles.divider}>{children}</div>;
}
