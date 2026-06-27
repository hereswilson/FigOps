import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { FetchLike, FetchResponseLike } from "@core/http/FetchLike";
import { providerApiSampleProfiles } from "@core/platform/ProviderApiSamples";
import {
  buildPublicReadProviderCanaries,
  buildSandboxConfigBlockedReport,
  isProviderLiveLaneEnabled,
  parseProviderSandboxConfig,
  runSandboxReadSmokeTests
} from "@core/platform/ProviderLiveHarness";

const response = (
  status: number,
  statusText: string,
  body: unknown = {},
  headers: Record<string, string> = { "content-type": "application/json" }
): FetchResponseLike => ({
  headers: {
    get: (name) =>
      headers[
        Object.keys(headers).find((header) => header.toLowerCase() === name.toLowerCase()) ?? ""
      ] ?? null
  },
  ok: status >= 200 && status < 300,
  status,
  statusText,
  json: async () => body,
  text: async () => JSON.stringify(body)
});

describe("provider live harness", () => {
  it("keeps public live canaries explicit, read-only, and coverage-scoped", () => {
    const canaries = buildPublicReadProviderCanaries();

    expect(canaries.map((canary) => `${canary.provider}:${canary.coverage}`).sort()).toEqual([
      "bitbucket-cloud:source-control-read",
      "bitbucket-cloud:source-control-read",
      "confluence:documentation-read",
      "github:full-read",
      "github:full-read",
      "gitlab:full-read",
      "gitlab:full-read",
      "jira-cloud:issue-read-demo",
      "jira-cloud:issue-read-demo",
      "trello:metadata-only",
      "youtrack-cloud:issue-read-demo"
    ]);
    expect(canaries.every((canary) => canary.url.startsWith("https://"))).toBe(true);
    expect(canaries.every((canary) => canary.sampleOperation.length > 0)).toBe(true);
    for (const canary of canaries) {
      expect(providerApiSampleProfiles[canary.provider].publicCanaryCoverage).toBe(
        canary.coverage
      );
    }
  });

  it("only enables live lanes through explicit environment flags", () => {
    expect(isProviderLiveLaneEnabled({}, "public-read")).toBe(false);
    expect(
      isProviderLiveLaneEnabled({ FIGOPS_RUN_PROVIDER_LIVE_TESTS: "public-read" }, "public-read")
    ).toBe(true);
    expect(
      isProviderLiveLaneEnabled({ FIGOPS_RUN_PROVIDER_LIVE_TESTS: "sandbox" }, "public-read")
    ).toBe(false);
    expect(isProviderLiveLaneEnabled({ FIGOPS_RUN_PROVIDER_LIVE_TESTS: "all" }, "sandbox")).toBe(
      true
    );
  });

  it("parses credentialed sandbox config without allowing write probes by default", () => {
    const parsed = parseProviderSandboxConfig(
      JSON.stringify({
        readProbes: [
          {
            expectedShape: "object",
            headers: { Authorization: "Bearer sandbox-token" },
            provider: "jira-cloud",
            sampleOperation: "Get issue",
            url: "https://sandbox.atlassian.net/rest/api/3/issue/FIG-1"
          }
        ],
        writeProbes: [
          {
            method: "POST",
            provider: "jira-cloud",
            sampleOperation: "Create disposable comment",
            url: "https://sandbox.atlassian.net/rest/api/3/issue/FIG-1/comment"
          }
        ]
      })
    );

    expect(parsed).toEqual({
      issues: [
        {
          code: "provider.live.write_probe_disabled",
          message: "Sandbox write probes require explicit allowWrites and cleanup policy."
        }
      ],
      ok: false
    });
  });

  it("requires cleanup policy before write probes can be parsed even when writes are allowed", () => {
    const withoutCleanupPolicy = parseProviderSandboxConfig(
      JSON.stringify({
        readProbes: [
          {
            expectedShape: "object",
            provider: "jira-cloud",
            sampleOperation: "Get issue",
            url: "https://sandbox.atlassian.net/rest/api/3/issue/FIG-1"
          }
        ],
        writeProbes: [
          {
            method: "POST",
            provider: "jira-cloud",
            sampleOperation: "Create disposable comment",
            url: "https://sandbox.atlassian.net/rest/api/3/issue/FIG-1/comment"
          }
        ]
      }),
      { allowWrites: true }
    );

    expect(withoutCleanupPolicy).toEqual({
      issues: [
        {
          code: "provider.live.write_probe_cleanup_required",
          message: "writeProbes[].cleanupPolicy must describe the disposable target cleanup."
        }
      ],
      ok: false
    });

    const withCleanupPolicy = parseProviderSandboxConfig(
      JSON.stringify({
        readProbes: [
          {
            expectedShape: "object",
            provider: "jira-cloud",
            sampleOperation: "Get issue",
            url: "https://sandbox.atlassian.net/rest/api/3/issue/FIG-1"
          }
        ],
        writeProbes: [
          {
            cleanupPolicy: "Delete the disposable sandbox comment created by this probe.",
            method: "POST",
            provider: "jira-cloud",
            sampleOperation: "Create disposable comment",
            url: "https://sandbox.atlassian.net/rest/api/3/issue/FIG-1/comment"
          }
        ]
      }),
      { allowWrites: true }
    );

    expect(withCleanupPolicy).toMatchObject({
      ok: true,
      value: {
        writeProbes: [
          {
            cleanupPolicy: "Delete the disposable sandbox comment created by this probe.",
            method: "POST"
          }
        ]
      }
    });
  });

  it("builds blocked sandbox evidence when credentials are not configured", () => {
    const report = buildSandboxConfigBlockedReport({
      now: () => "2026-06-05T12:00:00.000Z"
    });

    expect(report.summary).toEqual({
      blocked: 1,
      errors: 0,
      ok: 0,
      skipped: 0,
      total: 1,
      warnings: 0
    });
    expect(report.findings).toEqual([
      expect.objectContaining({
        code: "provider.live.sandbox_config_missing",
        kind: "sandbox-config",
        message:
          "Credentialed sandbox provider live tests are blocked until FIGOPS_PROVIDER_SANDBOX_CONFIG or FIGOPS_PROVIDER_SANDBOX_CONFIG_PATH is configured.",
        status: "blocked"
      })
    ]);
  });

  it("runs sandbox read probes with configured headers and redacts secrets in reports", async () => {
    const config = parseProviderSandboxConfig(
      JSON.stringify({
        readProbes: [
          {
            expectedShape: "object",
            headers: { Authorization: "Bearer sandbox-token" },
            provider: "jira-cloud",
            sampleOperation: "Get issue",
            url: "https://sandbox.atlassian.net/rest/api/3/issue/FIG-1?token=sandbox-token"
          }
        ]
      })
    );
    expect(config.ok).toBe(true);
    if (!config.ok) return;

    const fetcher: FetchLike = vi.fn(async () =>
      response(200, "OK", { id: "10001", key: "FIG-1" })
    );

    const report = await runSandboxReadSmokeTests(fetcher, {
      config: config.value,
      now: () => "2026-06-05T12:00:00.000Z"
    });

    expect(fetcher).toHaveBeenCalledWith(
      "https://sandbox.atlassian.net/rest/api/3/issue/FIG-1?token=sandbox-token",
      expect.objectContaining({
        headers: { Authorization: "Bearer sandbox-token" },
        method: "GET"
      })
    );
    expect(report.summary).toEqual({
      blocked: 0,
      errors: 0,
      ok: 1,
      skipped: 0,
      total: 1,
      warnings: 0
    });
    expect(report.findings).toEqual([
      expect.objectContaining({
        code: "provider.live.sandbox_ok",
        provider: "jira-cloud",
        status: "ok"
      })
    ]);
    expect(JSON.stringify(report)).not.toContain("sandbox-token");
    expect(JSON.stringify(report)).toContain("token=[redacted]");
  });

  it("reports missing sandbox runner config as blocked JSON instead of provider failure", () => {
    const output = execFileSync(
      "node",
      [resolve("scripts/run-provider-live-tests.mjs"), "sandbox", "--json"],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          FIGOPS_PROVIDER_SANDBOX_CONFIG: "",
          FIGOPS_PROVIDER_SANDBOX_CONFIG_PATH: ""
        }
      }
    );

    const result = JSON.parse(output) as {
      readonly lane: string;
      readonly releaseEvidenceStatus: string;
      readonly report: {
        readonly summary: {
          readonly blocked: number;
          readonly errors: number;
        };
      };
      readonly status: string;
    };

    expect(result).toMatchObject({
      lane: "sandbox",
      releaseEvidenceStatus: "deferred",
      status: "blocked"
    });
    expect(result.report.summary.blocked).toBe(1);
    expect(result.report.summary.errors).toBe(0);
  });
});
