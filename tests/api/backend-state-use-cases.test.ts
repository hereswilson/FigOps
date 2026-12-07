import { describe, expect, it, vi } from "vitest";
import {
  CreatePluginSessionUseCase,
  QueueHandoffSyncUseCase,
  RecordUsageEventUseCase
} from "@figops/api/Application/BackendStateUseCases";
import type { BackendStateRepository } from "@figops/api/Domain/BackendState";

describe("BackendStateUseCases", () => {
  it("keeps plugin session orchestration in Application and persistence behind BackendState ports", async () => {
    const repository = new FakeBackendStateRepository();
    const useCase = new CreatePluginSessionUseCase({
      pluginSessions: repository,
      usageEvents: repository,
      generatedAssets: repository,
      createSessionId: () => "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      createUsageEventId: () => "usage_unused",
      createAssetKey: () => "assets/unused.json",
      now: () => new Date("2026-06-05T12:00:00.000Z")
    });

    await expect(
      useCase.execute({
        figmaUserId: "user-123",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv"
      })
    ).resolves.toEqual({
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      figmaUserId: "user-123",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      licensePlan: "free",
      expiresAt: "2026-06-05T13:00:00.000Z"
    });
    expect(repository.createSession).toHaveBeenCalledTimes(1);
  });

  it("records usage without coupling the use case to D1 details", async () => {
    const repository = new FakeBackendStateRepository();
    repository.seedActiveSession();
    const useCase = new RecordUsageEventUseCase({
      pluginSessions: repository,
      usageEvents: repository,
      generatedAssets: repository,
      createSessionId: () => "session_unused",
      createUsageEventId: () => "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      createAssetKey: () => "assets/unused.json",
      now: () => new Date("2026-06-05T12:00:00.000Z")
    });

    await expect(
      useCase.execute({
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        eventName: "handoff.opened"
      })
    ).resolves.toEqual({
      id: "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      eventName: "handoff.opened",
      occurredAt: "2026-06-05T12:00:00.000Z"
    });
  });

  it("stores generated handoff artifacts only when the request includes one", async () => {
    const repository = new FakeBackendStateRepository();
    repository.seedActiveSession();
    const useCase = new QueueHandoffSyncUseCase({
      pluginSessions: repository,
      usageEvents: repository,
      generatedAssets: repository,
      createSessionId: () => "session_unused",
      createUsageEventId: () => "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      createAssetKey: () => "assets/handoff.json",
      createJobId: () => "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      backendJobs: {
        putBackendJob: vi.fn(async (input) => input),
        getBackendJob: vi.fn(async () => null)
      },
      workQueue: { enqueue: vi.fn(async () => undefined) },
      now: () => new Date("2026-06-05T12:00:00.000Z")
    });

    await expect(
      useCase.execute({
        sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
        operation: "sync",
        generatedArtifact: {
          fileName: "handoff.json",
          contentType: "application/json",
          text: "{\"ok\":true}"
        }
      })
    ).resolves.toEqual({
      status: "queued",
      jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      usageEventId: "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      assetKey: "assets/handoff.json"
    });
    expect(repository.putGeneratedAsset).toHaveBeenCalledTimes(1);
  });
});

class FakeBackendStateRepository implements BackendStateRepository {
  private session: Awaited<ReturnType<BackendStateRepository["getSession"]>> = null;

  seedActiveSession() {
    this.session = {
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      figmaUserId: "user-123",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      licensePlan: "free",
      expiresAt: new Date("2026-06-05T13:00:00.000Z")
    };
  }

  readonly createSession = vi.fn<BackendStateRepository["createSession"]>(async (input) => input);
  readonly getSession = vi.fn<BackendStateRepository["getSession"]>(async () => this.session);
  readonly recordUsage = vi.fn<BackendStateRepository["recordUsage"]>(async (input) => input);
  readonly putGeneratedAsset = vi.fn<BackendStateRepository["putGeneratedAsset"]>(async (input) => ({
    key: input.key,
    contentType: input.contentType
  }));
}
