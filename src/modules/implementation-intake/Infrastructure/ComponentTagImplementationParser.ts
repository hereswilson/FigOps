import type { ImplementationAst, ImplementationParser, ImplementationParserRequest } from "../Domain/ImplementationAst";
import { parseComponentTags } from "./ComponentSourceParsing";

export class ComponentTagImplementationParser implements ImplementationParser {
  parse(request: ImplementationParserRequest): ImplementationAst {
    return {
      sourceId: request.sourceId,
      components: parseComponentTags(request.source, request.sourceId)
    };
  }
}
