import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { apiRoutes } from "@figops/contracts";
import { backendDeepNativeCapabilities } from "@core/platform/BackendDeepNativeCapabilities";

const doc = () => readFileSync("docs/backend-boundary-capability-matrix.md", "utf8");
const backendRoadmap = () => readFileSync("docs/deep-native-with-backend.md", "utf8");

const requiredStatuses = [
  "plugin-local-implemented",
  "backend-route-implemented",
  "backend-scaffold-unconfigured",
  "backend-deployed-required",
  "backend-only-todo"
] as const;

const requiredEvidenceColumns = [
  "Capability",
  "Runtime owner",
  "Current status",
  "Evidence now",
  "Promotion evidence still required",
  "Allowed claim"
] as const;

describe("backend boundary capability matrix", () => {
  it("keeps plugin-local, backend scaffold, deployed backend, and todo capabilities separate", () => {
    const text = doc();

    [
      "Backend Boundary Capability Matrix",
      "Cloudflare Workers",
      "Figma manifest",
      "networkAccess.allowedDomains",
      "figma.clientStorage",
      "Backend scaffold/API exists",
      "Do not claim deployed backend support",
      "Local preview backend client",
      "A local preview can auto-save backend-shaped handoff drafts on one device",
      "It is not shared tenant state"
    ].forEach((term) => {
      expect(text).toContain(term);
    });

    requiredStatuses.forEach((status) => {
      expect(text).toContain(status);
    });

    requiredEvidenceColumns.forEach((column) => {
      expect(text).toContain(column);
    });
  });

  it("lists every shared backend route with current evidence and promotion requirements", () => {
    const text = doc();
    const routeTokens = [
      apiRoutes.health,
      apiRoutes.authStart,
      apiRoutes.authCallback,
      apiRoutes.pluginSession,
      apiRoutes.handoffSync,
      apiRoutes.providerWebhookEvent,
      "/api/jobs/:jobId",
      apiRoutes.realtimeSession,
      apiRoutes.usage,
      apiRoutes.projects
    ];

    routeTokens.forEach((route) => {
      expect(text, `${route} row`).toContain(route);
      expect(text, `${route} test evidence`).toMatch(
        new RegExp(`${escapeRegExp(route)}[\\s\\S]*(tests/api|tests/integration|packages/contracts|apps/api)`)
      );
      expect(text, `${route} promotion evidence`).toMatch(
        new RegExp(
          `${escapeRegExp(route)}[\\s\\S]*(deployment evidence|binding evidence|provider-native|tenant isolation|OAuth)`
        )
      );
    });
  });

  it("records backend-only enterprise capabilities as todo until ports, storage, security, tests, docs, and deployment evidence exist", () => {
    const text = doc();

    backendDeepNativeCapabilities.forEach((capability) => {
      expect(text).toContain(capability);
      expect(text).toMatch(
        new RegExp(`${escapeRegExp(capability)}[\\s\\S]*backend-only-todo[\\s\\S]*tests/provider-adapters/backend-deep-native-rollout`)
      );
    });
  });

  it("does not describe backend-only todos as waiting for the backend scaffold to exist", () => {
    const text = `${doc()}\n${backendRoadmap()}`;

    expect(text).toContain("until the relevant backend capability has ports");
    expect(text).not.toContain("until a backend exists");
    expect(text).not.toContain("there is no backend");
  });
});

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
