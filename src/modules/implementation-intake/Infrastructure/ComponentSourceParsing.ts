import { toCamelCase } from "@core/text/Naming";
import type { ImplementedComponent } from "../Domain/ImplementationAst";

export const parseComponentTags = (
  source: string,
  sourceId: string,
  propsOverride?: Record<string, string | number | boolean>
): readonly ImplementedComponent[] =>
  [...source.matchAll(componentTagPattern)].map((match, index) => {
    const name = match[1];
    return {
      id: `${sourceId}:${name}:${index}`,
      name,
      props: {
        ...parseProps(match[2] ?? ""),
        ...(propsOverride ?? {})
      }
    };
  });

export const parseProps = (source: string): Record<string, string | number | boolean> =>
  Object.fromEntries(
    [...source.matchAll(propPattern)].map((match) => [
      toCamelCase(match[1]),
      parsePropValue(match[2] ?? match[3] ?? "")
    ])
  );

export const parseObjectLiteralProps = (
  source: string
): Record<string, string | number | boolean> =>
  Object.fromEntries(
    [...source.matchAll(objectPropPattern)].map((match) => [
      toCamelCase(match[1]),
      parsePropValue(match[2] ?? match[3] ?? match[4] ?? "")
    ])
  );

export const parsePropValue = (value: string): string | number | boolean => {
  const trimmed = value.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;

  const numericValue = Number(trimmed);
  if (trimmed.length > 0 && Number.isFinite(numericValue)) {
    return numericValue;
  }

  return normalizeEnumValue(trimmed);
};

export const camelCase = toCamelCase;

const normalizeEnumValue = (value: string): string => {
  const withoutQuotes = value.replace(/^["']|["']$/g, "");
  const enumParts = withoutQuotes.split(".");
  return enumParts.at(-1) ?? withoutQuotes;
};

const componentTagPattern = /<([A-Z][A-Za-z0-9_.]*)\b([^>]*)\/?>/g;
const propPattern = /([A-Za-z_][\w:-]*)=(?:"([^"]*)"|\{([^}]+)\})/g;
const objectPropPattern =
  /([A-Za-z_][\w:-]*)\s*:\s*(?:"([^"]*)"|'([^']*)'|(true|false|-?\d+(?:\.\d+)?))/g;
