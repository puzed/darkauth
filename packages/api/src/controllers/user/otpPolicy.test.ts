import assert from "node:assert/strict";
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { after, before, beforeEach, test } from "node:test";
import { eq } from "drizzle-orm";
import { decodeJwt } from "jose";
import { createPglite } from "../../db/pglite.ts";
import {
  adminUsers,
  organizationMembers,
  organizations,
  otpBackupCodes,
  otpConfigs,
  sessions,
  users,
} from "../../db/schema.ts";
import { createAuthCode } from "../../models/authCodes.ts";
import { getAuthenticationRequirements } from "../../models/authenticationPolicy.ts";
import { createClient } from "../../models/clients.ts";
import { initOtp, verifyOtpCode, verifyOtpSetup } from "../../models/otp.ts";
import { generateEdDSAKeyPair, storeKeyPair } from "../../services/jwks.ts";
import { createSession, requireSession } from "../../services/sessions.ts";
import type { Context, SessionData } from "../../types.ts";
import { sha256Base64Url } from "../../utils/crypto.ts";
import { base32, totp } from "../../utils/totp.ts";
import { postAdminOtpReset, postAdminOtpSetupInit, postAdminOtpSetupVerify } from "../admin/otp.ts";
import { postOtpSetupInit } from "./otpSetupInit.ts";
import { postOtpSetupVerify } from "./otpSetupVerify.ts";
import { postOtpVerify } from "./otpVerify.ts";
import { getSession, postSessionOrganization } from "./session.ts";
import { postToken, postTokenOrganization } from "./token.ts";

const USER = "user-sub";
const CODE_VERIFIER = "v".repeat(43);
const REDIRECT_URI = "https://app.example.com/callback";

type Handler = (
  context: Context,
  request: IncomingMessage,
  response: ServerResponse
) => Promise<void>;
type TestResponse = ServerResponse & { json: Record<string, unknown> };

let context: Context;
let directory: string;
let close: () => Promise<void>;
let organizationId: string;

before(async () => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "darkauth-otp-policy-test-"));
  const database = await createPglite(directory);
  close = database.close;
  const noop = () => {};
  context = {
    db: database.db,
    config: {
      issuer: "http://localhost:9080",
      publicOrigin: "http://localhost:9080",
      isDevelopment: true,
      rpId: "localhost",
    },
    services: {
      kek: {
        encrypt: async (data: Buffer) => Buffer.from(data),
        decrypt: async (data: Buffer) => Buffer.from(data),
        isAvailable: () => true,
      },
    },
    logger: { error: noop, warn: noop, info: noop, debug: noop, trace: noop, fatal: noop },
    cleanupFunctions: [],
    destroy: async () => {},
  } as unknown as Context;
  const { kid, publicJwk, privateJwk } = await generateEdDSAKeyPair();
  await storeKeyPair(context, kid, publicJwk, privateJwk);
  await createClient(context, {
    clientId: "app",
    name: "App",
    type: "public",
    tokenEndpointAuthMethod: "none",
    grantTypes: ["authorization_code", "refresh_token"],
    redirectUris: [REDIRECT_URI],
    scopes: ["openid", "profile"],
  });
});

after(async () => {
  await close();
  fs.rmSync(directory, { recursive: true, force: true });
});

beforeEach(async () => {
  await context.db.delete(sessions);
  await context.db.delete(otpBackupCodes);
  await context.db.delete(otpConfigs);
  await context.db.delete(users);
  await context.db.delete(organizations);
  await context.db.insert(users).values({ sub: USER, email: "user@example.com", name: "User" });
  const [organization] = await context.db
    .insert(organizations)
    .values({ slug: "org", name: "Org" })
    .returning();
  assert.ok(organization);
  organizationId = organization.id;
  await context.db
    .insert(organizationMembers)
    .values({ organizationId, userSub: USER, status: "active" });
});

function currentCode(secret: string) {
  return totp(base32.decode(secret), Math.floor(Date.now() / 1000), 30, 6, "sha1").code;
}

async function enroll(cohort: "user" | "admin" = "user", subjectId = USER) {
  const { secret } = await initOtp(context, cohort, subjectId);
  const { backupCodes } = await verifyOtpSetup(context, cohort, subjectId, currentCode(secret));
  return { secret, backupCodes };
}

async function signIn(data: SessionData = {}) {
  return createSession(context, "user", {
    sub: USER,
    email: "user@example.com",
    signInId: "sign-in",
    ...data,
  });
}

async function call(
  handler: Handler,
  options: { url: string; sessionId?: string; body?: unknown; admin?: boolean; bearer?: string }
) {
  const body = typeof options.body === "string" ? options.body : JSON.stringify(options.body ?? {});
  const request = Readable.from([body]) as IncomingMessage;
  request.method = "POST";
  request.url = options.url;
  request.headers = {
    host: "localhost",
    ...(options.bearer ? { authorization: "Bearer " + options.bearer } : {}),
    cookie: options.sessionId
      ? `${options.admin ? "__Host-DarkAuth-Admin" : "__Host-DarkAuth-User"}=${options.sessionId}`
      : "",
  };
  request.socket = { remoteAddress: "127.0.0.1" } as IncomingMessage["socket"];
  let output = "";
  const headers = new Map<string, unknown>();
  const response = {
    statusCode: 0,
    setHeader(name: string, value: unknown) {
      headers.set(name.toLowerCase(), value);
      return this;
    },
    getHeader: (name: string) => headers.get(name.toLowerCase()),
    write(chunk: unknown) {
      output += String(chunk);
      return true;
    },
    end(chunk?: unknown) {
      if (chunk !== undefined) output += String(chunk);
      return this;
    },
    get json() {
      return JSON.parse(output);
    },
  } as unknown as TestResponse;
  await handler(context, request, response);
  return response;
}

function accessProtected(sessionId: string) {
  return requireSession(
    context,
    {
      url: "/crypto/wrapped-drk",
      headers: {
        host: "localhost",
        cookie: `__Host-DarkAuth-User=${sessionId}`,
      },
    } as IncomingMessage,
    false
  );
}

const otpRequired = /OTP verification required/;

function refresh(refreshToken: string) {
  return call(postToken, {
    url: "/token",
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: "app",
    }).toString(),
  });
}

async function exchangeCode(signInId: string) {
  await createAuthCode(context, {
    code: "code",
    clientId: "app",
    userSub: USER,
    organizationId,
    redirectUri: REDIRECT_URI,
    scope: "openid profile",
    codeChallenge: sha256Base64Url(CODE_VERIFIER),
    codeChallengeMethod: "S256",
    expiresAt: new Date(Date.now() + 60_000),
    signInId,
  });
  const response = await call(postToken, {
    url: "/token",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: "code",
      redirect_uri: REDIRECT_URI,
      client_id: "app",
      code_verifier: CODE_VERIFIER,
    }).toString(),
  });
  assert.equal(response.statusCode, 200);
  return response.json;
}

test("only an active authenticator or a forcing organization requires user OTP", async () => {
  assert.equal(
    (await getAuthenticationRequirements(context, USER, { passwordVerified: true })).otpRequired,
    false
  );

  await enroll("admin", USER);
  assert.equal(
    (await getAuthenticationRequirements(context, USER, { passwordVerified: true })).otpRequired,
    false
  );

  const { secret } = await initOtp(context, "user", USER);
  assert.equal(
    (await getAuthenticationRequirements(context, USER, { passwordVerified: true })).otpRequired,
    false
  );

  await verifyOtpSetup(context, "user", USER, currentCode(secret));
  assert.equal(
    (await getAuthenticationRequirements(context, USER, { passwordVerified: true })).otpRequired,
    true
  );

  await context.db.delete(otpConfigs);
  await context.db.update(organizations).set({ forceOtp: true });
  assert.equal(
    (await getAuthenticationRequirements(context, USER, { passwordVerified: true })).otpRequired,
    true
  );
});

test("an enrolled user cannot use a password-only session until a code is verified", async () => {
  const { backupCodes } = await enroll();
  const { sessionId } = await signIn({ otpVerified: false });
  await assert.rejects(accessProtected(sessionId), otpRequired);

  const session = await call(getSession, { url: "/session", sessionId });
  assert.equal(session.json.otpRequired, true);
  assert.equal(session.json.otpVerified, false);

  await assert.rejects(
    call(postOtpVerify, { url: "/otp/verify", sessionId, body: { code: "0000-0000-0000" } }),
    /Invalid OTP code/
  );
  await call(postOtpVerify, { url: "/otp/verify", sessionId, body: { code: backupCodes[0] } });
  const [verified] = await context.db.select().from(sessions);
  assert.ok(verified);
  assert.equal((await accessProtected(verified.id)).sub, USER);
});

test("a password-only session cannot replace an active authenticator", async () => {
  const { secret } = await enroll();
  const { sessionId } = await signIn({ otpVerified: false });
  await assert.rejects(call(postOtpSetupInit, { url: "/otp/setup/init", sessionId }), otpRequired);

  const pending = await initOtp(context, "user", USER);
  assert.notEqual(pending.secret, secret);
  await assert.rejects(
    call(postOtpSetupVerify, {
      url: "/otp/setup/verify",
      sessionId,
      body: { code: currentCode(pending.secret) },
    }),
    otpRequired
  );
  await assert.rejects(accessProtected(sessionId), otpRequired);
});

test("a password-only session can still complete forced first-time setup", async () => {
  await context.db.update(organizations).set({ forceOtp: true });
  const { sessionId } = await signIn({ otpVerified: false });
  const init = await call(postOtpSetupInit, { url: "/otp/setup/init", sessionId });
  const verify = await call(postOtpSetupVerify, {
    url: "/otp/setup/verify",
    sessionId,
    body: { code: currentCode(init.json.secret as string) },
  });
  assert.equal(verify.json.success, true);
});

test("replacement keeps the old authenticator until the new one is verified", async () => {
  const { backupCodes } = await enroll();
  const { sessionId } = await signIn({ otpVerified: true });
  const init = await call(postOtpSetupInit, { url: "/otp/setup/init", sessionId });
  const newSecret = init.json.secret as string;

  assert.equal(
    (await getAuthenticationRequirements(context, USER, { passwordVerified: true })).otpRequired,
    true
  );
  assert.deepEqual(await verifyOtpCode(context, "user", USER, backupCodes[0] as string), {
    success: true,
  });
  await assert.rejects(
    verifyOtpCode(context, "user", USER, currentCode(newSecret)),
    /Invalid OTP code/
  );

  const verify = await call(postOtpSetupVerify, {
    url: "/otp/setup/verify",
    sessionId,
    body: { code: currentCode(newSecret) },
  });
  const newCodes = verify.json.backup_codes as string[];
  const config = await context.db.query.otpConfigs.findFirst();
  assert.equal(config?.secretEnc.toString(), newSecret);
  assert.equal(config?.pendingSecretEnc, null);
  await assert.rejects(
    verifyOtpCode(context, "user", USER, backupCodes[1] as string),
    /Invalid OTP code/
  );
  assert.deepEqual(await verifyOtpCode(context, "user", USER, newCodes[0] as string), {
    success: true,
  });
});

test("an active authenticator cannot be re-verified without starting a replacement", async () => {
  const { secret } = await enroll();
  await assert.rejects(
    verifyOtpSetup(context, "user", USER, currentCode(secret)),
    /OTP not initialized/
  );
});

test("switching organization preserves the OTP requirement and its completion", async () => {
  await enroll();
  for (const otpVerified of [true, false]) {
    const { sessionId } = await signIn({ otpVerified });
    await call(postSessionOrganization, {
      url: "/session/organization",
      sessionId,
      body: { organization_id: organizationId },
    });
    const row = await context.db.query.sessions.findFirst({ where: eq(sessions.id, sessionId) });
    const data = row?.data as SessionData;
    assert.equal(data.otpRequired, true);
    assert.equal(data.otpVerified, otpVerified);
  }
});

for (const scenario of [
  { name: "password", passwordVerified: true, otpVerified: false, methods: ["pwd"] },
  { name: "password and OTP", passwordVerified: true, otpVerified: true, methods: ["pwd", "otp"] },
  { name: "unknown primary", passwordVerified: false, otpVerified: false, methods: undefined },
  { name: "only OTP recorded", passwordVerified: false, otpVerified: true, methods: ["otp"] },
]) {
  test(`ID tokens report ${scenario.name} across code, refresh and organization grants`, async () => {
    await signIn({ signInId: "different", passwordVerified: true, otpVerified: true });
    await signIn({
      passwordVerified: scenario.passwordVerified,
      otpVerified: scenario.otpVerified,
    });
    const initial = await exchangeCode("sign-in");
    const renewed = await refresh(initial.refresh_token as string);
    const switched = await call(postTokenOrganization, {
      url: "/token/organization",
      bearer: initial.access_token as string,
      body: { client_id: "app", organization_id: organizationId },
    });
    for (const tokens of [initial, renewed.json, switched.json]) {
      const claims = decodeJwt(tokens.id_token as string);
      assert.deepEqual(claims.amr, scenario.methods);
      assert.equal(
        claims.acr,
        scenario.passwordVerified && scenario.otpVerified ? "mfa" : undefined
      );
    }
  });
}

test("app sessions inherit OTP completion from the sign-in that authorized them", async () => {
  await enroll();
  const { sessionId } = await signIn({
    signInId: "verified",
    passwordVerified: true,
    otpVerified: true,
  });
  const initial = await exchangeCode("verified");
  const refreshed = await refresh(initial.refresh_token as string);
  assert.equal(refreshed.statusCode, 200);
  assert.deepEqual(decodeJwt(refreshed.json.id_token as string).amr, ["pwd", "otp"]);
  await context.db.delete(sessions).where(eq(sessions.id, sessionId));
  assert.equal((await refresh(refreshed.json.refresh_token as string)).statusCode, 200);
});

test("app sessions from before enrollment refresh only if their sign-in completed OTP", async () => {
  await enroll();
  const app = { sub: USER, clientId: "app", scope: "openid profile", organizationId };
  const signedIn = await signIn({ signInId: "verified", otpVerified: true });
  await signIn({ signInId: "unverified", otpVerified: false });
  const allowed = await createSession(context, "user", { ...app, parentSignInId: "verified" });
  const denied = await createSession(context, "user", { ...app, parentSignInId: "unverified" });
  const orphaned = await createSession(context, "user", app);

  const first = await refresh(allowed.refreshToken);
  assert.equal(first.statusCode, 200);
  await context.db.delete(sessions).where(eq(sessions.id, signedIn.sessionId));
  assert.equal((await refresh(first.json.refresh_token as string)).statusCode, 200);

  for (const { refreshToken } of [denied, orphaned]) {
    await assert.rejects(refresh(refreshToken), otpRequired);
  }
});

test("a password-only admin session cannot replace an active authenticator", async () => {
  await context.db.delete(adminUsers);
  const [admin] = await context.db
    .insert(adminUsers)
    .values({ email: "admin@example.com", name: "Admin", role: "write" })
    .returning();
  assert.ok(admin);
  const { backupCodes } = await enroll("admin", admin.id);
  const data: SessionData = {
    adminId: admin.id,
    email: admin.email,
    adminRole: "write",
    otpRequired: true,
  };
  const partial = await createSession(context, "admin", { ...data, otpVerified: false });
  const options = { sessionId: partial.sessionId, admin: true };
  await assert.rejects(
    call(postAdminOtpSetupInit, { url: "/admin/otp/setup/init", ...options }),
    otpRequired
  );
  await assert.rejects(
    call(postAdminOtpSetupVerify, {
      url: "/admin/otp/setup/verify",
      ...options,
      body: { code: "123456" },
    }),
    otpRequired
  );

  const reset = await call(postAdminOtpReset, {
    url: "/admin/otp/reset",
    ...options,
    body: { code: backupCodes[0] },
  });
  const rotated = await context.db.query.sessions.findFirst({
    where: eq(sessions.adminId, admin.id),
  });
  assert.ok(rotated);
  const verify = await call(postAdminOtpSetupVerify, {
    url: "/admin/otp/setup/verify",
    sessionId: rotated.id,
    admin: true,
    body: { code: currentCode(reset.json.secret as string) },
  });
  assert.equal(verify.json.success, true);
});

test("flexible organization MFA accepts verified passkeys or password plus OTP", async () => {
  await context.db.update(organizations).set({ authenticationPolicy: "mfa" });
  const password = await signIn({ passwordVerified: true });
  await assert.rejects(accessProtected(password.sessionId), otpRequired);
  const session = await call(getSession, { url: "/session", sessionId: password.sessionId });
  assert.equal(session.json.mfaRequired, true);
  assert.equal(session.json.passkeyRequired, false);
  const secondFactor = await signIn({ passwordVerified: true, otpVerified: true });
  assert.equal((await accessProtected(secondFactor.sessionId)).sub, USER);
  const onlyOtp = await signIn({ otpVerified: true });
  await assert.rejects(accessProtected(onlyOtp.sessionId), /Verified passkey required/);
  await enroll();
  const passkey = await signIn({ passkeyUserVerified: true });
  assert.equal((await accessProtected(passkey.sessionId)).sub, USER);
  const info = await call(getSession, { url: "/session", sessionId: passkey.sessionId });
  assert.equal(info.json.otpRequired, false);
  assert.equal(info.json.otpVerified, false);
  assert.equal(info.json.passkeyUserVerified, true);
});

test("policies compose across active memberships and respond to changes during a session", async () => {
  const { sessionId } = await signIn({
    passwordVerified: true,
    otpVerified: true,
    keyState: "unlocked",
  });
  assert.equal((await accessProtected(sessionId)).sub, USER);
  await context.db.update(organizations).set({ authenticationPolicy: "phishing_resistant" });
  await assert.rejects(accessProtected(sessionId), /Verified passkey required/);
  const info = await call(getSession, { url: "/session", sessionId });
  assert.equal(info.json.passkeyRequired, true);
  const uv = await signIn({ passkeyUserVerified: true });
  assert.equal((await accessProtected(uv.sessionId)).sub, USER);
  const [strict] = await context.db
    .insert(organizations)
    .values({ slug: "strict", name: "Strict", forceOtp: true })
    .returning();
  assert.ok(strict);
  await context.db
    .insert(organizationMembers)
    .values({ userSub: USER, organizationId: strict.id, status: "active" });
  await assert.rejects(accessProtected(uv.sessionId), otpRequired);
  const both = await signIn({ passkeyUserVerified: true, otpVerified: true });
  assert.equal((await accessProtected(both.sessionId)).sub, USER);
  await context.db
    .delete(organizationMembers)
    .where(eq(organizationMembers.organizationId, strict.id));
  assert.equal((await accessProtected(uv.sessionId)).sub, USER);
});

test("default policies preserve personal OTP even with a verified passkey", async () => {
  await enroll();
  const { sessionId } = await signIn({ passkeyUserVerified: true });
  await assert.rejects(accessProtected(sessionId), otpRequired);
});
