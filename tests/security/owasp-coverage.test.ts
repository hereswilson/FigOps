import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const coverageDocPath = "docs/security-owasp-coverage.md";
const allowedStatuses = ["Implemented", "Partial", "Backend Required", "Not Applicable"] as const;

const owaspTop10_2025 = [
  "A01:2025",
  "A02:2025",
  "A03:2025",
  "A04:2025",
  "A05:2025",
  "A06:2025",
  "A07:2025",
  "A08:2025",
  "A09:2025",
  "A10:2025"
] as const;

const owaspApiTop10_2023 = [
  "API1:2023",
  "API2:2023",
  "API3:2023",
  "API4:2023",
  "API5:2023",
  "API6:2023",
  "API7:2023",
  "API8:2023",
  "API9:2023",
  "API10:2023"
] as const;

const asvsControlGroups = [
  "ASVS V1",
  "ASVS V2",
  "ASVS V3",
  "ASVS V4",
  "ASVS V5",
  "ASVS V6",
  "ASVS V7",
  "ASVS V8",
  "ASVS V9",
  "ASVS V10",
  "ASVS V11",
  "ASVS V12",
  "ASVS V13",
  "ASVS V14"
] as const;

const legacyOwaspTop10_2021 = [
  "A01:2021",
  "A02:2021",
  "A03:2021",
  "A04:2021",
  "A05:2021",
  "A06:2021",
  "A07:2021",
  "A08:2021",
  "A09:2021",
  "A10:2021"
] as const;

const extendedOwaspProjects = [
  "OWASP-WEB-TOP10",
  "OWASP-API-TOP10",
  "OWASP-ASVS",
  "OWASP-CHEAT-SHEETS",
  "OWASP-CLIENT-SIDE-TOP10",
  "OWASP-SCVS",
  "OWASP-OSS-TOP10",
  "OWASP-CICD-TOP10",
  "OWASP-DSOVS",
  "OWASP-SAMM",
  "OWASP-PRIVACY-TOP10",
  "OWASP-INFRASTRUCTURE-TOP10",
  "OWASP-SERVERLESS-TOP10",
  "OWASP-LLM-TOP10",
  "OWASP-MASVS"
] as const;

const cheatSheetCrosswalk = [
  "CheatSheet: Input Validation",
  "CheatSheet: XSS Prevention",
  "CheatSheet: REST Security",
  "CheatSheet: GraphQL",
  "CheatSheet: Secrets Management",
  "CheatSheet: Logging",
  "CheatSheet: SSRF Prevention",
  "CheatSheet: Content Security Policy"
] as const;

describe("OWASP security coverage matrix", () => {
  it("tracks every current OWASP Web Top 10 category with status, evidence, and next action", () => {
    const document = readCoverageDocument();

    owaspTop10_2025.forEach((category) => {
      const row = tableRowFor(document, category);

      expect(row).toBeDefined();
      expect(row).toContainAllowedStatus();
      expect(row).toContain("tests/");
      expect(row).toContain("Next:");
    });
  });

  it("tracks API-specific OWASP risks for provider integrations", () => {
    const document = readCoverageDocument();

    owaspApiTop10_2023.forEach((category) => {
      const row = tableRowFor(document, category);

      expect(row).toBeDefined();
      expect(row).toContainAllowedStatus();
      expect(row).toContain("tests/");
      expect(row).toContain("Next:");
    });
  });

  it("keeps ASVS-style control groups visible even when some require a backend", () => {
    const document = readCoverageDocument();

    asvsControlGroups.forEach((controlGroup) => {
      const row = tableRowFor(document, controlGroup);

      expect(row).toBeDefined();
      expect(row).toContainAllowedStatus();
      expect(row).toContain("Next:");
    });
  });

  it("maps older OWASP 2021 audit language onto the current coverage model", () => {
    const document = readCoverageDocument();

    legacyOwaspTop10_2021.forEach((category) => {
      const row = tableRowFor(document, category);

      expect(row).toBeDefined();
      expect(row).toContain("Maps to");
    });

    expect(tableRowFor(document, "A10:2021")).toContain("API7:2023");
  });

  it("classifies OWASP projects that are currently or future-applicable to FigOps", () => {
    const document = readCoverageDocument();

    extendedOwaspProjects.forEach((project) => {
      const row = tableRowFor(document, project);

      expect(row).toBeDefined();
      expect(row).toContainAllowedStatus();
      expect(row).toContain("Applicability:");
      expect(row).toContain("Next:");
    });
  });

  it("maps high-value OWASP Cheat Sheets to concrete tests or backend todos", () => {
    const document = readCoverageDocument();

    cheatSheetCrosswalk.forEach((cheatSheet) => {
      const row = tableRowFor(document, cheatSheet);

      expect(row).toBeDefined();
      expect(row).toContainAllowedStatus();
      expect(row).toContain("Evidence:");
      expect(row).toContain("Next:");
    });
  });

  it("records provider-returned link host allowlists as unsafe API consumption evidence", () => {
    const document = readCoverageDocument();
    const apiUnsafeConsumptionRow = tableRowFor(document, "API10:2023");
    const asvsApiRow = tableRowFor(document, "ASVS V13");

    [
      "non-empty provider-host allowlists",
      "tests/provider-contracts/provider-content-trust-rollout.test.ts",
      "unscoped provider-returned links"
    ].forEach((term) => {
      expect(apiUnsafeConsumptionRow).toContain(term);
      expect(asvsApiRow).toContain(term);
    });
  });

  it("records wildcard Figma manifest access as a profile-gated security misconfiguration control", () => {
    const document = readCoverageDocument();
    const misconfigurationRow = tableRowFor(document, "A02:2025");

    [
      "internal-wildcard-pilot",
      "controlled internal wildcard pilot",
      "scripts/figma-import-preflight.mjs",
      "tests/app/figma-import-preflight.test.ts"
    ].forEach((term) => {
      expect(misconfigurationRow).toContain(term);
    });
  });

  it("uses backend-scaffold-aware language instead of plugin-only product claims", () => {
    const document = readCoverageDocument();

    expect(document).toContain("plugin-local workflows and the backend scaffold/deployed-backend boundary");
    expect(document).toContain("Plugin-local flows do not maintain a first-party web session");
    expect(document).not.toContain("plugin-only product");
    expect(document).not.toContain("future backend boundary");
    expect(document).not.toContain("there is no first-party web session in the plugin-only product");
  });

  it("does not cite missing automated evidence files", () => {
    const document = readCoverageDocument();
    const evidencePaths = Array.from(document.matchAll(/\btests\/[A-Za-z0-9/_-]+\.test\.[a-z]+/g))
      .map((match) => match[0]);

    expect(evidencePaths.length).toBeGreaterThan(20);
    expect([...new Set(evidencePaths)].filter((path) => !existsSync(path))).toEqual([]);
  });
});

const readCoverageDocument = (): string => readFileSync(coverageDocPath, "utf8");

const tableRowFor = (document: string, identifier: string): string => {
  const escaped = identifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.match(new RegExp(`^\\|\\s*${escaped}\\s*\\|.*$`, "m"));
  return match?.[0] ?? "";
};

expect.extend({
  toContainAllowedStatus(row: string) {
    const pass = allowedStatuses.some((status) => row.includes(`| ${status} |`));

    return {
      message: () =>
        `expected row to contain one of ${allowedStatuses.join(", ")} as a table status: ${row}`,
      pass
    };
  }
});

interface CustomMatchers<R = unknown> {
  toContainAllowedStatus(): R;
}

declare module "vitest" {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface Assertion<T = any> extends CustomMatchers<T> {}
}
