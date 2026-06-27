import { describe, expect, it } from "vitest";
import { buildDesignAst, DefaultCompilerFactory } from "@modules/code-generation";
import type { CodegenRequest } from "@modules/code-generation";

const allTargetExpectations = [
  ["angular", ".component.ts", "TYPESCRIPT", "@Component"],
  ["lit", ".ts", "TYPESCRIPT", "LitElement"],
  ["svelte", ".svelte", "HTML", "<script lang=\"ts\">"],
  ["reactNative", ".tsx", "TYPESCRIPT", "Pressable"],
  ["flutter", ".dart", "DART", "StatelessWidget"],
  ["dotNetMaui", ".xaml", "XML", "ContentView"],
  ["ionic", ".html", "HTML", "ion-row"],
  ["solidJs", ".tsx", "TYPESCRIPT", "export const FigOpsGenerated"],
  ["qwik", ".tsx", "TYPESCRIPT", "component$"],
  ["astro", ".astro", "HTML", "---"],
  ["tailwindHtml", ".html", "HTML", "inline-flex"],
  ["htmlCss", ".html", "HTML", "<style>"],
  ["storybook", ".stories.tsx", "TYPESCRIPT", "StoryObj"],
  ["styleDictionary", ".tokens.json", "JSON", "\"$type\""],
  ["componentMapSchema", ".schema.json", "JSON", "\"ComponentMapEntry\""]
] as const;

const request = (framework: CodegenRequest["framework"]): CodegenRequest => ({
  framework,
  componentMap: {
    entries: [
      {
        figmaComponentName: "Primary Button",
        targetComponentName:
          framework === "reactJsx" ? "Button" : framework === "vue" ? "BaseButton" : "MudButton",
        framework
      }
    ]
  },
  snapshot: {
    selectedNodeIds: ["1:1"],
    nodes: [
      {
        id: "1:1",
        name: "Primary Button",
        type: "INSTANCE",
        componentName: "Primary Button",
        children: [{ id: "1:2", name: "Label", type: "TEXT", text: "Submit" }]
      }
    ]
  }
});

const broadRequest = (framework: CodegenRequest["framework"]): CodegenRequest => ({
  framework,
  componentMap: {
    entries: [
      {
        figmaComponentName: "Primary Button",
        targetComponentName: "BaseButton",
        framework,
        defaultProps: { variant: "primary", disabled: false, tabIndex: 0 },
        imports: ["import { BaseButton } from \"@/components/BaseButton\";"]
      }
    ]
  },
  snapshot: {
    selectedNodeIds: ["1:1"],
    nodes: [
      {
        id: "1:1",
        name: "Horizontal Stack / Checkout Actions",
        type: "FRAME",
        fills: [{ type: "SOLID", color: { r: 0.1, g: 0.2, b: 0.3 } }],
        boundVariables: { fills: "color.checkout.background" },
        children: [
          {
            id: "1:2",
            name: "Primary Button",
            type: "INSTANCE",
            componentName: "Primary Button"
          },
          { id: "1:3", name: "Cancel", type: "TEXT", text: "Cancel" }
        ]
      }
    ]
  }
});

describe("code-generation", () => {
  it("uses component dictionary mappings before heuristics", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("mudBlazor");

    expect(compiler.compile(request("mudBlazor")).code).toBe("<MudButton />");
  });

  it("generates React JSX snippets offline", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("reactJsx");

    expect(compiler.compile(request("reactJsx"))).toMatchObject({
      language: "TYPESCRIPT",
      code: "<Button />"
    });
  });

  it.each(allTargetExpectations)(
    "generates %s snippets through the compiler factory",
    (framework, fileExtension, language, expectedContent) => {
      const compiler = new DefaultCompilerFactory().getCompiler(framework as CodegenRequest["framework"]);
      const generated = compiler.compile(broadRequest(framework as CodegenRequest["framework"]));

      expect(generated).toMatchObject({
        framework,
        fileExtension,
        language
      });
      expect(generated.code).toContain(expectedContent);
    }
  );

  it("formats React Native stack styles as valid JSX object literals", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("reactNative");

    expect(compiler.compile(broadRequest("reactNative")).code).toContain(
      'style={{ flexDirection: "row" }}'
    );
  });

  it("generates Vue single-file component snippets offline", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("vue");

    expect(compiler.compile(request("vue"))).toMatchObject({
      language: "HTML",
      fileExtension: ".vue",
      framework: "vue",
      title: "Vue SFC",
      code: "<template>\n  <BaseButton />\n</template>"
    });
  });

  it("adds Vue mapped props using template-safe binding syntax", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("vue");
    const generated = compiler.compile({
      framework: "vue",
      componentMap: {
        entries: [
          {
            figmaComponentName: "Primary Button",
            targetComponentName: "BaseButton",
            framework: "vue",
            defaultProps: { variant: "primary", disabled: false, tabIndex: 0 },
            imports: ["import BaseButton from \"@/components/BaseButton.vue\";"]
          }
        ]
      },
      snapshot: {
        selectedNodeIds: ["1:1"],
        nodes: [
          {
            id: "1:1",
            name: "Primary Button",
            type: "INSTANCE",
            componentName: "Primary Button"
          }
        ]
      }
    });

    expect(generated).toMatchObject({
      imports: ["import BaseButton from \"@/components/BaseButton.vue\";"],
      code: '<template>\n  <BaseButton variant="primary" :disabled="false" :tab-index="0" />\n</template>'
    });
  });

  it("adds mapped default props and snippet metadata", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("reactJsx");
    const generated = compiler.compile({
      framework: "reactJsx",
      componentMap: {
        entries: [
          {
            figmaComponentName: "Primary Button",
            targetComponentName: "Button",
            framework: "reactJsx",
            defaultProps: { variant: "primary", disabled: false, tabIndex: 0 },
            imports: ["import { Button } from \"@/components/Button\";"]
          }
        ]
      },
      snapshot: {
        selectedNodeIds: ["1:1"],
        nodes: [
          {
            id: "1:1",
            name: "Primary Button",
            type: "INSTANCE",
            componentName: "Primary Button"
          }
        ]
      }
    });

    expect(generated).toMatchObject({
      fileExtension: ".tsx",
      framework: "reactJsx",
      sourceNodeIds: ["1:1"],
      imports: ["import { Button } from \"@/components/Button\";"],
      code: "<Button variant=\"primary\" disabled={false} tabIndex={0} />"
    });
  });

  it("redacts secret-shaped values and escapes unsafe attribute text in generated snippets", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("reactJsx");
    const generated = compiler.compile({
      framework: "reactJsx",
      componentMap: {
        entries: [
          {
            figmaComponentName: "Secure Button",
            targetComponentName: "SecureButton",
            framework: "reactJsx",
            defaultProps: {
              accessToken: "ghp_SECRETSECRETSECRET",
              href: "https://example.test/callback?token=secret-token&safe=ok",
              label: "<script>steal()</script>"
            },
            imports: [
              'import { SecureButton } from "@/components/SecureButton?token=secret-token";'
            ]
          }
        ]
      },
      snapshot: {
        selectedNodeIds: ["1:1"],
        nodes: [
          {
            id: "1:1",
            name: "Secure Button",
            type: "INSTANCE",
            componentName: "Secure Button"
          }
        ]
      }
    });

    const generatedText = [generated.code, ...generated.imports].join("\n");
    expect(generatedText).not.toContain("ghp_SECRETSECRETSECRET");
    expect(generatedText).not.toContain("secret-token");
    expect(generatedText).not.toContain("<script>");
    expect(generated.code).toContain("accessToken=\"[redacted]\"");
    expect(generated.code).toContain("token=[redacted]");
    expect(generated.code).toContain("label=\"&lt;script&gt;steal()&lt;/script&gt;\"");
  });

  it("indexes component dictionary lookups across large selections", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("reactJsx");
    let figmaComponentNameReads = 0;
    const entries = Array.from({ length: 80 }, (_, index) => {
      const entry = {
        targetComponentName: `MappedComponent${index}`,
        framework: "reactJsx" as const
      };
      Object.defineProperty(entry, "figmaComponentName", {
        enumerable: true,
        get: () => {
          figmaComponentNameReads += 1;
          return `Mapped Component ${index}`;
        }
      });
      return entry as CodegenRequest["componentMap"]["entries"][number];
    });

    const generated = compiler.compile({
      framework: "reactJsx",
      componentMap: { entries },
      snapshot: {
        selectedNodeIds: ["root"],
        nodes: [
          {
            id: "root",
            name: "Component Grid",
            type: "FRAME",
            children: entries.map((_entry, index) => ({
              id: `mapped-${index}`,
              name: `Mapped Component ${index}`,
              type: "INSTANCE" as const,
              componentName: `Mapped Component ${index}`
            }))
          }
        ]
      }
    });

    expect(generated.code).toContain("<MappedComponent79 />");
    expect(figmaComponentNameReads).toBeLessThanOrEqual(entries.length);
  });

  it("uses AST component props and variants before component-map defaults", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("reactJsx");
    const snapshot: CodegenRequest["snapshot"] = {
      selectedNodeIds: ["1:1"],
      nodes: [
        {
          id: "1:1",
          name: "Primary Button",
          type: "INSTANCE",
          componentName: "Primary Button",
          componentProperties: {
            Variant: { type: "VARIANT", value: "Primary" },
            Disabled: { type: "BOOLEAN", value: false },
            Label: { type: "TEXT", value: "Submit order" }
          }
        }
      ]
    };
    const componentMap: CodegenRequest["componentMap"] = {
      entries: [
        {
          figmaComponentName: "Primary Button",
          targetComponentName: "Button",
          framework: "reactJsx",
          defaultProps: { variant: "secondary", tone: "neutral" }
        }
      ]
    };

    expect(
      compiler.compile({
        framework: "reactJsx",
        snapshot,
        componentMap,
        designAst: buildDesignAst(snapshot, componentMap)
      }).code
    ).toBe('<Button variant="Primary" tone="neutral" disabled={false} label="Submit order" />');
  });

  it("uses AST token references for Style Dictionary output", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("styleDictionary");

    expect(
      compiler.compile({
        framework: "styleDictionary",
        snapshot: { selectedNodeIds: ["1:1"], nodes: [] },
        componentMap: { entries: [] },
        designAst: {
          sourceNodeIds: ["1:1"],
          warnings: [],
          roots: [
            {
              id: "1:1",
              kind: "element",
              name: "Primary Button",
              sourceType: "RECTANGLE",
              tokens: [
                {
                  property: "fills",
                  name: "Color/Action/Primary",
                  fallbackValue: "#1a334d"
                },
                {
                  property: "itemSpacing",
                  name: "Space/300",
                  fallbackValue: "12"
                }
              ],
              children: []
            }
          ]
        }
      }).code
    ).toContain('"color-action-primary": {\n      "$type": "color",\n      "$value": "#1a334d"\n    }');
  });

  it("translates stack-like frames into framework layout components", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("mudBlazor");
    const generated = compiler.compile({
      framework: "mudBlazor",
      componentMap: { entries: [] },
      snapshot: {
        selectedNodeIds: ["1:1"],
        nodes: [
          {
            id: "1:1",
            name: "Vertical Stack / Checkout Actions",
            type: "FRAME",
            children: [
              { id: "1:2", name: "Primary Button", type: "FRAME", children: [] },
              { id: "1:3", name: "Cancel", type: "TEXT", text: "Cancel" }
            ]
          }
        ]
      }
    });

    expect(generated.code).toContain("<MudStack Direction=\"Column\">");
    expect(generated.code).toContain("<MudButton Variant=\"Variant.Filled\">Primary</MudButton>");
    expect(generated.code).toContain("Cancel");
    expect(generated.code).toContain("</MudStack>");
  });

  it("translates stack-like frames into Vue template layout markup", () => {
    const compiler = new DefaultCompilerFactory().getCompiler("vue");
    const generated = compiler.compile({
      framework: "vue",
      componentMap: { entries: [] },
      snapshot: {
        selectedNodeIds: ["1:1"],
        nodes: [
          {
            id: "1:1",
            name: "Horizontal Stack / Checkout Actions",
            type: "FRAME",
            children: [
              { id: "1:2", name: "Primary Button", type: "FRAME", children: [] },
              { id: "1:3", name: "Cancel", type: "TEXT", text: "Cancel" }
            ]
          }
        ]
      }
    });

    expect(generated.code).toContain('<div class="stack stack-row">');
    expect(generated.code).toContain("<button>Primary</button>");
    expect(generated.code).toContain("<span>Cancel</span>");
    expect(generated.code).toContain("</template>");
  });

  it.each([
    ["mudBlazor", '<MudStack Direction="Row">'],
    ["reactJsx", 'className="stack stack-row"'],
    ["vue", 'class="stack stack-row"'],
    ["tailwindHtml", "inline-flex flex-row"]
  ] as const)("uses normalized AST auto-layout direction for %s snippets", (framework, expected) => {
    const compiler = new DefaultCompilerFactory().getCompiler(framework);
    const snapshot: CodegenRequest["snapshot"] = {
      selectedNodeIds: ["1:1"],
      nodes: [
        {
          id: "1:1",
          name: "Checkout Actions",
          type: "FRAME",
          layoutMode: "HORIZONTAL",
          children: [{ id: "1:2", name: "Cancel", type: "TEXT", text: "Cancel" }]
        }
      ]
    };
    const componentMap = { entries: [] };
    const generated = compiler.compile({
      framework,
      snapshot,
      componentMap,
      designAst: buildDesignAst(snapshot, componentMap)
    });

    expect(generated.code).toContain(expected);
  });

  it.each([
    ["reactJsx", 'data-figops-resizing="horizontal:fill;vertical:hug"'],
    ["mudBlazor", 'data-figops-constraints="horizontal:scale;vertical:top-bottom"'],
    ["tailwindHtml", "w-full h-auto"]
  ] as const)("uses AST constraints and resizing metadata for %s snippets", (framework, expected) => {
    const compiler = new DefaultCompilerFactory().getCompiler(framework);
    const snapshot: CodegenRequest["snapshot"] = {
      selectedNodeIds: ["1:1"],
      nodes: [
        {
          id: "1:1",
          name: "Responsive Panel",
          type: "FRAME",
          layoutMode: "HORIZONTAL",
          constraints: { horizontal: "SCALE", vertical: "TOP_BOTTOM" },
          layoutSizingHorizontal: "FILL",
          layoutSizingVertical: "HUG",
          children: [{ id: "1:2", name: "Copy", type: "TEXT", text: "Ready" }]
        }
      ]
    };
    const componentMap = { entries: [] };

    expect(
      compiler.compile({
        framework,
        snapshot,
        componentMap,
        designAst: buildDesignAst(snapshot, componentMap)
      }).code
    ).toContain(expected);
  });
});
