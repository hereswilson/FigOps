import { describe, expect, it } from "vitest";
import {
  apiRouteBuilders,
  apiRoutes,
  backendFeatureTransportDecisions,
  backendJobStatusResponseSchema,
  providerWebhookEventRequestSchema
} from "@figops/contracts";

describe("backend transport contracts", () => {
  it("anchors backendTransport contract evidence to the source module name", () => {
    expect(backendFeatureTransportDecisions.length).toBeGreaterThan(0);
  });

  it("keeps useful Figma plugin and Cloudflare backend routes stable", () => {
    expect(apiRoutes.providerWebhookEvent).toBe("/api/webhooks/provider-event");
    expect(apiRoutes.backendJobs).toBe("/api/jobs");
    expect(apiRoutes.realtimeSession).toBe("/api/realtime/session");
    expect(apiRouteBuilders.backendJobStatus("job_abc/123")).toBe(
      "/api/jobs/job_abc%2F123"
    );
  });

  it("maps features to useful transports without introducing unsuitable plugin protocols", () => {
    expect(backendFeatureTransportDecisions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          feature: "plugin-command-query",
          primary: "rest",
          companions: []
        }),
        expect.objectContaining({
          feature: "external-provider-events",
          primary: "webhook",
          companions: ["queue"]
        }),
        expect.objectContaining({
          feature: "background-sync-work",
          primary: "queue",
          fallback: "polling"
        }),
        expect.objectContaining({
          feature: "open-plugin-live-progress",
          primary: "websocket",
          fallback: "polling"
        })
      ])
    );

    backendFeatureTransportDecisions.forEach((decision) => {
      expect(decision.primary).not.toMatch(/^(grpc|grpc-streaming|amqp|wamp|webtransport)$/);
    });
  });

  it("validates normalized provider webhook intake payloads", () => {
    expect(
      providerWebhookEventRequestSchema.parse({
        provider: "github",
        eventType: "pull_request.closed",
        externalId: "pr-442",
        payload: {
          action: "closed",
          pull_request: {
            merged: true
          }
        }
      })
    ).toMatchObject({ ok: true });

    expect(
      providerWebhookEventRequestSchema.parse({
        provider: "../github",
        eventType: "",
        payload: "not-object"
      })
    ).toMatchObject({
      ok: false,
      issues: expect.arrayContaining([
        expect.objectContaining({ path: "provider" }),
        expect.objectContaining({ path: "eventType" }),
        expect.objectContaining({ path: "payload" })
      ])
    });
  });

  it("validates backend job status polling payloads", () => {
    expect(
      backendJobStatusResponseSchema.parse({
        jobId: "job_01hzzzzzzzzzzzzzzzzzzzzzzz",
        status: "running",
        kind: "handoff-sync",
        createdAt: "2026-06-07T12:00:00.000Z",
        updatedAt: "2026-06-07T12:00:01.000Z"
      })
    ).toMatchObject({ ok: true });

    expect(
      backendJobStatusResponseSchema.parse({
        jobId: "bad id",
        status: "lost",
        kind: "handoff-sync",
        createdAt: "not-date",
        updatedAt: "2026-06-07T12:00:01.000Z"
      })
    ).toMatchObject({
      ok: false,
      issues: expect.arrayContaining([
        expect.objectContaining({ path: "jobId" }),
        expect.objectContaining({ path: "status" }),
        expect.objectContaining({ path: "createdAt" })
      ])
    });
  });
});
