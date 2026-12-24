import { and, eq, isNull } from "drizzle-orm";
import { webauthnCredentials } from "../db/schema.ts";
import { NotFoundError } from "../errors.ts";
import type { Context } from "../types.ts";
import { getWebAuthnCredential } from "./webauthn.ts";

export async function renameWebAuthnCredential(
  context: Context,
  data: { credentialId: string; sub: string; label: string }
) {
  const [credential] = await context.db
    .update(webauthnCredentials)
    .set({ label: data.label })
    .where(
      and(
        eq(webauthnCredentials.credentialId, data.credentialId),
        eq(webauthnCredentials.sub, data.sub),
        isNull(webauthnCredentials.revokedAt)
      )
    )
    .returning();
  if (!credential) throw new NotFoundError("WebAuthn credential not found");
  return await getWebAuthnCredential(context, credential.credentialId);
}
