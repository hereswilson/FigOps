import { describe, expect, it, vi } from "vitest";
import { apiRoutes } from "@figops/contracts";
import { InMemoryProjectRepository } from "@figops/api/Infrastructure/InMemoryProjectRepository";
import { InMemoryBackendStateRepository } from "@figops/api/Infrastructure/InMemoryBackendStateRepository";
import { UnconfiguredProjectRepository } from "@figops/api/Infrastructure/UnconfiguredProjectRepository";
import { createApiHandler } from "@figops/api/Presentation/ApiRouter";

describe("FigOps API Worker router", () => {
  it("returns a no-store health response", async () => {
    const handleRequest = createApiHandler({
      projectRepository: new InMemoryProjectRepository(),
    });

    const response = await handleRequest(new Request(`https://api.figops.test${apiRoutes.health}`));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: {
        service: "figops-api",
        status: "ok",
      },
    });
  });

  it("handles CORS preflight without touching application ports", async () => {
    const repository = new InMemoryProjectRepository();
    const createSpy = vi.spyOn(repository, "create");
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: repository,
      allowedCorsOrigins: ["null"]
    });

    const response = await handleRequest(
      new Request(`https://api.figops.test${apiRoutes.projects}`, {
        method: "OPTIONS",
        headers: {
          origin: "null",
        },
      })
    );

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("null");
    expect(response.headers.get("access-control-allow-methods")).toContain("POST");
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("rejects disallowed CORS origins before touching application ports", async () => {
    const repository = new InMemoryProjectRepository();
    const createSpy = vi.spyOn(repository, "create");
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: repository,
      allowedCorsOrigins: ["null"]
    });

    const response = await handleRequest(
      new Request(`https://api.figops.test${apiRoutes.projects}`, {
        method: "OPTIONS",
        headers: {
          origin: "https://evil.example"
        }
      })
    );

    expect(response.status).toBe(403);
    expect(createSpy).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "forbidden" }
    });
  });

  it("keeps OAuth endpoints explicit until provider secrets are configured", async () => {
    const handleRequest = createApiHandler({
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository: new InMemoryBackendStateRepository(),
    });

    const startResponse = await handleRequest(
      new Request(`https://api.figops.test${apiRoutes.authStart}?provider=figma`)
    );
    const callbackResponse = await handleRequest(
      new Request(`https://api.figops.test${apiRoutes.authCallback}?code=abc&state=xyz`)
    );

    expect(startResponse.status).toBe(501);
    await expect(startResponse.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "oauth-not-configured" },
    });
    expect(callbackResponse.status).toBe(501);
  });

  it("creates plugin sessions through the backend state port", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      createSessionId: () => "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      now: () => new Date("2026-06-05T12:00:00.000Z"),
    });

    const response = await handleRequest(
      jsonRequest(apiRoutes.pluginSession, {
        figmaUserId: "user-123",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
        pluginVersion: "0.1.0",
      })
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: {
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        figmaUserId: "user-123",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
        licensePlan: "free",
        expiresAt: "2026-06-05T13:00:00.000Z",
      },
    });
    expect(backendStateRepository.sessions).toHaveLength(1);
  });

  it("records usage events through the D1-backed port shape", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    await seedSession(backendStateRepository);
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      createUsageEventId: () => "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      now: () => new Date("2026-06-05T12:00:00.000Z"),
    });

    const response = await handleRequest(
      jsonRequest(apiRoutes.usage, {
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        eventName: "handoff.opened",
      })
    );

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: {
        id: "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        eventName: "handoff.opened",
        occurredAt: "2026-06-05T12:00:00.000Z",
      },
    });
  });

  it("rejects usage events for missing or expired plugin sessions", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    const recordUsage = vi.spyOn(backendStateRepository, "recordUsage");
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      now: () => new Date("2026-06-05T12:00:00.000Z")
    });

    const missingResponse = await handleRequest(
      jsonRequest(apiRoutes.usage, {
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        eventName: "handoff.opened"
      })
    );
    await backendStateRepository.createSession({
      sessionId: "session_01hyyyyyyyyyyyyyyyyyyyyyyy",
      figmaUserId: "user-123",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      licensePlan: "free",
      expiresAt: new Date("2026-06-05T11:59:59.000Z")
    });
    const expiredResponse = await handleRequest(
      jsonRequest(apiRoutes.usage, {
        sessionId: "session_01hyyyyyyyyyyyyyyyyyyyyyyy",
        eventName: "handoff.opened"
      })
    );

    expect(missingResponse.status).toBe(401);
    expect(expiredResponse.status).toBe(401);
    expect(recordUsage).not.toHaveBeenCalled();
    await expect(missingResponse.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "invalid-session" }
    });
  });

  it("requires bearer auth for mutating routes when configured", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    await seedSession(backendStateRepository);
    const handleRequest = createApiHandler({
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      requiredBearerToken: "plugin-api-token"
    });

    const rejected = await handleRequest(
      jsonRequest(apiRoutes.usage, {
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        eventName: "handoff.opened"
      }, { authorization: "" })
    );
    const accepted = await handleRequest(
      jsonRequest(
        apiRoutes.usage,
        {
          sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
          eventName: "handoff.opened"
        },
        { authorization: "Bearer plugin-api-token" }
      )
    );

    expect(rejected.status).toBe(401);
    await expect(rejected.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "unauthorized" }
    });
    expect(accepted.status).toBe(202);
  });

  it("queues handoff sync and writes generated artifacts through R2 when provided", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    await seedSession(backendStateRepository);
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      workQueue: { enqueue: vi.fn(async () => undefined) },
      createJobId: () => "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      createUsageEventId: () => "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      createAssetKey: () => "assets/handoff.json",
      now: () => new Date("2026-06-05T12:00:00.000Z"),
    });

    const response = await handleRequest(
      jsonRequest(apiRoutes.handoffSync, {
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        operation: "sync",
        targetProvider: "azure-devops",
        payloadSummary: "Ready for review",
        generatedArtifact: {
          fileName: "handoff.json",
          contentType: "application/json",
          text: "{\"ok\":true}",
        },
      })
    );

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: {
        status: "queued",
        jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
        usageEventId: "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
        assetKey: "assets/handoff.json",
      },
    });
    expect(backendStateRepository.assets).toHaveLength(1);
  });

  it("validates project creation requests before calling the repository", async () => {
    const repository = new InMemoryProjectRepository();
    const createSpy = vi.spyOn(repository, "create");
    const handleRequest = createApiHandler({ projectRepository: repository, requiredBearerToken: "plugin-api-token" });

    const response = await handleRequest(
      jsonRequest(apiRoutes.projects, {
        name: "",
        figmaFileKey: "not a figma key!",
      })
    );

    expect(response.status).toBe(400);
    expect(createSpy).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: {
        code: "validation-failed",
      },
    });
  });

  it("creates projects through an injected application port", async () => {
    const repository = new InMemoryProjectRepository();
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: repository,
      createId: () => "project_01hzzzzzzzzzzzzzzzzzzzzzzz",
      now: () => new Date("2026-06-05T12:00:00.000Z"),
    });

    const response = await handleRequest(
      jsonRequest(apiRoutes.projects, {
        name: "Checkout redesign",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      })
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: {
        id: "project_01hzzzzzzzzzzzzzzzzzzzzzzz",
        name: "Checkout redesign",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
        createdAt: "2026-06-05T12:00:00.000Z",
      },
    });
    expect(repository.projects).toHaveLength(1);
  });

  it("keeps storage-unconfigured failures explicit for the backend scaffold", async () => {
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new UnconfiguredProjectRepository(),
      createId: () => "project_01hzzzzzzzzzzzzzzzzzzzzzzz",
    });

    const response = await handleRequest(
      jsonRequest(apiRoutes.projects, {
        name: "Checkout redesign",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      })
    );

    expect(response.status).toBe(501);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: {
        code: "storage-not-configured",
      },
    });
  });
});

const jsonRequest = (path: string, body: unknown, headers: HeadersInit = {}): Request =>
  new Request(`https://api.figops.test${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer plugin-api-token",
      ...headers,
    },
    body: JSON.stringify(body),
  });

const seedSession = (repository: InMemoryBackendStateRepository) =>
  repository.createSession({
    sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
    figmaUserId: "user-123",
    figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
    licensePlan: "free",
    expiresAt: new Date("2027-06-05T13:00:00.000Z")
  });
