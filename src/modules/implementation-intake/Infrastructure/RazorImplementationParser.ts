import type {
  ImplementedComponent,
  ImplementationAst,
  ImplementationParser,
  ImplementationParserRequest
} from "../Domain/ImplementationAst";
import { parseProps } from "./ComponentSourceParsing";

export class RazorImplementationParser implements ImplementationParser {
  parse(request: ImplementationParserRequest): ImplementationAst {
    const paired = [...request.source.matchAll(pairedRazorTagPattern)].map((match) =>
      componentFromMatch(request.sourceId, match, match[3]?.trim())
    );
    const selfClosing = [...request.source.matchAll(selfClosingRazorTagPattern)].map((match) =>
      componentFromMatch(request.sourceId, match)
    );

    return {
      sourceId: request.sourceId,
      components: [...paired, ...selfClosing]
        .sort((left, right) => left.sourceIndex - right.sourceIndex)
        .map(({ sourceIndex: _sourceIndex, ...component }, index) => ({
          ...component,
          id: `${request.sourceId}:${component.name}:${index}`
        }))
    };
  }
}

type IndexedComponent = ImplementedComponent & { readonly sourceIndex: number };

const componentFromMatch = (
  sourceId: string,
  match: RegExpMatchArray,
  childText?: string
): IndexedComponent => {
  const name = match[1];
  const props = {
    ...parseProps(match[2] ?? ""),
    ...(childText ? { text: childText } : {})
  };

  return {
    id: `${sourceId}:${name}:0`,
    name,
    props,
    sourceIndex: match.index ?? 0
  };
};

const pairedRazorTagPattern = /<([A-Z][A-Za-z0-9_.]*)\b([^/>]*)>([^<]*)<\/\1>/g;
const selfClosingRazorTagPattern = /<([A-Z][A-Za-z0-9_.]*)\b([^>]*)\/>/g;
