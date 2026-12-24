import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, "Authorize.tsx"), "utf8");

test("Authorize never posts DRK JWE to finalize", () => {
  assert.equal(source.includes("drkJwe:"), false);
});

test("Authorize sends only key hashes to finalize", () => {
  assert.notEqual(source.indexOf("zkKeyHash:"), -1);
  assert.notEqual(source.indexOf("drkHash:"), -1);
  assert.equal(source.includes("jwe:"), false);
});

test("Authorize v2 handoff derives CAK and uses darkauth_key_jwe fragment", () => {
  assert.notEqual(source.indexOf("cryptoService.deriveClientAppKey"), -1);
  assert.notEqual(source.indexOf("cryptoService.createClientKeyJWE"), -1);
  assert.notEqual(source.indexOf('fragmentName: "darkauth_key_jwe"'), -1);
  assert.notEqual(source.indexOf('key_kind: "client_app_key"'), -1);
});

test("Authorize auto-finalizes ZK requests by restoring the session ARK", () => {
  const autoEffect = source.match(/handleAuthorize\(true, true\)[\s\S]*?\}\);/);

  assert.ok(autoEffect);
  assert.notEqual(autoEffect[0].indexOf("setAutoFinalizing(false)"), -1);
  assert.equal(source.indexOf("authRequest.hasZk ||\n      organizationsLoading"), -1);
  assert.equal(source.includes("Missing export key"), false);
  assert.equal(source.includes('sessionKey"'), false);
});

test("Authorize finalizes non-ZK requests without local key unwrap", () => {
  const zkBranch = source.indexOf("if (approve && authRequest.hasZk) {");
  const nonZkFinalize = source.indexOf(
    "const authResponse = await submitAuthorization({ approve, automatic: auto });",
    zkBranch
  );
  const redirect = source.indexOf(
    "window.location.href = authResponse.redirectUrl;",
    nonZkFinalize
  );

  assert.notEqual(zkBranch, -1);
  assert.notEqual(nonZkFinalize, -1);
  assert.notEqual(redirect, -1);
});

test("multi-organization authorize keeps the organization picker visible", () => {
  const summaryIndex = source.indexOf("const showOrganizationSummary =");
  const summaryEnd = source.indexOf(";", summaryIndex);
  const summaryExpression = source.slice(summaryIndex, summaryEnd);

  assert.notEqual(summaryIndex, -1);
  assert.notEqual(summaryExpression.indexOf("requireOrganizationSelection"), -1);
  assert.notEqual(summaryExpression.indexOf("activeOrganizations.length === 1"), -1);
  assert.notEqual(summaryExpression.indexOf("selectedOrganizationLocked"), -1);
  assert.notEqual(source.indexOf("{requireOrganizationSelection &&"), -1);
});

test("automatic approvals are marked so the server can require consent", () => {
  assert.notEqual(source.indexOf("await finalizeWithZk(ark, auto);"), -1);
  assert.notEqual(source.indexOf("submitAuthorization({ approve, automatic: auto })"), -1);
  assert.notEqual(source.indexOf('returnRequestToApp("consent_required")'), -1);
});

test("locked ZK authorization requires a server unlock when the policy requires it", () => {
  const call = source.indexOf("await loadArkFromAvailableLocalUnlocks(sessionData.sub");
  const proof = source.indexOf(
    'if (session?.keyState !== "unlocked") return await showUnlockStep();'
  );
  assert.ok(proof >= 0 && proof < call);
  assert.match(source, /policy\?\.requireKeyUnlockForZk !== false/);
});

test("authorization passes OAuth request binding to the shared unlock flow", () => {
  assert.match(source, /<KeyUnlockFlow/);
  assert.match(source, /authorizationRequestId: authRequest\.requestId/);
  assert.match(source, /state: authRequest\.state/);
  assert.match(source, /onUnlocked=\{async \(ark\) => \{[\s\S]*?await finalizeWithZk\(ark\)/);
  assert.doesNotMatch(source, /webAuthnLogin(Start|Finish)/);
});

test("silent authorization returns an OIDC error without displaying the unlock flow", () => {
  const returnToApp = source.indexOf('await returnRequestToApp("interaction_required")');
  const show = source.indexOf("setUnlockVisible(true)", returnToApp);
  assert.ok(returnToApp >= 0 && show > returnToApp);
});
