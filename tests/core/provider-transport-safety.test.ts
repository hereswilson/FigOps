// @vitest-environment node
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it, vi } from "vitest";
import { defaultFetch, type FetchLike } from "@core/http/FetchLike";
import {
  defaultProviderRequestOptions,
  EffectGraphQlClient,
  EffectJsonHttpClient
} from "@core/http/EffectProviderHttp";

const successfulResponse = () => ({
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => ({ saved: true })
});

describe("provider transport safety", () => {
  describe.each(["json", "ok"] as const)("%s response path", (path) => {
    it.each([307, 308])("blocks a %i redirect before forwarding credentials or a write body", async (status) => {
      const forwarded: unknown[] = [];
      const server = createServer(async (request, response) => {
        if (request.url === "/provider") {
          request.resume();
          response.writeHead(status, { Location: "/untrusted" }).end();
          return;
        }
        let body = "";
        for await (const chunk of request) body += String(chunk);
        forwarded.push({ headers: request.headers, body });
        response.writeHead(200, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ saved: true }));
      });
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      try {
        const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/provider`;
        const fetcher = vi.fn<FetchLike>(defaultFetch);
        const client = new EffectJsonHttpClient(fetcher, "Fixture provider");
        const options = {
          ...defaultProviderRequestOptions,
          method: "POST" as const,
          headers: { Authorization: "Bearer fixture-only", "PRIVATE-TOKEN": "fixture-only" },
          body: { comment: "private fixture content" }
        };
        const result = path === "json"
          ? client.getJson(url, options)
          : client.requestOk(url, options);
        await expect(result).rejects.toMatchObject({ kind: "network" });
        expect(forwarded).toEqual([]);
        expect(fetcher).toHaveBeenCalledTimes(1);
        expect(fetcher).toHaveBeenCalledWith(url, expect.objectContaining({
          redirect: "error",
          headers: expect.objectContaining(options.headers),
          body: JSON.stringify(options.body)
        }));
      } finally {
        server.closeAllConnections();
        await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      }
    });

    describe.each(["POST", "PATCH", "PUT", "DELETE"] as const)("%s writes", (method) => {
      it.each(["server", "rate-limit", "network"] as const)("does not replay an ambiguous %s failure", async (kind) => {
        const fetcher = vi.fn<FetchLike>();
        if (kind === "network") {
          fetcher.mockRejectedValueOnce(new TypeError("Fixture connection lost after save"));
        } else {
          fetcher.mockResolvedValueOnce({
            ok: false,
            status: kind === "server" ? 503 : 429,
            statusText: "Fixture failure",
            json: async () => ({})
          });
        }
        fetcher.mockResolvedValue(successfulResponse());
        const client = new EffectJsonHttpClient(fetcher, "Fixture provider");
        const options = { ...defaultProviderRequestOptions, method, body: { comment: "fixture" } };
        const result = path === "json"
          ? client.getJson("https://api.example.test/write", options)
          : client.requestOk("https://api.example.test/write", options);

        await expect(result).rejects.toMatchObject({ kind });
        expect(fetcher).toHaveBeenCalledTimes(1);
      });
    });

    it("retains bounded retries for GET reads", async () => {
      const fetcher = vi.fn<FetchLike>()
        .mockResolvedValueOnce({ ok: false, status: 503, statusText: "Unavailable", json: async () => ({}) })
        .mockResolvedValue(successfulResponse());
      const client = new EffectJsonHttpClient(fetcher, "Fixture provider");
      const options = { ...defaultProviderRequestOptions, method: "GET" as const };
      const result = path === "json"
        ? client.getJson("https://api.example.test/read", options)
        : client.requestOk("https://api.example.test/read", options);
      await result;
      expect(fetcher).toHaveBeenCalledTimes(2);
    });
  });

  it("does not replay GraphQL mutations after an ambiguous transport failure", async () => {
    const fetcher = vi.fn<FetchLike>()
      .mockRejectedValueOnce(new TypeError("Fixture connection lost after save"))
      .mockResolvedValue({ ...successfulResponse(), json: async () => ({ data: { saved: true } }) });
    const client = new EffectGraphQlClient(fetcher, {
      endpoint: "https://api.example.test/graphql",
      provider: "Fixture provider"
    });
    await expect(client.send("mutation { createComment { id } }", {}, defaultProviderRequestOptions))
      .rejects.toMatchObject({ kind: "network" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
