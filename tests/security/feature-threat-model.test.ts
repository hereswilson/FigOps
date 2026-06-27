import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workspaceRoot = process.cwd();
const threatModelPath = "docs/security-feature-threat-model.md";

const requiredFeatureAreas = [
  "Connect and settings",
  "Task linking and acceptance criteria",
  "Code generation and handoff package",
  "Sync outbox and provider writes",
  "Visual QA and staging preview",
  "Provider adapters and source control",
  "Plugin bridge and Figma runtime",
  "Backend scaffold boundary"
] as const;

const requiredAbuseCases = [
  "forged plugin bridge message",
  "malicious provider payload",
  "unsafe provider URL",
  "oversized payload",
  "credential or token leak",
  "replay or repeated write",
  "manifest-domain mismatch",
  "spoofed backend webhook"
] as const;

describe("feature-level threat model", () => {
  it("keeps a source-backed threat model for enterprise pilot signoff", () => {
    expect(existsSync(join(workspaceRoot, ...threatModelPath.split("/")))).toBe(true);

    const doc = readWorkspaceFile(threatModelPath);

    [
      "Feature-Level Threat Model",
      "Source Basis",
      "owasp.org/Top10/2025/0x00_2025-Introduction",
      "cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html",
      "cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html",
      "docs/security-owasp-coverage.md",
      "docs/deep-native-without-backend.md",
      "docs/deep-native-with-backend.md"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("covers feature areas with threats, controls, evidence, and residual risk", () => {
    const doc = readWorkspaceFile(threatModelPath);

    requiredFeatureAreas.forEach((area) => {
      expect(sectionBlock(doc, area), `${area} section should exist`).not.toBe("");
      ["Threats", "Current controls", "Automated evidence", "Residual risk"].forEach((term) => {
        expect(sectionBlock(doc, area), `${area} should include ${term}`).toContain(term);
      });
    });
  });

  it("records concrete abuse cases with mitigation and verification lanes", () => {
    const doc = readWorkspaceFile(threatModelPath);

    requiredAbuseCases.forEach((abuseCase) => {
      expect(doc, `missing abuse case: ${abuseCase}`).toContain(abuseCase);
    });

    [
      "pnpm test:runtime",
      "pnpm test:providers",
      "pnpm test:governance",
      "pnpm test:backend",
      "tests/app/plugin-bridge-validation.test.ts",
      "tests/security/owasp-hardening.test.ts",
      "tests/task-management/outbox-application.test.ts",
      "tests/provider-contracts/effect-provider-adapters.test.ts"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("records generated handoff artifact redaction as codegen security evidence", () => {
    const doc = readWorkspaceFile(threatModelPath);
    const codegenSection = sectionBlock(doc, "Code generation and handoff package");

    [
      "generated handoff artifact redaction",
      "tests/code-generation/code-generation.test.ts",
      "redacts secret-shaped values and escapes unsafe attribute text in generated snippets",
      "token-shaped values"
    ].forEach((term) => {
      expect(codegenSection).toContain(term);
    });
  });

  it("records unscoped provider-returned links as an adapter/source-control threat", () => {
    const doc = readWorkspaceFile(threatModelPath);
    const providerSection = sectionBlock(doc, "Provider adapters and source control");

    [
      "schema-valid hostile links",
      "unscoped provider-returned links",
      "non-empty provider-host allowlists",
      "tests/provider-contracts/provider-content-trust-rollout.test.ts"
    ].forEach((term) => {
      expect(providerSection).toContain(term);
    });
  });
});

const readWorkspaceFile = (path: string): string =>
  readFileSync(join(workspaceRoot, ...path.split("/")), "utf8");

const sectionBlock = (doc: string, heading: string): string => {
  const pattern = new RegExp(`^## ${escapeRegExp(heading)}\\s*$`, "m");
  const match = pattern.exec(doc);
  if (!match) return "";

  const start = match.index;
  const rest = doc.slice(start + match[0].length);
  const next = /\n## /.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
};

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
