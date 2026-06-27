import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readChecklist = () =>
  readFileSync("docs/enterprise-hardening-tdd-checklist.md", "utf8");

describe("enterprise hardening TDD checklist", () => {
  it("turns every steelman hardening dimension into governed TDD work", () => {
    const doc = readChecklist();

    [
      "Enterprise Hardening TDD Checklist",
      "Provider Depth",
      "Customer Environment Readiness",
      "Backend Boundary",
      "Security",
      "Designer UX",
      "Reliability",
      "Testing",
      "Performance",
      "Product Scope",
      "Release And Support"
    ].forEach((dimension) => {
      expect(doc).toContain(dimension);
    });
  });

  it("requires every dimension to include red, green, refactor, evidence, and stop criteria", () => {
    const doc = readChecklist();

    [
      "Red Test",
      "Green Implementation",
      "Refactor",
      "Evidence Lane",
      "Stop Criteria"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps backend-required work separate from plugin-local work", () => {
    const doc = readChecklist();

    [
      "Plugin-Local",
      "Backend-Required",
      "OAuth token custody",
      "shared tenant state",
      "webhooks",
      "centralized audit"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("maps the checklist back to existing verification lanes", () => {
    const doc = readChecklist();

    [
      "test:providers",
      "test:integration",
      "test:provider-live:public",
      "test:provider-live:sandbox",
      "test:governance",
      "test:performance",
      "test:e2e",
      "figma:preflight"
    ].forEach((script) => {
      expect(doc).toContain(script);
    });
  });

  it("adds a depth matrix for each hardening dimension", () => {
    const doc = readChecklist();

    [
      "Depth Matrix",
      "Critical Scenarios",
      "Failure Modes",
      "Fixture/Data Needs",
      "Acceptance Gates",
      "Release Gate",
      "Provider Depth Matrix",
      "Customer Environment Readiness Matrix",
      "Backend Boundary Matrix",
      "Security Matrix",
      "Designer UX Matrix",
      "Reliability Matrix",
      "Testing Matrix",
      "Performance Matrix",
      "Product Scope Matrix",
      "Release And Support Matrix"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps depth entries implementation-ready instead of purely aspirational", () => {
    const doc = readChecklist();

    [
      "first red test",
      "primary fixture",
      "automation lane",
      "manual evidence",
      "promotion rule",
      "defer when"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("adds an engineering surface matrix for frontend, backend, data, and integration depth", () => {
    const doc = readChecklist();

    [
      "Engineering Surface Matrix",
      "Frontend/UI Surface",
      "Figma Plugin Runtime Surface",
      "Backend/API Surface",
      "Contracts/DTO Surface",
      "Domain Model Surface",
      "Persistence/DB/Cache Surface",
      "Provider Adapter Surface",
      "Messaging/Integration Surface",
      "Observability/Support Surface",
      "Release/Deployment Surface"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps every engineering surface tied to TDD evidence", () => {
    const doc = readChecklist();

    [
      "surface red test",
      "surface acceptance gate",
      "surface release gate",
      "test lane",
      "data shape",
      "migration/versioning",
      "runtime boundary"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("adds an enterprise readiness matrix for product, compliance, operations, and adoption", () => {
    const doc = readChecklist();

    [
      "Enterprise Readiness Matrix",
      "Privacy/Legal/Compliance",
      "Customer Onboarding And Change Management",
      "Operational Runbooks",
      "SLOs And Support Metrics",
      "Feature Flags And Release Control",
      "Telemetry And Product Outcomes",
      "Data Lifecycle And Migration",
      "Tenant/Admin Model",
      "Disaster And Degradation Strategy",
      "Documentation Quality",
      "Developer Experience",
      "Internationalization And Localization"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps enterprise readiness tied to testable or reviewable evidence", () => {
    const doc = readChecklist();

    [
      "readiness red test",
      "readiness evidence",
      "review artifact",
      "operational owner",
      "customer-facing proof",
      "backend trigger",
      "not automated"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });
});
