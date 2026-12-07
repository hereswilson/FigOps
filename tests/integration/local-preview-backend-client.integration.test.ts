import { describe, expect, it, vi } from "vitest";
import type { HandoffSyncResponse } from "@figops/contracts";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import {
  createLocalPreviewBackendClient,
  LOCAL_PREVIEW_BACKEND_STORAGE_KEY
} from "@app/backend/LocalPreviewBackendClient";

describe("LocalPreviewBackendClient", () => {
  it("preserves concurrent sessions, usage, jobs, and assets across client instances", async () => {
    const storage = new InMemoryStorageProvider();
    let nextId = 0;
    const options = {
      storage,
      createId: (kind: string) => `${kind}_${String(++nextId).padStart(16, "0")}`,
      now: () => new Date("2026-06-27T12:00:00.000Z")
    };
    const clients = [createLocalPreviewBackendClient(options), createLocalPreviewBackendClient(options)];
    const sessions = await Promise.all(clients.map((client) => client.createPluginSession({
      figmaFileKey: "file_abcdefghijkl", figmaUserId: "user_123", pluginVersion: "1.2.3"
    })));
    const jobs = await Promise.all(clients.flatMap((client, index) => [
      client.recordUsageEvent({ eventName: "handoff.opened", sessionId: sessions[index].sessionId }),
      client.queueHandoffSync({
        sessionId: sessions[index].sessionId,
        operation: "generate",
        generatedArtifact: { contentType: "text/markdown", fileName: "handoff.md", text: "Preview" }
      })
    ]));

    expect(await storage.get(LOCAL_PREVIEW_BACKEND_STORAGE_KEY)).toMatchObject({
      sessions: expect.arrayContaining(sessions),
      assets: [expect.any(Object), expect.any(Object)],
      jobs: [expect.any(Object), expect.any(Object)],
      usageEvents: Array.from({ length: 4 }, () => expect.any(Object))
    });
    const reopened = createLocalPreviewBackendClient(options);
    const syncJobs = jobs.filter((result): result is HandoffSyncResponse => "jobId" in result);
    for (const result of syncJobs) {
      await expect(reopened.getBackendJobStatus(result.jobId!)).resolves.toMatchObject({ status: "succeeded" });
    }
  });

  it("does not poison subsequent writes after a storage failure", async () => {
    const storage = new InMemoryStorageProvider();
    vi.spyOn(storage, "set").mockRejectedValueOnce(new Error("Storage unavailable"));
    let id = 0;
    const client = createLocalPreviewBackendClient({
      storage, createId: (kind) => `${kind}_${String(++id).padStart(16, "0")}`
    });
    const request = { figmaFileKey: "file_abcdefghijkl", figmaUserId: "user_123", pluginVersion: "1.2.3" };
    await expect(client.createPluginSession(request)).rejects.toThrow("Storage unavailable");
    const saved = await client.createPluginSession(request);
    expect(await storage.get(LOCAL_PREVIEW_BACKEND_STORAGE_KEY)).toMatchObject({ sessions: [saved] });
  });

  it("honors configured retention above the default on reads and subsequent writes", async () => {
    const storage = new InMemoryStorageProvider();
    let id = 0;
    const client = createLocalPreviewBackendClient({
      storage, maxSessions: 30,
      createId: (kind) => `${kind}_${String(++id).padStart(16, "0")}`
    });
    const sessions = [];
    for (let index = 0; index < 25; index += 1) {
      sessions.push(await client.createPluginSession({ figmaFileKey: "file_abcdefghijkl", figmaUserId: "user_123", pluginVersion: "1.2.3" }));
    }
    await expect(client.recordUsageEvent({ sessionId: sessions[0].sessionId, eventName: "handoff.opened" })).resolves.toMatchObject({ sessionId: sessions[0].sessionId });
    expect(await storage.get(LOCAL_PREVIEW_BACKEND_STORAGE_KEY)).toMatchObject({ sessions });
  });

  it("mocks backend session, usage, artifact, and job persistence through local storage", async () => {
    const storage = new InMemoryStorageProvider();
    const ids = createIdSequence({
      asset: "asset_abcdefghijkl",
      job: "job_abcdefghijkl",
      session: "session_abcdefghijkl",
      usage: "usage_abcdefghijkl"
    });
    const firstClient = createLocalPreviewBackendClient({
      createId: ids,
      now: () => new Date("2026-06-27T12:00:00.000Z"),
      storage
    });

    const session = await firstClient.createPluginSession({
      figmaFileKey: "file_abcdefghijkl",
      figmaUserId: "user_123",
      pluginVersion: "1.2.3"
    });
    const usage = await firstClient.recordUsageEvent({
      eventName: "handoff.opened",
      sessionId: session.sessionId
    });
    const sync = await firstClient.queueHandoffSync({
      generatedArtifact: {
        contentType: "text/markdown",
        fileName: "handoff.md",
        text: "Authorization: Bearer secret-token\nhttps://example.test/callback?token=secret"
      },
      operation: "generate",
      payloadSummary: "token=summary-secret",
      sessionId: session.sessionId,
      targetProvider: "github"
    });

    const secondClient = createLocalPreviewBackendClient({
      createId: ids,
      now: () => new Date("2026-06-27T12:01:00.000Z"),
      storage
    });

    await expect(secondClient.getBackendJobStatus(sync.jobId ?? "")).resolves.toMatchObject({
      jobId: "job_abcdefghijkl",
      kind: "handoff-sync",
      status: "succeeded"
    });
    expect(usage).toMatchObject({
      eventName: "handoff.opened",
      id: "usage_abcdefghijkl",
      sessionId: "session_abcdefghijkl"
    });
    expect(sync).toMatchObject({
      assetKey: "preview-assets/asset_abcdefghijkl-handoff.md",
      jobId: "job_abcdefghijkl",
      status: "queued",
      usageEventId: expect.stringMatching(/^usage_/)
    });
    expect(JSON.stringify(await storage.get(LOCAL_PREVIEW_BACKEND_STORAGE_KEY))).not.toContain(
      "secret-token"
    );
    expect(JSON.stringify(await storage.get(LOCAL_PREVIEW_BACKEND_STORAGE_KEY))).not.toContain(
      "summary-secret"
    );
  });

  it("fails clearly for invalid preview sessions and corrupt local state", async () => {
    const storage = new InMemoryStorageProvider();
    await storage.set(LOCAL_PREVIEW_BACKEND_STORAGE_KEY, "corrupt");
    const client = createLocalPreviewBackendClient({
      createId: createIdSequence({
        asset: "asset_abcdefghijkl",
        job: "job_abcdefghijkl",
        session: "session_abcdefghijkl",
        usage: "usage_abcdefghijkl"
      }),
      now: () => new Date("2026-06-27T12:00:00.000Z"),
      storage
    });

    await expect(
      client.recordUsageEvent({
        eventName: "handoff.opened",
        sessionId: "session_missing12345"
      })
    ).rejects.toThrow("Plugin session is missing, expired, or invalid.");
    await expect(client.getBackendJobStatus("job_missing12345")).rejects.toThrow(
      "Preview backend job was not found."
    );
  });
});

const createIdSequence = (ids: Record<string, string>) => (kind: string): string => ids[kind];
