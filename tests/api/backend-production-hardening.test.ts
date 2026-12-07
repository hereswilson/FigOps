import { describe, expect, it, vi } from "vitest";
import { apiRoutes, type ApiEnvelope } from "@figops/contracts";
import { InMemoryBackendStateRepository } from "@figops/api/Infrastructure/InMemoryBackendStateRepository";
import { InMemoryProjectRepository } from "@figops/api/Infrastructure/InMemoryProjectRepository";
import { InMemoryRateLimiter } from "@figops/api/Infrastructure/InMemoryRateLimiter";
import { createApiHandler } from "@figops/api/Presentation/ApiRouter";
import { redactBackendDiagnosticText } from "@figops/api/Domain/BackendRequestSecurity";

describe("backend production hardening", () => {
  it("redacts backend diagnostic text before it can reach logs or support output", () => {
    expect(
      redactBackendDiagnosticText(
        'Authorization: Bearer secret-token token=abc123 {"secret":"hidden"}'
      )
    ).toBe('Authorization: Bearer [redacted] token=[redacted] {"secret": "[redacted]"}');
  });

  it("adds correlation ids and redacted observability for error responses", async () => {
    const observer = {
      record: vi.fn()
    };
    const handleRequest = createApiHandler({
      requiredBearerToken: "secret-token",
      projectRepository: new InMemoryProjectRepository(),
      createCorrelationId: () => "corr_01hzzzzzzzzzzzzzzzzzzzzzzz",
      observer
    });

    const response = await handleRequest(
      new Request(`https://api.figops.test${apiRoutes.usage}`, {
        body: "{",
        headers: {
          authorization: "Bearer secret-token",
          "content-type": "application/json"
        },
        method: "POST"
      })
    );
    const body = (await response.json()) as ApiEnvelope<unknown>;

    expect(response.status).toBe(400);
    expect(response.headers.get("x-correlation-id")).toBe("corr_01hzzzzzzzzzzzzzzzzzzzzzzz");
    expect(body).toMatchObject({
      ok: false,
      error: {
        code: "invalid-json",
        correlationId: "corr_01hzzzzzzzzzzzzzzzzzzzzzzz"
      }
    });
    expect(JSON.stringify(body)).not.toContain("secret-token");
    expect(observer.record).toHaveBeenCalledWith(
      expect.objectContaining({
        correlationId: "corr_01hzzzzzzzzzzzzzzzzzzzzzzz",
        errorCode: "invalid-json",
        method: "POST",
        path: apiRoutes.usage,
        route: apiRoutes.usage,
        status: 400
      })
    );
    expect(JSON.stringify(observer.record.mock.calls)).not.toContain("secret-token");
  });

  it("rejects oversized request bodies before parsing JSON", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    const recordUsage = vi.spyOn(backendStateRepository, "recordUsage");
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      maxRequestBodyBytes: 16
    });

    const response = await handleRequest(
      new Request(`https://api.figops.test${apiRoutes.usage}`, {
        body: JSON.stringify({
          sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
          eventName: "handoff.opened",
          extra: "x".repeat(100)
        }),
        headers: { "content-type": "application/json", authorization: "Bearer plugin-api-token" },
        method: "POST"
      })
    );
    const body = (await response.json()) as ApiEnvelope<unknown>;

    expect(response.status).toBe(413);
    expect(body).toMatchObject({
      ok: false,
      error: { code: "payload-too-large" }
    });
    expect(recordUsage).not.toHaveBeenCalled();
  });

  it("rate limits mutating requests before application use cases run", async () => {
    const backendStateRepository = new InMemoryBackendStateRepository();
    await seedSession(backendStateRepository);
    const recordUsage = vi.spyOn(backendStateRepository, "recordUsage");
    const rateLimiter = new InMemoryRateLimiter({
      limit: 1,
      windowMs: 60_000,
      now: () => 0
    });
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository,
      rateLimiter
    });

    const firstResponse = await handleRequest(usageRequest());
    const secondResponse = await handleRequest(usageRequest());
    const secondBody = (await secondResponse.json()) as ApiEnvelope<unknown>;

    expect(firstResponse.status).toBe(202);
    expect(secondResponse.status).toBe(429);
    expect(secondResponse.headers.get("retry-after")).toBe("60");
    expect(secondBody).toMatchObject({
      ok: false,
      error: { code: "rate-limited" }
    });
    expect(recordUsage).toHaveBeenCalledTimes(1);
  });
});

const usageRequest = (): Request =>
  new Request(`https://api.figops.test${apiRoutes.usage}`, {
    body: JSON.stringify({
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      eventName: "handoff.opened"
    }),
    headers: {
      "content-type": "application/json",
      authorization: "Bearer plugin-api-token",
      "x-forwarded-for": "203.0.113.10"
    },
    method: "POST"
  });

const seedSession = (repository: InMemoryBackendStateRepository) =>
  repository.createSession({
    sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
    figmaUserId: "user-123",
    figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
    licensePlan: "free",
    expiresAt: new Date(Date.now() + 60_000)
  });
