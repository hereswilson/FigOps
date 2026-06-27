import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { Effect, Schema } from "effect";
import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import {
  EffectProviderHttp,
  EffectGraphQlClient,
  EffectJsonHttpClient,
  makeEffectProviderHttpLayer,
  type EffectJsonRequestOptions
} from "@core/http/EffectProviderHttp";

const TicketSchema = Schema.Struct({
  id: Schema.Number,
  title: Schema.String
});

const TicketDataSchema = Schema.Struct({
  ticket: TicketSchema
});

describe("Effect provider HTTP transport", () => {
  it("decodes provider DTOs through Effect Schema before returning them", async () => {
    const fetcher = responseSequence([{ id: 42, title: "Checkout" }]);
    const client = new EffectJsonHttpClient(fetcher, "GitHub");

    await expect(client.getJsonDecoded("https://api.example.test/tickets/42", TicketSchema))
      .resolves.toEqual({ id: 42, title: "Checkout" });
  });

  it("maps malformed provider DTOs to provider-aware decode errors", async () => {
    const fetcher = responseSequence([{ id: "not-a-number", title: "Checkout" }]);
    const client = new EffectJsonHttpClient(fetcher, "GitHub");

    await expect(
      client.getJsonDecoded("https://api.example.test/tickets/42", TicketSchema)
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "GitHub"
    });
  });

  it("retries transient server and rate-limit failures without retrying auth failures", async () => {
    const transientFetcher = responseSequence(
      [{ ok: false, status: 503, statusText: "Unavailable" }, { id: 42, title: "Checkout" }]
    );
    const authFetcher = responseSequence([
      { ok: false, status: 401, statusText: "Unauthorized" },
      { id: 42, title: "Checkout" }
    ]);
    const requestOptions: EffectJsonRequestOptions = { retryTransientFailures: 1 };

    await expect(
      new EffectJsonHttpClient(transientFetcher, "GitHub").getJsonDecoded(
        "https://api.example.test/tickets/42",
        TicketSchema,
        requestOptions
      )
    ).resolves.toEqual({ id: 42, title: "Checkout" });
    expect(transientFetcher).toHaveBeenCalledTimes(2);

    await expect(
      new EffectJsonHttpClient(authFetcher, "GitHub").getJsonDecoded(
        "https://api.example.test/tickets/42",
        TicketSchema,
        requestOptions
      )
    ).rejects.toMatchObject({ kind: "auth" });
    expect(authFetcher).toHaveBeenCalledTimes(1);
  });

  it("preserves explicit content types for provider-specific JSON requests", async () => {
    const fetcher = responseSequence([{ id: 42, title: "Checkout" }]);

    await new EffectJsonHttpClient(fetcher, "Azure DevOps").getJsonDecoded(
      "https://dev.azure.com/org/project/_apis/wit/workitems/42",
      TicketSchema,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json-patch+json" },
        body: [{ op: "add", path: "/fields/Custom.Status", value: "Ready" }]
      }
    );

    expect(fetcher).toHaveBeenCalledWith(
      "https://dev.azure.com/org/project/_apis/wit/workitems/42",
      expect.objectContaining({
        headers: expect.objectContaining({
          "Content-Type": "application/json-patch+json"
        })
      })
    );
  });

  it("validates successful provider writes without requiring a JSON body", async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 204,
      statusText: "No Content",
      json: async () => {
        throw new Error("No JSON body should be read.");
      }
    }));

    await expect(
      new EffectJsonHttpClient(fetcher, "Jira Cloud").requestOk(
        "https://figops.atlassian.net/rest/api/3/issue/UX-12",
        {
          method: "PUT",
          body: { fields: { customfield_10010: "Ready" } }
        }
      )
    ).resolves.toBeUndefined();
  });

  it("rejects provider JSON responses with suspicious content types", async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      headers: headerMap({ "content-type": "text/html; charset=utf-8" }),
      text: async () => "<html><script>steal()</script></html>",
      json: async () => {
        throw new Error("HTML should not be parsed as JSON.");
      }
    }));

    await expect(
      new EffectJsonHttpClient(fetcher, "GitHub").getJsonDecoded(
        "https://api.github.test/repos/figops/app/issues/42",
        TicketSchema
      )
    ).rejects.toMatchObject({
      kind: "content-type",
      provider: "GitHub"
    });
  });

  it("caps oversized provider payloads before parsing JSON", async () => {
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      headers: headerMap({ "content-type": "application/json" }),
      text: async () => JSON.stringify({ id: 42, title: "A".repeat(2_048) }),
      json: async () => {
        throw new Error("Oversized text should not be parsed through json().");
      }
    }));

    await expect(
      new EffectJsonHttpClient(fetcher, "GitHub").getJsonDecoded(
        "https://api.github.test/repos/figops/app/issues/42",
        TicketSchema,
        { maxResponseBytes: 128 }
      )
    ).rejects.toMatchObject({
      kind: "payload",
      provider: "GitHub"
    });
  });

  it("fails long provider calls with a typed timeout error", async () => {
    vi.useFakeTimers();
    try {
      const fetcher = vi.fn<FetchLike>(
        () => new Promise(() => undefined) as ReturnType<FetchLike>
      );
      const request = new EffectJsonHttpClient(fetcher, "GitHub").getJsonDecoded(
        "https://api.example.test/tickets/42",
        TicketSchema,
        { timeoutMs: 10 }
      );
      const observedError = request.catch((error: unknown) => error);

      await vi.advanceTimersByTimeAsync(11);
      await expect(observedError).resolves.toMatchObject({
        kind: "timeout",
        name: "ProviderHttpError",
        provider: "GitHub"
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("sends GraphQL query envelopes and decodes the data field", async () => {
    const fetcher = responseSequence([{ data: { ticket: { id: 42, title: "Checkout" } } }]);
    const client = new EffectGraphQlClient(fetcher, {
      endpoint: "https://api.example.test/graphql",
      provider: "Linear",
      headers: { Authorization: "Bearer lin_api_key" }
    });

    await expect(
      client.sendDecoded(
        "query FigOpsTicket($id: String!) { ticket(id: $id) { id title } }",
        { id: "LIN-42" },
        TicketDataSchema
      )
    ).resolves.toEqual({ ticket: { id: 42, title: "Checkout" } });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.example.test/graphql",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer lin_api_key",
          "Content-Type": "application/json"
        }),
        body: JSON.stringify({
          query: "query FigOpsTicket($id: String!) { ticket(id: $id) { id title } }",
          variables: { id: "LIN-42" }
        })
      })
    );
  });

  it("provides provider transport as an Effect service layer", async () => {
    const fetcher = responseSequence([{ id: 42, title: "Checkout" }]);
    const program = Effect.gen(function* () {
      const http = yield* EffectProviderHttp;
      return yield* http.getJsonDecoded({
        provider: "GitHub",
        url: "https://api.example.test/tickets/42",
        schema: TicketSchema
      });
    }).pipe(Effect.provide(makeEffectProviderHttpLayer(fetcher)));

    await expect(Effect.runPromise(program)).resolves.toEqual({
      id: 42,
      title: "Checkout"
    });
  });

  it("maps GraphQL errors, missing data, malformed data, retry, and timeout through provider errors", async () => {
    await expect(
      new EffectGraphQlClient(responseSequence([{ errors: [{ message: "Cycle not found" }] }]), {
        endpoint: "https://api.example.test/graphql",
        provider: "Linear"
      }).sendDecoded("query FigOpsTicket { ticket { id title } }", {}, TicketDataSchema)
    ).rejects.toMatchObject({
      kind: "graphql",
      provider: "Linear",
      message: "Cycle not found"
    });

    await expect(
      new EffectGraphQlClient(responseSequence([{}]), {
        endpoint: "https://api.example.test/graphql",
        provider: "Linear"
      }).sendDecoded("query FigOpsTicket { ticket { id title } }", {}, TicketDataSchema)
    ).rejects.toMatchObject({
      kind: "graphql",
      provider: "Linear",
      message: "Linear GraphQL response did not include data."
    });

    await expect(
      new EffectGraphQlClient(
        responseSequence([{ data: { ticket: { id: "bad", title: "Checkout" } } }]),
        {
          endpoint: "https://api.example.test/graphql",
          provider: "Linear"
        }
      ).sendDecoded("query FigOpsTicket { ticket { id title } }", {}, TicketDataSchema)
    ).rejects.toMatchObject({
      kind: "decode",
      provider: "Linear"
    });

    const transientFetcher = responseSequence([
      { ok: false, status: 503, statusText: "Unavailable" },
      { data: { ticket: { id: 42, title: "Checkout" } } }
    ]);
    await expect(
      new EffectGraphQlClient(transientFetcher, {
        endpoint: "https://api.example.test/graphql",
        provider: "Linear"
      }).sendDecoded("query FigOpsTicket { ticket { id title } }", {}, TicketDataSchema, {
        retryTransientFailures: 1
      })
    ).resolves.toEqual({ ticket: { id: 42, title: "Checkout" } });
    expect(transientFetcher).toHaveBeenCalledTimes(2);

    vi.useFakeTimers();
    try {
      const request = new EffectGraphQlClient(
        vi.fn<FetchLike>(() => new Promise(() => undefined) as ReturnType<FetchLike>),
        {
          endpoint: "https://api.example.test/graphql",
          provider: "Linear"
        }
      ).sendDecoded("query FigOpsTicket { ticket { id title } }", {}, TicketDataSchema, {
        timeoutMs: 10
      });
      const observedError = request.catch((error: unknown) => error);

      await vi.advanceTimersByTimeAsync(11);
      await expect(observedError).resolves.toMatchObject({
        kind: "timeout",
        provider: "Linear"
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps Effect imports out of Domain, UI, and PublicAPI layers", () => {
    const forbiddenFiles = sourceFiles("src")
      .filter((file) => isEffectForbiddenLayer(file))
      .filter((file) => readFileSync(file, "utf8").includes('from "effect"'));

    expect(forbiddenFiles).toEqual([]);
  });
});

interface FailedFixtureResponse {
  readonly ok: false;
  readonly status: number;
  readonly statusText: string;
}

type FixtureResponse = unknown | FailedFixtureResponse;

const responseSequence = (responses: readonly FixtureResponse[]): FetchLike => {
  let index = 0;
  return vi.fn(async () => {
    const response = responses[Math.min(index, responses.length - 1)];
    index += 1;

    if (isFailedResponse(response)) {
      return {
        ok: false,
        status: response.status,
        statusText: response.statusText,
        json: async () => ({ message: response.statusText })
      };
    }

    return {
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => response
    };
  });
};

const headerMap = (headers: Record<string, string>) => ({
  get: (name: string) =>
    headers[
      Object.keys(headers).find((header) => header.toLowerCase() === name.toLowerCase()) ?? ""
    ] ?? null
});

const isFailedResponse = (
  response: FixtureResponse
): response is FailedFixtureResponse =>
  typeof response === "object" &&
  response !== null &&
  "ok" in response &&
  response.ok === false;

const sourceFiles = (directory: string): readonly string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(path);
    }

    return path.endsWith(".ts") || path.endsWith(".tsx") ? [path] : [];
  });

const isEffectForbiddenLayer = (file: string): boolean => {
  if (!file.includes(`${sep}modules${sep}`)) {
    return false;
  }

  const parts = file.split(sep);
  const modulesIndex = parts.indexOf("modules");
  const layer = modulesIndex >= 0 ? parts[modulesIndex + 2] : undefined;
  return layer === "Domain" || layer === "UI" || layer === "PublicAPI";
};
