import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readDoctrine = () =>
  readFileSync("docs/engineering-doctrine.md", "utf8");

describe("engineering doctrine", () => {
  it("keeps the four core craft voices and their FigOps responsibilities", () => {
    const doc = readDoctrine();

    [
      "Ardalis",
      "Uncle Bob",
      "Kent Beck",
      "Martin Fowler",
      "Clean Architecture",
      "SOLID",
      "TDD",
      "Refactoring",
      "evolutionary design"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps specialist lenses for integration, legacy, domain, UI, product, and standards", () => {
    const doc = readDoctrine();

    [
      "Michael Feathers",
      "Gregor Hohpe",
      "Bobby Woolf",
      "Jez Humble",
      "Dave Farley",
      "Eric Evans",
      "Alistair Cockburn",
      "Don Norman",
      "Jakob Nielsen",
      "Ben Shneiderman",
      "Steve Krug",
      "Alan Cooper",
      "Teresa Torres",
      "Marty Cagan",
      "Melissa Perri",
      "Ryan Singer",
      "OWASP",
      "WCAG",
      "WAI-ARIA",
      "NIST SSDF",
      "ISO/IEC 27001",
      "Figma"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("separates testable doctrine from review judgment", () => {
    const doc = readDoctrine();

    [
      "Automate These",
      "Review These",
      "dependency direction",
      "provider contract",
      "accessibility",
      "p95",
      "p99",
      "domain language",
      "cognitive load",
      "product appetite"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("defines the Engineering Value Gate before adding complexity", () => {
    const doc = readDoctrine();

    [
      "Engineering Value Gate",
      "should this exist",
      "Does this make the product easier to use?",
      "Does this reduce real risk?",
      "Does this make provider implementation deeper?",
      "Does this make future change cheaper?",
      "Does this remove ambiguity for engineers?",
      "new abstraction",
      "new dependency",
      "new provider",
      "new test lane"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("defines a repeatable red-green-refactor decision workflow", () => {
    const doc = readDoctrine();

    [
      "Decision Workflow",
      "Engineering Value Gate",
      "Characterize",
      "Red",
      "Green",
      "Refactor",
      "Govern",
      "Tidy First",
      "Branch by Abstraction",
      "Strangler Fig"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("resolves known tensions between the doctrine sources", () => {
    const doc = readDoctrine();

    [
      "Known Tensions And Resolutions",
      "Clean Architecture vs Tidy First",
      "SOLID boundaries vs simple design",
      "CQRS vs CRUD simplicity",
      "Effect vs plain TypeScript",
      "shared kernel vs bounded contexts",
      "deep-native providers vs uniform adapters",
      "feature catalog vs product outcomes",
      "plugin-local delivery vs backend enterprise needs",
      "security/accessibility vs delivery speed",
      "governance tests vs developer flow"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps backend boundary language aligned with the current scaffold-plus-evidence model", () => {
    const doc = readDoctrine();

    expect(doc).toContain("backend capability is implemented and evidenced");
    expect(doc).toContain("backend-assisted features");
    expect(doc).not.toContain("until a backend exists");
    expect(doc).not.toContain("there is no backend");
  });

  it("keeps source-backed lens cards with enough practical depth", () => {
    const doc = readDoctrine();

    [
      "Lens Cards",
      "Lens card fields",
      "Source-backed idea",
      "Why it matters for FigOps",
      "Use when",
      "Testable signals",
      "Review judgment",
      "Common misuse",
      "FigOps example",
      "Ardalis",
      "Uncle Bob",
      "Kent Beck",
      "Martin Fowler",
      "Michael Feathers",
      "Alistair Cockburn",
      "Gregor Hohpe and Bobby Woolf",
      "Jez Humble and Dave Farley",
      "Eric Evans",
      "Don Norman",
      "Jakob Nielsen",
      "Ben Shneiderman",
      "Steve Krug",
      "Alan Cooper",
      "Teresa Torres",
      "Marty Cagan",
      "Melissa Perri",
      "Ryan Singer",
      "OWASP",
      "WCAG and WAI-ARIA",
      "NIST SSDF and ISO/IEC 27001",
      "Figma"
    ].forEach((term) => {
      expect(doc).toContain(term);
    });
  });

  it("keeps source links so the doctrine can be audited", () => {
    const doc = readDoctrine();

    [
      "https://ardalis.com/clean-architecture-asp-net-core/",
      "https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html",
      "https://www.martinfowler.com/books/refactoring.html",
      "https://www.martinfowler.com/bliki/BoundedContext.html",
      "https://www.pearson.com/en-us/subject-catalog/p/Beck-Test-Driven-Development-By-Example/P200000009421/9780321146533",
      "https://www.nngroup.com/articles/ten-usability-heuristics/",
      "https://continuousdelivery.com/about/",
      "https://www.w3.org/WAI/standards-guidelines/aria/",
      "https://csrc.nist.gov/pubs/sp/800/218/final",
      "https://alistair.cockburn.us/hexagonal-architecture",
      "https://www.domainlanguage.com/ddd/reference/",
      "https://melissaperri.com/blog/2014/08/05/the-build-trap",
      "https://developers.figma.com/docs/plugins/manifest/"
    ].forEach((link) => {
      expect(doc).toContain(link);
    });
  });
});
