import type {
  ImplementationAst,
  ImplementationParser,
  ImplementationParserRequest
} from "../Domain/ImplementationAst";

export class ImplementationParserRegistry implements ImplementationParser {
  constructor(
    private readonly parsers: Partial<Record<ImplementationParserRequest["sourceKind"], ImplementationParser>>,
    private readonly fallbackParser?: ImplementationParser
  ) {}

  parse(request: ImplementationParserRequest): ImplementationAst {
    const parser = this.parsers[request.sourceKind] ?? this.fallbackParser;
    if (!parser) {
      throw new Error(`No implementation parser registered for "${request.sourceKind}".`);
    }

    return parser.parse(request);
  }
}
