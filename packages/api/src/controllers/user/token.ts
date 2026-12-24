import type { IncomingMessage, ServerResponse } from "node:http";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { users } from "../../db/schema.ts";
import {
  ForbiddenError,
  InvalidGrantError,
  InvalidRequestError,
  UnauthorizedClientError,
  UnauthorizedError,
} from "../../errors.ts";
import { genericErrors } from "../../http/openapi-helpers.ts";
import { getCachedBody, withRateLimit } from "../../middleware/rateLimit.ts";
import { signJWT, verifyJWT } from "../../services/jwks.ts";
import {
  clearRefreshTokenCookie,
  createSession,
  getActorFromRefreshToken,
  getActorFromSessionId,
  getRefreshTokenFromCookie,
  getRefreshTokenSessionData,
  getRefreshTokenTtlSeconds,
  getSession,
  getSessionTtlSeconds,
  getSignInAuthentication,
  issueRefreshTokenCookie,
  issueSessionCookies,
  refreshSessionWithToken,
  updateSession,
} from "../../services/sessions.ts";
import { getSetting } from "../../services/settings.ts";
import type {
  Context,
  ControllerSchema,
  IdTokenClaims,
  SessionData,
  TokenRequest,
  TokenResponse,
} from "../../types.ts";
import { withAudit } from "../../utils/auditWrapper.ts";
import { resolveClientScopeKeys } from "../../utils/clientScopes.ts";
import { constantTimeCompare } from "../../utils/crypto.ts";
import {
  decodeBasicAuth,
  parseAuthorizationHeader,
  parseFormBody,
  sendJson,
} from "../../utils/http.ts";
import { verifyCodeChallenge } from "../../utils/pkce.ts";

const TokenOrganizationRequestSchema = z.object({
  organization_id: z.string().uuid(),
  client_id: z.string().min(1),
});

async function resolveIssuer(context: Context): Promise<string> {
  const issuerSetting = await getSetting(context, "issuer");
  if (typeof issuerSetting === "string" && issuerSetting.length > 0) return issuerSetting;
  return context.config.issuer;
}

export async function assertClientSecretMatches(
  context: Pick<Context, "services">,
  clientSecretEnc: Buffer | null,
  providedSecret: string
): Promise<void> {
  if (!clientSecretEnc || !context.services.kek?.isAvailable()) {
    throw new UnauthorizedClientError("Client secret verification failed");
  }
  try {
    const decryptedSecret = await context.services.kek.decrypt(clientSecretEnc);
    const storedSecret = decryptedSecret.toString("utf-8");
    if (!constantTimeCompare(providedSecret, storedSecret)) {
      throw new UnauthorizedClientError("Invalid client credentials");
    }
  } catch (error) {
    if (error instanceof UnauthorizedClientError) throw error;
    throw new UnauthorizedClientError("Client secret verification failed");
  }
}

export function readClientSecretCredentials(
  request: IncomingMessage,
  tokenRequest: { client_id?: string; client_secret?: string }
): { clientId: string; clientSecret: string } | undefined {
  const authHeader = parseAuthorizationHeader(request);
  if (authHeader?.type === "Basic") {
    if (tokenRequest.client_secret) {
      throw new InvalidRequestError("Only one client authentication method is allowed");
    }
    const credentials = decodeBasicAuth(authHeader.credentials);
    if (!credentials) throw new UnauthorizedClientError("Invalid Basic authentication format");
    return { clientId: credentials.username, clientSecret: credentials.password };
  }
  if (!tokenRequest.client_secret) return undefined;
  if (!tokenRequest.client_id) throw new InvalidRequestError("client_id is required");
  return { clientId: tokenRequest.client_id, clientSecret: tokenRequest.client_secret };
}

export function resolveGrantedScopes(allowedScopes: string[], requestedScope?: string): string[] {
  const requestedScopes = (requestedScope || "")
    .trim()
    .split(/\s+/)
    .filter((scope) => scope.length > 0);

  if (requestedScopes.some((scope) => !allowedScopes.includes(scope))) {
    throw new InvalidRequestError("Requested scope is not allowed for this client");
  }

  return requestedScopes.length > 0 ? requestedScopes : allowedScopes;
}

function authenticationMethods(data: SessionData) {
  const methods: string[] = [];
  if (data.passwordVerified === true) methods.push("pwd");
  if (data.otpVerified === true) methods.push("otp");
  return methods.length ? methods : undefined;
}

export function buildUserIdTokenClaims(data: {
  issuer: string;
  subject: string;
  audience: string;
  expiresAtSeconds: number;
  issuedAtSeconds: number;
  email?: string | null;
  name?: string | null;
  orgId?: string;
  orgSlug?: string | null;
  roles?: string[];
  permissions?: string[];
  amr?: string[];
  nonce?: string;
}): IdTokenClaims {
  return {
    iss: data.issuer,
    sub: data.subject,
    aud: data.audience,
    exp: data.expiresAtSeconds,
    iat: data.issuedAtSeconds,
    email: data.email || undefined,
    email_verified: !!data.email,
    name: data.name || undefined,
    org_id: data.orgId || undefined,
    org_slug: data.orgSlug || undefined,
    roles: data.roles && data.roles.length > 0 ? data.roles : undefined,
    permissions: data.permissions && data.permissions.length > 0 ? data.permissions : undefined,
    nonce: data.nonce,
    acr: data.amr?.includes("pwd") && data.amr.includes("otp") ? "mfa" : undefined,
    amr: data.amr,
  };
}

export function buildUserAccessTokenClaims(data: {
  issuer: string;
  subject: string;
  audience: string;
  authorizedParty: string;
  expiresAtSeconds: number;
  issuedAtSeconds: number;
  scope: string;
  grantType: "authorization_code" | "refresh_token";
  orgId?: string;
  orgSlug?: string | null;
  roles?: string[];
  permissions?: string[];
  signInId?: string;
}): IdTokenClaims {
  return {
    iss: data.issuer,
    sub: data.subject,
    aud: data.audience,
    azp: data.authorizedParty,
    exp: data.expiresAtSeconds,
    iat: data.issuedAtSeconds,
    scope: data.scope,
    org_id: data.orgId || undefined,
    org_slug: data.orgSlug || undefined,
    roles: data.roles && data.roles.length > 0 ? data.roles : undefined,
    permissions: data.permissions && data.permissions.length > 0 ? data.permissions : undefined,
    grant_type: data.grantType,
    token_use: "access",
    sid: data.signInId || undefined,
  } as IdTokenClaims;
}

function resolveAccessTokenLifetimeSeconds(client: { accessTokenLifetimeSeconds?: number | null }) {
  return client.accessTokenLifetimeSeconds && client.accessTokenLifetimeSeconds > 0
    ? client.accessTokenLifetimeSeconds
    : 600;
}

function parseScopeString(scope: string): string[] {
  return scope
    .trim()
    .split(/\s+/)
    .filter((scopePart) => scopePart.length > 0);
}

function resolveDelegatedPermissions(permissions: string[], grantedScopes: string[]): string[] {
  const grantedScopeSet = new Set(grantedScopes);
  return permissions.filter((permission) => grantedScopeSet.has(permission));
}

function getBearerToken(request: IncomingMessage): string {
  const auth = request.headers.authorization;
  if (typeof auth !== "string") throw new UnauthorizedError("Bearer token required");
  const [scheme, token] = auth.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) {
    throw new UnauthorizedError("Bearer token required");
  }
  return token;
}

function tokenAudienceMatches(audience: unknown, clientId: string): boolean {
  if (typeof audience === "string") return audience === clientId;
  if (Array.isArray(audience)) return audience.some((item) => item === clientId);
  return false;
}

function assertTokenIssuedToClient(payload: import("jose").JWTPayload, clientId: string): void {
  if (payload.token_use !== "access") {
    throw new ForbiddenError("Access token required");
  }
  if (typeof payload.azp === "string" && payload.azp !== clientId) {
    throw new ForbiddenError("Token was not issued to this client");
  }
  if (!tokenAudienceMatches(payload.aud, clientId)) {
    throw new ForbiddenError("Token was not issued to this client");
  }
  if (payload.grant_type === "client_credentials") {
    throw new ForbiddenError("User token required");
  }
}

export function resolveSessionClientId(sessionData: unknown): string | null {
  if (!sessionData || typeof sessionData !== "object") return null;
  const maybeClientId = (sessionData as { clientId?: unknown }).clientId;
  if (typeof maybeClientId !== "string" || maybeClientId.length === 0) return null;
  return maybeClientId;
}

export function assertRefreshTokenClientBinding(
  issuedClientId: string | null,
  authenticatedClientId: string | undefined,
  requireIssuedClientId = true
): void {
  if (!issuedClientId) {
    if (requireIssuedClientId) {
      throw new InvalidGrantError("Refresh token was not issued to this client");
    }
    return;
  }
  if (!requireIssuedClientId) return;
  if (issuedClientId !== authenticatedClientId) {
    throw new InvalidGrantError("Refresh token was not issued to this client");
  }
}

export function shouldIssueFirstPartyRefreshCookies(tokenRequest: TokenRequest): boolean {
  return tokenRequest.grant_type === "refresh_token" && !tokenRequest.refresh_token;
}

export function shouldIssueRefreshTokenForClient(grantTypes: string[]): boolean {
  return grantTypes.includes("refresh_token");
}

export const TokenRequestSchema = z.union([
  z.object({
    grant_type: z.literal("authorization_code"),
    code: z.string().min(1),
    redirect_uri: z.string().url().optional(),
    client_id: z.string().optional(),
    client_secret: z.string().optional(),
    code_verifier: z.string().optional(),
    refresh_token: z.string().optional(),
    scope: z.string().optional(),
  }),
  z.object({
    grant_type: z.literal("refresh_token"),
    refresh_token: z.string().min(1).optional(),
    client_id: z.string().optional(),
    client_secret: z.string().optional(),
    code: z.string().optional(),
    redirect_uri: z.string().url().optional(),
    code_verifier: z.string().optional(),
    scope: z.string().optional(),
  }),
  z.object({
    grant_type: z.literal("client_credentials"),
    code: z.string().optional(),
    redirect_uri: z.string().url().optional(),
    client_id: z.string().optional(),
    client_secret: z.string().optional(),
    code_verifier: z.string().optional(),
    refresh_token: z.string().optional(),
    scope: z.string().optional(),
  }),
]);

export const postTokenOrganization = withRateLimit("token")(
  withAudit({
    eventType: "TOKEN_ISSUED",
    resourceType: "token",
    extractResourceId: (body) =>
      body && typeof body === "object" && "client_id" in body
        ? (body as { client_id?: string }).client_id
        : undefined,
  })(
    async (
      context: Context,
      request: IncomingMessage,
      response: ServerResponse,
      ..._params: unknown[]
    ): Promise<void> => {
      const body = await getCachedBody(request);
      let rawRequest: unknown;
      try {
        rawRequest = JSON.parse(body);
      } catch {
        throw new InvalidRequestError("Invalid JSON body");
      }
      const parsedRequest = TokenOrganizationRequestSchema.safeParse(rawRequest);
      if (!parsedRequest.success) {
        throw new InvalidRequestError(parsedRequest.error.issues[0]?.message || "Invalid request");
      }

      const token = getBearerToken(request);
      const clientId = parsedRequest.data.client_id;
      const requestedOrganizationId = parsedRequest.data.organization_id;
      const payload = await verifyJWT(context, token, clientId);
      if (typeof payload.sub !== "string" || payload.sub.length === 0) {
        throw new UnauthorizedError("User token required");
      }
      assertTokenIssuedToClient(payload, clientId);

      const { getClient } = await import("../../models/clients.ts");
      const client = await getClient(context, clientId);
      if (!client) throw new UnauthorizedClientError("Unknown client");
      if (!client.grantTypes.includes("authorization_code")) {
        throw new UnauthorizedClientError("authorization_code grant not allowed for this client");
      }

      const { getUserBySub } = await import("../../models/users.ts");
      const user = await getUserBySub(context, payload.sub);
      if (!user) throw new InvalidGrantError("User not found");

      const organizationSignInId = typeof payload.sid === "string" ? payload.sid : undefined;
      const authentication = await getSignInAuthentication(context, user.sub, organizationSignInId);
      const { otpVerified } = authentication;
      if (client.requireTwoFactor && !otpVerified) {
        throw new InvalidGrantError("Two-factor authentication required");
      }
      const { getUserOrgAccess, resolveOrganizationContext } = await import("../../models/rbac.ts");
      const { organizationId, organizationSlug } = await resolveOrganizationContext(
        context,
        user.sub,
        requestedOrganizationId
      );
      const { roleKeys, permissions: organizationPermissions } = await getUserOrgAccess(
        context,
        user.sub,
        organizationId
      );
      const directPermissionRows = await context.db.query.userPermissions.findMany({
        where: (table, { eq }) => eq(table.userSub, user.sub),
      });
      const uniquePermissions = Array.from(
        new Set([
          ...organizationPermissions,
          ...directPermissionRows.map((row) => row.permissionKey),
        ])
      ).sort();

      const allowedScopes = resolveClientScopeKeys(client.scopes);
      const grantedScope =
        typeof payload.scope === "string" && payload.scope.length > 0
          ? resolveGrantedScopes(allowedScopes, payload.scope).join(" ")
          : resolveGrantedScopes(allowedScopes).join(" ");
      const grantedScopes = parseScopeString(grantedScope);
      const delegatedPermissions = resolveDelegatedPermissions(uniquePermissions, grantedScopes);
      const now = Math.floor(Date.now() / 1000);
      const idTokenTtl =
        client.idTokenLifetimeSeconds && client.idTokenLifetimeSeconds > 0
          ? client.idTokenLifetimeSeconds
          : 300;
      const issuer = await resolveIssuer(context);
      const idTokenClaims = buildUserIdTokenClaims({
        issuer,
        subject: user.sub,
        audience: clientId,
        expiresAtSeconds: now + idTokenTtl,
        issuedAtSeconds: now,
        email: user.email,
        name: user.name,
        orgId: organizationId,
        orgSlug: organizationSlug,
        roles: roleKeys,
        permissions: uniquePermissions,
        amr: authenticationMethods(authentication),
      });
      const idToken = await signJWT(
        context,
        idTokenClaims as import("jose").JWTPayload,
        `${idTokenTtl}s`
      );
      const accessTokenTtl = resolveAccessTokenLifetimeSeconds(client);
      const accessTokenClaims = buildUserAccessTokenClaims({
        issuer,
        subject: user.sub,
        audience: clientId,
        authorizedParty: clientId,
        expiresAtSeconds: now + accessTokenTtl,
        issuedAtSeconds: now,
        scope: grantedScope,
        grantType: "authorization_code",
        orgId: organizationId,
        orgSlug: organizationSlug,
        roles: roleKeys,
        permissions: delegatedPermissions,
        signInId: organizationSignInId,
      });
      const accessToken = await signJWT(
        context,
        accessTokenClaims as import("jose").JWTPayload,
        `${accessTokenTtl}s`
      );
      const tokenResponse: TokenResponse = {
        access_token: accessToken,
        id_token: idToken,
        token_type: "Bearer",
        expires_in: accessTokenTtl,
        scope: grantedScope,
      };

      if (shouldIssueRefreshTokenForClient(client.grantTypes)) {
        const sessionData = {
          sub: user.sub,
          email: user.email || undefined,
          name: user.name || undefined,
          organizationId,
          organizationSlug: organizationSlug || undefined,
          clientId,
          scope: grantedScope,
          keyState: "locked",
          parentSignInId: organizationSignInId,
          ...authentication,
        } satisfies SessionData;
        const s = await createSession(context, "user", sessionData);
        tokenResponse.refresh_token = s.refreshToken;
      }

      sendJson(response, 200, tokenResponse);
    }
  )
);

export const postToken = withRateLimit("token")(
  withAudit({
    eventType: "TOKEN_ISSUED",
    resourceType: "token",
    extractResourceId: (body) =>
      body && typeof body === "object" && "client_id" in body
        ? (body as { client_id?: string }).client_id
        : undefined,
  })(
    async (
      context: Context,
      request: IncomingMessage,
      response: ServerResponse,
      ..._params: unknown[]
    ): Promise<void> => {
      const body = await getCachedBody(request);
      const formData = parseFormBody(body);

      const rawRequest = Object.fromEntries(formData as unknown as Iterable<[string, string]>);
      const parsedRequest = TokenRequestSchema.safeParse(rawRequest);
      if (!parsedRequest.success) {
        throw new InvalidRequestError(parsedRequest.error.issues[0]?.message || "Invalid request");
      }
      const tokenRequest = parsedRequest.data as TokenRequest;

      if (tokenRequest.grant_type === "refresh_token") {
        const refreshToken =
          tokenRequest.refresh_token || getRefreshTokenFromCookie(request, false);
        if (!refreshToken) throw new InvalidRequestError("refresh_token is required");
        let providedClientId: string | undefined;
        let clientAuthOk = false;
        let clientRequiresTwoFactor = false;
        const credentials = readClientSecretCredentials(request, tokenRequest);
        if (credentials) {
          const client = await (await import("../../models/clients.ts")).getClient(
            context,
            credentials.clientId
          );
          if (!client) throw new UnauthorizedClientError("Unknown client");
          if (client.tokenEndpointAuthMethod !== "client_secret_basic")
            throw new UnauthorizedClientError("Invalid client auth method");
          if (!client.grantTypes.includes("refresh_token"))
            throw new UnauthorizedClientError("refresh_token grant not allowed for this client");
          await assertClientSecretMatches(
            context,
            client.clientSecretEnc,
            credentials.clientSecret
          );
          providedClientId = client.clientId;
          clientRequiresTwoFactor = client.requireTwoFactor;
          clientAuthOk = true;
        } else {
          if (!tokenRequest.client_id)
            throw new InvalidRequestError("client_id is required for public clients");
          const client = await (await import("../../models/clients.ts")).getClient(
            context,
            tokenRequest.client_id
          );
          if (!client) throw new UnauthorizedClientError("Unknown client");
          if (client.type === "confidential")
            throw new UnauthorizedClientError("Invalid client auth method");
          if (client.tokenEndpointAuthMethod !== "none")
            throw new UnauthorizedClientError("Invalid client auth method");
          if (!client.grantTypes.includes("refresh_token"))
            throw new UnauthorizedClientError("refresh_token grant not allowed for this client");
          providedClientId = client.clientId;
          clientRequiresTwoFactor = client.requireTwoFactor;
          clientAuthOk = true;
        }
        if (!clientAuthOk) throw new UnauthorizedClientError("Client authentication failed");
        const existingSessionData = await getRefreshTokenSessionData(context, refreshToken);
        const issuedClientId = resolveSessionClientId(existingSessionData);
        assertRefreshTokenClientBinding(
          issuedClientId,
          providedClientId,
          !!tokenRequest.refresh_token
        );
        const { getUserOrgAccess, isUserOtpRequired, resolveAuthorizationOrganizationContext } =
          await import("../../models/rbac.ts");
        const refreshActor = await getActorFromRefreshToken(context, refreshToken);
        const existingUserSessionData = existingSessionData as SessionData | null;
        let otpVerified = existingUserSessionData?.otpVerified === true;
        if (existingUserSessionData && refreshActor?.userSub) {
          const existingOtpRequired =
            clientRequiresTwoFactor || (await isUserOtpRequired(context, refreshActor.userSub));
          if (existingOtpRequired && !otpVerified) {
            otpVerified = (
              await getSignInAuthentication(
                context,
                refreshActor.userSub,
                existingUserSessionData.parentSignInId
              )
            ).otpVerified;
          }
          if (existingOtpRequired && !otpVerified) {
            throw new InvalidGrantError("OTP verification required");
          }
        }
        const rotated = await refreshSessionWithToken(context, refreshToken);
        if (!rotated) {
          if (!tokenRequest.refresh_token) {
            clearRefreshTokenCookie(response, false);
          }
          throw new InvalidGrantError("Invalid or expired refresh token");
        }
        const rotatedSessionData = await getSession(context, rotated.sessionId);
        const sessionData = rotatedSessionData && { ...rotatedSessionData, otpVerified };
        const sessionActor = await getActorFromSessionId(context, rotated.sessionId);
        if (!sessionData || !sessionActor?.userSub)
          throw new InvalidGrantError("Invalid or expired refresh token");
        const otpRequired = await isUserOtpRequired(context, sessionActor.userSub);
        if (otpRequired && !otpVerified) {
          throw new InvalidGrantError("OTP verification required");
        }
        const { getUserBySub } = await import("../../models/users.ts");
        const user = await getUserBySub(context, sessionActor.userSub);
        if (!user) throw new InvalidGrantError("User not found");
        if (!providedClientId) throw new UnauthorizedClientError("Client authentication failed");
        const client = await (await import("../../models/clients.ts")).getClient(
          context,
          providedClientId
        );
        if (!client) throw new UnauthorizedClientError("Unknown client");

        const directPermissionRows = await context.db.query.userPermissions.findMany({
          where: (table, { eq }) => eq(table.userSub, user.sub),
        });
        const directPermissions = directPermissionRows.map((row) => row.permissionKey);
        const sessionOrganizationId =
          typeof (sessionData as SessionData).organizationId === "string"
            ? (sessionData as SessionData).organizationId
            : undefined;
        let organizationId: string | undefined;
        let organizationSlug: string | null | undefined;
        let roleKeys: string[] = [];
        let uniquePermissions = Array.from(new Set(directPermissions)).sort();
        if (client.requireOrganizationSelection) {
          const resolvedOrganization = await resolveAuthorizationOrganizationContext(
            context,
            user.sub,
            { sessionOrganizationId }
          );
          organizationId = resolvedOrganization.organizationId;
          organizationSlug = resolvedOrganization.organizationSlug;
          const { roleKeys: resolvedRoleKeys, permissions: organizationPermissions } =
            await getUserOrgAccess(context, user.sub, organizationId);
          roleKeys = resolvedRoleKeys;
          uniquePermissions = Array.from(
            new Set([...organizationPermissions, ...directPermissions])
          ).sort();
        }
        if (organizationId && sessionOrganizationId !== organizationId) {
          await updateSession(context, rotated.sessionId, {
            ...(sessionData as SessionData),
            organizationId,
            organizationSlug: organizationSlug || undefined,
            otpRequired,
          });
        } else if (
          rotatedSessionData?.otpRequired !== otpRequired ||
          (rotatedSessionData.otpVerified === true) !== otpVerified
        ) {
          await updateSession(context, rotated.sessionId, {
            ...(sessionData as SessionData),
            otpRequired,
          });
        }
        const now = Math.floor(Date.now() / 1000);
        const idTokenTtl =
          client.idTokenLifetimeSeconds && client.idTokenLifetimeSeconds > 0
            ? client.idTokenLifetimeSeconds
            : 300;
        const amr = authenticationMethods(sessionData);
        const shouldReuseSessionScope = issuedClientId === providedClientId;
        const grantedScope =
          shouldReuseSessionScope &&
          typeof sessionData.scope === "string" &&
          sessionData.scope.length > 0
            ? sessionData.scope
            : resolveGrantedScopes(resolveClientScopeKeys(client.scopes), tokenRequest.scope).join(
                " "
              );
        const grantedScopes = parseScopeString(grantedScope);
        const delegatedPermissions = resolveDelegatedPermissions(uniquePermissions, grantedScopes);
        const issuer = await resolveIssuer(context);
        const idTokenClaims = buildUserIdTokenClaims({
          issuer,
          subject: user.sub,
          audience: providedClientId,
          expiresAtSeconds: now + idTokenTtl,
          issuedAtSeconds: now,
          email: user.email,
          name: user.name,
          orgId: organizationId,
          orgSlug: organizationSlug,
          roles: roleKeys,
          permissions: uniquePermissions,
          amr,
        });
        const idToken = await signJWT(
          context,
          idTokenClaims as import("jose").JWTPayload,
          `${idTokenTtl}s`
        );
        const accessTokenTtl = resolveAccessTokenLifetimeSeconds(client);
        const accessTokenClaims = buildUserAccessTokenClaims({
          issuer,
          subject: user.sub,
          audience: providedClientId,
          authorizedParty: providedClientId,
          expiresAtSeconds: now + accessTokenTtl,
          issuedAtSeconds: now,
          scope: grantedScope,
          grantType: "refresh_token",
          orgId: organizationId,
          orgSlug: organizationSlug,
          roles: roleKeys,
          permissions: delegatedPermissions,
          signInId:
            (sessionData as SessionData).parentSignInId ?? (sessionData as SessionData).signInId,
        });
        const accessToken = await signJWT(
          context,
          accessTokenClaims as import("jose").JWTPayload,
          `${accessTokenTtl}s`
        );
        const tokenResponse: TokenResponse = {
          access_token: accessToken,
          id_token: idToken,
          token_type: "Bearer",
          expires_in: accessTokenTtl,
          scope: grantedScope,
        };
        if (tokenRequest.refresh_token) {
          tokenResponse.refresh_token = rotated.refreshToken;
        }
        if (shouldIssueFirstPartyRefreshCookies(tokenRequest)) {
          const ttlSeconds = await getSessionTtlSeconds(context, "user");
          const refreshTtlSeconds = await getRefreshTokenTtlSeconds(context, "user");
          issueSessionCookies(response, rotated.sessionId, ttlSeconds, false);
          issueRefreshTokenCookie(response, rotated.refreshToken, refreshTtlSeconds, false);
        }
        sendJson(response, 200, tokenResponse);
        return;
      }

      if (tokenRequest.grant_type === "client_credentials") {
        const credentials = readClientSecretCredentials(request, tokenRequest);
        if (!credentials) {
          throw new UnauthorizedClientError("Client authentication required");
        }

        const client = await (await import("../../models/clients.ts")).getClient(
          context,
          credentials.clientId
        );
        if (!client) {
          throw new UnauthorizedClientError("Unknown client");
        }
        if (client.type !== "confidential") {
          throw new UnauthorizedClientError("Client must be confidential");
        }
        if (client.tokenEndpointAuthMethod !== "client_secret_basic") {
          throw new UnauthorizedClientError("Invalid client auth method");
        }
        if (!client.grantTypes.includes("client_credentials")) {
          throw new UnauthorizedClientError("client_credentials grant not allowed for this client");
        }
        await assertClientSecretMatches(context, client.clientSecretEnc, credentials.clientSecret);

        const allowedScopes = resolveClientScopeKeys(client.scopes);
        const grantedScopes = resolveGrantedScopes(allowedScopes, tokenRequest.scope);

        const accessTokenTtl =
          client.accessTokenLifetimeSeconds && client.accessTokenLifetimeSeconds > 0
            ? client.accessTokenLifetimeSeconds
            : 600;

        const now = Math.floor(Date.now() / 1000);
        const issuer = await resolveIssuer(context);
        const accessTokenClaims = {
          iss: issuer,
          sub: client.clientId,
          aud: client.clientId,
          azp: client.clientId,
          exp: now + accessTokenTtl,
          iat: now,
          scope: grantedScopes.join(" "),
          permissions: grantedScopes,
          grant_type: "client_credentials",
          token_use: "access",
        };

        const accessToken = await signJWT(
          context,
          accessTokenClaims as import("jose").JWTPayload,
          `${accessTokenTtl}s`
        );

        const tokenResponse: TokenResponse = {
          access_token: accessToken,
          token_type: "Bearer",
          expires_in: accessTokenTtl,
          scope: grantedScopes.join(" "),
        };
        sendJson(response, 200, tokenResponse);
        return;
      }

      if (tokenRequest.grant_type !== "authorization_code") {
        throw new InvalidRequestError("Unsupported grant_type");
      }

      if (!tokenRequest.code) {
        throw new InvalidRequestError("code is required");
      }

      if (!tokenRequest.redirect_uri) {
        throw new InvalidRequestError("redirect_uri is required");
      }

      // Look up authorization code
      const authCode = await (await import("../../models/authCodes.ts")).getAuthCode(
        context,
        tokenRequest.code
      );

      if (!authCode) {
        context.logger.warn("token code not found");
        throw new InvalidGrantError("Invalid authorization code");
      }

      // Check if code has expired
      if (new Date() > authCode.expiresAt) {
        await (await import("../../models/authCodes.ts")).deleteAuthCode(
          context,
          tokenRequest.code
        );
        throw new InvalidGrantError("Authorization code has expired");
      }

      // Check if code has already been consumed
      if (authCode.consumed) {
        throw new InvalidGrantError("Authorization code has already been used");
      }

      // Verify redirect_uri matches
      if (authCode.redirectUri !== tokenRequest.redirect_uri) {
        throw new InvalidGrantError("redirect_uri does not match authorization request");
      }

      // Look up client
      const client = await (await import("../../models/clients.ts")).getClient(
        context,
        authCode.clientId
      );

      if (!client) {
        throw new UnauthorizedClientError("Unknown client");
      }
      if (
        client.type === "confidential" &&
        client.tokenEndpointAuthMethod !== "client_secret_basic"
      ) {
        throw new UnauthorizedClientError("Invalid client auth method");
      }
      if (!client.grantTypes.includes("authorization_code")) {
        throw new UnauthorizedClientError("authorization_code grant not allowed for this client");
      }

      // Handle client authentication
      let authenticatedClientId: string | undefined;

      if (client.tokenEndpointAuthMethod === "none") {
        // Public client - client_id in form data is sufficient
        if (!tokenRequest.client_id) {
          throw new InvalidRequestError("client_id is required for public clients");
        }
        if (tokenRequest.client_id !== authCode.clientId) {
          throw new UnauthorizedClientError("client_id does not match authorization code");
        }
        authenticatedClientId = tokenRequest.client_id;
      } else if (client.tokenEndpointAuthMethod === "client_secret_basic") {
        const credentials = readClientSecretCredentials(request, tokenRequest);
        if (!credentials) {
          throw new UnauthorizedClientError("Client authentication required");
        }

        if (credentials.clientId !== authCode.clientId) {
          throw new UnauthorizedClientError("Client ID does not match authorization code");
        }

        // Decrypt and verify client secret
        await assertClientSecretMatches(context, client.clientSecretEnc, credentials.clientSecret);

        authenticatedClientId = credentials.clientId;
      } else {
        throw new InvalidRequestError("Unsupported client authentication method");
      }

      // Verify PKCE if present
      if (authCode.codeChallenge) {
        if (!tokenRequest.code_verifier) {
          throw new InvalidRequestError("code_verifier is required when PKCE is used");
        }

        if (
          !verifyCodeChallenge(
            tokenRequest.code_verifier,
            authCode.codeChallenge,
            authCode.codeChallengeMethod || "S256"
          )
        ) {
          throw new InvalidGrantError("Invalid PKCE code verifier");
        }
      } else if (client.requirePkce || client.type === "public") {
        throw new InvalidGrantError("PKCE is required for this client");
      }

      // Look up user
      const { getUserBySub } = await import("../../models/users.ts");
      const user = await getUserBySub(context, authCode.userSub);

      if (!user) {
        throw new InvalidGrantError("User not found");
      }

      const directPermissionRows = await context.db.query.userPermissions.findMany({
        where: (table, { eq }) => eq(table.userSub, user.sub),
      });
      const directPermissions = directPermissionRows.map((row) => row.permissionKey);
      let organizationId: string | undefined;
      let organizationSlug: string | null | undefined;
      let roleKeys: string[] = [];
      let uniquePermissions = Array.from(new Set(directPermissions)).sort();
      if (authCode.requireOrganizationSelection || authCode.organizationId) {
        const { getUserOrgAccess, resolveOrganizationContext } = await import(
          "../../models/rbac.ts"
        );
        const resolvedOrganization = await resolveOrganizationContext(
          context,
          user.sub,
          authCode.organizationId || undefined
        );
        organizationId = resolvedOrganization.organizationId;
        organizationSlug = resolvedOrganization.organizationSlug;
        const { roleKeys: resolvedRoleKeys, permissions: organizationPermissions } =
          await getUserOrgAccess(context, user.sub, organizationId);
        roleKeys = resolvedRoleKeys;
        uniquePermissions = Array.from(
          new Set([...organizationPermissions, ...directPermissions])
        ).sort();
      }

      const codeConsumed = await (await import("../../models/authCodes.ts")).consumeAuthCode(
        context,
        tokenRequest.code
      );
      if (!codeConsumed) {
        throw new InvalidGrantError("Authorization code has already been used");
      }

      // Create ID token claims
      const now = Math.floor(Date.now() / 1000);
      const idTokenTtl =
        client.idTokenLifetimeSeconds && client.idTokenLifetimeSeconds > 0
          ? client.idTokenLifetimeSeconds
          : 300;
      const authentication = await getSignInAuthentication(context, user.sub, authCode.signInId);
      const amr = authenticationMethods(authentication);
      const issuer = await resolveIssuer(context);
      const idTokenClaims = buildUserIdTokenClaims({
        issuer,
        subject: user.sub,
        audience: authenticatedClientId,
        expiresAtSeconds: now + idTokenTtl,
        issuedAtSeconds: now,
        email: user.email,
        name: user.name,
        orgId: organizationId,
        orgSlug: organizationSlug,
        roles: roleKeys,
        permissions: uniquePermissions,
        amr,
        nonce: authCode.nonce || undefined,
      });

      // Generate and sign ID token
      const idToken = await signJWT(
        context,
        idTokenClaims as import("jose").JWTPayload,
        `${idTokenTtl}s`
      );
      const accessTokenTtl = resolveAccessTokenLifetimeSeconds(client);
      const grantedScope =
        typeof authCode.scope === "string" && authCode.scope.length > 0
          ? authCode.scope
          : resolveGrantedScopes(resolveClientScopeKeys(client.scopes), tokenRequest.scope).join(
              " "
            );
      const grantedScopes = parseScopeString(grantedScope);
      const delegatedPermissions = resolveDelegatedPermissions(uniquePermissions, grantedScopes);
      const accessTokenClaims = buildUserAccessTokenClaims({
        issuer,
        subject: user.sub,
        audience: authenticatedClientId,
        authorizedParty: authenticatedClientId,
        expiresAtSeconds: now + accessTokenTtl,
        issuedAtSeconds: now,
        scope: grantedScope,
        grantType: "authorization_code",
        orgId: organizationId,
        orgSlug: organizationSlug,
        roles: roleKeys,
        permissions: delegatedPermissions,
        signInId: authCode.signInId ?? undefined,
      });
      const accessToken = await signJWT(
        context,
        accessTokenClaims as import("jose").JWTPayload,
        `${accessTokenTtl}s`
      );

      const tokenResponse: TokenResponse = {
        access_token: accessToken,
        id_token: idToken,
        token_type: "Bearer",
        expires_in: accessTokenTtl,
        scope: grantedScope,
      };

      if (authCode.hasZk) {
        const keyVersion = authCode.zkKeyVersion || "v1-drk";
        if (keyVersion === "v2") {
          if (!authCode.zkKeyHash) {
            throw new InvalidGrantError("Missing ZK key hash binding");
          }
          tokenResponse.zk_key_hash = authCode.zkKeyHash;
          tokenResponse.zk_key_kind = authCode.zkKeyKind || "client_app_key";
          tokenResponse.zk_key_version = "v2";
          context.logger.info("token zk delivery: zk_key_hash included");
        } else {
          if (!authCode.drkHash) {
            throw new InvalidGrantError("Missing ZK DRK hash binding");
          }
          tokenResponse.zk_drk_hash = authCode.drkHash;
          context.logger.info("token zk delivery: drk_hash included");
        }
      }

      const issueRefreshToken = shouldIssueRefreshTokenForClient(client.grantTypes);
      if (issueRefreshToken) {
        const sessionData = {
          sub: user.sub,
          email: user.email || undefined,
          name: user.name || undefined,
          organizationId,
          organizationSlug: organizationSlug || undefined,
          clientId: authenticatedClientId,
          scope: grantedScope,
          keyState: "locked",
          parentSignInId: authCode.signInId ?? undefined,
          ...authentication,
        } satisfies SessionData;
        const s = await createSession(context, "user", sessionData);
        tokenResponse.refresh_token = s.refreshToken;
      }
      if (!issueRefreshToken) {
        await context.db
          .update(users)
          .set({ lastActivityAt: new Date() })
          .where(eq(users.sub, user.sub));
      }

      sendJson(response, 200, tokenResponse);
    }
  )
);

const TokenResponseSchema = z.object({
  access_token: z.string().optional(),
  id_token: z.string().optional(),
  token_type: z.literal("Bearer"),
  expires_in: z.number().int().positive(),
  refresh_token: z.string().optional(),
  scope: z.string().optional(),
  zk_drk_hash: z.string().optional(),
  zk_key_hash: z.string().optional(),
  zk_key_kind: z.string().optional(),
  zk_key_version: z.string().optional(),
});

export const schema = {
  method: "POST",
  path: "/token",
  tags: ["Auth"],
  summary: "Token endpoint",
  description:
    "Refresh-token grants mint tokens for the current session organization. If no valid session organization exists for a multi-organization user, the response uses ORG_CONTEXT_REQUIRED.",
  body: {
    description: "",
    required: true,
    contentType: "application/x-www-form-urlencoded",
    schema: TokenRequestSchema,
  },
  responses: {
    200: { description: "OK", content: { "application/json": { schema: TokenResponseSchema } } },
    ...genericErrors,
  },
} as const satisfies ControllerSchema;
