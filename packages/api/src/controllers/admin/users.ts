import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod/v4";
import { ForbiddenError } from "../../errors.ts";
import { genericErrors } from "../../http/openapi-helpers.ts";
import type { Context, ControllerSchema } from "../../types.ts";
import {
  listPageOpenApiQuerySchema,
  listPageQuerySchema,
  listSearchQuerySchema,
} from "./listQueryBounds.ts";

export const UserSchema = z.object({
  sub: z.string(),
  email: z.string().email().nullable().optional(),
  name: z.string().nullable().optional(),
  createdAt: z.date().or(z.string()),
  lastActivityAt: z.date().or(z.string()).nullable().optional(),
  emailVerifiedAt: z.date().or(z.string()).nullable().optional(),
  passwordResetRequired: z.boolean().optional(),
  organizationRoles: z
    .array(
      z.object({
        organizationId: z.string().uuid(),
        organizationSlug: z.string(),
        roleKeys: z.array(z.string()),
      })
    )
    .optional(),
});
const PaginationSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
  hasNext: z.boolean(),
  hasPrev: z.boolean(),
});
export const UsersListResponseSchema = z.object({
  users: z.array(UserSchema),
  pagination: PaginationSchema,
});

import { listUsers } from "../../models/users.ts";
import { requireSession } from "../../services/sessions.ts";
import { sendJsonValidated } from "../../utils/http.ts";

export async function getUsers(
  context: Context,
  request: IncomingMessage,
  response: ServerResponse,
  ..._params: string[]
): Promise<void> {
  const sessionData = await requireSession(context, request, true);
  if (!sessionData.adminRole) {
    throw new ForbiddenError("Admin access required");
  }

  const url = new URL(request.url || "", `http://${request.headers.host}`);
  const Query = z.object({
    page: listPageQuerySchema.default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
    search: listSearchQuerySchema,
    sortBy: z.enum(["createdAt", "email", "name", "sub", "lastActivityAt"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  });
  const parsed = Query.parse(Object.fromEntries(url.searchParams));
  const responseData = await listUsers(context, parsed);

  sendJsonValidated(response, 200, responseData, UsersListResponseSchema);
}

export const schema = {
  method: "GET",
  path: "/admin/users",
  tags: ["Users"],
  summary: "List users",
  query: z.object({
    page: listPageOpenApiQuerySchema,
    limit: z.number().int().positive().optional(),
    search: listSearchQuerySchema,
    sortBy: z.enum(["createdAt", "email", "name", "sub", "lastActivityAt"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }),
  responses: {
    200: {
      description: "OK",
      content: { "application/json": { schema: UsersListResponseSchema } },
    },
    ...genericErrors,
  },
} as const satisfies ControllerSchema;
