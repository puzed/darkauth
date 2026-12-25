import assert from "node:assert/strict";
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { createPglite } from "../../db/pglite.ts";
import {
  organizationMembers,
  organizations,
  otpConfigs,
  scimUsers,
  sessions,
  users,
} from "../../db/schema.ts";
import { createAccountKey, listKeyEnvelopes } from "../../models/keybag.ts";
import {
  createPasskeyPrfEnvelope,
  createWebAuthnChallenge,
  createWebAuthnCredential,
} from "../../models/webauthn.ts";
import { setSetting } from "../../services/settings.ts";
import type { Context, SessionData } from "../../types.ts";
import { toBase64Url } from "../../utils/crypto.ts";
import { deleteKeyEnvelope } from "./keybag.ts";
import {
  getWebAuthnCredentials,
  postPasskeyPrfEnvelope,
  postWebAuthnCredentialRevoke,
  postWebAuthnLoginFinish,
  postWebAuthnLoginStart,
  postWebAuthnPrfFinish,
  postWebAuthnPrfStart,
  postWebAuthnRegisterFinish,
  postWebAuthnRegisterStart,
} from "./webauthn.ts";
import { patchWebAuthnCredential } from "./webauthnRename.ts";

function createLogger() {
  return {
    error() {},
    warn() {},
    info() {},
    debug() {},
    trace() {},
    fatal() {},
  };
}

let testPort = 4000;

async function createContext() {
  testPort++;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "darkauth-webauthn-controller-test-"));
  const { db, close } = await createPglite(directory);
  const context = {
    db,
    logger: createLogger(),
    services: {},
    config: { rpId: "auth.example.com" },
  } as Context;
  const cleanup = async () => {
    await close();
    fs.rmSync(directory, { recursive: true, force: true });
  };
  return { context, cleanup };
}

async function createUserSession(context: Context, sub: string, sessionId = `session-${sub}`) {
  await context.db.insert(users).values({
    sub,
    email: `${sub}@example.com`,
    name: sub,
  });
  await context.db.insert(sessions).values({
    id: sessionId,
    cohort: "user",
    userSub: sub,
    expiresAt: new Date(Date.now() + 60_000),
    data: { sub, email: `${sub}@example.com`, name: sub, otpVerified: true },
  });
  return sessionId;
}

function createRequest(options: {
  method?: string;
  url?: string;
  sessionId?: string;
  body?: unknown;
}): IncomingMessage {
  const rawBody = options.body === undefined ? "" : JSON.stringify(options.body);
  const request = Readable.from(rawBody ? [rawBody] : []) as IncomingMessage;
  request.method = options.method ?? "POST";
  request.url = options.url ?? "/";
  request.headers = {
    host: `auth.example.com:${testPort}`,
    ...(options.sessionId
      ? { cookie: `__Host-DarkAuth-User=${encodeURIComponent(options.sessionId)}` }
      : {}),
  };
  request.socket = { remoteAddress: "127.0.0.1" } as IncomingMessage["socket"];
  return request;
}

function createResponse(): ServerResponse & {
  body: string;
  headers: Record<string, string | number | string[]>;
  json: unknown;
} {
  const response = {
    statusCode: 200,
    body: "",
    headers: {} as Record<string, string | number | string[]>,
    json: undefined as unknown,
    setHeader(name: string, value: string | number | string[]) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },
    getHeader(name: string) {
      return this.headers[name.toLowerCase()];
    },
    end(chunk?: unknown) {
      if (chunk !== undefined) {
        this.body += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
        this.json = JSON.parse(this.body);
      }
      return this;
    },
    write(chunk?: unknown) {
      if (chunk !== undefined) {
        this.body += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
      }
      return true;
    },
  };
  return response as ServerResponse & {
    body: string;
    headers: Record<string, string | number | string[]>;
    json: unknown;
  };
}

test("discoverable login does not disclose credential identifiers or PRF salts", async () => {
  const { context, cleanup } = await createContext();
  try {
    const sessionId = await createUserSession(context, "user-a");
    await createWebAuthnCredential(context, {
      credentialId: "existing-credential",
      sub: "user-a",
      publicKey: Buffer.from("public-key"),
      transports: ["internal"],
    });
    await createAccountKey(context, { keyId: "ark_user-a_1", sub: "user-a" });
    await createWebAuthnCredential(context, {
      credentialId: "credential-prf-login",
      sub: "user-a",
      publicKey: Buffer.from("public-key-prf"),
      transports: ["internal"],
      prfSupported: true,
    });
    await createPasskeyPrfEnvelope(context, {
      credentialId: "credential-prf-login",
      sub: "user-a",
      keyId: "ark_user-a_1",
      envelopeId: "env_prf_login",
      wrappingAlg: "WebAuthn-PRF-HKDF-SHA256+A256GCM/v2",
      wrappedKey: Buffer.from("wrapped-key"),
      aad: Buffer.from("aad"),
      prfSalt: Buffer.from("login-prf-salt-32-byte-value!!"),
      prfResultConfirmed: true,
    });

    const registerResponse = createResponse();
    await postWebAuthnRegisterStart(
      context,
      createRequest({ url: "/webauthn/register/start", sessionId }),
      registerResponse
    );

    const registerBody = registerResponse.json as {
      public_key: {
        rp: { id: string };
        excludeCredentials: Array<{ id: string }>;
        extensions: { prf: { eval: { first: string } } };
      };
    };
    assert.equal(registerResponse.statusCode, 200);
    assert.equal(registerBody.public_key.rp.id, "auth.example.com");
    assert.equal(registerBody.public_key.excludeCredentials[0]?.id, "existing-credential");
    assert.match(registerBody.public_key.extensions.prf.eval.first, /^[A-Za-z0-9_-]+$/);

    const loginResponse = createResponse();
    await postWebAuthnLoginStart(
      context,
      createRequest({ url: "/webauthn/login/start" }),
      loginResponse
    );

    const loginBody = loginResponse.json as {
      public_key: {
        rpId: string;
        allowCredentials: unknown[];
        extensions?: unknown;
      };
    };
    assert.equal(loginResponse.statusCode, 200);
    assert.equal(loginBody.public_key.rpId, "auth.example.com");
    assert.deepEqual(loginBody.public_key.allowCredentials, []);
    assert.equal(loginBody.public_key.extensions, undefined);
    assert.doesNotMatch(loginResponse.body, /credential-prf-login/);
  } finally {
    await cleanup();
  }
});

test("webauthn registration finish verifies and stores PRF-capable credentials", async () => {
  const { context, cleanup } = await createContext();
  try {
    const sessionId = await createUserSession(context, "user-a");
    const challenge = await createWebAuthnChallenge(context, {
      type: "registration",
      sub: "user-a",
    });
    context.services.webauthn = {
      verifyRegistrationResponse: async () => ({
        verified: true,
        registrationInfo: {
          aaguid: "00000000-0000-0000-0000-000000000000",
          credential: {
            id: "credential-created",
            publicKey: new Uint8Array([1, 2, 3]),
            counter: 7,
            transports: ["internal"],
          },
          credentialDeviceType: "multiDevice",
          credentialBackedUp: true,
          userVerified: true,
        },
      }),
    };

    const response = createResponse();
    await postWebAuthnRegisterFinish(
      context,
      createRequest({
        url: "/webauthn/register/finish",
        sessionId,
        body: {
          challenge_id: challenge.challengeId,
          response: {
            id: "credential-created",
            rawId: "credential-created",
            response: { clientDataJSON: "abc", attestationObject: "def", transports: ["internal"] },
            clientExtensionResults: { prf: { enabled: true } },
            type: "public-key",
          },
        },
      }),
      response
    );

    const body = response.json as {
      credential: { credential_id: string; can_unlock: boolean; prf_supported: boolean };
    };
    assert.equal(response.statusCode, 201);
    assert.equal(body.credential.credential_id, "credential-created");
    assert.equal(body.credential.prf_supported, true);
    assert.equal(body.credential.can_unlock, false);
    const session = await context.db.query.sessions.findFirst();
    assert.ok(session);
    assert.equal((session.data as SessionData).passkeyUserVerified, undefined);
  } finally {
    await cleanup();
  }
});

test("webauthn login finish creates a key-locked user session", async () => {
  const { context, cleanup } = await createContext();
  try {
    await context.db.insert(users).values({
      sub: "user-a",
      email: "user-a@example.com",
      name: "user-a",
    });
    const [organization] = await context.db
      .insert(organizations)
      .values({ slug: "org-a", name: "Org A" })
      .returning();
    await context.db.insert(organizationMembers).values({
      organizationId: organization.id,
      userSub: "user-a",
      status: "active",
    });
    await createWebAuthnCredential(context, {
      credentialId: "credential-login",
      sub: "user-a",
      publicKey: Buffer.from("public-key"),
      signCount: 2,
      prfSupported: false,
      userVerified: true,
    });
    await context.db.insert(otpConfigs).values({
      cohort: "user",
      subjectId: "user-a",
      secretEnc: Buffer.from("secret"),
      verified: true,
    });
    let userVerified = false;
    const verificationRequirements: boolean[] = [];
    context.services.webauthn = {
      verifyAuthenticationResponse: async (options) => {
        const { requireUserVerification } = options as { requireUserVerification: boolean };
        verificationRequirements.push(requireUserVerification);
        return { verified: true, authenticationInfo: { newCounter: 3, userVerified } };
      },
    };
    const finish = async (challengeId: string) => {
      const response = createResponse();
      await postWebAuthnLoginFinish(
        context,
        createRequest({
          url: "/webauthn/login/finish",
          body: {
            challenge_id: challengeId,
            response: {
              id: "credential-login",
              rawId: "credential-login",
              response: {
                clientDataJSON: "abc",
                authenticatorData: "def",
                signature: "sig",
              },
              clientExtensionResults: {},
              type: "public-key",
            },
          },
        }),
        response
      );
      return response;
    };

    const challenge = await createWebAuthnChallenge(context, { type: "login" });
    const response = await finish(challenge.challengeId);
    const body = response.json as {
      sub: string;
      key_state: string;
      credential: { can_unlock: boolean };
    };
    assert.equal(response.statusCode, 200);
    assert.equal(body.sub, "user-a");
    assert.equal(body.key_state, "locked");
    assert.equal(body.credential.can_unlock, false);
    assert.match(String(response.getHeader("set-cookie")), /__Host-DarkAuth-User=/);
    const session = await context.db.query.sessions.findFirst();
    assert.equal((session?.data as { otpRequired?: boolean } | undefined)?.otpRequired, true);
    assert.equal((session?.data as SessionData | undefined)?.otpVerified, false);
    assert.equal((session?.data as SessionData | undefined)?.passkeyUserVerified, undefined);
    await assert.rejects(
      postWebAuthnPrfStart(
        context,
        createRequest({
          url: "/webauthn/prf/start",
          sessionId: session?.id,
          body: { credential_id: "credential-auth-only" },
        }),
        createResponse()
      ),
      /OTP verification required/
    );
    const start = createResponse();
    await postWebAuthnLoginStart(
      context,
      createRequest({
        url: "/webauthn/login/start",
        body: { require_user_verification: true },
      }),
      start
    );
    const strict = start.json as {
      challenge_id: string;
      public_key: { userVerification: string };
    };
    assert.equal(strict.public_key.userVerification, "required");
    await assert.rejects(finish(strict.challenge_id), /WebAuthn authentication failed/);
    assert.equal((await context.db.query.sessions.findMany()).length, 1);

    userVerified = true;
    const verified = await finish(strict.challenge_id);
    assert.equal(verified.statusCode, 200);
    assert.deepEqual(verificationRequirements, [false, true, true]);
    const verifiedSession = (await context.db.query.sessions.findMany()).find(
      (candidate) => candidate.id !== session?.id
    );
    assert.ok(verifiedSession);
    assert.equal((verifiedSession.data as SessionData).passkeyUserVerified, true);
    assert.equal((verifiedSession.data as SessionData).otpRequired, true);
  } finally {
    await cleanup();
  }
});

test("PRF uses a scoped assertion and preserves the signed-in session", async () => {
  const { context, cleanup } = await createContext();
  try {
    await context.db.insert(users).values({
      sub: "user-a",
      email: "user-a@example.com",
      name: "user-a",
    });
    const [organization] = await context.db
      .insert(organizations)
      .values({ slug: "org-a", name: "Org A" })
      .returning();
    await context.db.insert(organizationMembers).values({
      organizationId: organization.id,
      userSub: "user-a",
      status: "active",
    });
    await createAccountKey(context, { keyId: "ark_user-a_1", sub: "user-a" });
    await createWebAuthnCredential(context, {
      credentialId: "credential-prf-login",
      sub: "user-a",
      publicKey: Buffer.from("public-key"),
      signCount: 2,
      prfSupported: true,
    });
    await createPasskeyPrfEnvelope(context, {
      credentialId: "credential-prf-login",
      sub: "user-a",
      keyId: "ark_user-a_1",
      envelopeId: "env_prf_login",
      wrappingAlg: "WebAuthn-PRF-HKDF-SHA256+A256GCM/v2",
      wrappedKey: Buffer.from("wrapped-key"),
      aad: Buffer.from("aad"),
      prfSalt: Buffer.from("login-prf-salt-32-byte-value!!"),
      prfResultConfirmed: true,
    });
    let userVerified = false;
    const challenge = await createWebAuthnChallenge(context, { type: "login" });
    context.services.webauthn = {
      verifyAuthenticationResponse: async () => ({
        verified: true,
        authenticationInfo: { newCounter: 3, userVerified },
      }),
    };

    const response = createResponse();
    await postWebAuthnLoginFinish(
      context,
      createRequest({
        url: "/webauthn/login/finish",
        body: {
          challenge_id: challenge.challengeId,
          response: {
            id: "credential-prf-login",
            rawId: "credential-prf-login",
            response: {
              clientDataJSON: "abc",
              authenticatorData: "def",
              signature: "sig",
            },
            clientExtensionResults: {},
            type: "public-key",
          },
        },
      }),
      response
    );
    const body = response.json as {
      sub: string;
      key_state: string;
      credential: { can_unlock: boolean };
      unlock: { prf_salt: string; envelope: { envelope_id: string; wrapped_key: string } } | null;
    };
    assert.equal(response.statusCode, 200);
    assert.equal(body.sub, "user-a");
    assert.equal(body.key_state, "locked");
    assert.equal(body.credential.can_unlock, true);
    assert.equal(body.unlock, null);
    const session = await context.db.query.sessions.findFirst();
    assert.ok(session);
    const startRequest = {
      url: "/webauthn/prf/start",
      body: { credential_id: "credential-prf-login" },
    };
    await assert.rejects(
      postWebAuthnPrfStart(context, createRequest(startRequest), createResponse()),
      /No session cookie/
    );

    const prfStartResponse = createResponse();
    await postWebAuthnPrfStart(
      context,
      createRequest({ ...startRequest, sessionId: session.id }),
      prfStartResponse
    );
    const prfStart = prfStartResponse.json as {
      challenge_id: string;
      prf_salt: string;
      envelope: { envelope_id: string; wrapped_key: string };
      public_key: {
        allowCredentials: Array<{ id: string }>;
        extensions: { prf: { eval: { first: string } } };
      };
    };
    assert.deepEqual(
      prfStart.public_key.allowCredentials.map(({ id }) => id),
      ["credential-prf-login"]
    );
    assert.equal(prfStart.envelope.envelope_id, "env_prf_login");
    assert.equal(prfStart.envelope.wrapped_key, toBase64Url(Buffer.from("wrapped-key")));
    assert.equal(prfStart.prf_salt, toBase64Url(Buffer.from("login-prf-salt-32-byte-value!!")));
    assert.deepEqual(prfStart.public_key.extensions.prf, { eval: { first: prfStart.prf_salt } });
    const prfFinishRequest = {
      url: "/webauthn/prf/finish",
      sessionId: session.id,
      body: {
        challenge_id: prfStart.challenge_id,
        unlock_confirmed: true,
        response: {
          id: "credential-prf-login",
          rawId: "credential-prf-login",
          response: { clientDataJSON: "abc", authenticatorData: "def", signature: "sig" },
          clientExtensionResults: {},
          type: "public-key",
        },
      },
    };
    const otherSessionId = "another-session-for-user-a";
    await context.db.insert(sessions).values({
      id: otherSessionId,
      cohort: "user",
      userSub: "user-a",
      expiresAt: new Date(Date.now() + 60_000),
      data: { sub: "user-a", otpVerified: true, keyState: "locked" },
    });
    await assert.rejects(
      postWebAuthnPrfFinish(
        context,
        createRequest({ ...prfFinishRequest, sessionId: otherSessionId }),
        createResponse()
      ),
      /Invalid WebAuthn challenge/
    );
    const wrongCredential = {
      ...prfFinishRequest,
      body: {
        ...prfFinishRequest.body,
        response: { ...prfFinishRequest.body.response, id: "another-credential" },
      },
    };
    await assert.rejects(
      postWebAuthnPrfFinish(context, createRequest(wrongCredential), createResponse()),
      /Invalid WebAuthn challenge/
    );
    await context.db.insert(scimUsers).values({
      userSub: "user-a",
      userName: "user-a@example.com",
      active: true,
    });
    await setSetting(context, "users.scim.allow_passkey_prf_envelopes", false);
    await assert.rejects(
      postWebAuthnPrfStart(
        context,
        createRequest({ ...startRequest, sessionId: session.id }),
        createResponse()
      ),
      /Passkey PRF key envelopes are disabled/
    );
    await assert.rejects(
      postWebAuthnPrfFinish(context, createRequest(prfFinishRequest), createResponse()),
      /Passkey PRF key envelopes are disabled/
    );
    await setSetting(context, "users.scim.allow_passkey_prf_envelopes", true);
    userVerified = true;
    const prfFinishResponse = createResponse();
    await postWebAuthnPrfFinish(context, createRequest(prfFinishRequest), prfFinishResponse);
    assert.deepEqual(prfFinishResponse.json, { key_state: "unlocked" });
    assert.equal(prfFinishResponse.getHeader("set-cookie"), undefined);
    const updatedSession = (await context.db.query.sessions.findMany()).find(
      (candidate) => candidate.id === session.id
    );
    assert.ok(updatedSession);
    assert.equal(updatedSession.id, session.id);
    assert.equal((updatedSession.data as SessionData).keyState, "unlocked");
    assert.equal((updatedSession.data as SessionData).passkeyUserVerified, undefined);
    await assert.rejects(
      postWebAuthnPrfFinish(context, createRequest(prfFinishRequest), createResponse()),
      /WebAuthn challenge not found/
    );
  } finally {
    await cleanup();
  }
});

test("passkey PRF envelope endpoint requires a PRF-capable credential and confirmed result", async () => {
  const { context, cleanup } = await createContext();
  try {
    const sessionId = await createUserSession(context, "user-a");
    await createAccountKey(context, { keyId: "ark_user-a_1", sub: "user-a" });
    await createWebAuthnCredential(context, {
      credentialId: "cred-prf",
      sub: "user-a",
      publicKey: Buffer.from("public-key-prf"),
      prfSupported: true,
    });

    const response = createResponse();
    await postPasskeyPrfEnvelope(
      context,
      createRequest({
        url: "/webauthn/prf-envelope",
        sessionId,
        body: {
          credential_id: "cred-prf",
          key_id: "ark_user-a_1",
          envelope_id: "env_prf",
          wrapping_alg: "WebAuthn-PRF-HKDF-SHA256+A256GCM",
          wrapped_key: toBase64Url(Buffer.from("wrapped-key")),
          aad: toBase64Url(Buffer.from("aad")),
          prf_salt: toBase64Url(Buffer.from("prf-salt")),
          prf_result_confirmed: true,
        },
      }),
      response
    );

    const body = response.json as {
      envelope: {
        envelope_id: string;
        type: string;
        metadata: { credential_id: string; prf_result_confirmed: boolean };
      };
    };
    assert.equal(response.statusCode, 201);
    assert.equal(body.envelope.envelope_id, "env_prf");
    assert.equal(body.envelope.type, "passkey_prf");
    assert.deepEqual(body.envelope.metadata, {
      credential_id: "cred-prf",
      prf_result_confirmed: true,
    });
  } finally {
    await cleanup();
  }
});

test("webauthn credentials endpoint lists and revokes passkeys", async () => {
  const { context, cleanup } = await createContext();
  try {
    const sessionId = await createUserSession(context, "user-a");
    await createAccountKey(context, { keyId: "ark_user-a_1", sub: "user-a" });
    await createWebAuthnCredential(context, {
      credentialId: "credential-auth-only",
      sub: "user-a",
      publicKey: Buffer.from("public-key"),
      prfSupported: false,
    });
    await createWebAuthnCredential(context, {
      credentialId: "credential-prf",
      sub: "user-a",
      publicKey: Buffer.from("public-key-prf"),
      prfSupported: true,
    });
    await createPasskeyPrfEnvelope(context, {
      credentialId: "credential-prf",
      sub: "user-a",
      keyId: "ark_user-a_1",
      envelopeId: "env_prf",
      wrappingAlg: "WebAuthn-PRF-HKDF-SHA256+A256GCM/v2",
      wrappedKey: Buffer.from("wrapped-key"),
      aad: Buffer.from("aad"),
      prfSalt: Buffer.from("login-prf-salt-32-byte-value!!"),
      prfResultConfirmed: true,
    });

    const listResponse = createResponse();
    await getWebAuthnCredentials(
      context,
      createRequest({ method: "GET", url: "/webauthn/credentials", sessionId }),
      listResponse
    );
    const listBody = listResponse.json as {
      credentials: Array<{ credential_id: string; can_unlock: boolean }>;
    };

    assert.equal(listResponse.statusCode, 200);
    assert.deepEqual(
      listBody.credentials
        .map((credential) => [credential.credential_id, credential.can_unlock])
        .sort(),
      [
        ["credential-auth-only", false],
        ["credential-prf", true],
      ]
    );

    const revokeResponse = createResponse();
    await postWebAuthnCredentialRevoke(
      context,
      createRequest({
        method: "POST",
        url: "/webauthn/credentials/credential-prf/revoke",
        sessionId,
      }),
      revokeResponse,
      "credential-prf"
    );
    const revokeBody = revokeResponse.json as {
      credential: { credential_id: string; revoked_at: string };
    };

    assert.equal(revokeResponse.statusCode, 200);
    assert.equal(revokeBody.credential.credential_id, "credential-prf");
    assert.ok(revokeBody.credential.revoked_at);

    const afterRevokeResponse = createResponse();
    await getWebAuthnCredentials(
      context,
      createRequest({ method: "GET", url: "/webauthn/credentials", sessionId }),
      afterRevokeResponse
    );
    const afterRevokeBody = afterRevokeResponse.json as {
      credentials: Array<{ credential_id: string }>;
    };
    assert.deepEqual(
      afterRevokeBody.credentials.map((credential) => credential.credential_id).sort(),
      ["credential-auth-only"]
    );
  } finally {
    await cleanup();
  }
});

test("passkey renaming updates only active credentials owned by the signed-in user", async () => {
  const { context, cleanup } = await createContext();
  try {
    const sessionId = await createUserSession(context, "rename-owner");
    const otherSessionId = await createUserSession(context, "rename-other");
    const credentialId = "rename-credential";
    await createWebAuthnCredential(context, {
      credentialId,
      sub: "rename-owner",
      publicKey: Buffer.from("rename-public-key"),
      label: "Original",
    });

    const rename = async (userSessionId: string, label: string) => {
      const response = createResponse();
      await patchWebAuthnCredential(
        context,
        createRequest({
          method: "PATCH",
          url: `/webauthn/credentials/${credentialId}`,
          sessionId: userSessionId,
          body: { label },
        }),
        response,
        credentialId
      );
      return response;
    };

    await assert.rejects(rename(otherSessionId, "Unowned"), { statusCode: 404 });
    await assert.rejects(rename(sessionId, "   "), { statusCode: 400 });
    await assert.rejects(rename(sessionId, "a".repeat(129)), { statusCode: 400 });

    const renamed = await rename(sessionId, "  Work laptop  ");
    assert.equal(renamed.statusCode, 200);
    assert.equal(
      (renamed.json as { credential: { label: string } }).credential.label,
      "Work laptop"
    );

    const list = createResponse();
    await getWebAuthnCredentials(context, createRequest({ method: "GET", sessionId }), list);
    assert.equal(
      (list.json as { credentials: Array<{ label: string }> }).credentials[0]?.label,
      "Work laptop"
    );

    await postWebAuthnCredentialRevoke(
      context,
      createRequest({ sessionId }),
      createResponse(),
      credentialId
    );
    await assert.rejects(rename(sessionId, "Revoked"), { statusCode: 404 });
  } finally {
    await cleanup();
  }
});

test("revoking an individual PRF envelope keeps sign-in and allows one replacement", async () => {
  const { context, cleanup } = await createContext();
  try {
    const sub = "passkey-reset";
    const keyId = "ark_passkey_reset";
    const credentialId = "reset-passkey";
    const sessionId = await createUserSession(context, sub);
    await createAccountKey(context, { keyId, sub });
    await createWebAuthnCredential(context, {
      credentialId,
      sub,
      publicKey: Buffer.from("public-key"),
      prfSupported: true,
    });

    const enroll = (envelopeId: string) =>
      createPasskeyPrfEnvelope(context, {
        credentialId,
        sub,
        keyId,
        envelopeId,
        wrappingAlg: "WebAuthn-PRF-HKDF-SHA256+A256GCM/v2",
        wrappedKey: Buffer.from("wrapped-key"),
        aad: Buffer.from("additional-data"),
        prfSalt: Buffer.from(envelopeId.padEnd(32, "_")),
        prfResultConfirmed: true,
      });
    const original = await enroll("env_original");
    const list = async () => {
      const response = createResponse();
      await getWebAuthnCredentials(
        context,
        createRequest({ method: "GET", url: "/webauthn/credentials", sessionId }),
        response
      );
      const { credentials } = response.json as {
        credentials: Array<{
          credential_id: string;
          can_unlock: boolean;
          prf_supported: boolean;
          prf_envelope_id: string | null;
        }>;
      };
      assert.equal(credentials.length, 1);
      return credentials[0];
    };
    assert.equal((await list())?.can_unlock, true);

    await deleteKeyEnvelope(
      context,
      createRequest({ method: "DELETE", sessionId }),
      createResponse(),
      original.envelopeId
    );
    const afterRevoke = await list();
    assert.equal(afterRevoke?.credential_id, credentialId);
    assert.equal(afterRevoke?.prf_supported, true);
    assert.equal(afterRevoke?.can_unlock, false);
    assert.equal(afterRevoke?.prf_envelope_id, null);

    const replacements = await Promise.allSettled([enroll("env_retry_a"), enroll("env_retry_b")]);
    const winner = replacements.find((result) => result.status === "fulfilled");
    const loser = replacements.find((result) => result.status === "rejected");
    assert.ok(winner);
    assert.ok(loser);
    assert.equal(loser.reason.statusCode, 409);

    const afterEnrollment = await list();
    assert.equal(afterEnrollment?.can_unlock, true);
    assert.equal(afterEnrollment?.prf_envelope_id, winner.value.envelopeId);
    const envelopes = await listKeyEnvelopes(context, sub, { type: "passkey_prf" });
    assert.deepEqual(
      envelopes.map((envelope) => envelope.envelopeId),
      [winner.value.envelopeId]
    );
  } finally {
    await cleanup();
  }
});
