import assert from "node:assert/strict";
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { eq } from "drizzle-orm";
import { createPglite } from "../../db/pglite.ts";
import { authCodes, clients, organizationMembers, organizations, users } from "../../db/schema.ts";
import {
  ForbiddenError,
  InvalidGrantError,
  InvalidRequestError,
  UnauthorizedClientError,
} from "../../errors.ts";
import { generateEdDSAKeyPair, signJWT, storeKeyPair, verifyJWT } from "../../services/jwks.ts";
import {
  createSession,
  deleteSession,
  getActiveRefreshTokenSession,
  USER_REFRESH_COOKIE_NAME,
  updateSession,
} from "../../services/sessions.ts";
import type { Context } from "../../types.ts";
import { sha256Base64Url } from "../../utils/crypto.ts";
import { postIntrospect } from "./introspect.ts";
import { getOrganizations } from "./organizations.ts";
import { postRevoke } from "./revoke.ts";
import { postToken, postTokenOrganization } from "./token.ts";
import { handleUserinfo } from "./userinfo.ts";
import { getWellKnownOpenidConfiguration } from "./wellKnownOpenid.ts";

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

async function createContext() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "darkauth-oauth-endpoints-test-"));
  const { db, close } = await createPglite(directory);
  const context = {
    db,
    config: {
      issuer: "http://localhost:9080",
      publicOrigin: "http://localhost:9080",
      postgresUri: "",
      userPort: 9080,
      adminPort: 9081,
      proxyUi: false,
      kekPassphrase: "test",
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
    logger: createLogger(),
    cleanupFunctions: [],
    destroy: async () => {},
  } as Context;
  const { kid, publicJwk, privateJwk } = await generateEdDSAKeyPair();
  await storeKeyPair(context, kid, publicJwk, privateJwk);
  const cleanup = async () => {
    await close();
    fs.rmSync(directory, { recursive: true, force: true });
  };
  return { context, cleanup };
}

function createRequest(options: {
  method?: string;
  url?: string;
  body?: string;
  authorization?: string;
  cookie?: string;
}): IncomingMessage {
  const request = Readable.from(options.body ? [options.body] : []) as IncomingMessage;
  request.method = options.method || "GET";
  request.url = options.url || "/userinfo";
  request.headers = {
    host: "localhost",
    "user-agent": "node-test",
    ...(options.authorization ? { authorization: options.authorization } : {}),
    ...(options.cookie ? { cookie: options.cookie } : {}),
  };
  request.socket = { remoteAddress: "127.0.0.1" } as IncomingMessage["socket"];
  return request;
}

function createResponse(): ServerResponse & { body: string; json: unknown } {
  let body = "";
  const headers = new Map<string, string | string[] | number>();
  return {
    statusCode: 0,
    setHeader(name: string, value: string | string[] | number) {
      headers.set(name.toLowerCase(), value);
      return this;
    },
    getHeader(name: string) {
      return headers.get(name.toLowerCase());
    },
    end(chunk?: unknown) {
      if (chunk !== undefined) body += String(chunk);
      return this;
    },
    get body() {
      return body;
    },
    get json() {
      return body ? JSON.parse(body) : undefined;
    },
  } as ServerResponse & { body: string; json: unknown };
}

function basic(clientId: string, secret: string) {
  return `Basic ${Buffer.from(`${clientId}:${secret}`).toString("base64")}`;
}

async function createUser(context: Context) {
  await context.db.insert(users).values({
    sub: "user-sub",
    email: "user@example.com",
    name: "Test User",
    emailVerifiedAt: new Date(),
  });
}

async function createUserOrganization(context: Context, slug = "test-org") {
  const [organization] = await context.db
    .insert(organizations)
    .values({
      slug,
      name: slug === "test-org" ? "Test Org" : "Second Org",
      createdByUserSub: "user-sub",
    })
    .returning();
  assert.ok(organization);
  await context.db.insert(organizationMembers).values({
    organizationId: organization.id,
    userSub: "user-sub",
    status: "active",
  });
  return organization;
}

async function createPublicClient(context: Context) {
  await context.db.insert(clients).values({
    clientId: "public-client",
    name: "Public",
    type: "public",
    tokenEndpointAuthMethod: "none",
    redirectUris: ["https://app.example.com/callback"],
    postLogoutRedirectUris: [],
  });
}

async function createPublicRefreshClient(context: Context, clientId = "public-refresh-client") {
  await context.db.insert(clients).values({
    clientId,
    name: "Public Refresh",
    type: "public",
    tokenEndpointAuthMethod: "none",
    redirectUris: ["https://app.example.com/callback"],
    postLogoutRedirectUris: [],
    grantTypes: ["authorization_code", "refresh_token"],
  });
}

async function createConfidentialClient(context: Context, clientId = "confidential-client") {
  await context.db.insert(clients).values({
    clientId,
    name: "Confidential",
    type: "confidential",
    tokenEndpointAuthMethod: "client_secret_basic",
    clientSecretEnc: Buffer.from("secret"),
    redirectUris: ["https://app.example.com/callback"],
    postLogoutRedirectUris: [],
    grantTypes: ["authorization_code", "refresh_token", "client_credentials"],
  });
}

async function createAuthorizationCode(
  context: Context,
  clientId: string,
  code: string,
  requireOrganizationSelection = true
) {
  const codeVerifier = "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopq";
  await context.db.insert(authCodes).values({
    code,
    clientId,
    userSub: "user-sub",
    redirectUri: "https://app.example.com/callback",
    scope: "openid profile",
    codeChallenge: sha256Base64Url(codeVerifier),
    codeChallengeMethod: "S256",
    expiresAt: new Date(Date.now() + 60_000),
    requireOrganizationSelection,
  });
  return codeVerifier;
}

test("userinfo returns claims allowed by access token scopes", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    const token = await signJWT(
      context,
      {
        iss: context.config.issuer,
        sub: "user-sub",
        aud: "public-client",
        azp: "public-client",
        scope: "openid profile email",
        token_use: "access",
        grant_type: "authorization_code",
        org_id: "org-id",
        org_slug: "default",
        permissions: ["darkauth.users:read"],
      },
      "5m"
    );
    const request = createRequest({ authorization: `Bearer ${token}` });
    const response = createResponse();

    await handleUserinfo(context, request, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json, {
      sub: "user-sub",
      name: "Test User",
      email: "user@example.com",
      email_verified: true,
      org_id: "org-id",
      org_slug: "default",
      permissions: ["darkauth.users:read"],
    });
  } finally {
    await cleanup();
  }
});

test("openid discovery advertises oauth metadata endpoints", async () => {
  const { context, cleanup } = await createContext();
  try {
    const request = createRequest({ url: "/.well-known/openid-configuration" });
    const response = createResponse();

    await getWellKnownOpenidConfiguration(context, request, response);

    const json = response.json as Record<string, unknown>;
    assert.equal(response.statusCode, 200);
    assert.equal(json.userinfo_endpoint, "http://localhost:9080/api/userinfo");
    assert.equal(json.introspection_endpoint, "http://localhost:9080/api/introspect");
    assert.equal(json.revocation_endpoint, "http://localhost:9080/api/revoke");
    assert.deepEqual(json.token_endpoint_auth_methods_supported, [
      "none",
      "client_secret_basic",
      "client_secret_post",
    ]);
  } finally {
    await cleanup();
  }
});

test("token rejects confidential clients configured with none auth", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await context.db.insert(clients).values({
      clientId: "confidential-none-client",
      name: "Confidential None",
      type: "confidential",
      tokenEndpointAuthMethod: "none",
      redirectUris: ["https://app.example.com/callback"],
      postLogoutRedirectUris: [],
    });
    const codeVerifier = await createAuthorizationCode(
      context,
      "confidential-none-client",
      "confidential-none-code"
    );
    const request = createRequest({
      method: "POST",
      url: "/token",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: "confidential-none-code",
        redirect_uri: "https://app.example.com/callback",
        client_id: "confidential-none-client",
        code_verifier: codeVerifier,
      }).toString(),
    });
    const response = createResponse();

    await assert.rejects(
      () => postToken(context, request, response),
      (error: unknown) =>
        error instanceof UnauthorizedClientError && error.message === "Invalid client auth method"
    );
  } finally {
    await cleanup();
  }
});

test("token redeems public authorization code clients with none auth", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createUserOrganization(context);
    await createPublicClient(context);
    const codeVerifier = await createAuthorizationCode(context, "public-client", "public-code");
    const request = createRequest({
      method: "POST",
      url: "/token",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: "public-code",
        redirect_uri: "https://app.example.com/callback",
        client_id: "public-client",
        code_verifier: codeVerifier,
      }).toString(),
    });
    const response = createResponse();

    await postToken(context, request, response);

    const json = response.json as Record<string, unknown>;
    assert.equal(response.statusCode, 200);
    assert.equal(json.token_type, "Bearer");
    assert.equal(typeof json.access_token, "string");
    assert.equal(typeof json.id_token, "string");
    assert.equal(json.zk_drk_hash, undefined);
    assert.equal(json.zk_key_hash, undefined);
    assert.equal(json.zk_key_kind, undefined);
    assert.equal(json.zk_key_version, undefined);
  } finally {
    await cleanup();
  }
});

function confidentialCodeRequest(
  code: string,
  codeVerifier: string,
  credentials: { authorization?: string; clientSecret?: string }
) {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: "https://app.example.com/callback",
    client_id: "confidential-client",
    code_verifier: codeVerifier,
  });
  if (credentials.clientSecret) body.set("client_secret", credentials.clientSecret);
  return createRequest({
    method: "POST",
    url: "/token",
    authorization: credentials.authorization,
    body: body.toString(),
  });
}

for (const [method, credentials] of [
  ["client_secret_basic", { authorization: basic("confidential-client", "secret") }],
  ["client_secret_post", { clientSecret: "secret" }],
] as const) {
  test(`token redeems confidential authorization codes with ${method}`, async () => {
    const { context, cleanup } = await createContext();
    try {
      await createUser(context);
      await createUserOrganization(context);
      await createConfidentialClient(context);
      const codeVerifier = await createAuthorizationCode(
        context,
        "confidential-client",
        "confidential-code"
      );
      const response = createResponse();

      await postToken(
        context,
        confidentialCodeRequest("confidential-code", codeVerifier, credentials),
        response
      );

      const json = response.json as Record<string, unknown>;
      assert.equal(response.statusCode, 200);
      assert.equal(typeof json.access_token, "string");
      assert.equal(typeof json.id_token, "string");
    } finally {
      await cleanup();
    }
  });
}

test("token rejects a wrong client_secret_post secret", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createConfidentialClient(context);
    const codeVerifier = await createAuthorizationCode(
      context,
      "confidential-client",
      "confidential-code"
    );

    await assert.rejects(
      () =>
        postToken(
          context,
          confidentialCodeRequest("confidential-code", codeVerifier, { clientSecret: "wrong" }),
          createResponse()
        ),
      UnauthorizedClientError
    );
  } finally {
    await cleanup();
  }
});

test("token rejects confidential clients without client credentials", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createConfidentialClient(context);
    const codeVerifier = await createAuthorizationCode(
      context,
      "confidential-client",
      "confidential-code"
    );

    await assert.rejects(
      () =>
        postToken(
          context,
          confidentialCodeRequest("confidential-code", codeVerifier, {}),
          createResponse()
        ),
      (error: unknown) =>
        error instanceof UnauthorizedClientError &&
        error.message === "Client authentication required"
    );
  } finally {
    await cleanup();
  }
});

test("token rejects client_secret_basic combined with client_secret_post", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createConfidentialClient(context);
    const codeVerifier = await createAuthorizationCode(
      context,
      "confidential-client",
      "confidential-code"
    );

    await assert.rejects(
      () =>
        postToken(
          context,
          confidentialCodeRequest("confidential-code", codeVerifier, {
            authorization: basic("confidential-client", "secret"),
            clientSecret: "secret",
          }),
          createResponse()
        ),
      InvalidRequestError
    );
  } finally {
    await cleanup();
  }
});

test("token redeems orgless authorization code clients for multi-organization users", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createUserOrganization(context, "first-org");
    await createUserOrganization(context, "second-org");
    await context.db.insert(clients).values({
      clientId: "orgless-client",
      name: "Orgless",
      type: "public",
      tokenEndpointAuthMethod: "none",
      redirectUris: ["https://app.example.com/callback"],
      postLogoutRedirectUris: [],
      requireOrganizationSelection: false,
    });
    const codeVerifier = await createAuthorizationCode(
      context,
      "orgless-client",
      "orgless-code",
      false
    );
    const request = createRequest({
      method: "POST",
      url: "/token",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: "orgless-code",
        redirect_uri: "https://app.example.com/callback",
        client_id: "orgless-client",
        code_verifier: codeVerifier,
      }).toString(),
    });
    const response = createResponse();

    await postToken(context, request, response);

    const json = response.json as Record<string, unknown>;
    assert.equal(response.statusCode, 200);
    assert.equal(typeof json.id_token, "string");
    assert.equal(typeof json.access_token, "string");
    const idTokenClaims = await verifyJWT(context, json.id_token as string, "orgless-client");
    const accessTokenClaims = await verifyJWT(
      context,
      json.access_token as string,
      "orgless-client"
    );
    assert.equal(idTokenClaims.org_id, undefined);
    assert.equal(accessTokenClaims.org_id, undefined);
  } finally {
    await cleanup();
  }
});

test("token rejects explicit unbound refresh tokens for public clients", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createUserOrganization(context);
    await createPublicRefreshClient(context);
    const issued = await createSession(context, "user", {
      sub: "user-sub",
      scope: "openid profile",
    });
    const request = createRequest({
      method: "POST",
      url: "/token",
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: issued.refreshToken,
        client_id: "public-refresh-client",
      }).toString(),
    });
    const response = createResponse();

    await assert.rejects(
      () => postToken(context, request, response),
      (error: unknown) =>
        error instanceof InvalidGrantError &&
        error.message === "Refresh token was not issued to this client"
    );
  } finally {
    await cleanup();
  }
});

test("token redeems bound public refresh tokens", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createUserOrganization(context);
    await createPublicRefreshClient(context);
    const issued = await createSession(context, "user", {
      sub: "user-sub",
      clientId: "public-refresh-client",
      scope: "openid profile",
    });
    const request = createRequest({
      method: "POST",
      url: "/token",
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: issued.refreshToken,
        client_id: "public-refresh-client",
      }).toString(),
    });
    const response = createResponse();

    await postToken(context, request, response);

    const json = response.json as Record<string, unknown>;
    assert.equal(response.statusCode, 200);
    assert.equal(json.token_type, "Bearer");
    assert.equal(typeof json.refresh_token, "string");
  } finally {
    await cleanup();
  }
});

test("token allows unbound first-party cookie refresh", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createUserOrganization(context);
    await createPublicRefreshClient(context);
    const issued = await createSession(context, "user", {
      sub: "user-sub",
      scope: "openid profile",
    });
    const request = createRequest({
      method: "POST",
      url: "/token",
      cookie: `${USER_REFRESH_COOKIE_NAME}=${encodeURIComponent(issued.refreshToken)}`,
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: "public-refresh-client",
      }).toString(),
    });
    const response = createResponse();

    await postToken(context, request, response);

    const json = response.json as Record<string, unknown>;
    assert.equal(response.statusCode, 200);
    assert.equal(json.token_type, "Bearer");
    assert.equal(json.refresh_token, undefined);
  } finally {
    await cleanup();
  }
});

test("token allows hosted first-party cookie refresh for public SPA clients", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createUserOrganization(context);
    await createPublicRefreshClient(context);
    const issued = await createSession(context, "user", {
      sub: "user-sub",
      clientId: "user",
      scope: "darkauth.users:read",
    });
    const request = createRequest({
      method: "POST",
      url: "/token",
      cookie: `${USER_REFRESH_COOKIE_NAME}=${encodeURIComponent(issued.refreshToken)}`,
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: "public-refresh-client",
      }).toString(),
    });
    const response = createResponse();

    await postToken(context, request, response);

    const json = response.json as Record<string, unknown>;
    const setCookie = response.getHeader("set-cookie");
    assert.equal(response.statusCode, 200);
    assert.equal(json.token_type, "Bearer");
    assert.equal(json.scope, "openid profile");
    assert.equal(json.refresh_token, undefined);
    assert.ok(Array.isArray(setCookie));
    assert.ok(setCookie.some((value) => value.includes(USER_REFRESH_COOKIE_NAME)));
  } finally {
    await cleanup();
  }
});

test("token organization switch mints target-org tokens from current app token", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createUserOrganization(context, "first-org");
    const targetOrganization = await createUserOrganization(context, "second-org");
    await createPublicRefreshClient(context);
    const accessToken = await signJWT(
      context,
      {
        iss: context.config.issuer,
        sub: "user-sub",
        aud: "public-refresh-client",
        azp: "public-refresh-client",
        scope: "openid profile",
        token_use: "access",
        grant_type: "authorization_code",
      },
      "5m"
    );
    const request = createRequest({
      method: "POST",
      url: "/token/organization",
      authorization: `Bearer ${accessToken}`,
      body: JSON.stringify({
        organization_id: targetOrganization.id,
        client_id: "public-refresh-client",
      }),
    });
    const response = createResponse();

    await postTokenOrganization(context, request, response);

    const json = response.json as Record<string, unknown>;
    const idTokenClaims = await verifyJWT(
      context,
      json.id_token as string,
      "public-refresh-client"
    );
    const accessTokenClaims = await verifyJWT(
      context,
      json.access_token as string,
      "public-refresh-client"
    );
    assert.equal(response.statusCode, 200);
    assert.equal(json.token_type, "Bearer");
    assert.equal(json.scope, "openid profile");
    assert.equal(typeof json.refresh_token, "string");
    assert.equal(idTokenClaims.org_id, targetOrganization.id);
    assert.equal(idTokenClaims.org_slug, "second-org");
    assert.equal(accessTokenClaims.org_id, targetOrganization.id);
    assert.equal(response.getHeader("set-cookie"), undefined);
  } finally {
    await cleanup();
  }
});

test("token organization switch rejects ID tokens", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    const targetOrganization = await createUserOrganization(context);
    await createPublicRefreshClient(context);
    const idToken = await signJWT(
      context,
      {
        iss: context.config.issuer,
        sub: "user-sub",
        aud: "public-refresh-client",
      },
      "5m"
    );
    const request = createRequest({
      method: "POST",
      url: "/token/organization",
      authorization: `Bearer ${idToken}`,
      body: JSON.stringify({
        organization_id: targetOrganization.id,
        client_id: "public-refresh-client",
      }),
    });

    await assert.rejects(
      () => postTokenOrganization(context, request, createResponse()),
      (error) => error instanceof ForbiddenError && error.message === "Access token required"
    );
  } finally {
    await cleanup();
  }
});

test("organizations list accepts current app access token without session cookie", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createUserOrganization(context);
    await createPublicRefreshClient(context);
    const accessToken = await signJWT(
      context,
      {
        iss: context.config.issuer,
        sub: "user-sub",
        aud: "public-refresh-client",
        azp: "public-refresh-client",
        scope: "openid profile",
        token_use: "access",
        grant_type: "authorization_code",
      },
      "5m"
    );
    const request = createRequest({
      method: "GET",
      url: "/organizations",
      authorization: `Bearer ${accessToken}`,
    });
    const response = createResponse();

    await getOrganizations(context, request, response);

    const json = response.json as {
      organizations: Array<{ organizationId: string; slug: string; status: string }>;
    };
    assert.equal(response.statusCode, 200);
    assert.equal(json.organizations.length, 1);
    assert.equal(json.organizations[0]?.slug, "test-org");
    assert.equal(json.organizations[0]?.status, "active");
  } finally {
    await cleanup();
  }
});

test("introspect returns active metadata for same-client access tokens", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createConfidentialClient(context);
    const token = await signJWT(
      context,
      {
        iss: context.config.issuer,
        sub: "user-sub",
        aud: "confidential-client",
        azp: "confidential-client",
        scope: "openid profile",
        token_use: "access",
        grant_type: "authorization_code",
      },
      "5m"
    );
    const request = createRequest({
      method: "POST",
      url: "/introspect",
      authorization: basic("confidential-client", "secret"),
      body: new URLSearchParams({ token }).toString(),
    });
    const response = createResponse();

    await postIntrospect(context, request, response);

    const json = response.json as Record<string, unknown>;
    assert.equal(response.statusCode, 200);
    assert.equal(json.active, true);
    assert.equal(json.client_id, "confidential-client");
    assert.equal(json.sub, "user-sub");
    assert.equal(json.scope, "openid profile");
  } finally {
    await cleanup();
  }
});

test("introspect returns inactive for wrong-client access tokens", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createConfidentialClient(context);
    const token = await signJWT(
      context,
      {
        iss: context.config.issuer,
        sub: "user-sub",
        aud: "other-client",
        azp: "other-client",
        scope: "openid profile",
        token_use: "access",
        grant_type: "authorization_code",
      },
      "5m"
    );
    const request = createRequest({
      method: "POST",
      url: "/introspect",
      authorization: basic("confidential-client", "secret"),
      body: new URLSearchParams({ token }).toString(),
    });
    const response = createResponse();

    await postIntrospect(context, request, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json, { active: false });
  } finally {
    await cleanup();
  }
});

test("introspect returns active metadata for bound refresh tokens", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createConfidentialClient(context);
    const issued = await createSession(context, "user", {
      sub: "user-sub",
      clientId: "confidential-client",
      scope: "openid profile",
    });
    const request = createRequest({
      method: "POST",
      url: "/introspect",
      authorization: basic("confidential-client", "secret"),
      body: new URLSearchParams({
        token: issued.refreshToken,
        token_type_hint: "refresh_token",
      }).toString(),
    });
    const response = createResponse();

    await postIntrospect(context, request, response);

    const json = response.json as Record<string, unknown>;
    assert.equal(response.statusCode, 200);
    assert.equal(json.active, true);
    assert.equal(json.token_type, "refresh_token");
    assert.equal(json.client_id, "confidential-client");
    assert.equal(json.sub, "user-sub");
    assert.equal(json.scope, "openid profile");
  } finally {
    await cleanup();
  }
});

test("introspect returns inactive for wrong-client refresh tokens", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createConfidentialClient(context);
    await createConfidentialClient(context, "other-confidential-client");
    const issued = await createSession(context, "user", {
      sub: "user-sub",
      clientId: "other-confidential-client",
      scope: "openid profile",
    });
    const request = createRequest({
      method: "POST",
      url: "/introspect",
      authorization: basic("confidential-client", "secret"),
      body: new URLSearchParams({
        token: issued.refreshToken,
        token_type_hint: "refresh_token",
      }).toString(),
    });
    const response = createResponse();

    await postIntrospect(context, request, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json, { active: false });
  } finally {
    await cleanup();
  }
});

test("introspect returns inactive for unbound refresh tokens", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createConfidentialClient(context);
    const issued = await createSession(context, "user", {
      sub: "user-sub",
      scope: "openid profile",
    });
    const request = createRequest({
      method: "POST",
      url: "/introspect",
      authorization: basic("confidential-client", "secret"),
      body: new URLSearchParams({
        token: issued.refreshToken,
        token_type_hint: "refresh_token",
      }).toString(),
    });
    const response = createResponse();

    await postIntrospect(context, request, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json, { active: false });
  } finally {
    await cleanup();
  }
});

test("revoke deletes refresh token sessions for the bound public client", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createPublicClient(context);
    const issued = await createSession(context, "user", {
      sub: "user-sub",
      clientId: "public-client",
      scope: "openid profile",
    });
    const request = createRequest({
      method: "POST",
      url: "/revoke",
      body: new URLSearchParams({
        token: issued.refreshToken,
        client_id: "public-client",
      }).toString(),
    });
    const response = createResponse();

    await postRevoke(context, request, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json, {});
    assert.equal(await getActiveRefreshTokenSession(context, issued.refreshToken), undefined);
    const rows = await context.db.query.sessions.findMany({
      where: (table, { eq }) => eq(table.refreshToken, sha256Base64Url(issued.refreshToken)),
    });
    assert.equal(rows.length, 0);
  } finally {
    await cleanup();
  }
});

test("revoke does not delete unbound refresh token sessions", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createPublicClient(context);
    const issued = await createSession(context, "user", {
      sub: "user-sub",
      scope: "openid profile",
    });
    const request = createRequest({
      method: "POST",
      url: "/revoke",
      body: new URLSearchParams({
        token: issued.refreshToken,
        client_id: "public-client",
      }).toString(),
    });
    const response = createResponse();

    await postRevoke(context, request, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json, {});
    assert.ok(await getActiveRefreshTokenSession(context, issued.refreshToken));
  } finally {
    await cleanup();
  }
});

test("revoke does not delete refresh token sessions for the wrong public client", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createPublicClient(context);
    await context.db.insert(clients).values({
      clientId: "other-public-client",
      name: "Other Public",
      type: "public",
      tokenEndpointAuthMethod: "none",
      redirectUris: ["https://other.example.com/callback"],
      postLogoutRedirectUris: [],
    });
    const issued = await createSession(context, "user", {
      sub: "user-sub",
      clientId: "public-client",
      scope: "openid profile",
    });
    const request = createRequest({
      method: "POST",
      url: "/revoke",
      body: new URLSearchParams({
        token: issued.refreshToken,
        client_id: "other-public-client",
      }).toString(),
    });
    const response = createResponse();

    await postRevoke(context, request, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json, {});
    assert.ok(await getActiveRefreshTokenSession(context, issued.refreshToken));
  } finally {
    await cleanup();
  }
});

async function requireTwoFactor(context: Context) {
  await context.db
    .update(clients)
    .set({ requireTwoFactor: true })
    .where(eq(clients.clientId, "public-refresh-client"));
}

function refresh(context: Context, refreshToken: string, transport: "body" | "cookie" = "body") {
  const response = createResponse();
  return postToken(
    context,
    createRequest({
      method: "POST",
      url: "/token",
      ...(transport === "cookie"
        ? { cookie: `${USER_REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}` }
        : {}),
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: "public-refresh-client",
        ...(transport === "body" ? { refresh_token: refreshToken } : {}),
      }).toString(),
    }),
    response
  ).then(() => response.json as Record<string, unknown>);
}

test("turning on two-factor for a client stops refresh until the sign-in is verified", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createUserOrganization(context);
    await createPublicRefreshClient(context);
    const signIn = await createSession(context, "user", {
      sub: "user-sub",
      clientId: "user",
      signInId: "sign-in",
      otpVerified: false,
    });
    const app = await createSession(context, "user", {
      sub: "user-sub",
      clientId: "public-refresh-client",
      scope: "openid profile",
      parentSignInId: "sign-in",
    });
    const first = await refresh(context, app.refreshToken);
    assert.equal(typeof first.refresh_token, "string");

    await requireTwoFactor(context);
    await assert.rejects(refresh(context, first.refresh_token as string), InvalidGrantError);
    await assert.rejects(refresh(context, signIn.refreshToken, "cookie"), InvalidGrantError);

    await updateSession(context, signIn.sessionId, {
      sub: "user-sub",
      clientId: "user",
      signInId: "sign-in",
      otpVerified: true,
    });
    const verified = await refresh(context, first.refresh_token as string);
    assert.equal(typeof verified.access_token, "string");

    await deleteSession(context, signIn.sessionId);
    const kept = await refresh(context, verified.refresh_token as string);
    assert.equal(typeof kept.access_token, "string");
  } finally {
    await cleanup();
  }
});

test("token exchange records two-factor so the client can refresh", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    await createPublicRefreshClient(context);
    await requireTwoFactor(context);
    await createSession(context, "user", {
      sub: "user-sub",
      signInId: "sign-in",
      otpVerified: true,
    });
    await context.db
      .update(clients)
      .set({ requireOrganizationSelection: false })
      .where(eq(clients.clientId, "public-refresh-client"));
    const verifier = await createAuthorizationCode(
      context,
      "public-refresh-client",
      "two-factor-code",
      false
    );
    await context.db
      .update(authCodes)
      .set({ signInId: "sign-in" })
      .where(eq(authCodes.code, "two-factor-code"));
    const response = createResponse();
    await postToken(
      context,
      createRequest({
        method: "POST",
        url: "/token",
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: "two-factor-code",
          client_id: "public-refresh-client",
          redirect_uri: "https://app.example.com/callback",
          code_verifier: verifier,
        }).toString(),
      }),
      response
    );
    const issued = response.json as Record<string, string>;
    assert.equal(typeof (await refresh(context, issued.refresh_token)).access_token, "string");
  } finally {
    await cleanup();
  }
});

test("token organization switch honours a client's two-factor requirement", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    const organization = await createUserOrganization(context);
    await createPublicRefreshClient(context);
    await requireTwoFactor(context);
    const accessToken = await signJWT(
      context,
      {
        iss: context.config.issuer,
        sub: "user-sub",
        aud: "public-refresh-client",
        azp: "public-refresh-client",
        scope: "openid profile",
        token_use: "access",
        grant_type: "authorization_code",
        sid: "sign-in",
      },
      "5m"
    );
    const switchOrganization = async () => {
      const response = createResponse();
      await postTokenOrganization(
        context,
        createRequest({
          method: "POST",
          url: "/token/organization",
          authorization: `Bearer ${accessToken}`,
          body: JSON.stringify({
            organization_id: organization.id,
            client_id: "public-refresh-client",
          }),
        }),
        response
      );
      return response.statusCode;
    };
    const signIn = { sub: "user-sub", signInId: "sign-in" };
    const session = await createSession(context, "user", { ...signIn, otpVerified: false });
    await assert.rejects(switchOrganization(), InvalidGrantError);
    await updateSession(context, session.sessionId, { ...signIn, otpVerified: true });
    assert.equal(await switchOrganization(), 200);
  } finally {
    await cleanup();
  }
});

test("current client policy applies to code exchange, both refresh transports, and organization switches", async () => {
  const { context, cleanup } = await createContext();
  try {
    await createUser(context);
    const organization = await createUserOrganization(context);
    await createPublicRefreshClient(context);
    const clientId = "public-refresh-client";
    const user = {
      sub: "user-sub",
      organizationId: organization.id,
      clientId: "user",
    };
    const exchange = async (code: string, signInId: string) => {
      const verifier = await createAuthorizationCode(context, clientId, code);
      await context.db.update(authCodes).set({ signInId }).where(eq(authCodes.code, code));
      const response = createResponse();
      await postToken(
        context,
        createRequest({
          method: "POST",
          url: "/token",
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            client_id: clientId,
            redirect_uri: "https://app.example.com/callback",
            code_verifier: verifier,
          }).toString(),
        }),
        response
      );
      return response.json as { access_token: string; id_token: string; refresh_token: string };
    };
    const switchOrganization = async (accessToken: string) => {
      const response = createResponse();
      await postTokenOrganization(
        context,
        createRequest({
          method: "POST",
          url: "/token/organization",
          authorization: `Bearer ${accessToken}`,
          body: JSON.stringify({ organization_id: organization.id, client_id: clientId }),
        }),
        response
      );
      return response.json as { id_token: string };
    };
    const otp = await createSession(context, "user", {
      ...user,
      signInId: "otp-sign-in",
      otpVerified: true,
      passwordVerified: true,
    });
    const legacy = await exchange("legacy-code", "otp-sign-in");
    const legacyIdToken = await verifyJWT(context, legacy.id_token, clientId);
    assert.deepEqual(legacyIdToken.amr, ["pwd", "otp"]);
    assert.equal(legacyIdToken.acr, "mfa");

    await context.db
      .update(clients)
      .set({ authenticationPolicy: "mfa" })
      .where(eq(clients.clientId, clientId));
    await createSession(context, "user", {
      ...user,
      signInId: "password-sign-in",
      passwordVerified: true,
    });
    await createSession(context, "user", {
      ...user,
      signInId: "unknown-primary",
      otpVerified: true,
    });
    await assert.rejects(exchange("password-only-code", "password-sign-in"), InvalidGrantError);
    await assert.rejects(exchange("unknown-primary-code", "unknown-primary"), InvalidGrantError);
    assert.equal(
      typeof (await exchange("password-and-otp-code", "otp-sign-in")).access_token,
      "string"
    );

    await context.db
      .update(clients)
      .set({ authenticationPolicy: "phishing_resistant" })
      .where(eq(clients.clientId, clientId));
    await assert.rejects(exchange("otp-only-code", "otp-sign-in"), InvalidGrantError);
    await assert.rejects(refresh(context, legacy.refresh_token), InvalidGrantError);
    await assert.rejects(refresh(context, otp.refreshToken, "cookie"), InvalidGrantError);
    await assert.rejects(switchOrganization(legacy.access_token), InvalidGrantError);

    const passkey = await createSession(context, "user", {
      ...user,
      signInId: "passkey-sign-in",
      passkeyUserVerified: true,
    });
    const verified = await exchange("verified-code", "passkey-sign-in");
    const switched = await switchOrganization(verified.access_token);
    const cookieRefresh = await refresh(context, passkey.refreshToken, "cookie");
    await deleteSession(context, passkey.sessionId);
    const appRefresh = await refresh(context, verified.refresh_token);
    for (const idToken of [
      verified.id_token,
      switched.id_token,
      cookieRefresh.id_token,
      appRefresh.id_token,
    ]) {
      assert.equal(typeof idToken, "string");
      const claims = await verifyJWT(context, idToken as string, clientId);
      assert.deepEqual(claims.amr, ["passkey", "mfa"]);
      assert.equal(claims.acr, "mfa");
    }
    await requireTwoFactor(context);
    await assert.rejects(refresh(context, appRefresh.refresh_token as string), InvalidGrantError);
  } finally {
    await cleanup();
  }
});
