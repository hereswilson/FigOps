import {
  apiRouteBuilders,
  apiRoutes,
  type ApiEnvelope,
  type ApiErrorCode,
  type BackendJobStatusResponse,
  type HandoffSyncRequest,
  type HandoffSyncResponse,
  type PluginSessionRequest,
  type PluginSessionResponse,
  type UsageEventRequest,
  type UsageEventResponse
} from "@figops/contracts";

export interface PluginBackendClient {
  readonly createPluginSession: (request: PluginSessionRequest) => Promise<PluginSessionResponse>;
  readonly recordUsageEvent: (request: UsageEventRequest) => Promise<UsageEventResponse>;
  readonly queueHandoffSync: (request: HandoffSyncRequest) => Promise<HandoffSyncResponse>;
  readonly getBackendJobStatus: (jobId: string) => Promise<BackendJobStatusResponse>;
}

export interface PluginBackendClientOptions {
  readonly authToken?: string;
  readonly baseUrl: string;
  readonly fetch?: PluginBackendFetch;
  readonly maxResponseBodyBytes?: number;
}

type PluginBackendFetch = (request: Request) => Promise<Response>;

class PluginBackendClientError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    message: string,
    public readonly status: number,
    public readonly correlationId?: string
  ) {
    super(message);
    this.name = "PluginBackendClientError";
  }
}

const defaultMaxResponseBodyBytes = 128 * 1024;

export const createPluginBackendClient = (
  options: PluginBackendClientOptions
): PluginBackendClient => {
  const fetcher = options.fetch ?? ((request: Request) => fetch(request));
  const baseUrl = normalizeBackendBaseUrl(options.baseUrl);

  return {
    createPluginSession: (request) =>
      postJson<PluginSessionRequest, PluginSessionResponse>(
        fetcher,
        baseUrl,
        apiRoutes.pluginSession,
        request,
        options
      ),
    recordUsageEvent: (request) =>
      postJson<UsageEventRequest, UsageEventResponse>(
        fetcher,
        baseUrl,
        apiRoutes.usage,
        request,
        options
      ),
    queueHandoffSync: (request) =>
      postJson<HandoffSyncRequest, HandoffSyncResponse>(
        fetcher,
        baseUrl,
        apiRoutes.handoffSync,
        request,
        options
      ),
    getBackendJobStatus: (jobId) =>
      getJson<BackendJobStatusResponse>(
        fetcher,
        baseUrl,
        apiRouteBuilders.backendJobStatus(jobId),
        options
      )
  };
};

const postJson = async <TRequest, TResponse>(
  fetcher: PluginBackendFetch,
  baseUrl: string,
  path: string,
  request: TRequest,
  options: PluginBackendClientOptions
): Promise<TResponse> => {
  const response = await fetcher(
    new Request(`${baseUrl}${path}`, {
      body: JSON.stringify(request),
      headers: requestHeaders(options.authToken),
      method: "POST"
    })
  );
  const envelope = await readApiEnvelope<TResponse>(response, options.maxResponseBodyBytes);

  if (!envelope.ok) {
    throw new PluginBackendClientError(
      envelope.error.code,
      envelope.error.message,
      response.status,
      envelope.error.correlationId
    );
  }

  return envelope.data;
};

const getJson = async <TResponse>(
  fetcher: PluginBackendFetch,
  baseUrl: string,
  path: string,
  options: PluginBackendClientOptions
): Promise<TResponse> => {
  const response = await fetcher(
    new Request(`${baseUrl}${path}`, {
      headers: requestHeaders(options.authToken),
      method: "GET"
    })
  );
  const envelope = await readApiEnvelope<TResponse>(response, options.maxResponseBodyBytes);

  if (!envelope.ok) {
    throw new PluginBackendClientError(
      envelope.error.code,
      envelope.error.message,
      response.status,
      envelope.error.correlationId
    );
  }

  return envelope.data;
};

const requestHeaders = (authToken: string | undefined): HeadersInit => ({
  "content-type": "application/json",
  ...(authToken?.trim() ? { authorization: `Bearer ${authToken.trim()}` } : {})
});

const readApiEnvelope = async <TResponse>(
  response: Response,
  maxResponseBodyBytes = defaultMaxResponseBodyBytes
): Promise<ApiEnvelope<TResponse>> => {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    throw new PluginBackendClientError(
      "internal-error",
      "Backend response was not JSON.",
      response.status,
      response.headers.get("x-correlation-id") ?? undefined
    );
  }

  const declaredLength = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > maxResponseBodyBytes) {
    throw new PluginBackendClientError(
      "payload-too-large",
      "Backend response exceeded the plugin safety limit.",
      response.status,
      response.headers.get("x-correlation-id") ?? undefined
    );
  }

  const text = await response.text();
  if (new TextEncoder().encode(text).byteLength > maxResponseBodyBytes) {
    throw new PluginBackendClientError(
      "payload-too-large",
      "Backend response exceeded the plugin safety limit.",
      response.status,
      response.headers.get("x-correlation-id") ?? undefined
    );
  }

  try {
    return JSON.parse(text) as ApiEnvelope<TResponse>;
  } catch {
    throw new PluginBackendClientError(
      "invalid-json",
      "Backend response was invalid JSON.",
      response.status,
      response.headers.get("x-correlation-id") ?? undefined
    );
  }
};

const normalizeBackendBaseUrl = (value: string): string => {
  const url = new URL(value);
  const isLocalhost =
    url.hostname === "localhost" ||
    url.hostname === "127.0.0.1" ||
    url.hostname === "::1";

  if (url.username || url.password) {
    throw new Error("Backend base URL must not contain credentials.");
  }

  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalhost)) {
    throw new Error("Backend base URL must use HTTPS, except localhost development URLs.");
  }

  url.pathname = url.pathname.replace(/\/+$/, "");
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/+$/, "");
};

export const createBackendRealtimeUrl = (options: {
  readonly baseUrl: string;
  readonly sessionId: string;
  readonly jobId?: string;
}): string => {
  const baseUrl = normalizeBackendBaseUrl(options.baseUrl);
  const url = new URL(`${baseUrl}${apiRoutes.realtimeSession}`);
  url.protocol = url.protocol === "http:" ? "ws:" : "wss:";
  url.searchParams.set("sessionId", options.sessionId);
  if (options.jobId) {
    url.searchParams.set("jobId", options.jobId);
  }

  return url.toString();
};
