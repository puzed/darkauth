import { and, desc, eq } from "drizzle-orm";
import { clients, userClientConsents } from "../db/schema.ts";
import { deleteUserClientSessions } from "../services/sessions.ts";
import type { Context } from "../types.ts";
import { isNativeRedirectUri } from "../utils/redirectUris.ts";
import { getUserOrganizations } from "./rbac.ts";

export function parseScopes(scope: string | null | undefined): string[] {
  return Array.from(new Set((scope ?? "").split(/\s+/).filter(Boolean)));
}

export async function getUserClientConsent(context: Context, userSub: string, clientId: string) {
  return (
    (await context.db.query.userClientConsents.findFirst({
      where: and(
        eq(userClientConsents.userSub, userSub),
        eq(userClientConsents.clientId, clientId)
      ),
    })) ?? null
  );
}

async function resolveRememberedConsent(
  context: Context,
  userSub: string,
  clientId: string,
  grantedScopes: string[],
  requireOrganizationSelection: boolean,
  requestedOrganizationId: string | undefined
): Promise<{ organizationId: string | undefined } | null> {
  const consent = await getUserClientConsent(context, userSub, clientId);
  if (!consent) return null;
  const consentedScopes = new Set(parseScopes(consent.scopes));
  if (!grantedScopes.every((scope) => consentedScopes.has(scope))) return null;
  if (!requireOrganizationSelection) return { organizationId: requestedOrganizationId };
  const activeOrganizationIds = (await getUserOrganizations(context, userSub))
    .filter((membership) => membership.status === "active")
    .map((membership) => membership.organizationId);
  if (activeOrganizationIds.length !== 1) return null;
  const organizationId = activeOrganizationIds[0];
  if (!consent.organizationId || consent.organizationId !== organizationId) return null;
  if (requestedOrganizationId && requestedOrganizationId !== organizationId) return null;
  return { organizationId };
}

export async function resolveSilentConsent(
  context: Context,
  client: { clientId: string; rememberConsent: boolean; requireOrganizationSelection: boolean },
  request: {
    userSub: string;
    scope: string;
    prompt?: string | null;
    redirectUri: string;
    organizationId?: string | null;
  }
) {
  const prompts = parseScopes(request.prompt);
  if (
    !client.rememberConsent ||
    isNativeRedirectUri(request.redirectUri) ||
    prompts.some((prompt) => prompt !== "none")
  ) {
    return null;
  }
  return await resolveRememberedConsent(
    context,
    request.userSub,
    client.clientId,
    parseScopes(request.scope),
    client.requireOrganizationSelection,
    request.organizationId ?? undefined
  );
}

export async function recordUserClientConsent(
  context: Context,
  data: { userSub: string; clientId: string; scope: string; organizationId: string | null }
) {
  const existing = await getUserClientConsent(context, data.userSub, data.clientId);
  const sameOrganization = (existing?.organizationId ?? null) === data.organizationId;
  const scopes = parseScopes(
    sameOrganization ? `${existing?.scopes ?? ""} ${data.scope}` : data.scope
  ).join(" ");
  const now = new Date();
  await context.db
    .insert(userClientConsents)
    .values({
      userSub: data.userSub,
      clientId: data.clientId,
      scopes,
      organizationId: data.organizationId,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [userClientConsents.userSub, userClientConsents.clientId],
      set: { scopes, organizationId: data.organizationId, updatedAt: now },
    });
}

export async function listUserClientConsents(context: Context, userSub: string) {
  const rows = await context.db
    .select({
      clientId: userClientConsents.clientId,
      clientName: clients.name,
      scopes: userClientConsents.scopes,
      organizationId: userClientConsents.organizationId,
      updatedAt: userClientConsents.updatedAt,
    })
    .from(userClientConsents)
    .innerJoin(clients, eq(userClientConsents.clientId, clients.clientId))
    .where(eq(userClientConsents.userSub, userSub))
    .orderBy(desc(userClientConsents.updatedAt));
  return rows.map((row) => ({
    client_id: row.clientId,
    client_name: row.clientName,
    scopes: parseScopes(row.scopes),
    organization_id: row.organizationId,
    updated_at: row.updatedAt.toISOString(),
  }));
}

export async function revokeUserClientConsent(context: Context, userSub: string, clientId: string) {
  await context.db
    .delete(userClientConsents)
    .where(and(eq(userClientConsents.userSub, userSub), eq(userClientConsents.clientId, clientId)));
  await deleteUserClientSessions(context, userSub, clientId);
}
