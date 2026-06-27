import { describe, expect, it } from "vitest";
import { BuildTokenInspectionReadModelUseCase } from "@modules/code-generation/Application/BuildTokenInspectionReadModelUseCase";

describe("competitive feature use-case contracts", () => {
  it("keeps BuildTokenInspectionReadModelUseCase output serializable for UI and PublicAPI boundaries", () => {
    const result = new BuildTokenInspectionReadModelUseCase().execute({
      designAst: {
        sourceNodeIds: ["node-1"],
        warnings: [],
        roots: [
          {
            id: "node-1",
            kind: "element",
            name: "Tokenized layer",
            sourceType: "RECTANGLE",
            tokens: [{ property: "fills", name: "color.surface", fallbackValue: "#ffffff" }],
            children: []
          }
        ]
      }
    });

    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });
});
