import {
  codegenFrameworkKinds,
  type CodegenFramework,
  type ComponentMap,
  type ComponentMapEntry
} from "@core/codegen/ComponentMap";

export type DomainResult<TValue> =
  | {
      readonly ok: true;
      readonly value: TValue;
    }
  | {
      readonly ok: false;
      readonly errors: readonly string[];
    };

export const createComponentMap = (componentMap: ComponentMap): DomainResult<ComponentMap> => {
  const errors: string[] = [];
  const seen = new Set<string>();
  const entries: ComponentMapEntry[] = [];
  const rawEntries = (componentMap as { readonly entries?: unknown } | null)?.entries;

  if (!Array.isArray(rawEntries)) {
    return { ok: false, errors: ["Component dictionary map must be a JSON array."] };
  }

  rawEntries.forEach((entry, index) => {
    const normalized = normalizeComponentMapEntry(entry);

    if (!normalized.figmaComponentName) {
      errors.push(`Entry ${index + 1} is missing a Figma component name.`);
    }

    if (!normalized.targetComponentName) {
      errors.push(`Entry ${index + 1} is missing a target component name.`);
    }

    const key = `${normalized.framework ?? "any"}:${normalized.figmaComponentName.toLowerCase()}`;
    if (seen.has(key)) {
      errors.push(`Entry ${index + 1} duplicates a previous component mapping.`);
    }

    seen.add(key);
    entries.push(normalized);
  });

  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: { entries } };
};

const normalizeComponentMapEntry = (entry: unknown): ComponentMapEntry => {
  const candidate =
    typeof entry === "object" && entry !== null
      ? (entry as Partial<Record<keyof ComponentMapEntry, unknown>>)
      : {};
  const imports = normalizeImports(candidate.imports);
  const defaultProps = normalizeDefaultProps(candidate.defaultProps);

  return {
    figmaComponentName: normalizeText(candidate.figmaComponentName),
    targetComponentName: normalizeText(candidate.targetComponentName),
    ...(isCodegenFramework(candidate.framework) ? { framework: candidate.framework } : {}),
    ...(defaultProps ? { defaultProps } : {}),
    ...(imports ? { imports } : {})
  };
};

const normalizeText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const normalizeImports = (value: unknown): readonly string[] | undefined => {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const imports = value.flatMap((item) => {
    const trimmed = normalizeText(item);
    return trimmed ? [trimmed] : [];
  });

  return imports.length > 0 ? imports : undefined;
};

const normalizeDefaultProps = (
  value: unknown
): Record<string, string | number | boolean> | undefined => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }

  const props = Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string | number | boolean] =>
        typeof entry[1] === "string" ||
        typeof entry[1] === "number" ||
        typeof entry[1] === "boolean"
    )
  );

  return Object.keys(props).length > 0 ? props : undefined;
};

const supportedCodegenFrameworks = new Set<CodegenFramework>(codegenFrameworkKinds);

const isCodegenFramework = (value: unknown): value is CodegenFramework =>
  typeof value === "string" && supportedCodegenFrameworks.has(value as CodegenFramework);
