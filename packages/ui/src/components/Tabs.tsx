import * as Radix from "@radix-ui/react-tabs";
import type { ComponentProps } from "react";
import { cx } from "../cx";
import styles from "./Tabs.module.css";

export const Tabs = Radix.Root;

export function TabsList({ className, ...props }: ComponentProps<typeof Radix.List>) {
  return <Radix.List {...props} className={cx(styles.list, className)} />;
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof Radix.Trigger>) {
  return <Radix.Trigger {...props} className={cx(styles.trigger, className)} />;
}

export function TabsContent({ className, ...props }: ComponentProps<typeof Radix.Content>) {
  return <Radix.Content {...props} className={cx(styles.content, className)} />;
}
