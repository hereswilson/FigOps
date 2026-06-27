import { describe, expect, it } from "vitest";
import { createFigOpsQueryClient } from "@app/queryClient";
import {
  FIGOPS_APP_ERROR_EVENT,
  operationFromQueryKey,
  type AppErrorEventDetail
} from "@app/queryErrorEvents";

describe("FigOps query client", () => {
  it("publishes redacted app errors for query and mutation failures", async () => {
    const details: AppErrorEventDetail[] = [];
    const onError = (event: Event) => {
      details.push((event as CustomEvent<AppErrorEventDetail>).detail);
    };
    window.addEventListener(FIGOPS_APP_ERROR_EVENT, onError);
    const queryClient = createFigOpsQueryClient();

    try {
      await expect(
        queryClient.fetchQuery({
          queryKey: ["settings", "active"],
          queryFn: async () => {
            throw new Error("Query failed with token=secret");
          }
        })
      ).rejects.toThrow("secret");

      const mutation = queryClient.getMutationCache().build(queryClient, {
        mutationKey: ["settings", "save"],
        mutationFn: async () => {
          throw new Error("Mutation failed with apiToken=secret");
        }
      });

      await expect(mutation.execute(undefined)).rejects.toThrow("secret");

      expect(details).toEqual([
        {
          error: expect.objectContaining({
            message: "Query failed with token=[redacted]",
            operation: "query.settings",
            slice: "app"
          })
        },
        {
          error: expect.objectContaining({
            message: "Mutation failed with apiToken=[redacted]",
            operation: "mutation.settings",
            slice: "app"
          })
        }
      ]);
      expect(JSON.stringify(details)).not.toContain("secret");
    } finally {
      queryClient.clear();
      window.removeEventListener(FIGOPS_APP_ERROR_EVENT, onError);
    }
  });

  it("bounds and sanitizes query-key-derived operation names", () => {
    const operation = operationFromQueryKey("query", [
      "provider:https://example.com/path?token=super-secret-value".repeat(8)
    ]);

    expect(operation).toMatch(/^query\./);
    expect(operation.length).toBeLessThanOrEqual(80);
    expect(operation).not.toContain("super-secret-value");
    expect(operation).not.toContain("token=");
    expect(operation).not.toContain("https://");
  });
});
