import { Cause, Context, Effect, Exit, Layer, Option, Schedule, Schema } from "effect";
import { redactSensitiveText } from "../errors/AppError";
import { isJsonContentType } from "../security/TrustedContent";
import { defaultFetch, type FetchLike } from "./FetchLike";
import {
  ProviderHttpError,
  type JsonRequestOptions,
  type ProviderHttpErrorKind
} from "./ProviderHttp";

export interface EffectJsonRequestOptions extends JsonRequestOptions {
  readonly maxResponseBytes?: number;
  readonly retryTransientFailures?: number;
  readonly timeoutMs?: number;
}

export const defaultProviderRequestOptions = {
  retryTransientFailures: 1,
  timeoutMs: 10_000
} as const satisfies Pick<EffectJsonRequestOptions, "retryTransientFailures" | "timeoutMs">;

export type EffectSchema<TResponse> = Schema.Schema<TResponse, any, never>;

interface EffectProviderJsonDecodedRequest<TResponse> {
  readonly provider: string;
  readonly url: string;
  readonly schema: EffectSchema<TResponse>;
  readonly options?: EffectJsonRequestOptions;
}

interface EffectProviderRequestOkRequest {
  readonly provider: string;
  readonly url: string;
  readonly options?: EffectJsonRequestOptions;
}

interface EffectProviderGraphQlDecodedRequest<TData> {
  readonly endpoint: string;
  readonly provider: string;
  readonly headers?: Record<string, string>;
  readonly query: string;
  readonly variables: Record<string, unknown>;
  readonly schema: EffectSchema<TData>;
  readonly options?: EffectJsonRequestOptions;
}

export interface EffectProviderHttpService {
  readonly getJsonDecoded: <TResponse>(
    request: EffectProviderJsonDecodedRequest<TResponse>
  ) => Effect.Effect<TResponse, ProviderHttpError>;
  readonly requestOk: (
    request: EffectProviderRequestOkRequest
  ) => Effect.Effect<void, ProviderHttpError>;
  readonly sendGraphQlDecoded: <TData>(
    request: EffectProviderGraphQlDecodedRequest<TData>
  ) => Effect.Effect<TData, ProviderHttpError>;
}

export class EffectProviderHttp extends Context.Tag("figops/EffectProviderHttp")<
  EffectProviderHttp,
  EffectProviderHttpService
>() {}

const createEffectProviderHttpService = (
  fetcher: FetchLike = defaultFetch
): EffectProviderHttpService => ({
  getJsonDecoded: ({ provider, url, schema, options }) =>
    new EffectJsonHttpClient(fetcher, provider).requestJsonDecodedEffect(
      url,
      schema,
      options
    ),
  requestOk: ({ provider, url, options }) =>
    new EffectJsonHttpClient(fetcher, provider).requestOkEffect(url, options),
  sendGraphQlDecoded: ({ endpoint, provider, headers, query, variables, schema, options }) =>
    new EffectGraphQlClient(fetcher, { endpoint, provider, headers }).sendDecodedEffect(
      query,
      variables,
      schema,
      options
    )
});

export const makeEffectProviderHttpLayer = (fetcher: FetchLike = defaultFetch) =>
  Layer.succeed(EffectProviderHttp, createEffectProviderHttpService(fetcher));

interface GraphQlEnvelope<TData> {
  readonly data?: TData;
  readonly errors?: readonly { readonly message?: string }[];
}

const defaultMaxResponseBytes = 1_000_000;

export class EffectJsonHttpClient {
  constructor(
    private readonly fetcher: FetchLike,
    private readonly provider: string
  ) {}

  getJson<TResponse>(
    url: string,
    options: EffectJsonRequestOptions = {}
  ): Promise<TResponse> {
    return runProviderEffect(this.requestJsonEffect<TResponse>(url, options));
  }

  requestOk(url: string, options: EffectJsonRequestOptions = {}): Promise<void> {
    return runProviderEffect(this.requestOkEffect(url, options));
  }

  getJsonDecoded<TResponse>(
    url: string,
    schema: EffectSchema<TResponse>,
    options: EffectJsonRequestOptions = {}
  ): Promise<TResponse> {
    return runProviderEffect(this.requestJsonDecodedEffect(url, schema, options));
  }

  requestJsonDecodedEffect<TResponse>(
    url: string,
    schema: EffectSchema<TResponse>,
    options: EffectJsonRequestOptions = {}
  ): Effect.Effect<TResponse, ProviderHttpError> {
    return this.requestJsonEffect<unknown>(url, options).pipe(
      Effect.flatMap((value) =>
        Schema.decodeUnknown(schema)(value).pipe(
          Effect.mapError((error) =>
            new ProviderHttpError({
              provider: this.provider,
              kind: "decode",
              message: redactSensitiveText(
                `${this.provider} response did not match the expected schema: ${error.message}`
              )
            })
          )
        )
      )
    );
  }

  requestJsonEffect<TResponse>(
    url: string,
    options: EffectJsonRequestOptions = {}
  ): Effect.Effect<TResponse, ProviderHttpError> {
    return applyResiliencePolicy(this.fetchJsonEffect<TResponse>(url, options), options, this.provider);
  }

  requestOkEffect(
    url: string,
    options: EffectJsonRequestOptions = {}
  ): Effect.Effect<void, ProviderHttpError> {
    return applyResiliencePolicy(this.fetchOkEffect(url, options), options, this.provider);
  }

  private fetchJsonEffect<TResponse>(
    url: string,
    options: EffectJsonRequestOptions
  ): Effect.Effect<TResponse, ProviderHttpError> {
    return Effect.tryPromise({
      try: (signal) =>
        this.fetcher(url, {
          method: options.method,
          redirect: "error",
          headers: requestHeaders(options),
          signal,
          ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) })
        }).then(async (response) => {
          if (!response.ok) {
            throw ProviderHttpError.fromResponse(this.provider, response);
          }

          return readTrustedJson<TResponse>(this.provider, response, options);
        }),
      catch: (error) => normalizeProviderError(this.provider, error)
    });
  }

  private fetchOkEffect(
    url: string,
    options: EffectJsonRequestOptions
  ): Effect.Effect<void, ProviderHttpError> {
    return Effect.tryPromise({
      try: (signal) =>
        this.fetcher(url, {
          method: options.method,
          redirect: "error",
          headers: requestHeaders(options),
          signal,
          ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) })
        }).then((response) => {
          if (!response.ok) {
            throw ProviderHttpError.fromResponse(this.provider, response);
          }
        }),
      catch: (error) => normalizeProviderError(this.provider, error)
    });
  }
}

export class EffectGraphQlClient {
  private readonly json: EffectJsonHttpClient;

  constructor(
    fetcher: FetchLike,
    private readonly config: {
      readonly endpoint: string;
      readonly provider: string;
      readonly headers?: Record<string, string>;
    }
  ) {
    this.json = new EffectJsonHttpClient(fetcher, config.provider);
  }

  send<TData>(
    query: string,
    variables: Record<string, unknown>,
    options: EffectJsonRequestOptions = {}
  ): Promise<TData> {
    return runProviderEffect(this.sendEffect<TData>(query, variables, options));
  }

  sendDecoded<TData>(
    query: string,
    variables: Record<string, unknown>,
    schema: EffectSchema<TData>,
    options: EffectJsonRequestOptions = {}
  ): Promise<TData> {
    return runProviderEffect(this.sendDecodedEffect(query, variables, schema, options));
  }

  sendDecodedEffect<TData>(
    query: string,
    variables: Record<string, unknown>,
    schema: EffectSchema<TData>,
    options: EffectJsonRequestOptions = {}
  ): Effect.Effect<TData, ProviderHttpError> {
    return this.sendEffect<unknown>(query, variables, options).pipe(
      Effect.flatMap((data) =>
        Schema.decodeUnknown(schema)(data).pipe(
          Effect.mapError((error) =>
            new ProviderHttpError({
              provider: this.config.provider,
              kind: "decode",
              message: redactSensitiveText(
                `${this.config.provider} GraphQL data did not match the expected schema: ${error.message}`
              )
            })
          )
        )
      )
    );
  }

  sendEffect<TData>(
    query: string,
    variables: Record<string, unknown>,
    options: EffectJsonRequestOptions = {}
  ): Effect.Effect<TData, ProviderHttpError> {
    return this.json
      .requestJsonEffect<GraphQlEnvelope<TData>>(this.config.endpoint, {
        ...options,
        method: "POST",
        headers: {
          ...this.config.headers,
          "Content-Type": "application/json"
        },
        body: { query, variables }
      })
      .pipe(Effect.flatMap((envelope) => unwrapGraphQlEnvelope(this.config.provider, envelope)));
  }
}

const applyResiliencePolicy = <TResponse>(
  effect: Effect.Effect<TResponse, ProviderHttpError>,
  options: EffectJsonRequestOptions,
  provider: string
): Effect.Effect<TResponse, ProviderHttpError> => {
  // A failed write may already have been applied by the provider.
  const retryCount = (options.method ?? "GET") === "GET"
    ? options.retryTransientFailures ?? 0
    : 0;
  const withRetry =
    retryCount > 0
      ? effect.pipe(
          Effect.retry({
            schedule: Schedule.recurs(retryCount),
            while: isTransientProviderFailure
          })
        )
      : effect;

  if (!options.timeoutMs || options.timeoutMs <= 0) {
    return withRetry;
  }

  return withRetry.pipe(
    Effect.timeoutFail({
      duration: `${options.timeoutMs} millis`,
      onTimeout: () =>
        new ProviderHttpError({
          provider,
          kind: "timeout",
          message: `Provider request timed out after ${options.timeoutMs}ms.`
        })
    })
  );
};

const requestHeaders = (options: EffectJsonRequestOptions): Record<string, string> => {
  const headers = { ...options.headers };
  const hasContentType = Object.keys(headers).some(
    (header) => header.toLowerCase() === "content-type"
  );

  if (options.body !== undefined && !hasContentType) {
    headers["Content-Type"] = "application/json";
  }

  return headers;
};

const readTrustedJson = async <TResponse>(
  provider: string,
  response: Awaited<ReturnType<FetchLike>>,
  options: EffectJsonRequestOptions
): Promise<TResponse> => {
  const contentType = responseHeader(response, "content-type");
  if (!isJsonContentType(contentType)) {
    throw new ProviderHttpError({
      provider,
      kind: "content-type",
      message: `${provider} returned an unexpected content type: ${redactSensitiveText(
        contentType ?? "unknown"
      )}.`
    });
  }

  const maxResponseBytes = options.maxResponseBytes ?? defaultMaxResponseBytes;
  if (response.text) {
    const text = await response.text();
    if (text.length > maxResponseBytes) {
      throw new ProviderHttpError({
        provider,
        kind: "payload",
        message: `${provider} response exceeded the ${maxResponseBytes} byte plugin payload limit.`
      });
    }

    try {
      return JSON.parse(text) as TResponse;
    } catch (error) {
      throw new ProviderHttpError({
        provider,
        kind: "decode",
        message: redactSensitiveText(
          `${provider} response was not valid JSON: ${
            error instanceof Error ? error.message : String(error)
          }`
        )
      });
    }
  }

  return response.json() as Promise<TResponse>;
};

const responseHeader = (
  response: Awaited<ReturnType<FetchLike>>,
  name: string
): string | null => response.headers?.get(name) ?? null;

const normalizeProviderError = (provider: string, error: unknown): ProviderHttpError => {
  if (error instanceof ProviderHttpError) {
    return error;
  }

  return new ProviderHttpError({
    provider,
    kind: errorKindForUnknown(error),
    message: redactSensitiveText(
      error instanceof Error ? error.message : `${provider} request failed.`
    )
  });
};

const errorKindForUnknown = (error: unknown): ProviderHttpErrorKind => {
  if (error instanceof DOMException && error.name === "AbortError") {
    return "timeout";
  }

  return "network";
};

const isTransientProviderFailure = (error: ProviderHttpError): boolean =>
  error.kind === "server" || error.kind === "rate-limit" || error.kind === "network";

const unwrapGraphQlEnvelope = <TData>(
  provider: string,
  envelope: GraphQlEnvelope<TData>
): Effect.Effect<TData, ProviderHttpError> => {
  if (envelope.errors?.length) {
    return Effect.fail(
      new ProviderHttpError({
        provider,
        kind: "graphql",
        message: redactSensitiveText(
          envelope.errors.map((error) => error.message ?? "GraphQL error").join("; ")
        )
      })
    );
  }

  if (!envelope.data) {
    return Effect.fail(
      new ProviderHttpError({
        provider,
        kind: "graphql",
        message: `${provider} GraphQL response did not include data.`
      })
    );
  }

  return Effect.succeed(envelope.data);
};

const runProviderEffect = async <TResponse>(
  effect: Effect.Effect<TResponse, ProviderHttpError>
): Promise<TResponse> => {
  const exit = await Effect.runPromiseExit(effect);
  if (Exit.isSuccess(exit)) {
    return exit.value;
  }

  const failure = Cause.failureOption(exit.cause);
  if (Option.isSome(failure)) {
    throw failure.value;
  }

  throw new ProviderHttpError({
    provider: "Provider",
    kind: "network",
    message: Cause.pretty(exit.cause)
  });
};
