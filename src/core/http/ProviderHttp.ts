import type { FetchLike, FetchResponseLike } from "./FetchLike";

export type ProviderHttpErrorKind =
  | "auth"
  | "rate-limit"
  | "not-found"
  | "server"
  | "http"
  | "graphql"
  | "decode"
  | "content-type"
  | "payload"
  | "network"
  | "timeout";

export class ProviderHttpError extends Error {
  readonly provider: string;
  readonly status?: number;
  readonly statusText?: string;
  readonly kind: ProviderHttpErrorKind;

  constructor(request: {
    readonly provider: string;
    readonly message: string;
    readonly kind: ProviderHttpErrorKind;
    readonly status?: number;
    readonly statusText?: string;
  }) {
    super(request.message);
    this.name = "ProviderHttpError";
    this.provider = request.provider;
    this.status = request.status;
    this.statusText = request.statusText;
    this.kind = request.kind;
  }

  static kindForStatus(status: number): ProviderHttpErrorKind {
    if (status === 401 || status === 403) return "auth";
    if (status === 404) return "not-found";
    if (status === 429) return "rate-limit";
    if (status >= 500) return "server";
    return "http";
  }

  static fromResponse(provider: string, response: FetchResponseLike): ProviderHttpError {
    return new ProviderHttpError({
      provider,
      status: response.status,
      statusText: response.statusText,
      kind: ProviderHttpError.kindForStatus(response.status),
      message: `${provider} request failed: ${response.status} ${response.statusText}`
    });
  }
}

export interface JsonRequestOptions {
  readonly method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly headers?: Record<string, string>;
  readonly body?: unknown;
}

export class JsonHttpClient {
  constructor(
    private readonly fetcher: FetchLike,
    private readonly provider: string
  ) {}

  async getJson<TResponse>(
    url: string,
    options: Omit<JsonRequestOptions, "method" | "body"> = {}
  ): Promise<TResponse> {
    return this.requestJson<TResponse>(url, {
      ...options,
      method: "GET"
    });
  }

  async postJson<TResponse>(
    url: string,
    options: Omit<JsonRequestOptions, "method"> = {}
  ): Promise<TResponse> {
    return this.requestJson<TResponse>(url, {
      ...options,
      method: "POST"
    });
  }

  async requestJson<TResponse>(
    url: string,
    options: JsonRequestOptions = {}
  ): Promise<TResponse> {
    const response = await this.fetcher(url, {
      method: options.method,
      headers: {
        ...options.headers,
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" })
      },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) })
    });

    return readJson<TResponse>(response, this.provider);
  }
}

interface GraphQlEnvelope<TData> {
  readonly data?: TData;
  readonly errors?: readonly { readonly message?: string }[];
}

export class GraphQlClient {
  constructor(
    private readonly fetcher: FetchLike,
    private readonly config: {
      readonly endpoint: string;
      readonly provider: string;
      readonly headers?: Record<string, string>;
    }
  ) {}

  async send<TData>(query: string, variables: Record<string, unknown>): Promise<TData> {
    const envelope = await new JsonHttpClient(
      this.fetcher,
      this.config.provider
    ).postJson<GraphQlEnvelope<TData>>(this.config.endpoint, {
      headers: {
        ...this.config.headers,
        "Content-Type": "application/json"
      },
      body: { query, variables }
    });

    if (envelope.errors?.length) {
      throw new ProviderHttpError({
        provider: this.config.provider,
        kind: "graphql",
        message: envelope.errors.map((error) => error.message ?? "GraphQL error").join("; ")
      });
    }
    if (!envelope.data) {
      throw new ProviderHttpError({
        provider: this.config.provider,
        kind: "graphql",
        message: `${this.config.provider} GraphQL response did not include data.`
      });
    }

    return envelope.data;
  }
}

const readJson = async <TResponse>(
  response: Awaited<ReturnType<FetchLike>>,
  provider: string
): Promise<TResponse> => {
  if (!response.ok) {
    throw ProviderHttpError.fromResponse(provider, response);
  }

  return response.json() as Promise<TResponse>;
};
