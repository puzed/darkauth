export type Release = {
  date: string;
  title: string;
  changes: string[];
  filename: string;
};

export const currentVersion = (import.meta.env.VITE_APP_VERSION || "").trim().replace(/^v/i, "");

type Version = { numbers: number[]; prerelease: string };

function parseVersion(value: string): Version | null {
  const match = value
    .trim()
    .match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!match) return null;
  return {
    numbers: [match[1], match[2], match[3]].map((part) => Number.parseInt(part || "0", 10)),
    prerelease: match[4] || "",
  };
}

export function compareVersions(a: string, b: string): number {
  const first = parseVersion(a);
  const second = parseVersion(b);
  if (!first || !second) return 0;
  const index = first.numbers.findIndex((part, position) => part !== second.numbers[position]);
  if (index >= 0) return Math.sign(first.numbers[index] - second.numbers[index]);
  if (!first.prerelease || !second.prerelease) {
    return Number(!first.prerelease) - Number(!second.prerelease);
  }
  return first.prerelease.localeCompare(second.prerelease);
}

export function isCurrentRelease(release: Release): boolean {
  return !!currentVersion && release.title.trim().replace(/^v/i, "") === currentVersion;
}

export async function loadReleases(): Promise<Release[]> {
  const response = await fetch("https://release.darkauth.com/changelog.json", {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("The release notes could not be loaded");
  const { entries } = (await response.json()) as { entries?: Release[] };
  return entries ?? [];
}
