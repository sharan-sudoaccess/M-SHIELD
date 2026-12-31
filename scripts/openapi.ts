import { range } from "../backend/review.ts";
import { transfer } from "../backend/handoff.ts";
import { action, login } from "../backend/mfa.ts";
import { assessment } from "../backend/assessment.ts";
import { writeFileSync } from "node:fs";
import { z } from "zod";
import { fields, newUser, changeUser } from "../backend/models.ts";
const paths: Record<string, Record<string, unknown>> = {};
function op(path: string, method: string, summary: string, body?: z.ZodType) {
  const route = (paths[path] ??= {});
  const schema = body ? z.toJSONSchema(body, { io: "input" }) : null;
  route[method] = {
    summary,
    ...(["/login", "/health"].includes(path) ? { security: [] } : {}),
    ...(path.includes("{id}")
      ? {
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer", minimum: 1 },
            },
          ],
        }
      : {}),
    ...(schema
      ? {
          parameters: [
            ...(path.includes("{id}")
              ? [
                  {
                    name: "id",
                    in: "path",
                    required: true,
                    schema: { type: "integer", minimum: 1 },
                  },
                ]
              : []),
            {
              name: "X-MShield",
              in: "header",
              required: true,
              schema: { type: "string", const: "1" },
            },
          ],
          requestBody: {
            required: true,
            content: { "application/json": { schema } },
          },
        }
      : {}),
    responses: {
      200: {
        description:
          path === "/evidence/{id}" ? "Binary attachment" : "Success",
        ...(path.endsWith(".pdf")
          ? {
              content: {
                "application/pdf": {
                  schema: { type: "string", format: "binary" },
                },
              },
            }
          : {}),
      },
      default: { description: "JSON error with an error message" },
    },
  };
}
op("/health", "get", "Database readiness");
op("/login", "post", "Start a session or request a second factor", login);
op(
  "/mfa",
  "post",
  "Enroll, verify or disable the current account authenticator",
  action,
);
op("/logout", "post", "End session", z.object({}));
op(
  "/password",
  "post",
  "Change password and revoke sessions",
  z.object({ current: z.string(), password: z.string().min(14).max(128) }),
);
op(
  "/workspace",
  "get",
  "Return active records and role-specific workspace data",
);
op("/accounts", "post", "Create account", newUser);
op("/accounts/{id}", "post", "Update account", changeUser);
op(
  "/import",
  "post",
  "Import devices",
  z.object({ format: z.enum(["csv", "json"]), text: z.string().max(250000) }),
);
op(
  "/incidents/{id}",
  "get",
  "Read history, notes and available attachment metadata",
);
op(
  "/incidents/{id}/notes",
  "post",
  "Add note",
  z.object({ body: z.string().min(1).max(4000) }),
);
op(
  "/incidents/{id}/evidence",
  "post",
  "Attach up to 1 MiB",
  z.object({ filename: z.string().min(1).max(120), data: z.base64() }),
);
op("/evidence/{id}", "get", "Download evidence");
for (const [key, schema] of Object.entries(fields)) {
  op("/" + key, "post", "Create record", schema);
  op(
    "/" + key + "/{id}",
    "put",
    "Replace record",
    key === "incidents"
      ? fields.incidents.required({ revision: true })
      : schema,
  );
  op("/" + key + "/{id}", "delete", "Archive record", z.object({}));
}
op(
  "/assessments",
  "post",
  "Preview findings or commit with returned confirmation token",
  assessment,
);
op(
  "/reports/executive.pdf",
  "get",
  "Download aggregate executive summary as PDF",
);
op(
  "/incidents/{id}/handoff",
  "post",
  "Request, approve or cancel an incident handoff",
  transfer,
);
op(
  "/reports/review",
  "post",
  "Export UTC audit events and current control counts",
  range,
);
writeFileSync(
  "docs/openapi.json",
  JSON.stringify(
    {
      openapi: "3.1.0",
      info: {
        title: "M-SHIELD",
        version: "1.0.0-rc.1",
        description:
          "Same-origin browser API. Writes require matching Origin, application/json and X-MShield: 1. Cookie name shown for default internal port.",
      },
      servers: [{ url: "/api" }],
      components: {
        securitySchemes: {
          session: { type: "apiKey", in: "cookie", name: "mshield_3000" },
        },
      },
      security: [{ session: [] }],
      paths,
    },
    null,
    2,
  ) + "\n",
);
