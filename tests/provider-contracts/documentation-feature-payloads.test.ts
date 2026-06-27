import { describe, expect, it } from "vitest";
import {
  buildDesignSystemReleaseDocumentation,
  buildLivingTokenDocumentation
} from "@modules/documentation-management/Domain/DocumentationPorts";

describe("DocumentationPorts competitive feature payloads", () => {
  it("renders living handoff and token documentation without requiring a backend", () => {
    expect(
      buildLivingTokenDocumentation({
        title: "Checkout handoff",
        taskLinks: ["ADO #123"],
        tokenReferences: [
          {
            nodeName: "Primary Button",
            property: "fills",
            tokenName: "color.action.primary",
            fallbackValue: "#0033ff",
            implementationStatus: "mismatch"
          }
        ],
        providerDiagnostics: ["GitHub source control is degraded: read-only token."],
        qaFindings: ["Desktop baseline accepted."]
      })
    ).toEqual({
      title: "Checkout handoff",
      markdown:
        "# Checkout handoff\n\n" +
        "## Linked Work\n\n- ADO #123\n\n" +
        "## Tokens\n\n- Primary Button `fills` -> `color.action.primary` (fallback `#0033ff`, mismatch)\n\n" +
        "## Provider Diagnostics\n\n- GitHub source control is degraded: read-only token.\n\n" +
        "## Visual QA\n\n- Desktop baseline accepted."
    });
  });

  it("renders design-system status and release documentation payloads", () => {
    expect(
      buildDesignSystemReleaseDocumentation({
        title: "Design System Release 2026.06",
        components: [
          {
            name: "Button",
            status: "implemented",
            changedLinks: ["https://figma.com/file/checkout?node-id=button"],
            tokenCoveragePercent: 100,
            implementationLinks: ["https://github.com/acme/web/pull/42"]
          },
          {
            name: "Checkout Card",
            status: "needs-review",
            changedLinks: ["https://figma.com/file/checkout?node-id=card"],
            tokenCoveragePercent: 72,
            implementationLinks: []
          }
        ],
        releaseSummary: "Checkout primitives are ready for engineering review."
      })
    ).toEqual({
      title: "Design System Release 2026.06",
      markdown:
        "# Design System Release 2026.06\n\n" +
        "Checkout primitives are ready for engineering review.\n\n" +
        "## Component Status\n\n" +
        "| Component | Status | Token Coverage | Changed Links | Implementation Links |\n" +
        "| --- | --- | ---: | --- | --- |\n" +
        "| Button | implemented | 100% | https://figma.com/file/checkout?node-id=button | https://github.com/acme/web/pull/42 |\n" +
        "| Checkout Card | needs-review | 72% | https://figma.com/file/checkout?node-id=card |  |"
    });
  });
});
