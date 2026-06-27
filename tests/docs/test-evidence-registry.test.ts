import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { testHarnessLanes } from "../meta/test-harness-manifest";

const registry = () => readFileSync("docs/test-evidence-registry.md", "utf8");

const requiredSourceTiers = [
  "official documentation",
  "formal standard",
  "peer/research or measurement-backed guidance",
  "respected industry guidance",
  "internal doctrine or product decision"
] as const;

const requiredRegistrySections = [
  "Operating Rule",
  "Source Quality Tiers",
  "Freshness Policy",
  "Applicability Notes",
  "Conflict Handling",
  "Test Data Provenance",
  "MCP Usage Policy",
  "Evidence Registry",
  "Review Cadence"
] as const;

describe("test evidence registry", () => {
  it("grounds every test harness lane in reviewed source material and concrete evidence", () => {
    const doc = registry();

    testHarnessLanes.forEach((lane) => {
      expect(doc, `${lane.id} evidence entry`).toContain(`### ${lane.id}`);
      expect(doc, `${lane.id} command`).toContain(lane.command);
      expect(doc, `${lane.id} test evidence`).toMatch(
        new RegExp(`### ${escapeRegExp(lane.id)}[\\s\\S]*\\*\\*Test Evidence:\\*\\*`)
      );
      expect(doc, `${lane.id} source material`).toMatch(
        new RegExp(`### ${escapeRegExp(lane.id)}[\\s\\S]*\\*\\*Sources:\\*\\*`)
      );
      expect(doc, `${lane.id} reviewed date`).toMatch(
        new RegExp(`### ${escapeRegExp(lane.id)}[\\s\\S]*\\*\\*Last Reviewed:\\*\\* 2026-06-06`)
      );
      expect(doc, `${lane.id} applicability`).toMatch(
        new RegExp(`### ${escapeRegExp(lane.id)}[\\s\\S]*\\*\\*Applicability:\\*\\*`)
      );
    });
  });

  it("defines source quality, freshness, provenance, conflict, and MCP policy", () => {
    const doc = registry();

    requiredRegistrySections.forEach((section) => {
      expect(doc).toContain(`## ${section}`);
    });
    requiredSourceTiers.forEach((tier) => {
      expect(doc).toContain(tier);
    });
    [
      "lastReviewed",
      "review cadence",
      "official sample",
      "synthetic fixture",
      "live public canary",
      "credentialed sandbox",
      "sanitized customer-owned data",
      "MCP references are advisory",
      "checked-in URLs are authoritative",
      "record the decision"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps critical standards and official docs discoverable by URL", () => {
    const doc = registry();

    [
      "https://developers.figma.com/docs/plugins/manifest/",
      "https://developers.figma.com/docs/plugins/codegen-plugins/",
      "https://owasp.org/Top10/",
      "https://owasp.org/www-project-application-security-verification-standard/",
      "https://www.w3.org/TR/WCAG22/",
      "https://www.w3.org/WAI/standards-guidelines/aria/",
      "https://www.nngroup.com/articles/ten-usability-heuristics/",
      "https://www.martinfowler.com/bliki/CQRS.html",
      "https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html",
      "https://vitest.dev/",
      "https://playwright.dev/",
      "https://testing-library.com/",
      "https://pnpm.io/supply-chain-security",
      "https://google.github.io/osv-scanner/",
      "https://docs.socket.dev/",
      "https://developers.cloudflare.com/workers/"
    ].forEach((url) => {
      expect(doc).toContain(url);
    });
  });

  it("keeps release-readiness evidence linked to provider release-scope governance", () => {
    const releaseReadiness = sectionBlock(registry(), "release-readiness");

    [
      "docs/release-provider-scope.md",
      "tests/docs/release-provider-scope.test.ts",
      "cataloged providers from release-supported provider claims",
      "cataloged does not mean release-supported",
      "provider scope review"
    ].forEach((term) => {
      expect(releaseReadiness).toContain(term);
    });
  });

  it("keeps product activation evidence linked to B2B PMF and design-partner sources", () => {
    const productActivation = sectionBlock(registry(), "product-activation");

    [
      "https://www.lennysnewsletter.com/p/finding-product-market-fit",
      "https://www.lennysnewsletter.com/p/how-to-validate-your-b2b-startup",
      "https://www.lennysnewsletter.com/p/wedge",
      "https://www.lennysnewsletter.com/p/how-to-determine-your-activation",
      "https://www.lennysnewsletter.com/p/linears-secret-to-building-beloved-b2b-products-nan-yu",
      "design partner",
      "one company to love FigOps",
      "multi-player B2B activation",
      "avoid enterprise bloat",
      "Milestone Evidence Matrix",
      "value signal",
      "evidence required",
      "release rule",
      "manual pilot walkthrough",
      "tests/app/workflow-map.test.ts",
      "docs/workflows/workflow-map.md"
    ].forEach((term) => {
      expect(productActivation).toContain(term);
    });
  });

  it("fails when source review dates become stale", () => {
    const doc = registry();
    const reviewDates = Array.from(doc.matchAll(/\*\*Last Reviewed:\*\* (\d{4}-\d{2}-\d{2})/g))
      .map((match) => match[1]);
    const now = new Date();
    const maxAgeDays = 183;

    expect(reviewDates.length).toBeGreaterThanOrEqual(testHarnessLanes.length);

    const staleDates = reviewDates.filter((dateText) => {
      const reviewedAt = new Date(`${dateText}T00:00:00Z`);
      const ageDays = (now.getTime() - reviewedAt.getTime()) / (24 * 60 * 60 * 1000);
      return ageDays > maxAgeDays;
    });

    expect(staleDates).toEqual([]);
  });
});

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const sectionBlock = (doc: string, section: string): string => {
  const start = doc.indexOf(`### ${section}`);
  if (start < 0) {
    return "";
  }

  const next = doc.indexOf("\n### ", start + 1);
  return next < 0 ? doc.slice(start) : doc.slice(start, next);
};
