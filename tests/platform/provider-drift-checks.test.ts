import { describe, expect, it, vi } from "vitest";
import type { FetchLike, FetchResponseLike } from "@core/http/FetchLike";
import {
  checkProviderDocsDrift,
  checkPublicReadProviderDrift,
  providerDriftReportSummary,
  type PublicReadProviderCanary
} from "@core/platform/ProviderDriftChecks";

const response = (
  status: number,
  statusText: string,
  body: unknown = {},
  headers: Record<string, string> = {}
): FetchResponseLike => ({
  headers: headerMap(headers),
  ok: status >= 200 && status < 300,
  status,
  statusText,
  json: async () => body,
  text: async () => (typeof body === "string" ? body : JSON.stringify(body))
});

const fetchByUrl = (fixtures: Record<string, FetchResponseLike | Error>): FetchLike =>
  vi.fn(async (input) => {
    const fixture = fixtures[input];
    if (!fixture) {
      throw new Error(`Unexpected drift fixture for ${input}`);
    }

    if (fixture instanceof Error) {
      throw fixture;
    }

    return fixture;
  });

describe("provider drift checks", () => {
  it("reports moved, missing, and network-broken official docs without throwing", async () => {
    const fetcher = fetchByUrl({
      "https://docs.example/ok": response(200, "OK"),
      "https://docs.example/moved": response(301, "Moved Permanently"),
      "https://docs.example/missing": response(404, "Not Found"),
      "https://docs.example/network?token=secret-token": new Error(
        "DNS failed for https://docs.example/network?token=secret-token"
      )
    });

    const report = await checkProviderDocsDrift(fetcher, {
      now: () => "2026-06-04T12:00:00.000Z",
      profiles: {
        github: {
          provider: "github",
          officialDocs: [
            { label: "OK", url: "https://docs.example/ok" },
            { label: "Moved", url: "https://docs.example/moved" },
            { label: "Missing", url: "https://docs.example/missing" },
            { label: "Network", url: "https://docs.example/network?token=secret-token" }
          ],
          sampleRequests: [],
          liveTestMode: "public-read",
          publicCanaryCoverage: "full-read",
          notes: []
        }
      }
    });

    expect(report.generatedAt).toBe("2026-06-04T12:00:00.000Z");
    expect(report.summary).toEqual({
      errors: 2,
      ok: 1,
      skipped: 0,
      total: 4,
      warnings: 1
    });
    expect(report.findings.map((finding) => finding.code)).toEqual([
      "provider.docs.ok",
      "provider.docs.redirected",
      "provider.docs.unavailable",
      "provider.docs.network_error"
    ]);
    expect(JSON.stringify(report)).not.toContain("secret-token");
    expect(JSON.stringify(report)).toContain("token=[redacted]");
  });

  it("skips docs-fixture-only providers for public live checks and records why", async () => {
    const report = await checkPublicReadProviderDrift(fetchByUrl({}), {
      canaries: [
        {
          expectedShape: "array",
          coverage: "issue-read-demo",
          provider: "height",
          sampleOperation: "Get task",
          url: "https://api.height.example/tasks/1"
        }
      ],
      now: () => "2026-06-04T12:00:00.000Z"
    });

    expect(report.findings).toEqual([
      expect.objectContaining({
        code: "provider.live.no_public_canary",
        provider: "height",
        status: "skipped"
      })
    ]);
  });

  it("classifies public canary auth, rate limit, server, network, and malformed payload failures", async () => {
    const canaries: readonly PublicReadProviderCanary[] = [
      {
        expectedShape: "array",
        coverage: "full-read",
        provider: "github",
        sampleOperation: "List repository issues",
        url: "https://api.github.test/repos/public/repo/issues"
      },
      {
        expectedShape: "object",
        coverage: "full-read",
        provider: "gitlab",
        sampleOperation: "Retrieve a project issue",
        url: "https://gitlab.test/api/v4/projects/1/issues/1"
      },
      {
        expectedShape: "array",
        coverage: "full-read",
        provider: "github",
        sampleOperation: "List pull requests",
        url: "https://api.github.test/repos/public/repo/pulls"
      },
      {
        expectedShape: "object",
        coverage: "full-read",
        provider: "gitlab",
        sampleOperation: "Retrieve rate-limited issue",
        url: "https://gitlab.test/api/v4/projects/1/issues/2"
      },
      {
        expectedShape: "array",
        coverage: "full-read",
        provider: "github",
        sampleOperation: "Server failure",
        url: "https://api.github.test/repos/public/repo/server"
      },
      {
        expectedShape: "array",
        coverage: "full-read",
        provider: "github",
        sampleOperation: "Network failure",
        url: "https://api.github.test/repos/public/repo/network?access_token=secret"
      }
    ];
    const fetcher = fetchByUrl({
      "https://api.github.test/repos/public/repo/issues": response(200, "OK", [
        { id: 1, title: "Issue" }
      ]),
      "https://gitlab.test/api/v4/projects/1/issues/1": response(200, "OK", [
        { id: 1, title: "Wrong shape" }
      ]),
      "https://api.github.test/repos/public/repo/pulls": response(401, "Unauthorized", {
        message: "Bad credentials"
      }),
      "https://gitlab.test/api/v4/projects/1/issues/2": response(429, "Too Many Requests", {
        message: "slow down"
      }),
      "https://api.github.test/repos/public/repo/server": response(503, "Service Unavailable"),
      "https://api.github.test/repos/public/repo/network?access_token=secret": new Error(
        "socket hang up Authorization: Bearer should-not-leak"
      )
    });

    const report = await checkPublicReadProviderDrift(fetcher, {
      canaries,
      now: () => "2026-06-04T12:00:00.000Z"
    });

    expect(report.summary).toEqual({
      errors: 4,
      ok: 1,
      skipped: 0,
      total: 6,
      warnings: 1
    });
    expect(report.findings.map((finding) => finding.code)).toEqual([
      "provider.live.ok",
      "provider.live.malformed_payload",
      "provider.live.auth_failure",
      "provider.live.rate_limited",
      "provider.live.server_error",
      "provider.live.network_error"
    ]);
    expect(JSON.stringify(report)).not.toContain("should-not-leak");
    expect(JSON.stringify(report)).not.toContain("access_token=secret");
  });

  it("summarizes findings for CI annotations or future alert payloads", () => {
    const summary = providerDriftReportSummary({
      generatedAt: "2026-06-04T12:00:00.000Z",
      findings: [
        {
          code: "provider.docs.ok",
          kind: "docs-link",
          message: "OK",
          provider: "github",
          severity: "info",
          status: "ok",
          target: "https://docs.example/ok"
        },
        {
          code: "provider.live.rate_limited",
          kind: "public-read-canary",
          message: "Rate limited",
          provider: "gitlab",
          severity: "warning",
          status: "warning",
          target: "https://gitlab.example/api"
        },
        {
          code: "provider.docs.unavailable",
          kind: "docs-link",
          message: "Missing",
          provider: "jira-cloud",
          severity: "error",
          status: "error",
          target: "https://docs.example/missing"
        }
      ],
      summary: {
        errors: 1,
        ok: 1,
        skipped: 0,
        total: 3,
        warnings: 1
      }
    });

    expect(summary).toBe(
      "Provider drift check: 1 ok, 1 warning, 1 error, 0 skipped across 3 checks."
    );
  });

  it("flags suspicious redirects, unexpected hosts, and content-type mismatches", async () => {
    const docsReport = await checkProviderDocsDrift(
      fetchByUrl({
        "https://docs.github.com/rest": response(302, "Found", {}, {
          location: "https://evil.example.test/phish"
        })
      }),
      {
        now: () => "2026-06-04T12:00:00.000Z",
        profiles: {
          github: {
            provider: "github",
            officialDocs: [{ label: "GitHub REST", url: "https://docs.github.com/rest" }],
            sampleRequests: [],
            liveTestMode: "public-read",
            publicCanaryCoverage: "full-read",
            notes: []
          }
        }
      }
    );

    expect(docsReport.findings).toEqual([
      expect.objectContaining({
        code: "provider.docs.redirect_untrusted",
        severity: "warning",
        status: "warning"
      })
    ]);

    const liveReport = await checkPublicReadProviderDrift(
      fetchByUrl({
        "https://api.github.test/repos/public/repo/issues": response(
          200,
          "OK",
          "<html>not json</html>",
          { "content-type": "text/html" }
        ),
        "https://api.github.test/repos/public/repo/pulls": response(302, "Found", {}, {
          location: "https://evil.example.test/pulls"
        })
      }),
      {
        canaries: [
          {
            expectedShape: "array",
            coverage: "full-read",
            provider: "github",
            sampleOperation: "List repository issues",
            url: "https://api.github.test/repos/public/repo/issues"
          },
          {
            expectedShape: "array",
            coverage: "full-read",
            provider: "github",
            sampleOperation: "List pull requests",
            url: "https://api.github.test/repos/public/repo/pulls"
          }
        ],
        now: () => "2026-06-04T12:00:00.000Z"
      }
    );

    expect(liveReport.findings.map((finding) => finding.code)).toEqual([
      "provider.live.content_type_mismatch",
      "provider.live.redirect_untrusted"
    ]);
  });
});

const headerMap = (headers: Record<string, string>) => ({
  get: (name: string) =>
    headers[
      Object.keys(headers).find((header) => header.toLowerCase() === name.toLowerCase()) ?? ""
    ] ?? null
});
