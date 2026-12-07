import { describe, expect, it, vi } from "vitest";
import { apiRoutes } from "@figops/contracts";
import apiWorker from "@figops/api/index";
import { createApiHandler } from "@figops/api/Presentation/ApiRouter";
import { InMemoryBackendStateRepository } from "@figops/api/Infrastructure/InMemoryBackendStateRepository";
import { InMemoryProjectRepository } from "@figops/api/Infrastructure/InMemoryProjectRepository";
import { IngestProviderWebhookEventUseCase, QueueHandoffSyncUseCase } from "@figops/api/Application/BackendStateUseCases";
import { BackendStateStorageNotConfiguredError } from "@figops/api/Domain/BackendState";

const token = "test-plugin-token";
const protectedRoutes = [
  ["POST", apiRoutes.pluginSession], ["POST", apiRoutes.usage],
  ["POST", apiRoutes.handoffSync], ["POST", apiRoutes.projects],
  ["GET", `${apiRoutes.backendJobs}/job_test`], ["GET", apiRoutes.realtimeSession]
] as const;

describe("backend audit regressions", () => {
  describe.each(protectedRoutes)("authentication for %s %s", (method, path) => {
    it.each([undefined, "", "  "])("fails closed with unconfigured token %j", async (requiredBearerToken) => {
      const ports = createPorts();
      const handler = createApiHandler({ ...ports, requiredBearerToken });
      const response = await handler(routeRequest(method, path, `Bearer ${token}`));
      expect(response.status).toBe(503);
      await expect(response.json()).resolves.toMatchObject({
        ok: false, error: { code: "internal-error", message: expect.stringContaining("not configured") }
      });
      expectPortsUntouched(ports);
    });

    it.each([undefined, "Bearer wrong-token"])("rejects absent or invalid credentials %j", async (authorization) => {
      const ports = createPorts();
      const handler = createApiHandler({ ...ports, requiredBearerToken: token });
      const request = routeRequest(method, path, authorization);
      const response = await handler(request);
      expect(response.status).toBe(401);
      await expect(response.json()).resolves.toMatchObject({ ok: false, error: { code: "unauthorized" } });
      expect(request.bodyUsed).toBe(false);
      expectPortsUntouched(ports);
    });
  });

  it.each([undefined, "", "  "])("requires a webhook secret even with valid plugin auth (%j)", async (requiredWebhookSecret) => {
    const ports = createPorts();
    const handler = createApiHandler({ ...ports, requiredBearerToken: token, requiredWebhookSecret });
    const response = await handler(routeRequest("POST", apiRoutes.providerWebhookEvent, `Bearer ${token}`));
    expect(response.status).toBe(503);
    expectPortsUntouched(ports);
  });

  it.each([undefined, "wrong-secret"])("rejects unauthenticated webhook intake (%j)", async (secret) => {
    const ports = createPorts();
    const handler = createApiHandler({ ...ports, requiredWebhookSecret: "test-webhook-secret" });
    const request = routeRequest("POST", apiRoutes.providerWebhookEvent, `Bearer ${token}`);
    if (secret) request.headers.set("x-figops-webhook-secret", secret);
    expect((await handler(request)).status).toBe(401);
    expectPortsUntouched(ports);
  });

  it.each([undefined, "1"])("cancels oversized streams without trusting content-length %j", async (contentLength) => {
    const ports = createPorts();
    const cancel = vi.fn();
    let pulls = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(new TextEncoder().encode("x".repeat(8)));
        if (pulls === 20) controller.close();
      }, cancel
    }, { highWaterMark: 0 });
    const request = streamingRequest(stream);
    if (contentLength) request.headers.set("content-length", contentLength);
    const text = vi.spyOn(request, "text");
    const handler = createApiHandler({ ...ports, requiredBearerToken: token, maxRequestBodyBytes: 16 });
    expect((await handler(request)).status).toBe(413);
    expect(pulls).toBe(3);
    expect(cancel).toHaveBeenCalledOnce();
    expect(text).not.toHaveBeenCalled();
    expectPortsUntouched(ports);
  });

  it("rejects an oversized declared body before pulling it", async () => {
    const pull = vi.fn();
    const request = streamingRequest(new ReadableStream<Uint8Array>({ pull }, { highWaterMark: 0 }));
    request.headers.set("content-length", "17");
    const handler = createApiHandler({ ...createPorts(), requiredBearerToken: token, maxRequestBodyBytes: 16 });
    expect((await handler(request)).status).toBe(413);
    expect(pull).not.toHaveBeenCalled();
  });

  it("accepts exactly the byte cap and decodes UTF-8 split across chunks", async () => {
    const body = new TextEncoder().encode(JSON.stringify({ name: "Design \u00e9", figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv" }));
    const split = body.indexOf(0xc3) + 1;
    const stream = new ReadableStream<Uint8Array>({ start(controller) {
      controller.enqueue(body.slice(0, split));
      controller.enqueue(body.slice(split));
      controller.close();
    } });
    const handler = createApiHandler({ ...createPorts(), requiredBearerToken: token, maxRequestBodyBytes: body.byteLength });
    const response = await handler(streamingRequest(stream));
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({ ok: true, data: { name: "Design \u00e9" } });
  });

  it("counts bytes rather than decoded characters", async () => {
    const ports = createPorts();
    const body = JSON.stringify({ name: "\u00e9".repeat(10), figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv" });
    const handler = createApiHandler({ ...ports, requiredBearerToken: token, maxRequestBodyBytes: body.length });
    const request = routeRequest("POST", apiRoutes.projects, `Bearer ${token}`, body);
    expect((await handler(request)).status).toBe(413);
    expectPortsUntouched(ports);
  });

  it("returns safe JSON errors when body streaming fails", async () => {
    const handler = createApiHandler({ ...createPorts(), requiredBearerToken: token });
    const response = await handler(streamingRequest(new ReadableStream<Uint8Array>({
      start(controller) { controller.error(new Error("secret upstream detail")); }
    })));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ ok: false, error: { code: "invalid-json" } });
  });

  it("retains the Worker rate limiter across requests and fresh environment objects", async () => {
    const request = () => {
      const value = routeRequest("POST", apiRoutes.pluginSession, `Bearer ${token}`);
      value.headers.set("cf-connecting-ip", "203.0.113.214");
      return value;
    };
    for (let index = 0; index < 120; index += 1) {
      expect((await apiWorker.fetch(request(), { FIGOPS_PLUGIN_API_TOKEN: token })).status).toBe(400);
    }
    const response = await apiWorker.fetch(request(), { FIGOPS_PLUGIN_API_TOKEN: token });
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  describe.each(["handoff", "webhook"] as const)("%s queue requirements", (kind) => {
    it.each(["both", "queue", "jobs"] as const)("fails before writing when %s bindings are missing", async (missing) => {
      const repository = new InMemoryBackendStateRepository();
      await repository.createSession({
        sessionId: "session_test", figmaUserId: "user-test", figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
        licensePlan: "free", expiresAt: new Date("2026-06-05T13:00:00Z")
      });
      const recordUsage = vi.spyOn(repository, "recordUsage");
      const putAsset = vi.spyOn(repository, "putGeneratedAsset");
      const putJob = vi.spyOn(repository, "putBackendJob");
      const enqueue = vi.fn(async () => undefined);
      const dependencies = {
        pluginSessions: repository, usageEvents: repository, generatedAssets: repository,
        createSessionId: () => "session_test", createUsageEventId: () => "usage_test",
        createAssetKey: () => "assets/test.json", now: () => new Date("2026-06-05T12:00:00Z"),
        backendJobs: missing === "both" || missing === "jobs" ? undefined : repository,
        workQueue: missing === "both" || missing === "queue" ? undefined : { enqueue }
      };
      const result = kind === "handoff"
        ? new QueueHandoffSyncUseCase(dependencies).execute({
          sessionId: "session_test", operation: "sync",
          generatedArtifact: { fileName: "test.json", contentType: "application/json", text: "{}" }
        })
        : new IngestProviderWebhookEventUseCase(dependencies).execute({
          provider: "github", eventType: "pull_request.closed", payload: {}
        });
      await expect(result).rejects.toBeInstanceOf(BackendStateStorageNotConfiguredError);
      expect(recordUsage).not.toHaveBeenCalled();
      expect(putAsset).not.toHaveBeenCalled();
      expect(putJob).not.toHaveBeenCalled();
      expect(enqueue).not.toHaveBeenCalled();
    });
  });

  it.each([apiRoutes.handoffSync, apiRoutes.providerWebhookEvent])("returns unavailable instead of queued without a work queue on %s", async (path) => {
    const ports = createPorts();
    const handler = createApiHandler({
      ...ports, requiredBearerToken: token, requiredWebhookSecret: "test-webhook-secret",
      workQueue: undefined
    });
    const body = path === apiRoutes.handoffSync
      ? { sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz", operation: "sync" }
      : { provider: "github", eventType: "pull_request.closed", payload: {} };
    const request = routeRequest("POST", path, `Bearer ${token}`, JSON.stringify(body));
    request.headers.set("x-figops-webhook-secret", "test-webhook-secret");

    const response = await handler(request);
    expect(response.status).toBe(501);
    await expect(response.json()).resolves.toMatchObject({ ok: false, error: { code: "storage-not-configured" } });
    expectPortsUntouched(ports);
  });
});

const createPorts = () => {
  const projectRepository = new InMemoryProjectRepository();
  const backendStateRepository = new InMemoryBackendStateRepository();
  vi.spyOn(projectRepository, "create");
  vi.spyOn(backendStateRepository, "createSession");
  vi.spyOn(backendStateRepository, "getSession");
  vi.spyOn(backendStateRepository, "recordUsage");
  vi.spyOn(backendStateRepository, "putGeneratedAsset");
  vi.spyOn(backendStateRepository, "putBackendJob");
  vi.spyOn(backendStateRepository, "getBackendJob");
  return { projectRepository, backendStateRepository,
    workQueue: { enqueue: vi.fn(async () => undefined) },
    realtimeHub: { connect: vi.fn(async () => new Response(null, { status: 204 })) }
  };
};

const expectPortsUntouched = (ports: ReturnType<typeof createPorts>) => {
  expect(ports.projectRepository.create).not.toHaveBeenCalled();
  expect(ports.backendStateRepository.createSession).not.toHaveBeenCalled();
  expect(ports.backendStateRepository.getSession).not.toHaveBeenCalled();
  expect(ports.backendStateRepository.recordUsage).not.toHaveBeenCalled();
  expect(ports.backendStateRepository.putGeneratedAsset).not.toHaveBeenCalled();
  expect(ports.backendStateRepository.putBackendJob).not.toHaveBeenCalled();
  expect(ports.backendStateRepository.getBackendJob).not.toHaveBeenCalled();
  expect(ports.workQueue.enqueue).not.toHaveBeenCalled();
  expect(ports.realtimeHub.connect).not.toHaveBeenCalled();
};

const routeRequest = (method: string, path: string, authorization?: string, body = "{}") => new Request(`https://api.figops.test${path}`, {
  method, ...(method === "POST" ? { body } : {}),
  headers: { "content-type": "application/json", ...(authorization ? { authorization } : {}) }
});

const streamingRequest = (body: ReadableStream<Uint8Array>) => new Request(`https://api.figops.test${apiRoutes.projects}`, {
  method: "POST", body, duplex: "half",
  headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }
} as RequestInit);
