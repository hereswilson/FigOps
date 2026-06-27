import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();

type Evidence = {
  readonly path: string;
  readonly terms: readonly string[];
};

const dimensionEvidence = {
  "Platform fit": [
    {
      path: "tests/app/figma-runtime-readiness.test.ts",
      terms: ["dist/manifest.json", "manifest.networkAccess.allowedDomains"]
    },
    {
      path: "tests/app/figma-runtime-smoke.test.ts",
      terms: ["showUI", "themeColors"]
    }
  ],
  "Designer mental model": [
    {
      path: "tests/code-generation/design-ast.test.ts",
      terms: ["Figma auto-layout", "boundVariables", "variant"]
    },
    {
      path: "tests/ui/designer-polish.test.tsx",
      terms: ["Current selection", "Token swatch"]
    }
  ],
  "Workflow and information architecture": [
    {
      path: "tests/ui/workflow-shell.test.tsx",
      terms: ["Handoff workflow", "Connect", "Map", "Status"]
    },
    {
      path: "docs/workflows/market-backed-workflow.md",
      terms: ["Market-Backed Workflow Model", "one contextual primary action", "Evidence Matrix"]
    },
    {
      path: "tests/e2e/plugin-ui.e2e.ts",
      terms: ["Start handoff", "Run diagnostics"]
    }
  ],
  "Visual hierarchy and Gestalt": [
    {
      path: "tests/ui/visual-state-regression.test.tsx",
      terms: ["selected workflow state stable", "className", "singleWorkflowNavigation"]
    },
    {
      path: "src/app/styles.css",
      terms: [".panel", ".workflow-stepper", "gap"]
    }
  ],
  "Typography and legibility": [
    {
      path: "src/app/styles.css",
      terms: ["font-size: 12px", "line-height", "white-space: pre-wrap"]
    },
    {
      path: "docs/designer-hci-knowledge-base.md",
      terms: ["Typography and legibility", "Long names, URLs, diagnostics"]
    }
  ],
  Responsiveness: [
    {
      path: "tests/ui/workflow-shell.test.tsx",
      terms: ["expanded and minimized panel sizes", "Expand panel"]
    },
    {
      path: "tests/implementation-intake/component-map-workbench.test.ts",
      terms: ["mobile, tablet, desktop, and wide", "responsive handoff package"]
    }
  ],
  Accessibility: [
    {
      path: "tests/ui/panels.test.tsx",
      terms: ["axe", "keyboard activation", "aria-current"]
    },
    {
      path: "eslint.config.mjs",
      terms: ["jsx-a11y"]
    }
  ],
  "Content design": [
    {
      path: "tests/ui/designer-polish.test.tsx",
      terms: ["Map", "Verify", "Pending Sync"]
    },
    {
      path: "tests/docs/designer-hci-knowledge-base.test.ts",
      terms: ["Common Platform Vocabulary", "designer-facing FigOps vocabulary ledger"]
    }
  ],
  "Forms, settings, and diagnostics": [
    {
      path: "tests/ui/panels.test.tsx",
      terms: ["Setup wizard", "Run diagnostics", "Capability matrix"]
    },
    {
      path: "tests/settings-management/connection-diagnostics.test.ts",
      terms: ["token_missing", "manifest_domain_missing", "permission-denied"]
    }
  ],
  "Data visualization and status": [
    {
      path: "tests/ui/panels.test.tsx",
      terms: ["recognizable status badges", "PR 442 status merged", "Capability matrix"]
    },
    {
      path: "src/app/styles.css",
      terms: [".status-badge", ".meter"]
    }
  ],
  "Trust, privacy, and security UX": [
    {
      path: "tests/security/owasp-hardening.test.ts",
      terms: ["redacts broad token", "rejects provider HTML responses", "does not ship token-shaped"]
    },
    {
      path: "tests/core/app-error.test.ts",
      terms: ["serializes only the safe envelope", "not.toHaveProperty(\"stack\")"]
    }
  ],
  "Ethical choice architecture": [
    {
      path: "tests/ui/workflow-shell.test.tsx",
      terms: [
        "explicit retry and discard actions",
        "Retry pending sync outbox-1",
        "Discard pending sync outbox-1"
      ]
    },
    {
      path: "tests/implementation-intake/implementation-intake.test.ts",
      terms: ["designer approval intents", "approval command"]
    }
  ],
  "Perceived performance": [
    {
      path: "tests/performance/workflow-performance.test.ts",
      terms: ["workflow performance diagnostics", "p95Ms", "p99Ms"]
    },
    {
      path: "tests/performance/hot-path-performance.test.tsx",
      terms: ["hot-path performance diagnostics", "expectTailLatencyWithinBudget"]
    }
  ],
  "Resilience and offline-ish behavior": [
    {
      path: "tests/task-management/outbox-application.test.ts",
      terms: ["replay", "discard", "safeDiagnostic"]
    },
    {
      path: "tests/task-management/stale-while-revalidate-readers.test.ts",
      terms: ["stale-while-revalidate", "last-known"]
    }
  ],
  "Collaboration and handoff": [
    {
      path: "tests/ui/panels.test.tsx",
      terms: ["Acceptance Criteria", "Handoff status", "PR 442 status merged"]
    },
    {
      path: "tests/task-management/task-management-provider-writes.test.ts",
      terms: ["PM spacing notes", "pullRequests", "comments"]
    }
  ],
  "Research validation": [
    {
      path: "docs/manual-figma-runtime-verification.md",
      terms: ["Manual Figma Runtime Verification Checklist", "Import and Boot", "External Integrations"]
    },
    {
      path: "docs/designer-hci-knowledge-base.md",
      terms: ["Research, Validation, And Product Learning", "task-based studies"]
    }
  ],
  "Design-system governance": [
    {
      path: "tests/code-generation/competitive-handoff-features.test.ts",
      terms: ["component contracts", "theme/mode coverage", "token delivery"]
    },
    {
      path: "tests/implementation-intake/component-map-workbench.test.ts",
      terms: ["component mappings with confidence", "manual override state"]
    },
    {
      path: "tests/meta/source-test-obligations.test.ts",
      terms: ["SourceTestObligation", "accessibility", "performance"]
    }
  ]
} satisfies Record<string, readonly Evidence[]>;

describe("designer/HCI governance", () => {
  it("maps every knowledge-base completeness dimension to concrete repo evidence", () => {
    const dimensions = extractCompletenessMatrixDimensions();

    expect(Object.keys(dimensionEvidence).sort()).toEqual(dimensions.sort());

    Object.entries(dimensionEvidence).forEach(([dimension, evidenceEntries]) => {
      expect(evidenceEntries.length, `${dimension} needs evidence`).toBeGreaterThan(0);

      evidenceEntries.forEach((evidence) => {
        expect(pathExists(evidence.path), `${dimension} evidence missing ${evidence.path}`).toBe(
          true
        );
        const source = readWorkspaceFile(evidence.path);
        evidence.terms.forEach((term) => {
          expect(source, `${dimension} evidence ${evidence.path} should mention ${term}`).toContain(
            term
          );
        });
      });
    });
  });

  it("documents designer/HCI governance in the testing strategy and plan checklist", () => {
    const governanceDoc = readWorkspaceFile("docs/testing-governance.md");
    const planChecklist = readWorkspaceFile("docs/plan-checklist.md");

    [
      "Designer/HCI Governance",
      "Completeness Matrix",
      "repo evidence",
      "accessibility",
      "responsiveness",
      "trust/privacy/security UX",
      "perceived performance"
    ].forEach((term) => {
      expect(governanceDoc).toContain(term);
    });

    expect(planChecklist).toContain(
      "Designer/HCI governance maps every major knowledge-base dimension"
    );
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

const pathExists = (path: string): boolean => existsSync(join(workspaceRoot, ...path.split("/")));

const extractCompletenessMatrixDimensions = (): string[] => {
  const doc = readWorkspaceFile("docs/designer-hci-knowledge-base.md");
  const matrixMatch = doc.match(/## Completeness Matrix\s+[\s\S]*?(?=\n## )/);
  expect(matrixMatch, "knowledge base should include a Completeness Matrix").not.toBeNull();

  return matrixMatch![0]
    .split("\n")
    .filter((line) => line.startsWith("| "))
    .slice(2)
    .map((line) => line.split("|")[1].trim())
    .filter(Boolean);
};
