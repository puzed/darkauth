import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/lib/attempt";
import { logger } from "@/services/logger";

export function useResource<Data>(load: () => Promise<Data>) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      setData(await load());
    } catch (loadError) {
      logger.error(loadError, "Failed to load");
      setError(errorMessage(loadError));
    }
  }, [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, reload };
}
