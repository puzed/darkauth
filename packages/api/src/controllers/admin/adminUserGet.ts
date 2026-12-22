import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod/v4";
import { ForbiddenError } from "../../errors.ts";
import { genericErrors } from "../../http/openapi-helpers.ts";
import { getAdminUser } from "../../models/adminUsers.ts";
import { requireSession } from "../../services/sessions.ts";
import type { Context, ControllerSchema } from "../../types.ts";
import { sendJsonValidated } from "../../utils/http.ts";
import { AdminUserSchema } from "./adminUsers.ts";

export async function getAdminUserController(
  context: Context,
  request: IncomingMessage,
  response: ServerResponse,
  adminId: string
): Promise<void> {
  const sessionData = await requireSession(context, request, true);
  if (sessionData.adminRole !== "write") {
    throw new ForbiddenError("Write access required");
  }
  const id = z.string().uuid().parse(adminId);
  sendJsonValidated(response, 200, await getAdminUser(context, id), AdminUserSchema);
}

export const schema = {
  method: "GET",
  path: "/admin/admin-users/{adminId}",
  tags: ["Admin Users"],
  summary: "Get admin user",
  params: z.object({ adminId: z.string().uuid() }),
  responses: {
    200: { description: "OK", content: { "application/json": { schema: AdminUserSchema } } },
    ...genericErrors,
  },
} as const satisfies ControllerSchema;
