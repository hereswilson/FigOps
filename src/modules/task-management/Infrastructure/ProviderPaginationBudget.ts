import { ProviderHttpError } from "@core/http/ProviderHttp";

export const defaultProviderPaginationPageBudget = 25;

interface ProviderPaginationBudgetOptions {
  readonly maxPages?: number;
  readonly operation: string;
  readonly provider: string;
}

export class ProviderPaginationBudget {
  private readonly maxPages: number;
  private readonly seenCursors = new Set<string>();
  private pagesFetched = 0;

  constructor(private readonly options: ProviderPaginationBudgetOptions) {
    this.maxPages = options.maxPages ?? defaultProviderPaginationPageBudget;
  }

  beforeFetch(): void {
    if (this.pagesFetched >= this.maxPages) {
      throw this.error(
        `${this.options.provider} ${this.options.operation} exceeded the ${this.maxPages} page provider pagination budget.`
      );
    }
    this.pagesFetched += 1;
  }

  recordCursor(cursor: string | null | undefined): void {
    if (!cursor) {
      return;
    }
    if (this.seenCursors.has(cursor)) {
      throw this.error(
        `${this.options.provider} ${this.options.operation} returned repeated pagination cursor ${cursor}.`
      );
    }
    this.seenCursors.add(cursor);
  }

  private error(message: string): ProviderHttpError {
    return new ProviderHttpError({
      kind: "payload",
      message,
      provider: this.options.provider
    });
  }
}
