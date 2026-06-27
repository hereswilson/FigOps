import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { GraphQlClient, JsonHttpClient, ProviderHttpError } from "@core/http/ProviderHttp";

describe("provider HTTP helpers", () => {
  it("maps HTTP auth and rate-limit failures into provider-aware errors", async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({ message: "Bad token" })
    }));
    const client = new JsonHttpClient(fetcher, "ClickUp");

    await expect(client.getJson("https://api.clickup.com/api/v2/task/1")).rejects.toMatchObject({
      provider: "ClickUp",
      kind: "auth",
      status: 401,
      statusText: "Unauthorized",
      message: "ClickUp request failed: 401 Unauthorized"
    });
  });

  it("sends JSON bodies with merged headers", async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => ({ ok: true })
    }));
    const client = new JsonHttpClient(fetcher, "Trello");

    await expect(
      client.postJson("https://api.trello.com/1/cards/card-1/actions/comments", {
        body: { text: "Visual QA mismatch." },
        headers: { Authorization: "token" }
      })
    ).resolves.toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.trello.com/1/cards/card-1/actions/comments",
      expect.objectContaining({
        method: "POST",
        headers: {
          Authorization: "token",
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ text: "Visual QA mismatch." })
      })
    );
  });

  it("unwraps GraphQL data and preserves GraphQL error messages", async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => ({
        errors: [{ message: "Column not found" }]
      })
    }));
    const client = new GraphQlClient(fetcher, {
      endpoint: "https://api.monday.com/v2",
      provider: "monday",
      headers: { Authorization: "monday-token" }
    });

    await expect(client.send("query FigOps { items { id } }", {})).rejects.toMatchObject({
      provider: "monday",
      kind: "graphql",
      message: "Column not found"
    });
  });

  it("classifies rate limits distinctly from generic HTTP failures", () => {
    expect(ProviderHttpError.kindForStatus(429)).toBe("rate-limit");
    expect(ProviderHttpError.kindForStatus(404)).toBe("not-found");
    expect(ProviderHttpError.kindForStatus(500)).toBe("server");
  });
});
