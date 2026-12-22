import assert from "node:assert/strict";
import type { IncomingMessage, ServerResponse } from "node:http";
import { beforeEach, describe, mock, test } from "node:test";
import { organizationMembers } from "../../db/schema.ts";
import { generateEdDSAKeyPair } from "../../services/jwks.ts";
import type { Context } from "../../types.ts";
import { postOpaqueLoginFinish } from "./opaqueLoginFinish.ts";

function createMockResponse() {
  let payload = "";
  const headers = new Map<string, string | string[]>();

  return {
    statusCode: 0,
    setHeader: mock.fn((key: string, value: string | string[]) => {
      headers.set(key.toLowerCase(), value);
    }),
    getHeader: mock.fn((key: string) => headers.get(key.toLowerCase())),
    write: mock.fn((chunk: unknown) => {
      if (chunk !== undefined) {
        payload += String(chunk);
      }
      return true;
    }),
    end: mock.fn((chunk?: unknown) => {
      if (chunk !== undefined) {
        payload += String(chunk);
      }
    }),
    get body() {
      return payload;
    },
    get json() {
      if (!payload) return null;
      return JSON.parse(payload);
    },
  } as Partial<ServerResponse>;
}

function createSelectBuilder(state: {
  organizations: Array<{
    organizationId: string;
    status: string;
    slug: string;
    name: string;
    membershipId: string;
    forceOtp: boolean;
  }>;
}) {
  return (selection: unknown) => {
    const keys =
      selection && typeof selection === "object"
        ? Object.keys(selection as Record<string, unknown>)
        : [];
    let table: unknown;

    const rows = (fromTable: unknown) => {
      if (fromTable === organizationMembers) {
        if (keys.includes("organizationId")) {
          return state.organizations;
        }
      }
      return [];
    };

    const rowsAsResult = (fromTable: unknown) => {
      const result = rows(fromTable);
      return Object.assign([], result, {
        limit: mock.fn((size?: number) => result.slice(0, size ?? result.length)),
      });
    };

    const terminal = {
      from(value: unknown) {
        table = value;
        return terminal;
      },
      innerJoin() {
        return terminal;
      },
      leftJoin() {
        return terminal;
      },
      where() {
        return rowsAsResult(table);
      },
      limit: mock.fn((size?: number) => {
        const result = rows(table);
        return result.slice(0, size ?? result.length);
      }),
      orderBy() {
        return terminal;
      },
      offset() {
        return terminal;
      },
    };

    return terminal;
  };
}

describe("User OPAQUE Login Finish", () => {
  let context: Context;
  let request: Partial<IncomingMessage>;
  let response: ReturnType<typeof createMockResponse>;
  let finishLogin = mock.fn(async () => ({ sessionKey: new Uint8Array(32) }));

  beforeEach(async () => {
    const { privateJwk, publicJwk, kid } = await generateEdDSAKeyPair();
    const userState = {
      user: {
        sub: "user-123",
        email: "server@example.com",
        name: "User",
      },
      organizations: [
        {
          organizationId: "org-1",
          status: "active",
          slug: "default",
          name: "Default",
          membershipId: "membership-1",
          forceOtp: false,
        },
      ],
    };

    context = {
      db: {
        query: {
          opaqueLoginSessions: {
            findFirst: mock.fn(() =>
              Promise.resolve({
                id: "session-id",
                identityU: Buffer.from(userState.user.email).toString("base64"),
                identityS: Buffer.from("DarkAuth").toString("base64"),
                serverState: Buffer.from("state"),
                expiresAt: new Date("2026-02-25T00:00:00.000Z"),
              })
            ),
          },
          users: {
            findFirst: mock.fn(() => Promise.resolve(userState.user)),
          },
          clients: {
            findFirst: mock.fn(() =>
              Promise.resolve({
                clientId: "user",
                accessTokenLifetimeSeconds: 600,
              })
            ),
          },
          scimUsers: {
            findFirst: mock.fn(() => Promise.resolve(null)),
            findMany: mock.fn(() => Promise.resolve([])),
          },
          jwks: {
            findFirst: mock.fn(() =>
              Promise.resolve({
                kid,
                publicJwk,
                privateJwkEnc: Buffer.from(JSON.stringify(privateJwk)),
              })
            ),
          },
          otpConfigs: {
            findFirst: mock.fn(() => Promise.resolve(null)),
          },
          settings: {
            findFirst: mock.fn(() => Promise.resolve(null)),
          },
        },
        select: mock.fn(createSelectBuilder(userState)),
        insert: mock.fn(() => ({
          values: mock.fn(() => Promise.resolve()),
        })),
        from: mock.fn(),
        where: mock.fn(),
        update: mock.fn(() => ({
          set: mock.fn(() => ({ where: mock.fn(() => Promise.resolve()) })),
        })),
        delete: mock.fn(() => ({ where: mock.fn(() => Promise.resolve()) })),
        transaction: mock.fn(),
      } as unknown as Context["db"],
      config: {
        postgresUri: "postgres://localhost/darkauth",
        userPort: 3000,
        adminPort: 3001,
        proxyUi: false,
        kekPassphrase: "dev",
        isDevelopment: false,
        publicOrigin: "http://localhost:3000",
        issuer: "darkauth",
        rpId: "darkauth",
      },
      services: {
        opaque: {
          finishLogin,
        },
        kek: {
          encrypt: mock.fn(async (value: Buffer) => value),
          decrypt: mock.fn(async (value: Buffer) => value),
          isAvailable: () => true,
        },
      },
      logger: {
        debug: mock.fn(),
        info: mock.fn(),
        error: mock.fn(),
        warn: mock.fn(),
        trace: mock.fn(),
        fatal: mock.fn(),
      },
      cleanupFunctions: [],
      destroy: async () => {},
    };

    request = {
      method: "POST",
      url: "/opaque/login/finish",
      headers: {},
      socket: {
        remoteAddress: "127.0.0.1",
      },
      body: JSON.stringify({
        sessionId: "session-id",
        finish: "c2Vuc2l0aXZlLWZpbmlzaA",
        email: "attacker@example.com",
      }),
    };

    response = createMockResponse();
    finishLogin = mock.fn(async () => ({ sessionKey: new Uint8Array(32) }));
    (context.services.opaque as { finishLogin: typeof finishLogin }).finishLogin = finishLogin;
  });

  test("uses server-bound email over request body", async () => {
    await postOpaqueLoginFinish(
      context,
      request as IncomingMessage,
      response as unknown as ServerResponse
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.json.user.email, "server@example.com");
    assert.equal(response.json.user.sub, "user-123");
    assert.equal(response.json.adminRequired, undefined);
    assert.equal(finishLogin.mock.calls[0]?.arguments?.[1], "session-id");
  });

  test("requires OTP when the user has an active authenticator", async () => {
    context.db.query.otpConfigs.findFirst = mock.fn(() => Promise.resolve({ verified: true }));

    await postOpaqueLoginFinish(
      context,
      request as IncomingMessage,
      response as unknown as ServerResponse
    );

    assert.equal(response.statusCode, 200);
    assert.equal(response.json.otpRequired, true);
  });

  test("decodes encrypted identity when KEK available", async () => {
    const kekService = context.services.kek;
    if (!kekService) {
      throw new Error("KEK service not configured");
    }

    kekService.decrypt = mock.fn(async (value: Buffer) => {
      if (value.equals(Buffer.from("encrypted"))) {
        return Buffer.from("server@example.com");
      }
      return value;
    });
    context.db.query.opaqueLoginSessions.findFirst = mock.fn(() =>
      Promise.resolve({
        id: "session-id",
        identityU: Buffer.from("encrypted").toString("base64"),
        identityS: Buffer.from("DarkAuth").toString("base64"),
        serverState: Buffer.from("state"),
        expiresAt: new Date("2026-02-25T00:00:00.000Z"),
      })
    );

    await postOpaqueLoginFinish(
      context,
      request as IncomingMessage,
      response as unknown as ServerResponse
    );

    assert.equal(response.statusCode, 200);
    assert.ok((context.services.kek?.decrypt?.mock.calls.length || 0) >= 1);
    const encryptedCall = context.services.kek?.decrypt?.mock.calls.find((call) => {
      const value = call.arguments?.[0] as Buffer | undefined;
      return Buffer.isBuffer(value) && value.equals(Buffer.from("encrypted"));
    });
    const encryptedArg = encryptedCall?.arguments?.[0] as Buffer | undefined;
    assert.equal(Buffer.isBuffer(encryptedArg), true);
  });

  test("rejects missing session", async () => {
    context.db.query.opaqueLoginSessions.findFirst = mock.fn(() => Promise.resolve(null));

    await assert.rejects(
      () =>
        postOpaqueLoginFinish(
          context,
          request as IncomingMessage,
          response as unknown as ServerResponse
        ),
      (error: unknown) => {
        return error instanceof Error && error.message === "Invalid or expired login session";
      }
    );
  });

  test("returns unverified response when verification is required", async () => {
    context.db.query.settings.findFirst = mock.fn(() => Promise.resolve({ value: true }));
    context.db.query.users.findFirst = mock.fn(() =>
      Promise.resolve({
        sub: "user-123",
        email: "server@example.com",
        name: "User",
        emailVerifiedAt: null,
      })
    );

    await postOpaqueLoginFinish(
      context,
      request as IncomingMessage,
      response as unknown as ServerResponse
    );

    assert.equal(response.statusCode, 403);
    assert.deepEqual(response.json, {
      error: "Please verify your email to continue",
      code: "EMAIL_UNVERIFIED",
      unverified: true,
      resendAllowed: true,
      email: "server@example.com",
    });
  });
});
