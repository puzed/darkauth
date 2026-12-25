import { and, eq } from "drizzle-orm";
import { type AuthenticationPolicy, otpConfigs } from "../db/schema.ts";
import type { Context, SessionData } from "../types.ts";
import { getUserOrganizations } from "./rbac.ts";

type Evidence = Pick<SessionData, "otpVerified" | "passwordVerified" | "passkeyUserVerified">;
type ClientPolicy = {
  authenticationPolicy?: AuthenticationPolicy | null;
  requireTwoFactor?: boolean;
};

export async function hasActiveUserOtp(context: Context, userSub: string): Promise<boolean> {
  const activeOtp = await context.db.query.otpConfigs.findFirst({
    columns: { verified: true },
    where: and(
      eq(otpConfigs.cohort, "user"),
      eq(otpConfigs.subjectId, userSub),
      eq(otpConfigs.verified, true)
    ),
  });
  return !!activeOtp;
}

export function authenticationRequirements(
  memberships: {
    status: string;
    forceOtp: boolean;
    authenticationPolicy?: AuthenticationPolicy | null;
  }[],
  enrolled: boolean,
  evidence: Evidence,
  client?: ClientPolicy | null
) {
  const active = memberships.filter((membership) => membership.status === "active");
  const policies = active.map((organization) => organization.authenticationPolicy);
  const flexible = policies.includes("mfa");
  const phishingResistant = policies.includes("phishing_resistant");
  const verifiedPasskey = evidence.passkeyUserVerified === true;
  const strictOtp =
    active.some((organization) => organization.forceOtp) ||
    policies.includes("otp") ||
    client?.requireTwoFactor === true ||
    client?.authenticationPolicy === "otp";
  const personalOtp = enrolled && !(verifiedPasskey && (flexible || phishingResistant));
  const needsMfa = (flexible || client?.authenticationPolicy === "mfa") && !verifiedPasskey;
  const passkeyOnly = phishingResistant || client?.authenticationPolicy === "phishing_resistant";
  const needsPrimary = needsMfa && evidence.passwordVerified !== true;
  const passkeyRequired = !verifiedPasskey && (passkeyOnly || needsPrimary);
  return {
    otpRequired: strictOtp || personalOtp || (needsMfa && !passkeyRequired),
    passkeyRequired,
    mfaRequired:
      needsMfa &&
      !passkeyOnly &&
      (needsPrimary || (!strictOtp && !evidence.otpVerified && (flexible || !enrolled))),
  };
}

export async function getAuthenticationRequirements(
  context: Context,
  sub: string,
  evidence: Evidence,
  client?: ClientPolicy | null
) {
  const memberships = await getUserOrganizations(context, sub);
  const enrolled = await hasActiveUserOtp(context, sub);
  return authenticationRequirements(memberships, enrolled, evidence, client);
}
