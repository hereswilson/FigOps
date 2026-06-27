import { describe, expect, it, vi } from "vitest";
import {
  CloudflareBackendJobStatusRepository,
  CloudflareGeneratedAssetRepository,
  CloudflarePluginSessionRepository,
  CloudflareUsageEventRepository
} from "@figops/api/Infrastructure/CloudflareBackendStorage";
import { CloudflareBackendWorkQueue } from "@figops/api/Infrastructure/CloudflareBackendWorkQueue";

describe("Cloudflare backend storage adapters", () => {
  it("stores plugin sessions in KV with an explicit TTL", async () => {
    const kv = {
      get: vi.fn(async () => null),
      put: vi.fn(async () => undefined)
    };
    const repository = new CloudflarePluginSessionRepository(kv, {
      sessionTtlSeconds: 3600
    });

    const session = await repository.createSession({
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      figmaUserId: "user-123",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      licensePlan: "free",
      expiresAt: new Date("2026-06-05T13:00:00.000Z")
    });

    expect(session.sessionId).toBe("session_01hzzzzzzzzzzzzzzzzzzzzzzz");
    expect(kv.put).toHaveBeenCalledWith(
      "plugin-session:session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      expect.stringContaining('"figmaUserId":"user-123"'),
      { expirationTtl: 3600 }
    );
  });

  it("reads plugin sessions from KV and ignores malformed session records", async () => {
    const kv = {
      get: vi.fn(async () =>
        JSON.stringify({
          sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
          figmaUserId: "user-123",
          figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
          licensePlan: "free",
          expiresAt: "2026-06-05T13:00:00.000Z"
        })
      ),
      put: vi.fn(async () => undefined)
    };
    const repository = new CloudflarePluginSessionRepository(kv, {
      sessionTtlSeconds: 3600
    });

    await expect(
      repository.getSession("session_01hzzzzzzzzzzzzzzzzzzzzzzz")
    ).resolves.toMatchObject({
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      expiresAt: new Date("2026-06-05T13:00:00.000Z")
    });

    kv.get.mockResolvedValueOnce("{not-json");
    await expect(repository.getSession("session_bad")).resolves.toBeNull();
  });

  it("records usage events in D1 with bound parameters", async () => {
    const run = vi.fn(async () => ({ success: true }));
    const bind = vi.fn(() => ({ run }));
    const prepare = vi.fn((_sql: string) => ({ bind }));
    const d1 = {
      prepare
    };
    const repository = new CloudflareUsageEventRepository(d1);

    await repository.recordUsage({
      id: "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      eventName: "handoff.opened",
      occurredAt: new Date("2026-06-05T12:00:00.000Z")
    });

    expect(prepare).toHaveBeenCalledWith(expect.stringContaining("usage_events"));
    expect(bind).toHaveBeenCalledWith(
      "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      "handoff.opened",
      "2026-06-05T12:00:00.000Z"
    );
    expect(run).toHaveBeenCalled();
  });

  it("stores generated artifacts in R2 with content metadata", async () => {
    const r2 = {
      put: vi.fn(async () => undefined)
    };
    const repository = new CloudflareGeneratedAssetRepository(r2);

    const asset = await repository.putGeneratedAsset({
      key: "assets/handoff.json",
      text: "{\"ok\":true}",
      contentType: "application/json"
    });

    expect(asset).toEqual({
      key: "assets/handoff.json",
      contentType: "application/json"
    });
    expect(r2.put).toHaveBeenCalledWith("assets/handoff.json", "{\"ok\":true}", {
      httpMetadata: { contentType: "application/json" }
    });
  });

  it("stores backend job status records in D1", async () => {
    const run = vi.fn(async () => ({ success: true }));
    const bind = vi.fn(() => ({ run }));
    const prepare = vi.fn((_sql: string) => ({ bind }));
    const repository = new CloudflareBackendJobStatusRepository({ prepare });

    await repository.putBackendJob({
      jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      kind: "handoff-sync",
      status: "queued",
      message: "Queued by plugin.",
      createdAt: new Date("2026-06-05T12:00:00.000Z"),
      updatedAt: new Date("2026-06-05T12:00:00.000Z")
    });

    expect(prepare).toHaveBeenCalledWith(expect.stringContaining("backend_jobs"));
    expect(bind).toHaveBeenCalledWith(
      "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      "handoff-sync",
      "queued",
      "Queued by plugin.",
      "2026-06-05T12:00:00.000Z",
      "2026-06-05T12:00:00.000Z"
    );
    expect(run).toHaveBeenCalled();
  });

  it("reads backend job status records from D1 and ignores malformed rows", async () => {
    let row: unknown = {
      id: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      kind: "provider-webhook",
      status: "running",
      message: "Processing provider event.",
      created_at: "2026-06-05T12:00:00.000Z",
      updated_at: "2026-06-05T12:01:00.000Z"
    };
    const first = async <T = unknown>(): Promise<T | null> => row as T | null;
    const bind = vi.fn(() => ({ run: vi.fn(), first }));
    const prepare = vi.fn((_sql: string) => ({ bind }));
    const repository = new CloudflareBackendJobStatusRepository({ prepare });

    await expect(repository.getBackendJob("job_01hzzzzzzzzzzzzzzzzzzzzzzz")).resolves.toEqual({
      jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      kind: "provider-webhook",
      status: "running",
      message: "Processing provider event.",
      createdAt: new Date("2026-06-05T12:00:00.000Z"),
      updatedAt: new Date("2026-06-05T12:01:00.000Z")
    });

    row = { id: "job_bad", kind: "unknown" };
    await expect(repository.getBackendJob("job_bad")).resolves.toBeNull();
  });

  it("delegates backend work to Cloudflare Queue bindings", async () => {
    const queue = {
      send: vi.fn(async () => undefined)
    };
    const repository = new CloudflareBackendWorkQueue(queue);

    await repository.enqueue({
      jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      kind: "provider-webhook",
      payload: { provider: "github", eventType: "pull_request" }
    });

    expect(queue.send).toHaveBeenCalledWith({
      jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
      kind: "provider-webhook",
      payload: { provider: "github", eventType: "pull_request" }
    });
  });
});
