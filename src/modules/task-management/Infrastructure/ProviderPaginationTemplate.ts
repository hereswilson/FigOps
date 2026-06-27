import { ProviderPaginationBudget } from "./ProviderPaginationBudget";

type ProviderPaginationCursor = number | string | null | undefined;

interface ProviderPaginationTemplateOptions {
  readonly maxPages?: number;
  readonly operation: string;
  readonly provider: string;
}

export abstract class ProviderPaginationTemplate<
  TPage,
  TItem,
  TCursor extends ProviderPaginationCursor = string | undefined
> {
  private readonly budget: ProviderPaginationBudget;

  protected constructor(options: ProviderPaginationTemplateOptions) {
    this.budget = new ProviderPaginationBudget(options);
  }

  async collect(): Promise<readonly TItem[]> {
    const items: TItem[] = [];
    let cursor = this.initialCursor();

    while (true) {
      this.budget.beforeFetch();
      const page = await this.fetchPage(cursor);
      items.push(...this.itemsFromPage(page));

      cursor = this.nextCursorFromPage(page, cursor);
      this.budget.recordCursor(this.cursorKey(cursor));

      if (!this.shouldContinue(page, cursor)) {
        return items;
      }
    }
  }

  protected initialCursor(): TCursor {
    return undefined as TCursor;
  }

  protected abstract fetchPage(cursor: TCursor): Promise<TPage>;

  protected abstract itemsFromPage(page: TPage): readonly TItem[];

  protected abstract nextCursorFromPage(page: TPage, currentCursor: TCursor): TCursor;

  protected shouldContinue(_page: TPage, nextCursor: TCursor): boolean {
    return nextCursor !== undefined && nextCursor !== null && nextCursor !== "";
  }

  private cursorKey(cursor: TCursor): string | undefined {
    if (cursor === undefined || cursor === null || cursor === "") {
      return undefined;
    }

    return String(cursor);
  }
}
