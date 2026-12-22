import assert from "node:assert/strict";
import { test } from "node:test";
import { afterOtpPath, otpSetupPath, otpVerifyPath } from "./otpNavigation.ts";

test("OTP navigation keeps the pending authorization request", () => {
  assert.equal(otpVerifyPath("?request_id=abc&state=x"), "/otp/verify?request_id=abc&state=x");
  assert.equal(otpSetupPath("?request_id=abc"), "/otp/setup?request_id=abc&forced=1");
  assert.equal(afterOtpPath("?request_id=abc&forced=1"), "/apps?request_id=abc");
});

test("OTP navigation without a pending request goes to the apps page", () => {
  assert.equal(otpVerifyPath(""), "/otp/verify");
  assert.equal(otpSetupPath(""), "/otp/setup?forced=1");
  assert.equal(afterOtpPath("?forced=1"), "/apps");
});
