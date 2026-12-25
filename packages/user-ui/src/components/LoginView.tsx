import { useEffect, useState } from "react";
import type { ClientAuthenticationRequirements } from "../services/authenticationPolicy";
import Login, { type LoginSession } from "./Login";

export default function LoginView(props?: {
  options?: unknown;
  onSwitchToRegister?: () => void;
  onLogin?: (session: LoginSession) => void;
  clientAuthentication?: ClientAuthenticationRequirements;
  signInMethod?: "verifiedPasskey" | "password";
  onChooseOtherMethod?: () => void;
}) {
  const [brandingReady, setBrandingReady] = useState(() =>
    Boolean(window.__APP_CONFIG__?.branding)
  );
  const [clientCheckReady, setClientCheckReady] = useState(false);
  const showView = brandingReady && clientCheckReady;

  useEffect(() => {
    if (brandingReady) {
      return;
    }
    let cancelled = false;
    const check = () => {
      if (cancelled) return;
      if (window.__APP_CONFIG__?.branding) {
        setBrandingReady(true);
        return;
      }
      setTimeout(check, 50);
    };
    check();
    return () => {
      cancelled = true;
    };
  }, [brandingReady]);

  if (!showView) {
    return (
      <Login
        onLogin={props?.onLogin || (() => {})}
        onSwitchToRegister={props?.onSwitchToRegister || (() => {})}
        preloadClientCheckOnly
        onClientCheckResolved={() => setClientCheckReady(true)}
      />
    );
  }

  return (
    <Login
      onLogin={props?.onLogin || (() => {})}
      onSwitchToRegister={props?.onSwitchToRegister || (() => {})}
      clientAuthentication={props?.clientAuthentication}
      signInMethod={props?.signInMethod}
      onChooseOtherMethod={props?.onChooseOtherMethod}
      skipClientCheck
    />
  );
}
