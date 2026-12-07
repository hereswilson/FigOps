import { mkdirSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { apiRoutes } from "@figops/contracts";
import { InMemoryBackendStateRepository } from "@figops/api/Infrastructure/InMemoryBackendStateRepository";
import { InMemoryProjectRepository } from "@figops/api/Infrastructure/InMemoryProjectRepository";
import { createApiHandler } from "@figops/api/Presentation/ApiRouter";
import {
  expectTailLatencyWithinBudget,
  measureTailLatency,
  type TailLatencyBudget
} from "./latencyBudget";
import { recordPerformanceEntry, writePerformanceReport } from "./performanceReport";

describe("system load pattern budgets", () => {
  it("keeps a local API load burst inside p50/p95/p99 budgets", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    await seedSession(backendStateRepository);
    const handleRequest = createApiHandler({
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      requiredBearerToken: "plugin-api-token",
      now: () => new Date("2026-06-05T12:00:00.000Z")
    });
    const budget: TailLatencyBudget = { p50Ms: 80, p95Ms: 140, p99Ms: 220 };

    const metrics = await measureTailLatency(
      async () => {
        const responses = await Promise.all([
          ...Array.from({ length: 12 }, () =>
            handleRequest(new Request(`https://api.figops.test${apiRoutes.health}`))
          ),
          ...Array.from({ length: 8 }, () =>
            handleRequest(
              jsonRequest(apiRoutes.usage, {
                sessionId: sessionId,
                eventName: "handoff.opened"
              })
            )
          )
        ]);

        responses.forEach((response) => {
          expect([200, 202]).toContain(response.status);
        });
      },
      { samples: 20, warmup: 3 }
    );

    expectTailLatencyWithinBudget(metrics, budget);
    writeReport("system-load-burst", {
      name: "local API load burst",
      metrics,
      budget,
      notes:
        "Synthetic local Worker burst. Deployed multi-tenant load remains a deferred production-infrastructure lane."
    });
  });

  it("rejects oversized spike traffic before touching application ports", async () => {
    const projectRepository = new InMemoryProjectRepository();
    const createSpy = vi.spyOn(projectRepository, "create");
    const handleRequest = createApiHandler({
      projectRepository,
      requiredBearerToken: "plugin-api-token",
      maxRequestBodyBytes: 64
    });
    const body = JSON.stringify({
      name: "Checkout redesign",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      payload: "A".repeat(2_048)
    });
    const budget: TailLatencyBudget = { p50Ms: 45, p95Ms: 90, p99Ms: 160 };

    const metrics = await measureTailLatency(
      async () => {
        const responses = await Promise.all(
          Array.from({ length: 30 }, () =>
            handleRequest(
              new Request(`https://api.figops.test${apiRoutes.projects}`, {
                body,
                headers: {
                  authorization: "Bearer plugin-api-token",
                  "content-length": String(new TextEncoder().encode(body).byteLength),
                  "content-type": "application/json"
                },
                method: "POST"
              })
            )
          )
        );

        responses.forEach((response) => {
          expect(response.status).toBe(413);
        });
      },
      { samples: 20, warmup: 3 }
    );

    expect(createSpy).not.toHaveBeenCalled();
    expectTailLatencyWithinBudget(metrics, budget);
    writeReport("system-spike-oversized-payloads", {
      name: "oversized payload spike rejection",
      metrics,
      budget,
      notes:
        "Spike-style negative load. Payload caps should reject before repository or use-case work starts."
    });
  });

  it("keeps queued-work recovery polling bounded after a handoff sync burst", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    await seedSession(backendStateRepository);
    const enqueuedJobs: unknown[] = [];
    const workQueue = {
      enqueue: vi.fn(async (job: unknown) => {
        enqueuedJobs.push(job);
      })
    };
    const handleRequest = createApiHandler({
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      requiredBearerToken: "plugin-api-token",
      createJobId: () => `job_recovery_${enqueuedJobs.length.toString().padStart(4, "0")}`,
      createAssetKey: () => `assets/recovery-${enqueuedJobs.length}.json`,
      workQueue,
      now: () => new Date("2026-06-05T12:00:00.000Z")
    });
    const budget: TailLatencyBudget = { p50Ms: 55, p95Ms: 110, p99Ms: 180 };

    const metrics = await measureTailLatency(
      async () => {
        const syncResponse = await handleRequest(
          jsonRequest(apiRoutes.handoffSync, {
            sessionId,
            operation: "sync",
            targetProvider: "azure-devops",
            payloadSummary: "Ready for review",
            generatedArtifact: {
              fileName: "handoff.json",
              contentType: "application/json",
              text: "{\"ok\":true}"
            }
          })
        );
        expect(syncResponse.status).toBe(202);
        const syncEnvelope = (await syncResponse.json()) as {
          readonly data: { readonly jobId?: string };
        };
        expect(syncEnvelope.data.jobId).toBeDefined();

        const statusResponse = await handleRequest(
          new Request(
            `https://api.figops.test${apiRoutes.backendJobs}/${syncEnvelope.data.jobId}`,
            { headers: { authorization: "Bearer plugin-api-token" } }
          )
        );
        expect(statusResponse.status).toBe(200);
        await expect(statusResponse.json()).resolves.toMatchObject({
          ok: true,
          data: {
            status: "queued"
          }
        });
      },
      { samples: 20, warmup: 3 }
    );

    expect(enqueuedJobs.length).toBeGreaterThan(0);
    expect(workQueue.enqueue).toHaveBeenCalled();
    expectTailLatencyWithinBudget(metrics, budget);
    writeReport("system-recovery-job-polling", {
      name: "queued work recovery polling",
      metrics,
      budget,
      notes:
        "Recovery-style local check for queued handoff sync plus job-status polling. Durable queues and production recovery drills remain backend deployment work."
    });
  });
});

const sessionId = "session_01hzzzzzzzzzzzzzzzzzzzzzzz";

const seedSession = (repository: InMemoryBackendStateRepository) =>
  repository.createSession({
    sessionId,
    figmaUserId: "user-123",
    figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
    licensePlan: "free",
    expiresAt: new Date("2027-06-05T13:00:00.000Z")
  });

const jsonRequest = (path: string, body: unknown): Request =>
  new Request(`https://api.figops.test${path}`, {
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", authorization: "Bearer plugin-api-token" },
    method: "POST"
  });

const writeReport = (
  basename: string,
  input: {
    readonly name: string;
    readonly metrics: Awaited<ReturnType<typeof measureTailLatency>>;
    readonly budget: TailLatencyBudget;
    readonly notes: string;
  }
) => {
  mkdirSync("reports/performance", { recursive: true });
  writePerformanceReport(
    [
      recordPerformanceEntry({
        name: input.name,
        layer: "system",
        kind: "budget",
        metrics: input.metrics,
        budget: input.budget,
        notes: input.notes
      })
    ],
    {
      directory: "reports/performance",
      basename
    }
  );
};
