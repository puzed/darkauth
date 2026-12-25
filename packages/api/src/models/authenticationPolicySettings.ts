import { type SQLWrapper, sql } from "drizzle-orm";
import type { AuthenticationPolicy } from "../db/schema.ts";

export function newAuthenticationPolicy(
  policy: AuthenticationPolicy | undefined,
  legacyOtp: boolean | undefined
): AuthenticationPolicy {
  return policy ?? (legacyOtp ? "otp" : "default");
}

export function authenticationPolicyUpdate(
  policyColumn: SQLWrapper,
  legacyOtpColumn: SQLWrapper,
  policy: AuthenticationPolicy | undefined,
  legacyOtp: boolean | undefined
) {
  if (policy !== undefined) return { authenticationPolicy: policy, legacyOtp: policy === "otp" };
  if (legacyOtp === undefined) return {};
  const strongerPolicy = sql`${policyColumn} IN ('mfa', 'phishing_resistant')`;
  const legacyPolicy = newAuthenticationPolicy(undefined, legacyOtp);
  return {
    authenticationPolicy: sql`CASE WHEN ${strongerPolicy} THEN ${policyColumn} ELSE ${legacyPolicy}::authentication_policy END`,
    legacyOtp: sql`CASE WHEN ${strongerPolicy} THEN ${legacyOtpColumn} ELSE ${legacyOtp} END`,
  };
}
