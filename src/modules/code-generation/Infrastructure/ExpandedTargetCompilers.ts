import { extractDesignTokensFromSnapshot } from "@core/figma/DesignTokens";
import type { SelectionNodeSnapshot } from "@core/figma/SelectionSnapshot";
import type { ComponentMapEntry, CodegenFramework } from "@core/codegen/ComponentMap";
import type { CodegenRequest, GeneratedSnippet, ICodeCompiler } from "../Domain/CodegenTypes";
import {
  childrenCode,
  componentPropsForNode,
  customElementTag,
  escapeAttribute,
  escapeText,
  indent,
  isButtonLike,
  kebabCase,
  layoutMetadataAttributes,
  mappedComponent,
  mappedComponentTagForNode,
  safeGeneratedText,
  snippet,
  stackDirection,
  tailwindSizingClasses,
  textContent
} from "./compilerHelpers";

export class AngularCompiler implements ICodeCompiler {
  readonly framework = "angular" as const;

  compile(request: CodegenRequest) {
    const template = htmlNode(request.snapshot.nodes, request, {
      syntax: "angular"
    });

    return snippet(
      "Angular Component",
      this.framework,
      `import { Component } from "@angular/core";\n\n@Component({\n  selector: "figops-generated",\n  standalone: true,\n  template: \`\n${indent(template)}\n  \`\n})\nexport class FigOpsGeneratedComponent {}`,
      request
    );
  }
}

export class LitCompiler implements ICodeCompiler {
  readonly framework = "lit" as const;

  compile(request: CodegenRequest) {
    const template = htmlNode(request.snapshot.nodes, request, {
      mappedTagName: customElementTag,
      syntax: "kebab"
    });

    return snippet(
      "Web Components / Lit",
      this.framework,
      `import { LitElement, html } from "lit";\nimport { customElement } from "lit/decorators.js";\n\n@customElement("figops-generated")\nexport class FigOpsGenerated extends LitElement {\n  render() {\n    return html\`\n${indent(template)}\n    \`;\n  }\n}`,
      request
    );
  }
}

export class SvelteCompiler implements ICodeCompiler {
  readonly framework = "svelte" as const;

  compile(request: CodegenRequest) {
    const imports = request.componentMap.entries.flatMap((entry) => entry.imports ?? []);
    const template = htmlNode(request.snapshot.nodes, request, {
      syntax: "svelte"
    });
    const script = [`<script lang="ts">`, ...imports.map((line) => `  ${line}`), `</script>`].join(
      "\n"
    );

    return snippet("Svelte", this.framework, `${script}\n\n${template}`, request);
  }
}

export class IonicCompiler implements ICodeCompiler {
  readonly framework = "ionic" as const;

  compile(request: CodegenRequest) {
    return snippet(
      "Ionic",
      this.framework,
      htmlNode(request.snapshot.nodes, request, {
        button: (node) => `<ion-button>${escapeText(textContent(node))}</ion-button>`,
        fallbackContainer: "ion-content",
        stack: (direction, children) =>
          direction === "Row"
            ? `<ion-row>\n${indent(children)}\n</ion-row>`
            : `<ion-list>\n${indent(children)}\n</ion-list>`,
        syntax: "kebab",
        text: (node) => `<ion-text>${escapeText(textContent(node))}</ion-text>`
      }),
      request
    );
  }
}

export class AstroCompiler implements ICodeCompiler {
  readonly framework = "astro" as const;

  compile(request: CodegenRequest) {
    const imports = request.componentMap.entries.flatMap((entry) => entry.imports ?? []);
    const frontmatter = ["---", ...imports, "---"].join("\n");
    const template = htmlNode(request.snapshot.nodes, request, {
      syntax: "markup"
    });

    return snippet("Astro", this.framework, `${frontmatter}\n${template}`, request);
  }
}

export class TailwindHtmlCompiler implements ICodeCompiler {
  readonly framework = "tailwindHtml" as const;

  compile(request: CodegenRequest) {
    return snippet(
      "Tailwind HTML",
      this.framework,
      htmlNode(request.snapshot.nodes, request, {
        button: (node) =>
          `<button class="inline-flex items-center rounded px-3 py-2 text-sm font-medium">${escapeText(
            textContent(node)
          )}</button>`,
        stack: (direction, children, node, request) => {
          const flex = direction === "Row" ? "flex-row" : "flex-col";
          const sizing = tailwindSizingClasses(node, request);
          const sizingClasses = sizing ? ` ${sizing}` : "";
          return `<div class="inline-flex ${flex} gap-4${sizingClasses}">\n${indent(children)}\n</div>`;
        },
        syntax: "markup",
        text: (node) => `<span class="text-sm">${escapeText(textContent(node))}</span>`
      }),
      request
    );
  }
}

export class HtmlCssCompiler implements ICodeCompiler {
  readonly framework = "htmlCss" as const;

  compile(request: CodegenRequest) {
    const markup = htmlNode(request.snapshot.nodes, request, {
      button: (node) => `<button class="figops-button">${escapeText(textContent(node))}</button>`,
      stack: (direction, children) => {
        const className = direction === "Row" ? "figops-stack figops-stack-row" : "figops-stack";
        return `<div class="${className}">\n${indent(children)}\n</div>`;
      },
      syntax: "markup",
      text: (node) => `<span class="figops-text">${escapeText(textContent(node))}</span>`
    });

    return snippet(
      "HTML/CSS",
      this.framework,
      `<style>\n.figops-stack { display: flex; flex-direction: column; gap: 1rem; }\n.figops-stack-row { flex-direction: row; }\n.figops-button { padding: 0.5rem 0.75rem; }\n.figops-text { font: inherit; }\n</style>\n${markup}`,
      request
    );
  }
}

export class SolidJsCompiler implements ICodeCompiler {
  readonly framework = "solidJs" as const;

  compile(request: CodegenRequest) {
    const markup = jsxNode(request.snapshot.nodes, request, { classAttribute: "class" });

    return snippet(
      "Solid JSX",
      this.framework,
      `export const FigOpsGenerated = () => (\n${indent(markup)}\n);`,
      request
    );
  }
}

export class QwikCompiler implements ICodeCompiler {
  readonly framework = "qwik" as const;

  compile(request: CodegenRequest) {
    const markup = jsxNode(request.snapshot.nodes, request, { classAttribute: "class" });

    return snippet(
      "Qwik",
      this.framework,
      `import { component$ } from "@builder.io/qwik";\n\nexport default component$(() => (\n${indent(markup)}\n));`,
      request
    );
  }
}

export class StorybookCompiler implements ICodeCompiler {
  readonly framework = "storybook" as const;

  compile(request: CodegenRequest) {
    const markup = jsxNode(request.snapshot.nodes, request, { classAttribute: "className" });

    return snippet(
      "Storybook CSF",
      this.framework,
      `import type { Meta, StoryObj } from "@storybook/react";\n\nconst meta = {\n  title: "FigOps/Generated"\n} satisfies Meta;\n\nexport default meta;\ntype Story = StoryObj;\n\nexport const Generated: Story = {\n  render: () => (\n${indent(markup)}\n  )\n};`,
      request
    );
  }
}

export class MuiCompiler implements ICodeCompiler {
  readonly framework = "mui" as const;

  compile(request: CodegenRequest) {
    const rendered = uiLibraryNode(request.snapshot.nodes, request, {
      componentImport: 'import Button from "@mui/material/Button";',
      componentName: "Button",
      propTransform: (props) => normalizeVariant(props)
    });

    return uiLibrarySnippet("MUI", this.framework, rendered, request, [
      'import Button from "@mui/material/Button";'
    ]);
  }
}

export class AntDesignCompiler implements ICodeCompiler {
  readonly framework = "antDesign" as const;

  compile(request: CodegenRequest) {
    const rendered = uiLibraryNode(request.snapshot.nodes, request, {
      componentImport: 'import { Button } from "antd";',
      componentName: "Button",
      propTransform: (props) => {
        const normalized = normalizeVariant(props);
        const { variant, ...rest } = normalized;
        return {
          ...(variant ? { type: variant === "primary" ? "primary" : "default" } : {}),
          ...rest
        };
      }
    });

    return uiLibrarySnippet("Ant Design", this.framework, rendered, request, [
      'import { Button } from "antd";'
    ]);
  }
}

export class ShadcnRadixCompiler implements ICodeCompiler {
  readonly framework = "shadcnRadix" as const;

  compile(request: CodegenRequest) {
    const rendered = uiLibraryNode(request.snapshot.nodes, request, {
      componentImport: 'import { Button } from "@/components/ui/button";',
      componentName: "Button",
      propTransform: normalizeVariant
    });

    return uiLibrarySnippet("shadcn/Radix", this.framework, rendered, request, [
      'import { Button } from "@/components/ui/button";'
    ]);
  }
}

export class CssModulesCompiler implements ICodeCompiler {
  readonly framework = "cssModules" as const;

  compile(request: CodegenRequest) {
    return snippet(
      "CSS Modules",
      this.framework,
      `.figopsStack {\n  display: flex;\n  gap: 1rem;\n}\n\n.figopsButton {\n  min-height: 2.5rem;\n}`,
      request
    );
  }
}

export class ScssCompiler implements ICodeCompiler {
  readonly framework = "scss" as const;

  compile(request: CodegenRequest) {
    return snippet(
      "Sass/SCSS",
      this.framework,
      `$figops-gap: 1rem;\n\n.figops-stack {\n  display: flex;\n  gap: $figops-gap;\n}`,
      request
    );
  }
}

export class StyledComponentsCompiler implements ICodeCompiler {
  readonly framework = "styledComponents" as const;

  compile(request: CodegenRequest) {
    return snippet(
      "Styled Components",
      this.framework,
      `import styled from "styled-components";\n\nexport const FigOpsStack = styled.div\`\n  display: flex;\n  gap: 1rem;\n\`;`,
      request
    );
  }
}

export class EmailHtmlCompiler implements ICodeCompiler {
  readonly framework = "emailHtml" as const;

  compile(request: CodegenRequest) {
    return snippet(
      "Email-safe HTML",
      this.framework,
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">\n  <tr>\n    <td style="font-family: Arial, sans-serif;">${escapeText(
        request.snapshot.nodes[0]?.name ?? "FigOps handoff"
      )}</td>\n  </tr>\n</table>`,
      request
    );
  }
}

export class ReactNativeCompiler implements ICodeCompiler {
  readonly framework = "reactNative" as const;

  compile(request: CodegenRequest) {
    const markup = reactNativeNode(request.snapshot.nodes, request);

    return snippet(
      "React Native",
      this.framework,
      `import { Pressable, Text, View } from "react-native";\n\nexport const FigOpsGenerated = () => (\n${indent(markup)}\n);`,
      request
    );
  }
}

export class FlutterCompiler implements ICodeCompiler {
  readonly framework = "flutter" as const;

  compile(request: CodegenRequest) {
    const body = flutterNode(request.snapshot.nodes, request);

    return snippet(
      "Flutter",
      this.framework,
      `import 'package:flutter/widgets.dart';\n\nclass FigOpsGenerated extends StatelessWidget {\n  const FigOpsGenerated({super.key});\n\n  @override\n  Widget build(BuildContext context) {\n    return ${body};\n  }\n}`,
      request
    );
  }
}

export class DotNetMauiCompiler implements ICodeCompiler {
  readonly framework = "dotNetMaui" as const;

  compile(request: CodegenRequest) {
    const markup = mauiNode(request.snapshot.nodes, request);

    return snippet(
      ".NET MAUI",
      this.framework,
      `<ContentView xmlns="http://schemas.microsoft.com/dotnet/2021/maui">\n${indent(markup)}\n</ContentView>`,
      request
    );
  }
}

export class StyleDictionaryCompiler implements ICodeCompiler {
  readonly framework = "styleDictionary" as const;

  compile(request: CodegenRequest) {
    const rawTokens = request.designAst
      ? extractDesignTokensFromAst(request)
      : extractDesignTokensFromSnapshot(request.snapshot);
    const tokens = Object.fromEntries(
      Object.entries(rawTokens).map(([name, value]) => [
        tokenName(name),
        {
          $type: value.startsWith("#") || value.startsWith("rgba(") ? "color" : "dimension",
          $value: value
        }
      ])
    );

    return snippet(
      "Style Dictionary Tokens",
      this.framework,
      JSON.stringify({ tokens }, null, 2),
      request
    );
  }
}

const extractDesignTokensFromAst = (request: CodegenRequest): Record<string, string> => {
  const tokens = new Map<string, string>();
  const visit = (node: NonNullable<CodegenRequest["designAst"]>["roots"][number]) => {
    node.tokens.forEach((token) => {
      tokens.set(token.name, token.fallbackValue ?? token.name);
    });
    node.children.forEach(visit);
  };

  request.designAst?.roots.forEach(visit);
  return Object.fromEntries(tokens);
};

export class ComponentMapSchemaCompiler implements ICodeCompiler {
  readonly framework = "componentMapSchema" as const;

  compile(request: CodegenRequest) {
    return snippet(
      "Component Map Schema",
      this.framework,
      JSON.stringify(componentMapSchema, null, 2),
      request
    );
  }
}

type HtmlSyntax = "angular" | "kebab" | "markup" | "svelte" | "vue";

interface HtmlNodeOptions {
  readonly button?: (node: SelectionNodeSnapshot) => string;
  readonly fallbackContainer?: string;
  readonly mappedTagName?: (targetComponentName: string) => string;
  readonly stack?: (
    direction: "Column" | "Row",
    children: string,
    node: SelectionNodeSnapshot,
    request: CodegenRequest
  ) => string;
  readonly syntax: HtmlSyntax;
  readonly text?: (node: SelectionNodeSnapshot) => string;
}

const htmlNode = (
  nodes: readonly SelectionNodeSnapshot[],
  request: CodegenRequest,
  options: HtmlNodeOptions
): string => nodes.map((node) => htmlNodeSingle(node, request, options)).join("\n");

const htmlNodeSingle = (
  node: SelectionNodeSnapshot,
  request: CodegenRequest,
  options: HtmlNodeOptions
): string => {
  const mapped = mappedComponent(node, request);
  if (mapped) {
    return mappedComponentTagForNode(node, request, mapped, {
      syntax: options.syntax,
      tagName: options.mappedTagName
    });
  }

  if (node.type === "TEXT") {
    return options.text?.(node) ?? `<span>${escapeText(textContent(node))}</span>`;
  }

  if (isButtonLike(node)) {
    return options.button?.(node) ?? `<button>${escapeText(textContent(node))}</button>`;
  }

  const children = childrenCode(node, (child) => htmlNodeSingle(child, request, options));
  const direction = stackDirection(node, request);
  if (direction && children) {
    const attributes = layoutMetadataAttributes(node, request);
    return (
      options.stack?.(direction, children, node, request) ??
      `<div class="${direction === "Row" ? "stack stack-row" : "stack stack-column"}"${attributes}>\n${indent(
        children
      )}\n</div>`
    );
  }

  const tag = options.fallbackContainer ?? "div";
  const attributes = layoutMetadataAttributes(node, request);
  return children ? `<${tag}${attributes}>\n${indent(children)}\n</${tag}>` : `<${tag}${attributes}></${tag}>`;
};

const jsxNode = (
  nodes: readonly SelectionNodeSnapshot[],
  request: CodegenRequest,
  options: { readonly classAttribute: "class" | "className" }
): string => nodes.map((node) => jsxNodeSingle(node, request, options)).join("\n");

const jsxNodeSingle = (
  node: SelectionNodeSnapshot,
  request: CodegenRequest,
  options: { readonly classAttribute: "class" | "className" }
): string => {
  const mapped = mappedComponent(node, request);
  if (mapped) return mappedComponentTagForNode(node, request, mapped, { syntax: "jsx" });
  if (node.type === "TEXT") return `<span>${escapeText(textContent(node))}</span>`;
  if (isButtonLike(node)) return `<button>${escapeText(textContent(node))}</button>`;

  const direction = stackDirection(node, request);
  const children = childrenCode(node, (child) => jsxNodeSingle(child, request, options));
  if (direction) {
    const className = direction === "Row" ? "stack stack-row" : "stack stack-column";
    return children
      ? `<div ${options.classAttribute}="${className}">\n${indent(children)}\n</div>`
      : `<div ${options.classAttribute}="${className}" />`;
  }

  return children ? `<div>\n${indent(children)}\n</div>` : "<div />";
};

interface UiLibraryOptions {
  readonly componentImport: string;
  readonly componentName: string;
  readonly propTransform?: (
    props: Record<string, string | number | boolean>
  ) => Record<string, string | number | boolean>;
}

const uiLibraryNode = (
  nodes: readonly SelectionNodeSnapshot[],
  request: CodegenRequest,
  options: UiLibraryOptions
): string => nodes.map((node) => uiLibraryNodeSingle(node, request, options)).join("\n");

const uiLibraryNodeSingle = (
  node: SelectionNodeSnapshot,
  request: CodegenRequest,
  options: UiLibraryOptions
): string => {
  const mapped = mapEntryForNodeIgnoringFramework(node, request);
  if (mapped || isButtonLike(node)) {
    const props = options.propTransform?.(
      componentPropsForNode(node, request, mapped ?? fallbackButtonEntry(node, options.componentName))
    ) ?? componentPropsForNode(node, request, mapped ?? fallbackButtonEntry(node, options.componentName));
    const { label, ...rest } = props;
    const childText = typeof label === "string" ? label : textContent(node);
    return uiLibraryTag(mapped?.targetComponentName ?? options.componentName, rest, childText);
  }

  if (node.type === "TEXT") {
    return `<span>${escapeText(textContent(node))}</span>`;
  }

  const children = childrenCode(node, (child) => uiLibraryNodeSingle(child, request, options));
  return children ? `<div>\n${indent(children)}\n</div>` : "<div />";
};

const uiLibraryTag = (
  componentName: string,
  props: Record<string, string | number | boolean>,
  childText: string
): string => {
  const attributes = Object.entries(props)
    .map(([name, value]) =>
      typeof value === "string" ? `${name}="${escapeAttribute(value)}"` : `${name}={${String(value)}}`
    )
    .join(" ");
  const tag = attributes ? `<${componentName} ${attributes}` : `<${componentName}`;
  return `${tag}>${escapeText(childText)}</${componentName}>`;
};

const uiLibrarySnippet = (
  title: string,
  framework: CodegenFramework,
  code: string,
  request: CodegenRequest,
  imports: readonly string[]
): GeneratedSnippet => ({
  title,
  language: "TYPESCRIPT",
  code: safeGeneratedText(code),
  framework,
  fileExtension: ".tsx",
  imports: imports.map(safeGeneratedText),
  sourceNodeIds: request.snapshot.selectedNodeIds
});

const normalizeVariant = (
  props: Record<string, string | number | boolean>
): Record<string, string | number | boolean> => ({
  ...props,
  ...(typeof props.variant === "string" ? { variant: props.variant.toLowerCase() } : {})
});

const mapEntryForNodeIgnoringFramework = (
  node: SelectionNodeSnapshot,
  request: CodegenRequest
): ComponentMapEntry | undefined => {
  const key = (node.componentName ?? node.name).toLowerCase();
  return request.componentMap.entries.find((entry) => entry.figmaComponentName.toLowerCase() === key);
};

const fallbackButtonEntry = (
  node: SelectionNodeSnapshot,
  targetComponentName: string
): ComponentMapEntry => ({
  figmaComponentName: node.componentName ?? node.name,
  targetComponentName
});

const reactNativeNode = (
  nodes: readonly SelectionNodeSnapshot[],
  request: CodegenRequest
): string => nodes.map((node) => reactNativeNodeSingle(node, request)).join("\n");

const reactNativeNodeSingle = (
  node: SelectionNodeSnapshot,
  request: CodegenRequest
): string => {
  const mapped = mappedComponent(node, request);
  if (mapped) return mappedComponentTagForNode(node, request, mapped, { syntax: "jsx" });
  if (node.type === "TEXT") return `<Text>${escapeText(textContent(node))}</Text>`;
  if (isButtonLike(node)) {
    return `<Pressable>\n  <Text>${escapeText(textContent(node))}</Text>\n</Pressable>`;
  }

  const direction = stackDirection(node, request);
  const children = childrenCode(node, (child) => reactNativeNodeSingle(child, request));
  const style = direction === "Row" ? "{ flexDirection: \"row\" }" : "{ flexDirection: \"column\" }";
  return children
    ? `<View style={${style}}>\n${indent(children)}\n</View>`
    : `<View style={${style}} />`;
};

const flutterNode = (
  nodes: readonly SelectionNodeSnapshot[],
  request: CodegenRequest
): string => {
  if (nodes.length === 1) {
    return flutterNodeSingle(nodes[0], request);
  }

  return `Column(children: [\n${indent(nodes.map((node) => flutterNodeSingle(node, request)).join(",\n"))}\n])`;
};

const flutterNodeSingle = (node: SelectionNodeSnapshot, request: CodegenRequest): string => {
  const mapped = mappedComponent(node, request);
  if (mapped) {
    return flutterMappedComponent(
      mappedComponentFlutterName(mapped.targetComponentName),
      componentPropsForNode(node, request, mapped)
    );
  }
  if (node.type === "TEXT") return `Text('${escapeDartString(textContent(node))}')`;
  if (isButtonLike(node)) {
    return `TextButton(onPressed: () {}, child: Text('${escapeDartString(textContent(node))}'))`;
  }

  const direction = stackDirection(node, request);
  const widget = direction === "Row" ? "Row" : "Column";
  const children = node.children?.map((child) => flutterNodeSingle(child, request)) ?? [];
  return children.length > 0
    ? `${widget}(children: [\n${indent(children.join(",\n"))}\n])`
    : `${widget}(children: const [])`;
};

const mauiNode = (nodes: readonly SelectionNodeSnapshot[], request: CodegenRequest): string =>
  nodes.map((node) => mauiNodeSingle(node, request)).join("\n");

const mauiNodeSingle = (node: SelectionNodeSnapshot, request: CodegenRequest): string => {
  const mapped = mappedComponent(node, request);
  if (mapped) return mauiMappedComponent(mapped.targetComponentName, componentPropsForNode(node, request, mapped));
  if (node.type === "TEXT") return `<Label Text="${escapeAttribute(textContent(node))}" />`;
  if (isButtonLike(node)) return `<Button Text="${escapeAttribute(textContent(node))}" />`;

  const direction = stackDirection(node, request);
  const tag = direction === "Row" ? "HorizontalStackLayout" : "VerticalStackLayout";
  const children = childrenCode(node, (child) => mauiNodeSingle(child, request));
  return children ? `<${tag}>\n${indent(children)}\n</${tag}>` : `<${tag} />`;
};

const flutterMappedComponent = (
  componentName: string,
  props: Record<string, string | number | boolean> | undefined
): string => {
  const entries = Object.entries(props ?? {});
  if (entries.length === 0) return `${componentName}()`;

  const args = entries
    .map(([name, value]) =>
      typeof value === "string" ? `${name}: '${escapeDartString(value)}'` : `${name}: ${String(value)}`
    )
    .join(", ");
  return `${componentName}(${args})`;
};

const mappedComponentFlutterName = (name: string): string =>
  name
    .replace(/[^a-zA-Z0-9]/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((part) => `${part[0].toUpperCase()}${part.slice(1)}`)
    .join("");

const mauiMappedComponent = (
  componentName: string,
  props: Record<string, string | number | boolean> | undefined
): string => {
  const attributes = Object.entries(props ?? {})
    .map(([name, value]) => `${pascalCase(name)}="${escapeAttribute(mauiValue(value))}"`)
    .join(" ");

  return attributes ? `<${componentName} ${attributes} />` : `<${componentName} />`;
};

const mauiValue = (value: string | number | boolean): string => {
  if (typeof value === "boolean") return value ? "True" : "False";
  return String(value);
};

const pascalCase = (value: string): string => `${value[0].toUpperCase()}${value.slice(1)}`;

const escapeDartString = (value: string): string => value.replaceAll("'", "\\'");

const tokenName = (value: string): string => kebabCase(value).replace(/[^a-z0-9-]/g, "-");

const componentMapSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "ComponentMap",
  type: "object",
  required: ["entries"],
  properties: {
    entries: {
      type: "array",
      items: {
        title: "ComponentMapEntry",
        type: "object",
        required: ["figmaComponentName", "targetComponentName"],
        properties: {
          figmaComponentName: { type: "string" },
          targetComponentName: { type: "string" },
          framework: { type: "string" },
          defaultProps: { type: "object" },
          imports: {
            type: "array",
            items: { type: "string" }
          }
        }
      }
    }
  }
};
