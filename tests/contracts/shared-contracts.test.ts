import { describe, expect, it } from "vitest";
import {
  apiRoutes,
  billingPlanNames,
  createValibotRuntimeSchema,
  handoffSyncRequestSchema,
  parsePluginSessionRequest,
  createProjectRequestSchema,
  parseCreateProjectRequest,
  usageEventRequestSchema
} from "@figops/contracts";
import * as v from "valibot";

describe("shared contracts package", () => {
  it("keeps API route constants stable for plugin/backend callers", () => {
    expect(apiRoutes.health).toBe("/api/health");
    expect(apiRoutes.authStart).toBe("/api/auth/start");
    expect(apiRoutes.authCallback).toBe("/api/auth/callback");
    expect(apiRoutes.pluginSession).toBe("/api/plugin/session");
    expect(apiRoutes.handoffSync).toBe("/api/handoff/sync");
    expect(apiRoutes.usage).toBe("/api/usage");
    expect(apiRoutes.projects).toBe("/v1/projects");
    expect(billingPlanNames).toEqual(["free", "team", "enterprise"]);
  });

  it("validates CreateProjectRequest at runtime", () => {
    const result = parseCreateProjectRequest({
      name: "Checkout redesign",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
    });

    expect(result).toEqual({
      ok: true,
      value: {
        name: "Checkout redesign",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      },
    });
  });

  it("rejects malformed CreateProjectRequest values with field-level issues", () => {
    const result = createProjectRequestSchema.parse({
      name: "",
      figmaFileKey: "javascript:alert(1)",
      extra: "ignored",
    });

    expect(result).toMatchObject({
      ok: false,
      issues: [
        { path: "name", code: "required" },
        { path: "figmaFileKey", code: "format" },
      ],
    });
  });

  it("validates plugin session requests without backend-only dependencies", () => {
    expect(
      parsePluginSessionRequest({
        figmaUserId: "user-123",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
        pluginVersion: "0.1.0"
      })
    ).toMatchObject({
      ok: true,
      value: {
        figmaUserId: "user-123",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
        pluginVersion: "0.1.0"
      }
    });
  });

  it("validates usage and handoff sync payloads for backend/plugin boundary safety", () => {
    expect(
      usageEventRequestSchema.parse({
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        eventName: "handoff.opened"
      })
    ).toMatchObject({ ok: true });

    expect(
      handoffSyncRequestSchema.parse({
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        operation: "sync",
        targetProvider: "azure-devops",
        payloadSummary: "Ready for review",
        generatedArtifact: {
          fileName: "handoff.json",
          contentType: "application/json",
          text: "{\"ok\":true}"
        }
      })
    ).toMatchObject({ ok: true });
  });

  it("adapts Valibot schemas to the shared RuntimeSchema contract", () => {
    const schema = createValibotRuntimeSchema(
      v.object({
        name: v.pipe(v.string(), v.trim(), v.nonEmpty("Name is required.")),
        mode: v.optional(v.picklist(["plugin", "backend"]))
      }),
      {
        name: "required"
      }
    );

    expect(schema.parse({ name: "  FigOps  ", mode: "plugin", extra: "ignored" })).toEqual({
      ok: true,
      value: {
        name: "FigOps",
        mode: "plugin"
      }
    });

    expect(schema.parse({ name: "" })).toMatchObject({
      ok: false,
      issues: [{ path: "name", code: "required" }]
    });
  });
});
