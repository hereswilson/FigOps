import { describe, expect, it } from "vitest";
import { createFigOpsPluginBridgeValidator } from "@app/FigOpsPluginBridgeValidation";

const validate = (message: Record<string, unknown> & { type: string }) => createFigOpsPluginBridgeValidator()({
  kind: "figops-request", id: "audit", dispatch: "send", message
});

describe("audit fix bridge contracts", () => {
  it("allows actual-selection reads but does not accept caller-supplied AST on the runtime query", () => {
    expect(validate({ type: "codegen.getDesignAst" }).ok).toBe(true);
    expect(validate({ type: "codegen.getDesignAst", designAst: {} }).ok).toBe(false);
  });
  it("saves a real runtime baseline, not caller-invented history", () => {
    expect(validate({ type: "implementationIntake.saveDesignComparisonBaseline" }).ok).toBe(true);
    expect(validate({ type: "implementationIntake.saveDesignComparisonBaseline", baseline: {} }).ok).toBe(false);
  });
  it("allows explicit auto-source design specs while rejecting whitespace-only placeholders", () => {
    expect(validate({ type: "task.pushDesignSpec", itemId: "42", markdownSpec: "", designTokens: {} }).ok).toBe(true);
    expect(validate({ type: "task.pushDesignSpec", itemId: "42", markdownSpec: "   ", designTokens: {} }).ok).toBe(false);
  });
});
