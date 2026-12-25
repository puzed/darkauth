import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod/v4";
import { genericErrors } from "../../http/openapi-helpers.ts";
import { listVisibleApps } from "../../models/clients.ts";
import { requireSession } from "../../services/sessions.ts";
import type { Context, ControllerSchema } from "../../types.ts";
import { sendJson } from "../../utils/http.ts";

export async function getUserApps(
  context: Context,
  request: IncomingMessage,
  response: ServerResponse
): Promise<void> {
  await requireSession(context, request);
  const apps = await listVisibleApps(context);
  sendJson(response, 200, { apps });
}

const UserDashboardAppSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  url: z.string().optional(),
  logoUrl: z.string().optional(),
  iconMode: z.enum(["letter", "emoji", "upload"]).optional(),
  iconEmoji: z.string().optional(),
  iconLetter: z.string().optional(),
  iconUrl: z.string().optional(),
});

export const schema = {
  method: "GET",
  path: "/apps",
  tags: ["Apps"],
  summary: "List dashboard apps",
  responses: {
    200: {
      description: "Visible applications",
      content: {
        "application/json": {
          schema: z.object({ apps: z.array(UserDashboardAppSchema) }),
        },
      },
    },
    ...genericErrors,
  },
} as const satisfies ControllerSchema;
