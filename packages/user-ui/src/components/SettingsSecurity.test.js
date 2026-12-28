import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, "SettingsSecurity.tsx"), "utf8");
const settingsViewSource = readFileSync(resolve(here, "SettingsSecurityView.tsx"), "utf8");
const unlockSource = ["KeyUnlockPanel.tsx", "../services/accountUnlock.ts"]
  .map((path) => readFileSync(resolve(here, path), "utf8"))
  .join("\n");
const trustSource = readFileSync(resolve(here, "../services/trustedBrowser.ts"), "utf8");
const apiSource = readFileSync(resolve(here, "../services/api.ts"), "utf8");

test("Settings security manages trusted devices and approval requests", () => {
  assert.notEqual(source.indexOf("Trusted Browsers"), -1);
  assert.notEqual(source.indexOf("Pending Device Approvals"), -1);
  assert.notEqual(source.indexOf("trustBrowser(sessionData.sub, ark)"), -1);
  assert.notEqual(trustSource.indexOf("deviceKeyStore.createKeyHandle"), -1);
  assert.notEqual(trustSource.indexOf("cryptoService.wrapKeyMaterialWithAesKey"), -1);
  assert.notEqual(trustSource.indexOf("keyHandle: handle"), -1);
  assert.notEqual(source.indexOf("envelopeId"), -1);
  assert.notEqual(source.indexOf("api.getTrustedDevices"), -1);
  assert.notEqual(source.indexOf("api.revokeTrustedDevice"), -1);
  assert.notEqual(source.indexOf("api.denyDeviceApproval"), -1);
});

test("Settings security approval encrypts the ARK to the requesting device", () => {
  assert.notEqual(source.indexOf("cryptoService.createDeviceApprovalJWE"), -1);
  assert.notEqual(source.indexOf("api.approveDeviceApproval"), -1);
  assert.notEqual(source.indexOf("deviceKeyStore.getApprovalPrivateKey"), -1);
  assert.notEqual(source.indexOf("approvalProof"), -1);
  assert.notEqual(source.indexOf("approval.new_device_public_jwk"), -1);
});

test("Settings security distinguishes passkey authentication from PRF unlock", () => {
  assert.notEqual(source.indexOf("Passkeys"), -1);
  assert.notEqual(source.indexOf("passkey unlock"), -1);
  assert.notEqual(source.indexOf("api.getWebAuthnCredentials"), -1);
  assert.notEqual(source.indexOf("api.revokeWebAuthnCredential"), -1);
  assert.notEqual(source.indexOf("Signs you in and unlocks encrypted apps"), -1);
  assert.notEqual(source.indexOf("Signs you in only"), -1);
  assert.notEqual(source.indexOf("registerPasskey"), -1);
  assert.notEqual(source.indexOf("api.webAuthnRegisterStart"), -1);
  assert.notEqual(source.indexOf("api.createPasskeyPrfEnvelope"), -1);
  assert.equal(source.indexOf("Passkey setup unavailable"), -1);
});

test("Settings security names and upgrades existing passkeys", () => {
  assert.match(source, /label="Passkey name"/);
  assert.match(source, /api\.renameWebAuthnCredential\(passkeyEditor\.credential_id, label\)/);
  assert.match(source, /evaluatePasskeyPrf\(passkey\.credential_id\)/);
  assert.match(source, /enablePasskeyUnlock\(passkey, ark, prfResult, evaluated\.prfSalt\)/);
  assert.match(source, /passkey\.backup_eligible/);
  assert.match(source, /passkey\.created_at/);
  assert.match(source, /passkey\.last_used_at/);
});

test("Settings security creates high entropy recovery key envelopes", () => {
  assert.notEqual(source.indexOf("Recovery Key"), -1);
  const setup = readFileSync(resolve(here, "RecoveryKeySetup.tsx"), "utf8");
  assert.match(setup, /crypto.getRandomValues\(new Uint8Array\(32\)\)/);
  assert.notEqual(source.indexOf("cryptoService.deriveRecoveryKeyMaterial"), -1);
  assert.notEqual(source.indexOf("cryptoService.deriveRecoveryVerifier"), -1);
  assert.match(source, /api\s*\.createRecoveryKey\(/);
  assert.notEqual(source.indexOf("Create recovery key"), -1);
  assert.notEqual(source.indexOf("Replace recovery key"), -1);
  assert.notEqual(apiSource.indexOf("RecoveryKeyCreateRequest"), -1);
  assert.notEqual(source.indexOf("revokeExisting: activeRecoveryKeys.length > 0"), -1);
  assert.notEqual(apiSource.indexOf("/crypto/recovery-keys"), -1);
  assert.equal(apiSource.indexOf("/crypto/keybag/recovery"), -1);
});

test("dashboard and settings expose password unlock for locked key state", () => {
  assert.notEqual(settingsViewSource.indexOf("KeyUnlockPanel"), -1);
  assert.notEqual(unlockSource.indexOf("Unlock with Password"), -1);
  assert.notEqual(unlockSource.indexOf("opaqueService.startLogin"), -1);
  assert.notEqual(unlockSource.indexOf("api.passwordVerifyFinish"), -1);
  assert.notEqual(unlockSource.indexOf("unlockArkWithExportKey"), -1);
  assert.notEqual(unlockSource.indexOf("saveUnlockedArk"), -1);
  assert.notEqual(unlockSource.indexOf('type === "password"'), -1);
});

test("key-locked dashboard and settings can request another-browser approval", () => {
  assert.notEqual(unlockSource.indexOf("Approval from another browser"), -1);
  assert.notEqual(unlockSource.indexOf("api.createDeviceApproval"), -1);
  assert.notEqual(unlockSource.indexOf("api.consumeDeviceApproval"), -1);
  assert.notEqual(unlockSource.indexOf("cryptoService.decryptDeviceApprovalJWE"), -1);
  assert.equal(unlockSource.indexOf("trustedDeviceCount"), -1);
  assert.notEqual(source.indexOf("Refresh approvals"), -1);
});

test("trusted device actions use unlocked ARK instead of requiring export key", () => {
  assert.notEqual(source.indexOf("loadArkFromAvailableLocalUnlocks"), -1);
  assert.equal(source.indexOf("loadExportKey"), -1);
  assert.notEqual(unlockSource.indexOf("unlockArkWithLocalTrustedDevice"), -1);
  assert.notEqual(unlockSource.indexOf("deviceKeyStore.getKey"), -1);
  assert.notEqual(source.indexOf("This browser is trusted for encrypted key approvals."), -1);
});

test("Settings security separates sign-in methods from encryption unlock methods", () => {
  assert.notEqual(source.indexOf('| "signin"'), -1);
  assert.notEqual(source.indexOf("Security overview"), -1);
  assert.notEqual(source.indexOf("Worth setting up"), -1);
  assert.notEqual(source.indexOf("Sign-in Methods"), -1);
  assert.notEqual(source.indexOf("Password sign-in"), -1);
  assert.notEqual(source.indexOf("Enterprise SSO"), -1);
  assert.notEqual(source.indexOf("Connected identities"), -1);
  assert.notEqual(source.indexOf("Encrypted App Access"), -1);
  assert.notEqual(source.indexOf("Advanced Key Records"), -1);
  assert.notEqual(source.indexOf("managed"), -1);
  assert.notEqual(source.indexOf("signed in while encrypted app access is still locked"), -1);
  assert.notEqual(source.indexOf('label="Security settings sections"'), -1);
  assert.notEqual(source.indexOf('case "passkeys"'), -1);
  assert.notEqual(source.indexOf('case "devices"'), -1);
  assert.notEqual(apiSource.indexOf("getConnectedIdentities"), -1);
  assert.notEqual(apiSource.indexOf("/federation/identities"), -1);
});

test("Settings security applies enterprise unlock policy controls", () => {
  assert.notEqual(source.indexOf("getUnlockPolicy"), -1);
  assert.notEqual(source.indexOf("unlockPolicy.allowPasskeyPrfEnvelope"), -1);
  assert.notEqual(source.indexOf("unlockPolicy.allowTrustedDeviceApproval"), -1);
  assert.notEqual(source.indexOf("Your organization manages allowed unlock methods"), -1);
  assert.notEqual(unlockSource.indexOf("getUnlockPolicy"), -1);
  assert.notEqual(unlockSource.indexOf('isUnlockMethodAllowed(policy, "password")'), -1);
  assert.notEqual(unlockSource.indexOf('isUnlockMethodAllowed(policy, "trusted_device")'), -1);
});

test("Security lists sign-ins and app approvals with revoke actions", () => {
  assert.notEqual(source.indexOf("Where you're signed in"), -1);
  assert.notEqual(source.indexOf("Sign out all others"), -1);
  assert.match(source, /Browser trust remains active until you revoke it/);
  assert.match(source, /Revoking trust leaves that browser signed in/);
  assert.notEqual(source.indexOf("This browser"), -1);
  assert.notEqual(source.indexOf("describeUserAgent(signIn.user_agent)"), -1);
  assert.notEqual(source.indexOf("App approvals"), -1);
  assert.notEqual(source.indexOf("api.revokeSignIn(signInId)"), -1);
  assert.notEqual(source.indexOf("api.revokeOtherSignIns()"), -1);
  assert.notEqual(source.indexOf("api.revokeConsent(clientId)"), -1);
  assert.notEqual(apiSource.indexOf('"/sessions/revoke-others"'), -1);
  const consentPath = "`/consents/" + "$" + "{encodeURIComponent(clientId)}`";
  assert.notEqual(apiSource.indexOf(consentPath), -1);
  assert.notEqual(apiSource.indexOf('"/crypto/session-unlock-key"'), -1);
});
