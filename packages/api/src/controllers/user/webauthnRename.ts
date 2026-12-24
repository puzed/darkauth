import { z } from "zod/v4";
import { UnauthorizedError, ValidationError } from "../../errors.ts";
import { genericErrors } from "../../http/openapi-helpers.ts";
import { withRateLimit } from "../../middleware/rateLimit.ts";
import { renameWebAuthnCredential } from "../../models/webauthnRename.ts";
import { requireSession } from "../../services/sessions.ts";
import type { ControllerSchema } from "../../types.ts";
import { withAudit } from "../../utils/auditWrapper.ts";
import { parseJsonSafely, readBody, sendJson } from "../../utils/http.ts";
import { serializePasskeyCredential } from "./webauthn.ts";

const RenameRequest = z.object({ label: z.string().trim().min(1).max(128) });

export const patchWebAuthnCredential = withAudit({
  eventType: "WEBAUTHN_CREDENTIAL_RENAME",
  resourceType: "webauthn_credential",
  extractResourceId: (_body, params) => params[0],
  skipBodyCapture: true,
})(
  withRateLimit("webauthn")(async (context, request, response, credentialId) => {
    const session = await requireSession(context, request, false);
    if (!session.sub) throw new UnauthorizedError("User session required");
    if (!credentialId || credentialId.length > 2048) {
      throw new ValidationError("Invalid credential ID");
    }
    const parsed = RenameRequest.safeParse(parseJsonSafely(await readBody(request)));
    if (!parsed.success) throw new ValidationError("Enter a passkey name of up to 128 characters.");
    const credential = await renameWebAuthnCredential(context, {
      credentialId,
      sub: session.sub,
      label: parsed.data.label,
    });
    sendJson(response, 200, { credential: serializePasskeyCredential(credential) });
  })
);

export const patchWebAuthnCredentialSchema = {
  method: "PATCH",
  path: "/webauthn/credentials/{credential_id}",
  tags: ["WebAuthn"],
  summary: "renameWebAuthnCredential",
  params: z.object({ credential_id: z.string() }),
  body: { contentType: "application/json", schema: RenameRequest },
  responses: { 200: { description: "OK" }, ...genericErrors },
} as const satisfies ControllerSchema;
