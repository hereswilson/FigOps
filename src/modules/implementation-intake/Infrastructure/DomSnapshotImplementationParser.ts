import type {
  ImplementedComponent,
  ImplementedLayout,
  ImplementedState,
  ImplementedToken,
  ImplementationAst,
  ImplementationParser,
  ImplementationParserRequest
} from "../Domain/ImplementationAst";
import { camelCase, parsePropValue } from "./ComponentSourceParsing";

export class DomSnapshotImplementationParser implements ImplementationParser {
  parse(request: ImplementationParserRequest): ImplementationAst {
    const components: ImplementedComponent[] = [];

    [...request.source.matchAll(domOpenTagPattern)].forEach((match) => {
      if (match[0].startsWith("</")) {
        return;
      }

      const attributes = parseAttributes(match[2] ?? "");
      const componentName = attributes["data-component"];
      if (typeof componentName !== "string" || !componentName) {
        return;
      }

      const props = domProps(attributes, textContent(innerHtmlFor(request.source, match)));
      const tokens = domTokens(attributes);
      const layout = domLayout(attributes);
      const states = domStates(attributes);
      components.push({
        id: `${request.sourceId}:${componentName}:${components.length}`,
        name: componentName,
        ...(Object.keys(props).length > 0 ? { props } : {}),
        ...(tokens.length > 0 ? { tokens } : {}),
        ...(layout ? { layout } : {}),
        ...(states.length > 0 ? { states } : {})
      });
    });

    return {
      sourceId: request.sourceId,
      components
    };
  }
}

const domProps = (
  attributes: Record<string, string | boolean>,
  text: string
): Record<string, string | number | boolean> => {
  const props: Record<string, string | number | boolean> = {};

  Object.entries(attributes).forEach(([name, value]) => {
    if (name === "data-component") {
      return;
    }

    if (name.startsWith("data-")) {
      if (isMetadataAttribute(name)) {
        return;
      }

      props[camelCase(name.replace(/^data-/, ""))] =
        typeof value === "boolean" ? value : parsePropValue(value);
      return;
    }

    if (name === "class") {
      props.className = String(value);
      return;
    }

    props[camelCase(name)] = typeof value === "boolean" ? value : parsePropValue(value);
  });

  if (text) {
    props.text = text;
  }

  return props;
};

const domTokens = (attributes: Record<string, string | boolean>): readonly ImplementedToken[] =>
  Object.entries(attributes).flatMap(([name, value]) => {
    if (!name.startsWith("data-token-") || typeof value !== "string") {
      return [];
    }

    const property = name.replace(/^data-token-/, "");
    const separatorIndex = value.indexOf(":");
    return [
      {
        property,
        name: separatorIndex === -1 ? value : value.slice(0, separatorIndex),
        ...(separatorIndex === -1 ? {} : { value: value.slice(separatorIndex + 1) })
      }
    ];
  });

const domLayout = (attributes: Record<string, string | boolean>): ImplementedLayout | undefined => {
  const direction = stringAttribute(attributes, "data-layout-direction");
  const gap = numberAttribute(attributes, "data-layout-gap");
  const resizing = {
    ...stringField(attributes, "data-resizing-horizontal", "horizontal"),
    ...stringField(attributes, "data-resizing-vertical", "vertical"),
    ...numberField(attributes, "data-resizing-grow", "grow"),
    ...stringField(attributes, "data-resizing-align", "align"),
    ...stringField(attributes, "data-resizing-positioning", "positioning")
  };
  const layout = {
    ...(direction ? { direction } : {}),
    ...(gap === undefined ? {} : { gap }),
    ...(Object.keys(resizing).length > 0 ? { resizing } : {})
  };

  return Object.keys(layout).length > 0 ? layout : undefined;
};

const domStates = (attributes: Record<string, string | boolean>): readonly ImplementedState[] =>
  Object.entries(attributes).flatMap(([name, value]) => {
    if (!name.startsWith("data-state-")) {
      return [];
    }

    return [
      {
        name: camelCase(name.replace(/^data-state-/, "")),
        value: typeof value === "boolean" ? value : parsePropValue(value)
      }
    ];
  });

const isMetadataAttribute = (name: string): boolean =>
  name.startsWith("data-layout-") ||
  name.startsWith("data-resizing-") ||
  name.startsWith("data-state-") ||
  name.startsWith("data-token-");

const stringAttribute = (
  attributes: Record<string, string | boolean>,
  name: string
): string | undefined => {
  const value = attributes[name];
  return typeof value === "string" && value.length > 0 ? value : undefined;
};

const numberAttribute = (
  attributes: Record<string, string | boolean>,
  name: string
): number | undefined => {
  const value = attributes[name];
  if (typeof value !== "string") {
    return undefined;
  }

  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : undefined;
};

const stringField = <TName extends string>(
  attributes: Record<string, string | boolean>,
  attributeName: string,
  fieldName: TName
): { readonly [K in TName]?: string } => {
  const value = stringAttribute(attributes, attributeName);
  return value ? ({ [fieldName]: value } as { readonly [K in TName]?: string }) : {};
};

const numberField = <TName extends string>(
  attributes: Record<string, string | boolean>,
  attributeName: string,
  fieldName: TName
): { readonly [K in TName]?: number } => {
  const value = numberAttribute(attributes, attributeName);
  return value === undefined
    ? {}
    : ({ [fieldName]: value } as { readonly [K in TName]?: number });
};

const parseAttributes = (source: string): Record<string, string | boolean> => {
  const attributes: Record<string, string | boolean> = {};
  [...source.matchAll(attributePattern)].forEach((match) => {
    attributes[match[1]] = match[2] ?? true;
  });

  return attributes;
};

const textContent = (source: string): string =>
  source.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const innerHtmlFor = (source: string, match: RegExpMatchArray): string => {
  const tag = match[1];
  const start = (match.index ?? 0) + match[0].length;
  const end = source.indexOf(`</${tag}>`, start);
  return end === -1 ? "" : source.slice(start, end);
};

const domOpenTagPattern = /<\/?([a-zA-Z][\w-]*)\b([^>]*)>/g;
const attributePattern = /([a-zA-Z_:][\w:.-]*)(?:="([^"]*)")?/g;
