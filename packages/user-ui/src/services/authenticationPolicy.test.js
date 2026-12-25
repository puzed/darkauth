import assert from "node:assert/strict";
import { test } from "node:test";
import {
  authenticationStep,
  readClientAuthenticationRequirements,
} from "./authenticationPolicy.ts";

test("client authentication requirements retain strict legacy OTP independently", () => {
  assert.deepEqual(
    readClientAuthenticationRequirements(
      new URLSearchParams("authentication_policy=phishing_resistant&require_two_factor=1")
    ),
    { authenticationPolicy: "phishing_resistant", requireTwoFactor: true }
  );
  assert.deepEqual(
    readClientAuthenticationRequirements(
      new URLSearchParams("authentication_policy=unknown&require_two_factor=0")
    ),
    { authenticationPolicy: "default", requireTwoFactor: false }
  );
});

test("strict OTP requires an authenticator even after verified passkey sign-in", () => {
  const session = { passkeyUserVerified: true };
  assert.equal(authenticationStep({ authenticationPolicy: "otp" }, session), "otp");
  assert.equal(authenticationStep({ requireTwoFactor: true }, session), "otp");
  assert.equal(authenticationStep(undefined, { ...session, otpRequired: true }), "otp");
  assert.equal(
    authenticationStep({ authenticationPolicy: "mfa" }, { ...session, otpRequired: true }),
    "otp"
  );
  assert.equal(
    authenticationStep({ authenticationPolicy: "otp" }, { ...session, otpVerified: true }),
    "complete"
  );
});

test("MFA accepts password plus OTP or a user-verified passkey", () => {
  const client = { authenticationPolicy: "mfa" };
  assert.equal(authenticationStep(client, { passwordVerified: true }), "mfa");
  assert.equal(authenticationStep(client, { otpVerified: true }), "mfa");
  assert.equal(
    authenticationStep(client, { passwordVerified: true, otpVerified: true }),
    "complete"
  );
  assert.equal(authenticationStep(client, { passkeyUserVerified: true }), "complete");
});

test("organization MFA keeps a choice until an eligible primary and second factor are present", () => {
  const needsOtpOrPasskey = { mfaRequired: true, otpRequired: true, passwordVerified: true };
  assert.equal(authenticationStep(undefined, needsOtpOrPasskey, true), "mfa");
  assert.equal(authenticationStep(undefined, { mfaRequired: true, passkeyRequired: true }), "mfa");
  assert.equal(authenticationStep({ authenticationPolicy: "otp" }, needsOtpOrPasskey), "otp");
});

test("phishing-resistant authentication requires verified passkey even after password and OTP", () => {
  const client = { authenticationPolicy: "phishing_resistant", requireTwoFactor: true };
  const passwordAndOtp = { passwordVerified: true, otpVerified: true };
  assert.equal(authenticationStep(client, passwordAndOtp), "passkey");
  assert.equal(
    authenticationStep(undefined, { ...passwordAndOtp, passkeyRequired: true }),
    "passkey"
  );
  assert.equal(authenticationStep(client, { mfaRequired: true, passkeyRequired: true }), "passkey");
  assert.equal(authenticationStep(client, { passkeyUserVerified: true }), "otp");
  assert.equal(
    authenticationStep(client, { ...passwordAndOtp, passkeyUserVerified: true }),
    "complete"
  );
});
