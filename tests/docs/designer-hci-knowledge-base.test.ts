import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readKnowledgeBase = () =>
  readFileSync("docs/designer-hci-knowledge-base.md", "utf8");

describe("designer HCI knowledge base", () => {
  it("keeps platform, accessibility, HCI, and product-writing source categories", () => {
    const doc = readKnowledgeBase();

    [
      "Figma plugin theming",
      "Figma plugin constraints",
      "Figma responsive design signals",
      "Figma design-system signals",
      "Accessibility patterns",
      "Accessibility criteria",
      "Usability heuristics",
      "Product writing",
      "Settings and forms",
      "Data visualization and status",
      "Trust and privacy",
      "Ethical design and deceptive patterns",
      "Perceived performance",
      "Research validation",
      "Platform vocabulary",
      "Source-control vocabulary",
      "Motor effort",
      "Decision cost",
      "Working memory",
      "Cognitive load"
    ].forEach((category) => {
      expect(doc).toContain(category);
    });
  });

  it("keeps the completeness matrix broad enough for productized plugin work", () => {
    const doc = readKnowledgeBase();

    [
      "Completeness Matrix",
      "Platform fit",
      "Designer mental model",
      "Workflow and information architecture",
      "Visual hierarchy and Gestalt",
      "Typography and legibility",
      "Forms, settings, and diagnostics",
      "Data visualization and status",
      "Trust, privacy, and security UX",
      "Ethical choice architecture",
      "Perceived performance",
      "Research validation",
      "Design-system governance"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps advanced UX dimensions mapped to concrete FigOps rules", () => {
    const doc = readKnowledgeBase();

    [
      "Workflow And Information Architecture",
      "Visual Hierarchy, Gestalt, And Legibility",
      "Forms, Settings, And Diagnostics",
      "Data Visualization And Status Design",
      "Trust, Privacy, Security, And Ethical UX",
      "Performance And Perceived Speed",
      "Research, Validation, And Product Learning",
      "Design-System And Component Governance",
      "safe diagnostics",
      "last-known",
      "least-privilege",
      "p95",
      "p99"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps responsiveness as a first-class plugin and handoff dimension", () => {
    const doc = readKnowledgeBase();

    [
      "Responsiveness And Adaptive Layout",
      "Plugin Panel Responsiveness",
      "Handoff Responsiveness",
      "compact, standard, wide",
      "auto layout",
      "variable modes",
      "breakpoints",
      "resizing metadata"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("breaks accessibility into testable dimensions", () => {
    const doc = readKnowledgeBase();

    [
      "Perceivable",
      "Operable",
      "Understandable",
      "Robust",
      "Cognitive Accessibility",
      "Motion And Sensory Accessibility",
      "Internationalization And Localization",
      "color alone",
      "keyboard alternatives",
      "live-region",
      "target-size"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("preserves the designer-facing FigOps vocabulary ledger", () => {
    const doc = readKnowledgeBase();

    [
      "Compare build source",
      "Pending Sync",
      "Handoff Package",
      "Handoff Status",
      "Component map suggestions",
      "Last-known data",
      "Safe diagnostics"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });

    [
      "Implementation Intake",
      "Outbox, queued writes",
      "Artifact Bundle",
      "Lifecycle state",
      "Debug payload"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps common platform vocabulary grounded in Figma and provider terms", () => {
    const doc = readKnowledgeBase();

    [
      "Common Platform Vocabulary",
      "Figma terms",
      "Tracking terms",
      "Source-control terms",
      "Work item / issue",
      "Pull request / merge request",
      "Branch",
      "Commit",
      "Comment",
      "Repository",
      "Status",
      "Sprint / iteration",
      "Provider access"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("connects the knowledge base to future UI TDD practice", () => {
    const doc = readKnowledgeBase();

    expect(doc).toContain("TDD Implications");
    expect(doc).toContain("Add tests for the exact visible terms");
    expect(doc).toContain("advanced provider detail");
    expect(doc).toContain("disclosed on demand");
  });

  it("uses product-strategy evidence for designer-native workflow feel without treating it as platform authority", () => {
    const doc = readKnowledgeBase();

    [
      "Product Strategy Evidence",
      "Lenny's Newsletter is secondary product evidence",
      "service-oriented product mindset",
      "software feel",
      "familiarity, consistency, and performance",
      "bidirectional design/code loop",
      "PM and design partnership",
      "balanced product velocity",
      "design-system-backed prototypes",
      "guided setup wizard",
      "sales-assisted enterprise readiness",
      "demos before memos",
      "activation milestone",
      "simpler onboarding UI/UX",
      "Figma roadmap claims",
      "wedge and positioning",
      "B2B validation signals",
      "PLG funnel constraint",
      "not API/runtime authority"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });

    [
      "https://www.lennysnewsletter.com/p/what-working-at-figma-taught-me-about",
      "https://www.lennysnewsletter.com/p/from-figma-to-claude-code-and-back",
      "https://www.lennysnewsletter.com/p/design-product-management-partnership",
      "https://www.lennysnewsletter.com/p/introducing-core-4-the-best-way-to",
      "https://www.lennysnewsletter.com/p/the-internal-ai-tool-thats-transforming",
      "https://www.lennysnewsletter.com/p/mastering-onboarding-lauryn-isford",
      "https://www.lennysnewsletter.com/p/sales-bottom-up",
      "https://www.lennysnewsletter.com/p/what-is-a-good-activation-rate",
      "https://www.lennysnewsletter.com/p/how-figma-builds-product",
      "https://www.lennysnewsletter.com/p/wedge",
      "https://www.lennysnewsletter.com/p/five-steps-to-starting-your-plg-motion",
      "https://www.lennysnewsletter.com/p/how-to-validate-your-b2b-startup"
    ].forEach((url) => {
      expect(doc).toContain(url);
    });
  });

  it("records current productized setup chrome decisions", () => {
    const doc = readKnowledgeBase();

    [
      "Settings header keeps credential clearing only",
      "setup Save and Run diagnostics stay in the setup wizard",
      "duplicated setup CTAs"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("describes backend-dependent behavior without denying the backend scaffold exists", () => {
    const doc = readKnowledgeBase();

    expect(doc).toContain("backend scaffold");
    expect(doc).toContain("capability-specific backend evidence");
    expect(doc).not.toContain("no backend exists");
    expect(doc).not.toContain("there is no backend");
  });
});
