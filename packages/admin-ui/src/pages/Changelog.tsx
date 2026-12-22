import { Alert, Badge, Disclosure, LoadingState, Page, PageHeader, Section } from "@DarkAuth/ui";
import ReleaseNotes from "@/components/ReleaseNotes";
import { useResource } from "@/hooks/useResource";
import { isCurrentRelease, loadReleases } from "@/lib/releases";

export default function Changelog() {
  const { data: releases, error } = useResource(loadReleases);
  const latest = releases?.[0];

  return (
    <Page narrow>
      <PageHeader title="What's new" description="Changes in each DarkAuth release." />
      {error && <Alert tone="danger">{error}</Alert>}
      {!releases && !error && <LoadingState label="Loading release notes" />}
      {latest && (
        <Section
          title={latest.title}
          description={latest.date}
          actions={isCurrentRelease(latest) && <Badge tone="success">You are running this</Badge>}
        >
          <ReleaseNotes release={latest} />
        </Section>
      )}
      {releases?.slice(1).map((release) => (
        <Disclosure
          key={release.filename}
          title={
            isCurrentRelease(release) ? `${release.title} (you are running this)` : release.title
          }
          description={release.date}
          defaultOpen={isCurrentRelease(release)}
        >
          <ReleaseNotes release={release} />
        </Disclosure>
      ))}
    </Page>
  );
}
