import { describe, expect, it, vi } from "vitest";
import { apiRouteBuilders, apiRoutes } from "@figops/contracts";
import {
  createBackendRealtimeUrl,
  createPluginBackendClient
} from "@app/backend/PluginBackendClient";
import { InMemoryBackendStateRepository } from "@figops/api/Infrastructure/InMemoryBackendStateRepository";
import { InMemoryProjectRepository } from "@figops/api/Infrastructure/InMemoryProjectRepository";
import { createApiHandler } from "@figops/api/Presentation/ApiRouter";

describe("plugin backend transport integration", () => {
  it("polls backend job status through shared job routes", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    await backendStateRepository.putBackendJob({
      jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      kind: "provider-webhook",
      status: "queued",
      createdAt: new Date("2026-06-07T12:00:00.000Z"),
      updatedAt: new Date("2026-06-07T12:00:00.000Z")
    });
    const client = createPluginBackendClient({
      authToken: "plugin-api-token",
      baseUrl: "https://api.figops.test",
      fetch: createApiHandler({
        requiredBearerToken: "plugin-api-token",
        projectRepository: new InMemoryProjectRepository(),
        backendStateRepository
      })
    });

    await expect(
      client.getBackendJobStatus("job_01hzzzzzzzzzzzzzzzzzzzzzzz")
    ).resolves.toEqual({
      jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      kind: "provider-webhook",
      status: "queued",
      createdAt: "2026-06-07T12:00:00.000Z",
      updatedAt: "2026-06-07T12:00:00.000Z"
    });
  });

  it("derives safe websocket URLs for live plugin progress", () => {
    expect(
      createBackendRealtimeUrl({
        baseUrl: "https://api.figops.test/",
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz"
      })
    ).toBe(
      "wss://api.figops.test/api/realtime/session?sessionId=session_01hzzzzzzzzzzzzzzzzzzzzzzz&jobId=job_01hzzzzzzzzzzzzzzzzzzzzzzz"
    );

    expect(
      createBackendRealtimeUrl({
        baseUrl: "http://localhost:8787",
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz"
      })
    ).toBe(
      "ws://localhost:8787/api/realtime/session?sessionId=session_01hzzzzzzzzzzzzzzzzzzzzzzz"
    );
  });

  it("uses REST for commands while allowing queue job ids for async progress", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    await backendStateRepository.createSession({
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      figmaUserId: "user-123",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      licensePlan: "free",
      expiresAt: new Date("2027-06-05T13:00:00.000Z")
    });
    const workQueue = {
      enqueue: vi.fn(async () => undefined)
    };
    const client = createPluginBackendClient({
      authToken: "plugin-api-token",
      baseUrl: "https://api.figops.test",
      fetch: createApiHandler({
        requiredBearerToken: "plugin-api-token",
        projectRepository: new InMemoryProjectRepository(),
        backendStateRepository,
        workQueue,
        createJobId: () => "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
        createUsageEventId: () => "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
        now: () => new Date("2026-06-07T12:00:00.000Z")
      })
    });

    await expect(
      client.queueHandoffSync({
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        operation: "sync",
        targetProvider: "github",
        payloadSummary: "Ready for implementation"
      })
    ).resolves.toEqual({
      status: "queued",
      usageEventId: "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz"
    });

    expect(workQueue.enqueue).toHaveBeenCalledTimes(1);
  });

  it("keeps route builders aligned with plugin fetch paths", () => {
    expect(apiRouteBuilders.backendJobStatus("job_123")).toBe("/api/jobs/job_123");
    expect(apiRoutes.handoffSync).toBe("/api/handoff/sync");
  });
});
