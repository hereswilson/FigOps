import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readPlaybook = () =>
  readFileSync("docs/doctrine-pass-playbook.md", "utf8");

describe("doctrine pass playbook", () => {
  it("defines a repeatable TDD pass lifecycle", () => {
    const doc = readPlaybook();

    [
      "Doctrine Pass Playbook",
      "Do a doctrine pass",
      "TDD Doctrine Pass Lifecycle",
      "Engineering Value Gate",
      "Pass Gate",
      "Select Lens",
      "Characterize",
      "Red",
      "Green",
      "Refactor",
      "Verify",
      "Record Evidence",
      "Stop Conditions"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("maps doctrine lenses to concrete pass types", () => {
    const doc = readPlaybook();

    [
      "Architecture Boundary Pass",
      "SOLID And Clean Code Pass",
      "TDD Refactor Pass",
      "Provider Integration Pass",
      "Domain Language Pass",
      "UI/HCI Pass",
      "Product Outcome Pass",
      "Security And Accessibility Pass",
      "Performance And Resilience Pass",
      "Delivery And Release Pass"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("requires evidence instead of philosophical claims", () => {
    const doc = readPlaybook();

    [
      "Evidence Ledger",
      "value gate answer",
      "doctrine lens",
      "finding",
      "red test",
      "code change",
      "verification",
      "deferred judgment",
      "manual review"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps delegation safe for non-overlapping work", () => {
    const doc = readPlaybook();

    [
      "Delegation Rules",
      "subagents",
      "non-overlapping files",
      "shared contracts",
      "merge point",
      "focused verification"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("links back to the doctrine and governance docs", () => {
    const doc = readPlaybook();

    [
      "docs/engineering-doctrine.md",
      "docs/testing-governance.md",
      "tests/docs/engineering-doctrine.test.ts",
      "tests/meta/testing-governance.test.ts"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });
});
