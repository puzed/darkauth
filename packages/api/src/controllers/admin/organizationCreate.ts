import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod/v4";
import { authenticationPolicyValues } from "../../db/schema.ts";
import { ForbiddenError } from "../../errors.ts";
import { genericErrors } from "../../http/openapi-helpers.ts";
import { createOrganizationAdmin } from "../../models/rbacAdmin.ts";
import { requireSession } from "../../services/sessions.ts";
import type { Context, ControllerSchema } from "../../types.ts";
import { withAudit } from "../../utils/auditWrapper.ts";
import { parseJsonSafely, readBody, sendJsonValidated } from "../../utils/http.ts";

const RequestSchema = z.object({
  name: z.string().min(1),
  slug: z.string().min(1),
  forceOtp: z.boolean().optional(),
  authenticationPolicy: z.enum(authenticationPolicyValues).optional(),
});

const ResponseSchema = z.object({
  organization: z.object({
    id: z.string().uuid(),
    slug: z.string(),
    name: z.string(),
    forceOtp: z.boolean(),
    authenticationPolicy: z.enum(authenticationPolicyValues),
  }),
});

const handler = async (context: Context, request: IncomingMessage, response: ServerResponse) => {
  const session = await requireSession(context, request, true);
  if (session.adminRole !== "write") throw new ForbiddenError("Write access required");

  const parsed = RequestSchema.parse(parseJsonSafely(await readBody(request)));
  const organization = await createOrganizationAdmin(context, parsed);
  sendJsonValidated(response, 201, { organization }, ResponseSchema);
};

export const postOrganization = withAudit({
  eventType: "ORGANIZATION_CREATE_ADMIN",
  resourceType: "organization",
  extractResourceId: (_body: unknown, _params: string[], data?: unknown) =>
    (data as { organization?: { id?: string } } | undefined)?.organization?.id,
})(handler);

export const schema = {
  method: "POST",
  path: "/admin/organizations",
  tags: ["Organizations"],
  summary: "Create organization",
  body: {
    description: "",
    required: true,
    contentType: "application/json",
    schema: RequestSchema,
  },
  responses: {
    201: {
      description: "Created",
      content: { "application/json": { schema: ResponseSchema } },
    },
    ...genericErrors,
  },
} as const satisfies ControllerSchema;
