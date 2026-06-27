import { describe, expect, it } from "vitest";
import { defaultFetch } from "@core/http/FetchLike";
import {
  buildSandboxConfigBlockedReport,
  isProviderLiveLaneEnabled,
  parseProviderSandboxConfig,
  runSandboxReadSmokeTests
} from "@core/platform/ProviderLiveHarness";

const liveDescribe = isProviderLiveLaneEnabled(process.env, "sandbox") ? describe : describe.skip;

liveDescribe("credentialed sandbox provider live smoke tests", () => {
  it("checks configured sandbox read probes", async () => {
    const rawConfig = process.env.FIGOPS_PROVIDER_SANDBOX_CONFIG?.trim() ?? "";
    const blockedReport = rawConfig ? null : buildSandboxConfigBlockedReport();

    expect(blockedReport?.summary.blocked ?? 0).toBe(rawConfig ? 0 : 1);
    expect(blockedReport?.summary.errors ?? 0).toBe(0);

    if (!rawConfig) {
      return;
    }

    const parsed = parseProviderSandboxConfig(rawConfig, {
      allowWrites: process.env.FIGOPS_PROVIDER_SANDBOX_ALLOW_WRITES === "1"
    });
    expect(parsed).toMatchObject({ ok: true });
    if (!parsed.ok) return;

    const report = await runSandboxReadSmokeTests(defaultFetch, {
      config: parsed.value
    });

    expect(report.summary.total).toBeGreaterThan(0);
    expect(report.summary.errors).toBe(0);
  });
});
