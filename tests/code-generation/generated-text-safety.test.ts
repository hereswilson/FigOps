import { describe, expect, it } from "vitest";
import type { CodegenFramework } from "@core/codegen/ComponentMap";
import { DefaultCompilerFactory } from "@modules/code-generation/Infrastructure/DefaultCompilerFactory";

describe("generated design text stays literal", () => {
  it.each<CodegenFramework>([
    "reactJsx", "plainRazor", "mudBlazor", "radzen", "vue", "svelte",
    "angular", "lit", "solidJs", "qwik", "astro", "reactNative", "mui", "antDesign"
  ])("does not compile design text as %s expressions or markup", (framework) => {
    const text = "{danger()} @Danger() <script>bad()</script> & &#123;";
    const code = new DefaultCompilerFactory().getCompiler(framework).compile({
      framework,
      componentMap: { entries: [] },
      snapshot: {
        selectedNodeIds: ["text"],
        nodes: [{ id: "text", name: "Label", type: "TEXT", text }]
      }
    }).code;
    expect(code).not.toContain("{danger()}");
    expect(code).not.toContain("@Danger()");
    expect(code).not.toContain("<script>");
    expect(code).toContain("&amp; &amp;#123;");
  });

  it.each<CodegenFramework>(["angular", "lit"])("does not escape the %s template literal", (framework) => {
    const code = new DefaultCompilerFactory().getCompiler(framework).compile({
      framework, componentMap: { entries: [] },
      snapshot: { selectedNodeIds: ["text"], nodes: [{ id: "text", name: "Label", type: "TEXT", text: "` ${danger()} \\n" }] }
    }).code;
    expect(code).toContain("&#96; $&#123;danger()&#125; &#92;n");
  });
});
