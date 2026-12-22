import { Button, EmptyState, Page, PageHeader } from "@DarkAuth/ui";
import { useEffect } from "react";
import { Link, useLocation } from "react-router";
import { logger } from "@/services/logger";

export default function NotFound() {
  const { pathname } = useLocation();

  useEffect(() => {
    logger.error({ path: pathname }, "404 route access");
  }, [pathname]);

  return (
    <Page>
      <PageHeader title="Page not found" />
      <EmptyState
        title="There is nothing at this address"
        action={
          <Button asChild>
            <Link to="/">Go to the dashboard</Link>
          </Button>
        }
      >
        The link may be old, or the page may have moved.
      </EmptyState>
    </Page>
  );
}
