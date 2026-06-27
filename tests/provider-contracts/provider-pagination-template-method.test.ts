import { describe, expect, it } from "vitest";
import { ProviderPaginationTemplate } from "@modules/task-management/Infrastructure/ProviderPaginationTemplate";

describe("provider pagination template method", () => {
  it("collects offset pages through a reusable pagination skeleton", async () => {
    const template = new OffsetFixture({
      0: ["A", "B"],
      2: ["C", "D"],
      4: ["E"]
    });

    await expect(template.collect()).resolves.toEqual(["A", "B", "C", "D", "E"]);
    expect(template.fetches).toEqual([0, 2, 4]);
  });

  it("enforces the page budget before fetching beyond the configured limit", async () => {
    const template = new EndlessOffsetFixture();

    await expect(template.collect()).rejects.toThrow(
      "Provider issue search exceeded the 2 page provider pagination budget."
    );
    expect(template.fetches).toEqual([0, 1]);
  });

  it("keeps repeated cursor detection centralized for cursor-based providers", async () => {
    const template = new RepeatedCursorFixture();

    await expect(template.collect()).rejects.toThrow(
      "Provider comments returned repeated pagination cursor same-cursor."
    );
    expect(template.fetches).toEqual([undefined, "same-cursor"]);
  });
});

class OffsetFixture extends ProviderPaginationTemplate<readonly string[], string, number | undefined> {
  readonly fetches: number[] = [];

  constructor(private readonly pages: Record<number, readonly string[]>) {
    super({ operation: "issue search", provider: "Provider" });
  }

  protected initialCursor(): number {
    return 0;
  }

  protected async fetchPage(skip: number | undefined): Promise<readonly string[]> {
    const safeSkip = skip ?? 0;
    this.fetches.push(safeSkip);
    return this.pages[safeSkip] ?? [];
  }

  protected itemsFromPage(page: readonly string[]): readonly string[] {
    return page;
  }

  protected nextCursorFromPage(page: readonly string[], currentCursor: number | undefined): number | undefined {
    return page.length === 2 ? (currentCursor ?? 0) + 2 : undefined;
  }
}

class EndlessOffsetFixture extends ProviderPaginationTemplate<readonly string[], string, number | undefined> {
  readonly fetches: number[] = [];

  constructor() {
    super({ maxPages: 2, operation: "issue search", provider: "Provider" });
  }

  protected initialCursor(): number {
    return 0;
  }

  protected async fetchPage(skip: number | undefined): Promise<readonly string[]> {
    const safeSkip = skip ?? 0;
    this.fetches.push(safeSkip);
    return ["issue"];
  }

  protected itemsFromPage(page: readonly string[]): readonly string[] {
    return page;
  }

  protected nextCursorFromPage(_page: readonly string[], currentCursor: number | undefined): number {
    return (currentCursor ?? 0) + 1;
  }
}

class RepeatedCursorFixture extends ProviderPaginationTemplate<readonly string[], string, string | undefined> {
  readonly fetches: Array<string | undefined> = [];

  constructor() {
    super({ operation: "comments", provider: "Provider" });
  }

  protected async fetchPage(cursor: string | undefined): Promise<readonly string[]> {
    this.fetches.push(cursor);
    return [];
  }

  protected itemsFromPage(page: readonly string[]): readonly string[] {
    return page;
  }

  protected nextCursorFromPage(): string {
    return "same-cursor";
  }
}
