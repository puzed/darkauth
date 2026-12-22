const LOOPBACK_IP_REDIRECT = /^(http:\/\/(?:127\.0\.0\.1|\[::1\]))(?::(\d{1,5}))?(?=[/?]|$)(.*)$/;
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "[::1]", "localhost"]);

function withoutLoopbackPort(uri: string): string | null {
  const match = LOOPBACK_IP_REDIRECT.exec(uri);
  if (!match) return null;
  const [, origin, port, rest] = match;
  if (port !== undefined && (Number(port) < 1 || Number(port) > 65535)) return null;
  return `${origin}${rest}`;
}

export function isAllowedRedirectUri(registeredUris: string[], requestedUri: string): boolean {
  if (registeredUris.includes(requestedUri)) return true;
  const requested = withoutLoopbackPort(requestedUri);
  return requested !== null && registeredUris.some((uri) => withoutLoopbackPort(uri) === requested);
}

export function isNativeRedirectUri(uri: string): boolean {
  const { protocol, hostname } = new URL(uri);
  if (protocol !== "http:" && protocol !== "https:") return true;
  return LOOPBACK_HOSTS.has(hostname);
}
