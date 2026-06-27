import { describe, expect, it } from "vitest";
import { defaultFetch } from "@core/http/FetchLike";
import { checkPublicReadProviderDrift } from "@core/platform/ProviderDriftChecks";
import {
  buildPublicReadProviderCanaries,
  isProviderLiveLaneEnabled
} from "@core/platform/ProviderLiveHarness";

const liveDescribe = isProviderLiveLaneEnabled(process.env, "public-read")
  ? describe
  : describe.skip;

liveDescribe("public read provider live smoke tests", () => {
  it("checks public read canaries without credentials", async () => {
    const report = await checkPublicReadProviderDrift(defaultFetch, {
      canaries: buildPublicReadProviderCanaries()
    });

    expect(report.summary.total).toBeGreaterThan(0);
    expect(report.summary.errors).toBe(0);
  });
});
