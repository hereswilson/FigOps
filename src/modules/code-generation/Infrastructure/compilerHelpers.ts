import type { SelectionNodeSnapshot } from "@core/figma/SelectionSnapshot";
import { toCamelCase, toKebabCase } from "@core/text/Naming";
import { redactSensitiveText } from "@core/errors/AppError";
import type {
  CodegenRequest,
  GeneratedSnippet
} from "../Domain/CodegenTypes";
import type { CodegenFramework, ComponentMapEntry } from "@core/codegen/ComponentMap";

export const mappedComponent = (
  node: SelectionNodeSnapshot,
  request: CodegenRequest
): ComponentMapEntry | undefined => {
  return componentIndexForRequest(request).get(componentLookupKey(node.componentName ?? node.name));
};

export const textContent = (node: SelectionNodeSnapshot): string => {
  if (node.text) return node.text;
  const childText = joinMapped(node.children, textContent, " ");
  return childText || node.name.replace(/button/i, "").trim() || "Submit";
};

export const isButtonLike = (node: SelectionNodeSnapshot): boolean => {
  return /button|cta|submit/i.test(`${node.name} ${node.componentName ?? ""}`);
};

export const childrenCode = (
  node: SelectionNodeSnapshot,
  compileNode: (node: SelectionNodeSnapshot) => string
): string => {
  return joinMapped(node.children, compileNode, "\n");
};

export const snippet = (
  title: string,
  framework: CodegenFramework,
  code: string,
  request: CodegenRequest
): GeneratedSnippet => ({
  title,
  language: languageForFramework(framework),
  code:
    request.snapshot.selectedNodeIds.length === 0 && code.trim().length === 0
      ? "Select a Figma node and generate a snippet."
      : safeGeneratedText(code),
  framework,
  fileExtension: fileExtensionForFramework(framework),
  imports: collectImports(request),
  sourceNodeIds: request.snapshot.selectedNodeIds
});

const propsFromRecord = (
  propRecord: Record<string, string | number | boolean>,
  options: { readonly syntax: "angular" | "kebab" | "markup" | "jsx" | "svelte" | "vue" }
): string => {
  const props = Object.entries(propRecord);
  if (props.length === 0) {
    return "";
  }

  return props
    .map(([name, value]) => {
      const propName = ["kebab", "vue"].includes(options.syntax) ? kebabCase(name) : name;
      if (typeof value === "string") {
        return `${propName}="${escapeAttribute(value)}"`;
      }

      if (options.syntax === "jsx") {
        return `${propName}={${String(value)}}`;
      }

      if (options.syntax === "svelte") {
        return `${propName}={${String(value)}}`;
      }

      if (options.syntax === "angular") {
        return `[${propName}]="${String(value)}"`;
      }

      if (options.syntax === "vue") {
        return `:${propName}="${String(value)}"`;
      }

      return `${propName}="${String(value)}"`;
    })
    .join(" ");
};

const mappedComponentTag = (
  entry: ComponentMapEntry,
  options: {
    readonly syntax: "angular" | "kebab" | "markup" | "jsx" | "svelte" | "vue";
    readonly tagName?: (targetComponentName: string) => string;
  },
  propsOverride?: Record<string, string | number | boolean>
): string => {
  const props = propsFromRecord(propsOverride ?? entry.defaultProps ?? {}, options);
  const tagName = options.tagName?.(entry.targetComponentName) ?? entry.targetComponentName;
  return props ? `<${tagName} ${props} />` : `<${tagName} />`;
};

export const mappedComponentTagForNode = (
  node: SelectionNodeSnapshot,
  request: CodegenRequest,
  entry: ComponentMapEntry,
  options: {
    readonly syntax: "angular" | "kebab" | "markup" | "jsx" | "svelte" | "vue";
    readonly tagName?: (targetComponentName: string) => string;
  }
): string => mappedComponentTag(entry, options, componentPropsForNode(node, request, entry));

export const componentPropsForNode = (
  node: SelectionNodeSnapshot,
  request: CodegenRequest,
  entry: ComponentMapEntry
): Record<string, string | number | boolean> => {
  const componentNode = findAstNodeById(node.id, request);
  if (componentNode?.kind !== "component") {
    return entry.defaultProps ?? {};
  }

  return {
    ...(entry.defaultProps ?? {}),
    ...Object.fromEntries(
      (componentNode.component.variants ?? []).map((variant) => [
        toCamelCase(variant.name),
        variant.value
      ])
    ),
    ...Object.fromEntries(
      (componentNode.component.states ?? []).map((state) => [toCamelCase(state.name), state.value])
    ),
    ...(componentNode.component.props ?? {})
  };
};

export const stackDirection = (
  node: SelectionNodeSnapshot,
  request?: CodegenRequest
): "Column" | "Row" | undefined => {
  const astDirection = astStackDirection(node.id, request);
  if (astDirection) return astDirection;
  if (/horizontal|row/i.test(node.name)) return "Row";
  if (/vertical|column|stack/i.test(node.name)) return "Column";
  return undefined;
};

export const layoutMetadataAttributes = (
  node: SelectionNodeSnapshot,
  request: CodegenRequest
): string => {
  const astNode = findAstNodeById(node.id, request);
  const attributes = [
    astNode?.constraints
      ? `data-figops-constraints="horizontal:${astNode.constraints.horizontal};vertical:${astNode.constraints.vertical}"`
      : "",
    astNode?.resizing
      ? `data-figops-resizing="${metadataPairs({
          horizontal: astNode.resizing.horizontal,
          vertical: astNode.resizing.vertical,
          grow: astNode.resizing.grow,
          align: astNode.resizing.align,
          positioning: astNode.resizing.positioning
        })}"`
      : ""
  ].filter(Boolean);

  return attributes.length > 0 ? ` ${attributes.join(" ")}` : "";
};

export const tailwindSizingClasses = (
  node: SelectionNodeSnapshot,
  request: CodegenRequest
): string => {
  const resizing = findAstNodeById(node.id, request)?.resizing;
  const classes = [
    resizing?.horizontal === "fill" ? "w-full" : "",
    resizing?.vertical === "fill" ? "h-full" : "",
    resizing?.vertical === "hug" ? "h-auto" : "",
    resizing?.align === "stretch" ? "self-stretch" : ""
  ].filter(Boolean);

  return classes.join(" ");
};

export const indent = (code: string): string =>
  code.split("\n").map((line) => `  ${line}`).join("\n");

export const safeGeneratedText = (value: string): string => redactSensitiveText(value);

export const escapeText = (value: string): string =>
  escapeHtmlText(safeGeneratedText(value));

export const escapeAttribute = (value: string): string =>
  escapeHtmlText(safeGeneratedText(value)).replaceAll('"', "&quot;");

const collectImports = (request: CodegenRequest): readonly string[] => {
  return [...new Set(request.componentMap.entries.flatMap((entry) => entry.imports ?? []))]
    .map(safeGeneratedText);
};

const escapeHtmlText = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("{", "&#123;")
    .replaceAll("}", "&#125;")
    .replaceAll("@", "&#64;")
    .replaceAll("`", "&#96;")
    .replaceAll("\\", "&#92;");

const languageForFramework = (framework: CodegenFramework): GeneratedSnippet["language"] => {
  switch (framework) {
    case "antDesign":
    case "angular":
    case "lit":
    case "mui":
    case "qwik":
    case "reactJsx":
    case "reactNative":
    case "shadcnRadix":
    case "solidJs":
    case "storybook":
    case "styledComponents":
      return "TYPESCRIPT";
    case "componentMapSchema":
    case "styleDictionary":
      return "JSON";
    case "cssModules":
      return "CSS";
    case "dotNetMaui":
      return "XML";
    case "flutter":
      return "DART";
    case "astro":
    case "htmlCss":
    case "ionic":
    case "svelte":
    case "tailwindHtml":
    case "vue":
      return "HTML";
    case "emailHtml":
      return "HTML";
    case "mudBlazor":
    case "plainRazor":
    case "radzen":
      return "RAZOR";
    case "scss":
      return "SCSS";
  }
};

const fileExtensionForFramework = (
  framework: CodegenFramework
): GeneratedSnippet["fileExtension"] => {
  switch (framework) {
    case "angular":
      return ".component.ts";
    case "astro":
      return ".astro";
    case "componentMapSchema":
      return ".schema.json";
    case "cssModules":
      return ".module.css";
    case "dotNetMaui":
      return ".xaml";
    case "emailHtml":
      return ".html";
    case "flutter":
      return ".dart";
    case "htmlCss":
    case "ionic":
    case "tailwindHtml":
      return ".html";
    case "lit":
      return ".ts";
    case "mui":
    case "antDesign":
    case "shadcnRadix":
    case "mudBlazor":
    case "plainRazor":
    case "radzen":
      if (framework === "mui" || framework === "antDesign" || framework === "shadcnRadix") {
        return ".tsx";
      }
      return ".razor";
    case "qwik":
    case "reactJsx":
    case "reactNative":
    case "solidJs":
    case "styledComponents":
      return ".tsx";
    case "scss":
      return ".scss";
    case "storybook":
      return ".stories.tsx";
    case "styleDictionary":
      return ".tokens.json";
    case "svelte":
      return ".svelte";
    case "vue":
      return ".vue";
  }
};

export const kebabCase = toKebabCase;

export const customElementTag = (value: string): string => kebabCase(value);

const joinMapped = <TItem>(
  items: readonly TItem[] | undefined,
  mapper: (item: TItem) => string,
  separator: string
): string => {
  if (!items) {
    return "";
  }

  return items.reduce((result, item) => {
    const value = mapper(item);
    if (!value) {
      return result;
    }

    return result ? `${result}${separator}${value}` : value;
  }, "");
};

const astStackDirection = (
  nodeId: string,
  request: CodegenRequest | undefined
): "Column" | "Row" | undefined => {
  const node = request ? findAstNodeById(nodeId, request) : undefined;

  if ((node?.kind !== "layout" && node?.kind !== "component") || !node.layout) {
    return undefined;
  }

  if (node.layout.direction === "row") return "Row";
  if (node.layout.direction === "column") return "Column";
  return undefined;
};

const metadataPairs = (
  values: Record<string, string | number | undefined>
): string =>
  Object.entries(values)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}:${String(value)}`)
    .join(";");

const findAstNodeById = (
  nodeId: string,
  request: CodegenRequest
): NonNullable<CodegenRequest["designAst"]>["roots"][number] | undefined => {
  return astIndexForRequest(request)?.get(nodeId);
};

const componentIndexes = new WeakMap<CodegenRequest, Map<string, ComponentMapEntry>>();
const astIndexes = new WeakMap<
  CodegenRequest,
  Map<string, NonNullable<CodegenRequest["designAst"]>["roots"][number]>
>();

const componentIndexForRequest = (request: CodegenRequest): Map<string, ComponentMapEntry> => {
  const existing = componentIndexes.get(request);
  if (existing) {
    return existing;
  }

  const index = new Map<string, ComponentMapEntry>();
  request.componentMap.entries.forEach((entry) => {
    if (entry.framework && entry.framework !== request.framework) {
      return;
    }

    const key = componentLookupKey(entry.figmaComponentName);
    if (!index.has(key)) {
      index.set(key, entry);
    }
  });
  componentIndexes.set(request, index);
  return index;
};

const componentLookupKey = (name: string): string => name.toLowerCase();

const astIndexForRequest = (
  request: CodegenRequest
): Map<string, NonNullable<CodegenRequest["designAst"]>["roots"][number]> | undefined => {
  if (!request.designAst) {
    return undefined;
  }

  const existing = astIndexes.get(request);
  if (existing) {
    return existing;
  }

  const index = new Map<string, NonNullable<CodegenRequest["designAst"]>["roots"][number]>();
  const visit = (node: NonNullable<CodegenRequest["designAst"]>["roots"][number]) => {
    index.set(node.id, node);
    node.children.forEach(visit);
  };
  request.designAst.roots.forEach(visit);
  astIndexes.set(request, index);
  return index;
};
