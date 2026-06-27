import type {
  ImplementationAst,
  ImplementationParser,
  ImplementationParserRequest
} from "../Domain/ImplementationAst";
import { parseComponentTags, parseObjectLiteralProps } from "./ComponentSourceParsing";

export class StorybookCsfImplementationParser implements ImplementationParser {
  parse(request: ImplementationParserRequest): ImplementationAst {
    const args = parseObjectLiteralProps(argsBlockFor(request.source));
    const renderSource = renderBlockFor(request.source) ?? request.source;

    return {
      sourceId: request.sourceId,
      components: parseComponentTags(renderSource, request.sourceId, args)
    };
  }
}

const argsBlockFor = (source: string): string => {
  const match = source.match(/args\s*:\s*\{([\s\S]*?)\}\s*,?\s*(?:render|play|parameters|})/);
  return match?.[1] ?? "";
};

const renderBlockFor = (source: string): string | undefined => {
  const match = source.match(/render\s*:\s*(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*([\s\S]*?)(?:,?\s*(?:play|parameters|}\s*;))/);
  return match?.[1];
};
