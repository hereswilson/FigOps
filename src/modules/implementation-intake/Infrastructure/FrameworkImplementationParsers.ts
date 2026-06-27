import type {
  ImplementationAst,
  ImplementationParser,
  ImplementationParserRequest
} from "../Domain/ImplementationAst";
import { parseComponentTags } from "./ComponentSourceParsing";

export class ReactFrameworkImplementationParser implements ImplementationParser {
  parse(request: ImplementationParserRequest): ImplementationAst {
    return parseFrameworkSource(request);
  }
}

export class VueFrameworkImplementationParser implements ImplementationParser {
  parse(request: ImplementationParserRequest): ImplementationAst {
    return parseFrameworkSource(request, normalizeVueBindings);
  }
}

export class SvelteFrameworkImplementationParser implements ImplementationParser {
  parse(request: ImplementationParserRequest): ImplementationAst {
    return parseFrameworkSource(request);
  }
}

export class AngularFrameworkImplementationParser implements ImplementationParser {
  parse(request: ImplementationParserRequest): ImplementationAst {
    return parseFrameworkSource(request, normalizeAngularTemplate);
  }
}

const parseFrameworkSource = (
  request: ImplementationParserRequest,
  normalize: (source: string) => string = (source) => source
): ImplementationAst => ({
  sourceId: request.sourceId,
  components: parseComponentTags(normalize(request.source), request.sourceId)
});

const normalizeVueBindings = (source: string): string =>
  source.replace(/\s:([A-Za-z_][\w:-]*)=/g, " $1=");

const normalizeAngularTemplate = (source: string): string =>
  source
    .replace(/\[([A-Za-z_][\w:-]*)\]=/g, "$1=")
    .replace(/<(\/?)([a-z][\w-]*)\b/g, (_match, slash: string, tagName: string) =>
      `<${slash}${pascalCaseTag(tagName)}`
    );

const pascalCaseTag = (tagName: string): string =>
  tagName
    .split("-")
    .filter(Boolean)
    .map((part) => `${part[0].toUpperCase()}${part.slice(1)}`)
    .join("");
