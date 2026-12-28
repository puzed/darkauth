import { useEffect, useState } from "react";
import { loadArkFromAvailableLocalUnlocks } from "../services/accountUnlock";

type KeyState = "locked" | "unlocked" | "setup_required";

export function useBrowserKeyState(sub: string, preview?: KeyState) {
  const [state, setState] = useState<KeyState | null>(preview ?? null);
  useEffect(() => {
    if (preview) return;
    let cancelled = false;
    setState(null);
    void loadArkFromAvailableLocalUnlocks(sub).then(
      (ark) => {
        ark?.fill(0);
        if (!cancelled) setState(ark ? "unlocked" : "locked");
      },
      () => {
        if (!cancelled) setState("locked");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [sub, preview]);
  return [preview ?? state, setState] as const;
}
