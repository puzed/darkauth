import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, "Authorize.tsx"), "utf8");

test("generateNewKeys copies DRK before clearing it for ZK handoff", () => {
  const copyIndex = source.indexOf("const drkForHandoff = drk.slice();");
  const clearIndex = source.indexOf("cryptoService.clearSensitiveData(drk);", copyIndex);
  const finalizeIndex = source.indexOf("await finishUnlockWithArk(drkForHandoff);", clearIndex);

  assert.notEqual(copyIndex, -1);
  assert.notEqual(clearIndex, -1);
  assert.notEqual(finalizeIndex, -1);
  assert.ok(copyIndex < clearIndex);
  assert.ok(clearIndex < finalizeIndex);
});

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

test("Authorize models key-locked ZK sessions before delivery", () => {
  assert.notEqual(source.indexOf("keyLockedForZk"), -1);
  assert.notEqual(source.indexOf("Unlock your encryption keys to continue."), -1);
  assert.notEqual(source.indexOf("setKeyUnlocked(true)"), -1);
});

test("Authorize only prompts for key unlock when the pending client requested ZK", () => {
  const keyLockedExpression = source.match(/const keyLockedForZk = ([^;]+);/);
  const zkBranch = source.match(/if \(approve && authRequest\.hasZk\) \{[\s\S]*?return true;/);
  const unlockStep = source.match(/const showUnlockStep = async[\s\S]*?\n {2}\};/);

  assert.ok(keyLockedExpression);
  assert.equal(keyLockedExpression[1], "authRequest.hasZk && !keyUnlocked");
  assert.ok(zkBranch);
  assert.notEqual(zkBranch[0].indexOf("await getUnlockedArk(sessionData.sub)"), -1);
  assert.notEqual(zkBranch[0].indexOf("await showUnlockStep(auto)"), -1);
  assert.ok(unlockStep);
  assert.notEqual(
    unlockStep[0].indexOf('if (!auto) setError("Unlock your encryption keys to continue.")'),
    -1
  );
});

test("Authorize auto-finalizes ZK requests by restoring the session ARK", () => {
  const autoEffect = source.match(/handleAuthorize\(true, true\)[\s\S]*?\}\);/);

  assert.ok(autoEffect);
  assert.notEqual(autoEffect[0].indexOf("setAutoFinalizing(false)"), -1);
  assert.equal(source.indexOf("authRequest.hasZk ||\n      organizationsLoading"), -1);
  assert.equal(source.includes("Missing export key"), false);
  assert.equal(source.includes('sessionKey"'), false);
});

test("Authorize stops device approval polling when switching unlock method", () => {
  const cancel = source.match(/const cancelDeviceApproval = \(\) => \{[\s\S]*?\n {2}\};/);
  const chooseAnother = source.indexOf("Choose another method");
  const cancelCall = source.lastIndexOf("cancelDeviceApproval();", chooseAnother);

  assert.ok(cancel);
  assert.notEqual(cancel[0].indexOf("stopDeviceApprovalPolling()"), -1);
  assert.notEqual(cancel[0].indexOf("setDeviceApproval(null)"), -1);
  assert.notEqual(cancelCall, -1);
  assert.notEqual(
    source.indexOf("if (activeApprovalIdRef.current !== approval.request_id) return;"),
    -1
  );
});

test("Authorize separates password verification from finalization errors", () => {
  const start = source.indexOf("const unlockWithCurrentPassword = async () => {");
  const block = source.slice(start, source.indexOf("if (autoFinalizing)", start));

  assert.notEqual(start, -1);
  assert.notEqual(block.indexOf("await verifyCurrentPassword(passwordSignInEmail)"), -1);
  assert.equal(block.includes('msg.includes("auth")'), false);
  assert.notEqual(source.indexOf("This sign-in request expired. Return to"), -1);
  assert.notEqual(source.indexOf(".finishLogin(verifyStart.message, started.state)"), -1);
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

test("Authorize offers trusted device approval before password unlock", () => {
  assert.notEqual(source.indexOf("Accept on another device"), -1);
  assert.notEqual(source.indexOf("apiService.createDeviceApproval"), -1);
  assert.notEqual(source.indexOf("apiService.consumeDeviceApproval"), -1);
  assert.notEqual(source.indexOf("cryptoService.decryptDeviceApprovalJWE"), -1);
});

test("Authorize starts another-device approval with OAuth and verification binding", () => {
  const requestStart = source.indexOf("const requestDeviceApproval = async () => {");
  const createIndex = source.indexOf("apiService.createDeviceApproval({", requestStart);
  const pollIndex = source.indexOf("startDeviceApprovalPolling", createIndex);

  assert.notEqual(requestStart, -1);
  assert.notEqual(createIndex, -1);
  assert.notEqual(pollIndex, -1);
  assert.notEqual(source.indexOf("const code = generateVerificationCode();", requestStart), -1);
  assert.notEqual(source.indexOf("authorizationRequestId: authRequest.requestId", createIndex), -1);
  assert.notEqual(source.indexOf("clientId,", createIndex), -1);
  assert.notEqual(
    source.indexOf('stateHash: await sha256Base64Url(authRequest.state || "")', createIndex),
    -1
  );
  assert.notEqual(
    source.indexOf("verificationCodeHash: await sha256Base64Url(code)", createIndex),
    -1
  );
});

test("Authorize consumes another-device approval with the requested public key proof", () => {
  const consumeHelperStart = source.indexOf("const consumeDeviceApproval = async (");
  const decryptIndex = source.indexOf("cryptoService.decryptDeviceApprovalJWE", consumeHelperStart);
  const finalizeIndex = source.indexOf("await finalizeWithZk(ark);", decryptIndex);
  const pollingStart = source.indexOf("const startDeviceApprovalPolling = (");
  const consumeIndex = source.indexOf("apiService.consumeDeviceApproval", pollingStart);
  const helperCallIndex = source.indexOf(
    "await consumeDeviceApproval(consumed, privateKey);",
    consumeIndex
  );

  assert.notEqual(consumeHelperStart, -1);
  assert.notEqual(decryptIndex, -1);
  assert.notEqual(finalizeIndex, -1);
  assert.notEqual(pollingStart, -1);
  assert.notEqual(consumeIndex, -1);
  assert.notEqual(helperCallIndex, -1);
  assert.notEqual(
    source.indexOf(
      "newDeviceProof: await sha256Base64Url(JSON.stringify(publicJwk))",
      consumeIndex
    ),
    -1
  );
  assert.ok(decryptIndex < finalizeIndex);
  assert.ok(consumeIndex < helperCallIndex);
});

test("Authorize uses distinct unlock methods instead of old-password recovery", () => {
  assert.notEqual(source.indexOf("Unlock encrypted app access"), -1);
  assert.notEqual(source.indexOf("unlockMethod"), -1);
  assert.notEqual(source.indexOf("unlockWithRecoveryKey"), -1);
  assert.notEqual(source.indexOf("unlockWithTrustedDevice"), -1);
  assert.notEqual(source.indexOf("unlockWithPasskey"), -1);
  assert.equal(source.indexOf("Recover with old password"), -1);
});

test("Authorize stores unlocked ARK through the session unlock service", () => {
  assert.notEqual(source.indexOf("saveUnlockedArk"), -1);
  assert.notEqual(source.indexOf("getUnlockedArk"), -1);
  assert.notEqual(source.indexOf("apiService.recordRecoveryKeyUse"), -1);
  assert.notEqual(source.indexOf("deviceKeyStore.getKey"), -1);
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

test("Authorize filters unlock choices through enterprise policy", () => {
  assert.notEqual(source.indexOf("getUnlockPolicy"), -1);
  assert.notEqual(source.indexOf("isUnlockMethodAllowed(unlockPolicy"), -1);
  assert.notEqual(source.indexOf("options={unlockOptions}"), -1);
  assert.notEqual(source.indexOf("clientKeyScope"), -1);
  assert.notEqual(source.indexOf("Password encryption unlock is disabled"), -1);
  assert.notEqual(source.indexOf("Passkey encryption unlock is disabled"), -1);
  assert.notEqual(source.indexOf("Trusted-device approval is disabled"), -1);
  assert.notEqual(source.indexOf("Your organization manages which encryption unlock methods"), -1);
});

test("Authorize unlock-method picker exposes every expected visible browser flow", () => {
  const optionsStart = source.indexOf(
    "const allUnlockOptions: Array<{ value: UnlockMethod; label: string }> = ["
  );
  const optionsEnd = source.indexOf("];", optionsStart);
  const pickerStart = source.indexOf('label="Unlock method"');
  const pickerEnd = source.indexOf("unlockActions[unlockMethod]", pickerStart);

  assert.notEqual(optionsStart, -1);
  assert.notEqual(optionsEnd, -1);
  assert.notEqual(pickerStart, -1);
  assert.notEqual(pickerEnd, -1);

  const optionsBlock = source.slice(optionsStart, optionsEnd);
  const pickerBlock = source.slice(pickerStart, pickerEnd);

  for (const expected of [
    '{ value: "password", label: "Password" }',
    '{ value: "passkey", label: "PRF passkey" }',
    '{ value: "trusted_device", label: "This trusted browser" }',
    '{ value: "recovery", label: "Recovery key" }',
    '{ value: "new_key", label: "Create new keys" }',
  ]) {
    assert.notEqual(optionsBlock.indexOf(expected), -1);
  }

  assert.notEqual(pickerBlock.indexOf('name="unlock_method"'), -1);
  assert.notEqual(source.indexOf("Unlock encrypted app access"), -1);
  assert.notEqual(pickerBlock.indexOf("Paste your recovery key"), -1);
  assert.notEqual(
    pickerBlock.indexOf("Use a passkey that was registered with encryption unlock support."),
    -1
  );
  assert.notEqual(
    pickerBlock.indexOf("Use the key stored in this browser when it was marked as trusted."),
    -1
  );
  assert.notEqual(pickerBlock.indexOf("This creates a new account root key."), -1);
  assert.notEqual(source.indexOf("Choose another method"), -1);
  assert.notEqual(source.indexOf("Accept on another device"), -1);
});

test("Authorize unlock flows unwrap locally before finalizing ZK authorization", () => {
  const recoveryStart = source.indexOf("const unlockWithRecoveryKey = async () => {");
  const trustedStart = source.indexOf("const unlockWithTrustedDevice = async () => {");
  const passkeyStart = source.indexOf("const unlockWithPasskey = async () => {");
  const passwordStart = source.indexOf("const unlockWithCurrentPassword = async () => {");

  assert.notEqual(recoveryStart, -1);
  assert.notEqual(trustedStart, -1);
  assert.notEqual(passkeyStart, -1);
  assert.notEqual(passwordStart, -1);

  const recoveryBlock = source.slice(recoveryStart, trustedStart);
  const trustedBlock = source.slice(trustedStart, passkeyStart);
  const passkeyBlock = source.slice(passkeyStart, passwordStart);

  for (const expected of [
    "apiService.getRecoveryKeys()",
    "cryptoService.deriveRecoveryVerifier(secretBytes)",
    "apiService.recordRecoveryKeyUse",
    "cryptoService.deriveRecoveryKeyMaterial(secretBytes, sessionData.sub)",
    "cryptoService.unwrapKeyMaterial(",
    "await finishUnlockWithArk(ark);",
  ]) {
    assert.notEqual(recoveryBlock.indexOf(expected), -1);
  }

  for (const expected of [
    "apiService.getKeybag()",
    "deviceKeyStore.getKey(handle)",
    "cryptoService.unwrapKeyMaterialWithAesKey(",
    "await finishUnlockWithArk(ark);",
    "This browser does not have a usable trusted-device key.",
  ]) {
    assert.notEqual(trustedBlock.indexOf(expected), -1);
  }

  for (const expected of [
    "apiService.webAuthnLoginStart()",
    "getPasskeyCredential(start.public_key)",
    "getPasskeyPrfResult(credential)",
    "prfResultConfirmed: !!prfResult",
    "This passkey signed you in but did not unlock encryption keys.",
    "derivePasskeyPrfWrapKey({",
    "await finishUnlockWithArk(ark);",
  ]) {
    assert.notEqual(passkeyBlock.indexOf(expected), -1);
  }
});

test("silent authorization requests return an OIDC error instead of showing an unlock step", () => {
  const unlockStep = source.slice(
    source.indexOf("const showUnlockStep = async"),
    source.indexOf("const handleAuthorize = async")
  );
  assert.notEqual(
    unlockStep.indexOf('if (silentRequest && (await returnRequestToApp("interaction_required")))'),
    -1
  );
  assert.notEqual(source.indexOf('.has(\n    "none"\n  )'), -1);
});

test("automatic approvals are marked so the server can require consent", () => {
  assert.notEqual(source.indexOf("await finalizeWithZk(ark, auto);"), -1);
  assert.notEqual(source.indexOf("submitAuthorization({ approve, automatic: auto })"), -1);
  assert.notEqual(source.indexOf('returnRequestToApp("consent_required")'), -1);
});
