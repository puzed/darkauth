import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod/v4";
import { ForbiddenError } from "../../errors.ts";
import { genericErrors } from "../../http/openapi-helpers.ts";
import { getUserForAdmin } from "../../models/users.ts";
import { requireSession } from "../../services/sessions.ts";
import type { Context, ControllerSchema } from "../../types.ts";
import { sendJsonValidated } from "../../utils/http.ts";
import { UserSchema } from "./users.ts";

export async function getUser(
  context: Context,
  request: IncomingMessage,
  response: ServerResponse,
  sub: string
): Promise<void> {
  const sessionData = await requireSession(context, request, true);
  if (!sessionData.adminRole) {
    throw new ForbiddenError("Admin access required");
  }
  sendJsonValidated(response, 200, await getUserForAdmin(context, sub), UserSchema);
}

export const schema = {
  method: "GET",
  path: "/admin/users/{sub}",
  tags: ["Users"],
  summary: "Get user",
  params: z.object({ sub: z.string() }),
  responses: {
    200: { description: "OK", content: { "application/json": { schema: UserSchema } } },
    ...genericErrors,
  },
} as const satisfies ControllerSchema;
