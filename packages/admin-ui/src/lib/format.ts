import type { AuditLog } from "@/services/api";

export function formatDate(value?: string | null): string {
  if (!value) return "Never";
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "Never";
  return new Date(value).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function plural(count: number, noun: string): string {
  return `${count.toLocaleString()} ${noun}${count === 1 ? "" : "s"}`;
}

const EVENT_WORDS: Record<string, string> = {
  drk: "encryption key",
  jwks: "signing keys",
  org: "organization",
  otp: "two-factor",
  prf: "unlock",
  scim: "SCIM",
  webauthn: "passkey",
};

export function formatEventType(eventType?: string | null): string {
  if (!eventType) return "Unknown event";
  const words = eventType
    .toLowerCase()
    .replace(/_admin$/, "")
    .split("_")
    .map((word) => EVENT_WORDS[word] ?? word)
    .join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function describeActor(log: AuditLog): { type: string; name: string } {
  const type = log.actorType || (log.adminId ? "Admin" : log.userId ? "User" : "System");
  const name = log.actorEmail || log.actorName || log.actorId || log.adminId || log.userId;
  return { type, name: name || "DarkAuth" };
}

export function formatDuration(seconds: number): string {
  const units: Array<[number, string]> = [
    [86400, "day"],
    [3600, "hour"],
    [60, "minute"],
    [1, "second"],
  ];
  const parts: string[] = [];
  let rest = Math.max(0, Math.round(seconds));
  for (const [size, noun] of units) {
    const amount = Math.floor(rest / size);
    if (amount > 0) parts.push(plural(amount, noun));
    rest -= amount * size;
  }
  return parts.join(" ") || "0 seconds";
}

export function splitList(value: string): string[] {
  return value
    .split(/\r?\n|,\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}
