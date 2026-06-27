import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { testHarnessLanes } from "../meta/test-harness-manifest";

const doc = () => readFileSync("docs/architecture-value-gate.md", "utf8");

const requiredSeams = [
  "seam:vertical-slice-clean-architecture",
  "seam:mediator-cqrs-publicapi",
  "seam:provider-ports-and-adapters",
  "seam:generated-openapi-dto-boundary",
  "seam:effect-application-infrastructure-runtime",
  "seam:core-shared-kernel",
  "seam:figma-plugin-bridge-runtime",
  "seam:backend-contracts-worker-boundary",
  "seam:ui-query-form-workflow-surface",
  "seam:security-performance-release-governance"
] as const;

const requiredFields = [
  "Value Gate answer",
  "Owned seam",
  "Evidence now",
  "Refactor/removal trigger",
  "Verification lane"
] as const;

describe("architecture value gate", () => {
  it("records why major architecture seams exist and when to simplify them", () => {
    const text = doc();

    [
      "Architecture Value Gate",
      "abstraction must pay rent",
      "Clean Architecture",
      "SOLID",
      "Ports and Adapters",
      "TDD",
      "delete or simplify",
      "docs/engineering-doctrine.md",
      "docs/core-boundary-map.md"
    ].forEach((term) => {
      expect(text).toContain(term);
    });

    requiredFields.forEach((field) => {
      expect(text).toContain(field);
    });

    requiredSeams.forEach((seam) => {
      expect(text).toContain(seam);
      expect(text).toMatch(
        new RegExp(`${escapeRegExp(seam)}[\\s\\S]*(makes future change cheaper|reduces real risk|removes ambiguity for engineers|makes provider implementation deeper|makes the product easier to use)`)
      );
      expect(text).toMatch(
        new RegExp(`${escapeRegExp(seam)}[\\s\\S]*(delete|simplify|collapse|merge|retire|refactor)`, "i")
      );
    });
  });

  it("keeps every current core package listed with a value-gate entry", () => {
    const text = doc();
    const corePackages = readdirSync(join(process.cwd(), "src", "core"))
      .filter((entry) => statSync(join(process.cwd(), "src", "core", entry)).isDirectory())
      .sort();

    corePackages.forEach((corePackage) => {
      expect(text, `core:${corePackage}`).toContain(`core:${corePackage}`);
      expect(text, `src/core/${corePackage}`).toContain(`src/core/${corePackage}`);
    });
  });

  it("keeps every current test harness lane tied to a value gate and cost trigger", () => {
    const text = doc();

    testHarnessLanes.forEach((lane) => {
      expect(text, `lane:${lane.id}`).toContain(`lane:${lane.id}`);
      expect(text, `${lane.id} command`).toContain(lane.command);
      expect(text, `${lane.id} cost trigger`).toMatch(
        new RegExp(`${escapeRegExp(`lane:${lane.id}`)}[\\s\\S]*(cost|cadence|trigger|owner)`, "i")
      );
    });
  });
});

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
