import { describe, expect, it } from "vitest";
import {
  buildProviderHealthSnapshot,
  type ProviderHealthFailure
} from "@modules/settings-management/Domain/ProviderHealth";
import { buildProviderHealthReadModel } from "@modules/settings-management/Application/ProviderHealthReadModel";
import { mapProviderHealthFailure } from "@modules/settings-management/Infrastructure/ProviderHealthFailureMapper";

const checkedAt = "2026-06-04T14:00:00.000Z";

describe("provider health snapshots", () => {
  it("maps auth/scope and manifest-domain failures to an unavailable provider snapshot", () => {
    const failures: readonly ProviderHealthFailure[] = [
      {
        affectedCapabilities: ["canReadItems", "canWriteComments"],
        kind: "auth-scope",
        message: "Token is missing the issue read scope."
      },
      {
        kind: "manifest-domain",
        message: "The Figma manifest does not allow the provider API origin."
      }
    ];

    const snapshot = buildProviderHealthSnapshot({
      checkedAt,
      failures,
      provider: "github"
    });

    expect(snapshot).toMatchObject({
      checkedAt,
      provider: "github",
      providerLabel: "GitHub",
      status: "unavailable"
    });
    expect(snapshot.summary).toContain("GitHub");
    expect(snapshot.degradedCapabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          capability: "canReadItems",
          reasonCodes: ["auth-scope", "manifest-domain"],
          status: "unavailable"
        }),
        expect.objectContaining({
          capability: "canWriteComments",
          reasonCodes: ["auth-scope", "manifest-domain"],
          status: "unavailable"
        }),
        expect.objectContaining({
          capability: "canReadPullRequests",
          reasonCodes: ["manifest-domain"],
          status: "unavailable"
        }),
        expect.objectContaining({
          capability: "canPushDesignSpec",
          reasonCodes: ["manifest-domain"],
          status: "unavailable"
        }),
        expect.objectContaining({
          capability: "canPushHandoffStatus",
          reasonCodes: ["manifest-domain"],
          status: "unavailable"
        })
      ])
    );
  });

  it("keeps transient and schema drift failures degraded when capabilities remain partially usable", () => {
    const snapshot = buildProviderHealthSnapshot({
      checkedAt,
      failures: [
        {
          affectedCapabilities: ["canWriteComments"],
          kind: "rate-limit",
          message: "Comment writes are temporarily rate limited.",
          retryAfterSeconds: 120
        },
        {
          affectedCapabilities: ["canPushDesignSpec", "canPushHandoffStatus"],
          kind: "content-schema-drift",
          message: "Provider fields no longer match the saved mapping."
        },
        {
          affectedCapabilities: ["canReadItems"],
          kind: "network",
          message: "The provider API could not be reached from the plugin runtime."
        }
      ],
      provider: "azure-devops"
    });

    expect(snapshot.status).toBe("degraded");
    expect(snapshot.degradedCapabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          capability: "canWriteComments",
          reasonCodes: ["rate-limit"],
          status: "degraded"
        }),
        expect.objectContaining({
          capability: "canPushDesignSpec",
          reasonCodes: ["content-schema-drift"],
          status: "degraded"
        }),
        expect.objectContaining({
          capability: "canReadItems",
          reasonCodes: ["network"],
          status: "degraded"
        })
      ])
    );
    expect(snapshot.degradedCapabilities).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          capability: "canReadPullRequests"
        })
      ])
    );
  });

  it("treats provider outages as all implemented capabilities unavailable", () => {
    const snapshot = buildProviderHealthSnapshot({
      checkedAt,
      failures: [
        {
          kind: "provider-outage",
          message: "The provider status page reports an active API incident."
        }
      ],
      provider: "linear"
    });

    expect(snapshot.status).toBe("unavailable");
    expect(snapshot.degradedCapabilities).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          capability: "canReadItems",
          reasonCodes: ["provider-outage"],
          status: "unavailable"
        }),
        expect.objectContaining({
          capability: "canWriteComments",
          reasonCodes: ["provider-outage"],
          status: "unavailable"
        }),
        expect.objectContaining({
          capability: "canPushDesignSpec",
          reasonCodes: ["provider-outage"],
          status: "unavailable"
        }),
        expect.objectContaining({
          capability: "canPushHandoffStatus",
          reasonCodes: ["provider-outage"],
          status: "unavailable"
        })
      ])
    );
  });

  it("returns a healthy snapshot when no provider failures are present", () => {
    const snapshot = buildProviderHealthSnapshot({
      checkedAt,
      failures: [],
      provider: "notion"
    });

    expect(snapshot).toMatchObject({
      status: "healthy",
      degradedCapabilities: [],
      summary: "Notion is healthy."
    });
  });
});

describe("provider health degraded capability read model", () => {
  it.each([
    ["healthy", "Healthy", "success"],
    ["degraded", "Degraded", "warning"],
    ["unavailable", "Unavailable", "critical"]
  ] as const)("maps %s provider status to the expected status badge", (status, label, tone) => {
    expect(
      buildProviderHealthReadModel({
        checkedAt,
        degradedCapabilities: [],
        failures: [],
        provider: "github",
        providerLabel: "GitHub",
        status,
        summary: "GitHub health summary."
      }).statusBadge
    ).toEqual({
      label,
      tone
    });
  });

  it("builds provider and capability badge data without UI dependencies", () => {
    const snapshot = buildProviderHealthSnapshot({
      checkedAt,
      failures: [
        {
          affectedCapabilities: ["canWriteComments"],
          kind: "rate-limit",
          message: "Comment writes are temporarily rate limited.",
          retryAfterSeconds: 90
        },
        {
          affectedCapabilities: ["canPushDesignSpec"],
          kind: "content-schema-drift",
          message: "Design spec fields no longer match the provider schema."
        }
      ],
      provider: "azure-devops"
    });

    const readModel = buildProviderHealthReadModel(snapshot);

    expect(readModel).toMatchObject({
      provider: "azure-devops",
      providerLabel: "Azure DevOps",
      statusBadge: {
        label: "Degraded",
        tone: "warning"
      }
    });
    expect(readModel.degradedCapabilityBadges).toEqual([
      expect.objectContaining({
        badge: {
          label: "Rate limited",
          tone: "warning"
        },
        capability: "canWriteComments",
        label: "Comments",
        reasonCodes: ["rate-limit"],
        status: "degraded"
      }),
      expect.objectContaining({
        badge: {
          label: "Schema changed",
          tone: "warning"
        },
        capability: "canPushDesignSpec",
        label: "Design spec push",
        reasonCodes: ["content-schema-drift"],
        status: "degraded"
      })
    ]);
  });

  it("uses the strongest reason for capability badges when failures overlap", () => {
    const snapshot = buildProviderHealthSnapshot({
      checkedAt,
      failures: [
        {
          affectedCapabilities: ["canReadItems"],
          kind: "network",
          message: "The provider API timed out."
        },
        {
          affectedCapabilities: ["canReadItems"],
          kind: "provider-outage",
          message: "The provider API is unavailable."
        }
      ],
      provider: "linear"
    });

    expect(buildProviderHealthReadModel(snapshot).degradedCapabilityBadges).toEqual([
      expect.objectContaining({
        badge: {
          label: "Provider outage",
          tone: "critical"
        },
        capability: "canReadItems",
        reasonCodes: ["network", "provider-outage"],
        status: "unavailable"
      })
    ]);
  });
});

describe("provider health failure mapper", () => {
  it.each([
    [{ httpStatus: 401 }, "auth-scope"],
    [{ httpStatus: 403 }, "auth-scope"],
    [{ code: "settings.diagnostics.manifest_domain_missing" }, "manifest-domain"],
    [{ httpStatus: 429, retryAfterSeconds: 60 }, "rate-limit"],
    [{ code: "fetch_failed" }, "network"],
    [{ code: "provider_schema_drift" }, "content-schema-drift"],
    [{ httpStatus: 503 }, "provider-outage"]
  ] as const)("maps %j to %s", (signal, expectedKind) => {
    expect(mapProviderHealthFailure(signal)).toEqual(
      expect.objectContaining({
        kind: expectedKind
      })
    );
  });

  it("preserves capability, message, and retry metadata on mapped failures", () => {
    expect(
      mapProviderHealthFailure({
        affectedCapabilities: ["canWriteComments"],
        httpStatus: 429,
        message: "Provider allows 60 requests per minute.",
        retryAfterSeconds: 30
      })
    ).toEqual({
      affectedCapabilities: ["canWriteComments"],
      kind: "rate-limit",
      message: "Provider allows 60 requests per minute.",
      retryAfterSeconds: 30,
      source: "provider-api"
    });
  });
});
