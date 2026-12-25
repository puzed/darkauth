export type AuthenticationPolicy = "default" | "otp" | "mfa" | "phishing_resistant";

export interface ClientAuthenticationRequirements {
  authenticationPolicy?: AuthenticationPolicy;
  requireTwoFactor?: boolean;
}

export interface AuthenticationEvidence {
  otpRequired?: boolean;
  otpVerified?: boolean;
  mfaRequired?: boolean;
  passkeyRequired?: boolean;
  passkeyUserVerified?: boolean;
  passwordVerified?: boolean;
}

export function readClientAuthenticationRequirements(
  params: URLSearchParams
): ClientAuthenticationRequirements {
  const policy = params.get("authentication_policy");
  return {
    authenticationPolicy:
      policy === "otp" || policy === "mfa" || policy === "phishing_resistant" ? policy : "default",
    requireTwoFactor: params.get("require_two_factor") === "1",
  };
}

export function authenticationStep(
  client: ClientAuthenticationRequirements | undefined,
  session: AuthenticationEvidence | null,
  otpStatusRequired = false
): "passkey" | "mfa" | "otp" | "complete" {
  const verifiedPasskey = session?.passkeyUserVerified === true;
  const verifiedOtp = session?.otpVerified === true;
  if (
    !verifiedPasskey &&
    (client?.authenticationPolicy === "phishing_resistant" ||
      (session?.passkeyRequired && !session?.mfaRequired))
  ) {
    return "passkey";
  }

  const strictOtp =
    client?.authenticationPolicy === "otp" ||
    client?.requireTwoFactor ||
    (!session?.mfaRequired && (session?.otpRequired || otpStatusRequired));
  const needsMfa =
    (client?.authenticationPolicy === "mfa" || session?.mfaRequired) &&
    !verifiedPasskey &&
    !(session?.passwordVerified && verifiedOtp);
  if (needsMfa && (!strictOtp || !session?.passwordVerified)) return "mfa";
  if (strictOtp && !verifiedOtp) return "otp";
  return "complete";
}
