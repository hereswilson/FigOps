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

describe("backend performance budgets", () => {
  it("keeps local Worker router p95 and p99 below production-grade local budgets", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    await backendStateRepository.createSession({
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      figmaUserId: "user-123",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      licensePlan: "free",
      expiresAt: new Date("2026-06-05T13:00:00.000Z")
    });
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      createUsageEventId: () => "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      now: () => new Date("2026-06-05T12:00:00.000Z")
    });
    const budget: TailLatencyBudget = { p50Ms: 15, p95Ms: 20, p99Ms: 40 };

    const metrics = await measureTailLatency(
      async () => {
        const response = await handleRequest(
          new Request(`https://api.figops.test${apiRoutes.usage}`, {
            body: JSON.stringify({
              sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
              eventName: "handoff.opened"
            }),
            headers: { "content-type": "application/json", authorization: "Bearer plugin-api-token" },
            method: "POST"
          })
        );
        expect(response.status).toBe(202);
      },
      { samples: 30, warmup: 3 }
    );

    expectTailLatencyWithinBudget(metrics, budget);
    mkdirSync("reports/performance", { recursive: true });
    writePerformanceReport(
      [
        recordPerformanceEntry({
          name: "backend worker usage route",
          layer: "backend",
          kind: "budget",
          metrics,
          budget,
          notes: "Local Request/Response budget; deployed provider tails remain live-test/telemetry work."
        })
      ],
      {
        directory: "reports/performance",
        basename: "backend"
      }
    );
  });

  it("keeps usage route session lookup indexed for large local session sets", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    const activeSessionId = "session_active_large_perf";
    for (let index = 0; index < 25_000; index += 1) {
      await backendStateRepository.createSession({
        sessionId: `session_perf_${index.toString().padStart(5, "0")}`,
        figmaUserId: `user-${index}`,
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
        licensePlan: "free",
        expiresAt: new Date("2026-06-05T13:00:00.000Z")
      });
    }
    await backendStateRepository.createSession({
      sessionId: activeSessionId,
      figmaUserId: "user-active",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      licensePlan: "free",
      expiresAt: new Date("2026-06-05T13:00:00.000Z")
    });

    const linearScan = vi.spyOn(backendStateRepository.sessions, "find");
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      createUsageEventId: () => "usage_01hzzzzzzzzzzzzzzzzzzzzzzz",
      now: () => new Date("2026-06-05T12:00:00.000Z")
    });
    const budget: TailLatencyBudget = { p50Ms: 8, p95Ms: 10, p99Ms: 20 };

    const metrics = await measureTailLatency(
      async () => {
        const response = await handleRequest(
          new Request(`https://api.figops.test${apiRoutes.usage}`, {
            body: JSON.stringify({
              sessionId: activeSessionId,
              eventName: "handoff.opened"
            }),
            headers: { "content-type": "application/json", authorization: "Bearer plugin-api-token" },
            method: "POST"
          })
        );
        expect(response.status).toBe(202);
      },
      { samples: 30, warmup: 3 }
    );

    expect(linearScan).not.toHaveBeenCalled();
    expectTailLatencyWithinBudget(metrics, budget);
    mkdirSync("reports/performance", { recursive: true });
    writePerformanceReport(
      [
        recordPerformanceEntry({
          name: "backend worker indexed session lookup",
          layer: "backend",
          kind: "budget",
          metrics,
          budget,
          notes: "Protects local backend route tests and fake Worker repositories from O(n) session scans."
        })
      ],
      {
        directory: "reports/performance",
        basename: "backend-indexed-session-lookup"
      }
    );
  });

  it("keeps observed backend error responses from cloning payload bodies", async () => {
    const observer = {
      record: vi.fn()
    };
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository: new InMemoryBackendStateRepository(),
      createCorrelationId: () => "corr_perf_observed_error",
      maxRequestBodyBytes: 32,
      observer,
      now: () => new Date("2026-06-05T12:00:00.000Z"),
      nowMs: () => 1_000
    });
    const body = JSON.stringify({
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      eventName: "handoff.opened",
      extra: "A".repeat(256)
    });
    const cloneResponse = vi.spyOn(Response.prototype, "clone");
    const budget: TailLatencyBudget = { p50Ms: 8, p95Ms: 10, p99Ms: 20 };

    try {
      const metrics = await measureTailLatency(
        async () => {
          const response = await handleRequest(
            new Request(`https://api.figops.test${apiRoutes.usage}`, {
              body,
              headers: {
                authorization: "Bearer plugin-api-token",
                "content-length": String(new TextEncoder().encode(body).byteLength),
                "content-type": "application/json"
              },
              method: "POST"
            })
          );
          expect(response.status).toBe(413);
        },
        { samples: 30, warmup: 3 }
      );

      expect(cloneResponse).not.toHaveBeenCalled();
      expect(observer.record).toHaveBeenLastCalledWith(
        expect.objectContaining({
          errorCode: "payload-too-large",
          status: 413
        })
      );
      expectTailLatencyWithinBudget(metrics, budget);
      mkdirSync("reports/performance", { recursive: true });
      writePerformanceReport(
        [
          recordPerformanceEntry({
            name: "backend observed error response",
            layer: "backend",
            kind: "budget",
            metrics,
            budget,
            notes: "Keeps backend observability from cloning and reparsing structured error envelopes."
          })
        ],
        {
          directory: "reports/performance",
          basename: "backend-observed-error"
        }
      );
    } finally {
      cloneResponse.mockRestore();
    }
  });
});
