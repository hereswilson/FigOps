import { describe, expect, it } from "vitest";
import { ProviderPaginationBudget } from "@modules/task-management/Infrastructure/ProviderPaginationBudget";

describe("provider pagination budget", () => {
  it("fails before fetching beyond the configured page budget", () => {
    const budget = new ProviderPaginationBudget({
      maxPages: 2,
      operation: "coverage",
      provider: "Provider"
    });

    budget.beforeFetch();
    budget.beforeFetch();

    expect(() => budget.beforeFetch()).toThrow(
      "Provider coverage exceeded the 2 page provider pagination budget."
    );
  });

  it("fails when cursor-based pagination returns the same cursor again", () => {
    const budget = new ProviderPaginationBudget({
      maxPages: 5,
      operation: "comments",
      provider: "Provider"
    });

    budget.recordCursor("cursor-1");

    expect(() => budget.recordCursor("cursor-1")).toThrow(
      "Provider comments returned repeated pagination cursor cursor-1."
    );
  });
});
