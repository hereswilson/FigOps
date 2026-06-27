import { describe, expect, it } from "vitest";
import {
  componentNameForDifference,
  groupImplementationDifferences,
  severityLabel
} from "@modules/implementation-intake/UI/implementationDifferenceGroups";

describe("implementation difference grouping", () => {
  it("groups differences by component and severity for reviewable UI sections", () => {
    const groups = groupImplementationDifferences([
      {
        id: "token-mismatch:layout-1:fills",
        kind: "token-mismatch",
        severity: "review",
        path: "CheckoutShell.tokens.fills",
        message: "Token differs."
      },
      {
        id: "spacing-mismatch:layout-1:gap",
        kind: "spacing-mismatch",
        severity: "review",
        path: "CheckoutShell.layout.gap",
        message: "Gap differs."
      },
      {
        id: "extra-component:debug:DebugPanel",
        kind: "extra-component",
        severity: "info",
        path: "DebugPanel",
        message: "Extra component."
      }
    ]);

    expect(groups).toEqual([
      {
        id: "CheckoutShell:review",
        componentName: "CheckoutShell",
        severity: "review",
        differences: [
          expect.objectContaining({ id: "token-mismatch:layout-1:fills" }),
          expect.objectContaining({ id: "spacing-mismatch:layout-1:gap" })
        ]
      },
      {
        id: "DebugPanel:info",
        componentName: "DebugPanel",
        severity: "info",
        differences: [expect.objectContaining({ id: "extra-component:debug:DebugPanel" })]
      }
    ]);
  });

  it("derives component labels and severity labels without React rendering", () => {
    expect(
      componentNameForDifference({
        id: "state-mismatch:button:selected",
        kind: "state-mismatch",
        severity: "review",
        path: "BaseButton.state.selected",
        message: "State differs."
      })
    ).toBe("BaseButton");
    expect(severityLabel("info")).toBe("Info");
    expect(severityLabel("review")).toBe("Review");
  });
});
