import { describe, expect, it, vi } from "vitest";
import { apiRouteBuilders, apiRoutes } from "@figops/contracts";
import { InMemoryBackendStateRepository } from "@figops/api/Infrastructure/InMemoryBackendStateRepository";
import { InMemoryProjectRepository } from "@figops/api/Infrastructure/InMemoryProjectRepository";
import { createApiHandler } from "@figops/api/Presentation/ApiRouter";

describe("backend transport router", () => {
  it("queues handoff sync jobs when a Cloudflare-style queue port is configured", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    const workQueue = {
      enqueue: vi.fn(async () => undefined)
    };
    await seedSession(backendStateRepository);
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      workQueue,
      createJobId: () => "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      createUsageEventId: () => "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      now: () => new Date("2026-06-07T12:00:00.000Z")
    });

    const response = await handleRequest(
      jsonRequest(apiRoutes.handoffSync, {
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        operation: "sync",
        targetProvider: "azure-devops",
        payloadSummary: "Ready for review"
      })
    );

    expect(response.status).toBe(202);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: {
        status: "queued",
        usageEventId: "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
        jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz"
      }
    });
    expect(workQueue.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
        kind: "handoff-sync"
      })
    );
    await expect(backendStateRepository.getBackendJob("job_01hzzzzzzzzzzzzzzzzzzzzzzz")).resolves.toMatchObject({
      status: "queued",
      kind: "handoff-sync"
    });
  });

  it("ingests provider webhooks with a provider-specific secret and queues backend work", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    const workQueue = {
      enqueue: vi.fn(async () => undefined)
    };
    const handleRequest = createApiHandler({
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      workQueue,
      requiredWebhookSecret: "provider-webhook-secret",
      requiredBearerToken: "plugin-api-token",
      createJobId: () => "job_01hyyyyyyyyyyyyyyyyyyyyyyy",
      now: () => new Date("2026-06-07T12:00:00.000Z")
    });

    const rejected = await handleRequest(
      jsonRequest(apiRoutes.providerWebhookEvent, {
        provider: "github",
        eventType: "pull_request.closed",
        payload: { action: "closed" }
      })
    );
    const accepted = await handleRequest(
      jsonRequest(
        apiRoutes.providerWebhookEvent,
        {
          provider: "github",
          eventType: "pull_request.closed",
          externalId: "pr-442",
          payload: { action: "closed" }
        },
        {
          "x-figops-webhook-secret": "provider-webhook-secret"
        }
      )
    );

    expect(rejected.status).toBe(401);
    expect(accepted.status).toBe(202);
    await expect(accepted.json()).resolves.toEqual({
      ok: true,
      data: {
        status: "queued",
        jobId: "job_01hyyyyyyyyyyyyyyyyyyyyyyy"
      }
    });
    expect(workQueue.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: "job_01hyyyyyyyyyyyyyyyyyyyyyyy",
        kind: "provider-webhook",
        payload: expect.objectContaining({
          provider: "github",
          eventType: "pull_request.closed"
        })
      })
    );
  });

  it("returns queue job status for plugin polling fallback", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    await backendStateRepository.putBackendJob({
      jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      kind: "handoff-sync",
      status: "running",
      createdAt: new Date("2026-06-07T12:00:00.000Z"),
      updatedAt: new Date("2026-06-07T12:00:01.000Z")
    });
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository
    });

    const response = await handleRequest(
      new Request(
        `https://api.figops.test${apiRouteBuilders.backendJobStatus(
          "job_01hzzzzzzzzzzzzzzzzzzzzzzz"
        )}`,
        { headers: { authorization: "Bearer plugin-api-token" } }
      )
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: {
        jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
        kind: "handoff-sync",
        status: "running",
        createdAt: "2026-06-07T12:00:00.000Z",
        updatedAt: "2026-06-07T12:00:01.000Z"
      }
    });
  });

  it("delegates realtime session upgrades to a dedicated hub port", async () => {
    const realtimeHub = {
      connect: vi.fn(async () => new Response(null, { status: 204 }))
    };
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository: new InMemoryBackendStateRepository(),
      realtimeHub
    });

    const response = await handleRequest(
      new Request(
        `https://api.figops.test${apiRoutes.realtimeSession}?sessionId=session_01hzzzzzzzzzzzzzzzzzzzzzzz&jobId=job_01hzzzzzzzzzzzzzzzzzzzzzzz`,
        {
          headers: {
            authorization: "Bearer plugin-api-token",
            Upgrade: "websocket"
          }
        }
      )
    );

    expect(response.status).toBe(204);
    expect(realtimeHub.connect).toHaveBeenCalledWith(
      expect.objectContaining({
        jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz"
      })
    );
  });
});

const jsonRequest = (path: string, body: unknown, headers: HeadersInit = {}): Request =>
  new Request(`https://api.figops.test${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer plugin-api-token",
      ...headers
    },
    body: JSON.stringify(body)
  });

const seedSession = (repository: InMemoryBackendStateRepository) =>
  repository.createSession({
    sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
    figmaUserId: "user-123",
    figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
    licensePlan: "free",
    expiresAt: new Date("2027-06-05T13:00:00.000Z")
  });
