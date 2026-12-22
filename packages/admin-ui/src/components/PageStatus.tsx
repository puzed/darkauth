import { Alert, Button, LoadingState, Page, PageHeader } from "@DarkAuth/ui";
import type { ReactNode } from "react";

export default function PageStatus({
  title,
  back,
  error,
  onRetry,
}: {
  title: string;
  back?: ReactNode;
  error: string | null;
  onRetry: () => Promise<void>;
}) {
  return (
    <Page narrow>
      <PageHeader title={title} back={back} />
      {error ? (
        <Alert
          tone="danger"
          title="This page could not load"
          action={
            <Button variant="secondary" size="compact" onClick={() => void onRetry()}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      ) : (
        <LoadingState />
      )}
    </Page>
  );
}
