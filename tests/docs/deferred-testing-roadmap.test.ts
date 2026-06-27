import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const roadmap = () => readFileSync("docs/deferred-testing-roadmap.md", "utf8");

const roadmapSections = [
  "Local Browser DAST Lite",
  "Penetration Testing",
  "Load Stress Spike Soak And Scalability",
  "Real Figma Desktop And Browser Import",
  "Cross Platform And Compatibility Matrix",
  "Live Provider Sandboxes",
  "A/B And Multivariate Testing",
  "Production Recovery Disaster Recovery And HA",
  "Manual Usability And Research"
] as const;

describe("deferred testing roadmap", () => {
  it("separates runnable local evidence from honestly deferred test types", () => {
    const doc = roadmap();

    roadmapSections.forEach((section) => {
      expect(doc, `${section} heading`).toContain(`## ${section}`);
      expect(sectionBlock(doc, section), `${section} status`).toContain("**Status:**");
      expect(sectionBlock(doc, section), `${section} runnable evidence`).toContain(
        "**Runnable evidence:**"
      );
      expect(sectionBlock(doc, section), `${section} deferred todo`).toContain(
        "**Deferred todo:**"
      );
      expect(sectionBlock(doc, section), `${section} activation trigger`).toContain(
        "**Activation trigger:**"
      );
      expect(sectionBlock(doc, section), `${section} future evidence`).toContain(
        "**Future evidence:**"
      );
    });
  });

  it("names the implemented deterministic lanes for partial categories", () => {
    const doc = roadmap();

    [
      "pnpm test:dast",
      "tests/e2e/security-dast.e2e.ts",
      "pnpm test:performance",
      "tests/performance/system-load-patterns.test.ts",
      "pnpm figma:preflight",
      "pnpm test:runtime",
      "pnpm test:e2e",
      "pnpm test:provider-live:public",
      "pnpm test:provider-live:sandbox"
    ].forEach((evidence) => {
      expect(doc).toContain(evidence);
    });
  });

  it("keeps non-local or non-automatable work explicitly deferred", () => {
    const doc = roadmap();

    [
      "Full external DAST scanner",
      "Human penetration test",
      "Deployed load, stress, spike, soak, scalability",
      "Fully automated real Figma Desktop/Web plugin import",
      "Real Figma Desktop cross-OS validation",
      "Customer-owned sandbox verification",
      "A/B or multivariate experiments",
      "multi-region failover",
      "Moderated usability sessions"
    ].forEach((deferredItem) => {
      expect(doc).toContain(deferredItem);
    });
  });
});

const sectionBlock = (doc: string, section: string): string => {
  const start = doc.indexOf(`## ${section}`);
  if (start < 0) {
    return "";
  }

  const next = doc.indexOf("\n## ", start + 1);
  return next < 0 ? doc.slice(start) : doc.slice(start, next);
};
