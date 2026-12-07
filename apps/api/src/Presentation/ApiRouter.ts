import {
  apiRoutes,
  createProjectRequestSchema,
  handoffSyncRequestSchema,
  pluginSessionRequestSchema,
  providerWebhookEventRequestSchema,
  usageEventRequestSchema,
  type ApiEnvelope,
  type ApiErrorCode,
  type BackendJobStatusResponse,
  type HandoffSyncRequest,
  type HandoffSyncResponse,
  type PluginSessionResponse,
  type ProviderWebhookEventResponse,
  type ProjectResponse,
  type UsageEventResponse,
  type ValidationIssue
} from "@figops/contracts";
import {
  CreatePluginSessionUseCase,
  GetBackendJobStatusUseCase,
  IngestProviderWebhookEventUseCase,
  QueueHandoffSyncUseCase,
  RecordUsageEventUseCase,
  type BackendStateUseCaseDependencies
} from "../Application/BackendStateUseCases";
import { CreateProjectUseCase } from "../Application/CreateProjectUseCase";
import type {
  BackendRateLimiter,
  BackendRequestContext,
  BackendRequestObserver
} from "../Domain/BackendRequestSecurity";
import {
  BackendStateStorageNotConfiguredError,
  type BackendJobStatusRepository,
  type BackendRealtimeHub,
  type BackendWorkQueue,
  InvalidPluginSessionError,
  OAuthNotConfiguredError,
  type BackendStateRepository
} from "../Domain/BackendState";
import { ProjectStorageNotConfiguredError, type ProjectRepository } from "../Domain/Project";

interface ApiHandlerDependencies {
  readonly projectRepository: ProjectRepository;
  readonly backendStateRepository?: BackendStateRepository;
  readonly createId?: () => string;
  readonly createSessionId?: () => string;
  readonly createUsageEventId?: () => string;
  readonly createAssetKey?: (request: HandoffSyncRequest) => string;
  readonly createJobId?: () => string;
  readonly now?: () => Date;
  readonly nowMs?: () => number;
  readonly createCorrelationId?: () => string;
  readonly maxRequestBodyBytes?: number;
  readonly rateLimiter?: BackendRateLimiter;
  readonly observer?: BackendRequestObserver;
  readonly requiredBearerToken?: string;
  readonly requiredWebhookSecret?: string;
  readonly allowedCorsOrigins?: readonly string[];
  readonly backendJobRepository?: BackendJobStatusRepository;
  readonly realtimeHub?: BackendRealtimeHub;
  readonly workQueue?: BackendWorkQueue;
}

export type ApiHandler = (request: Request) => Promise<Response>;

const defaultMaxRequestBodyBytes = 256 * 1024;
const errorResponseCodes = new WeakMap<Response, ApiErrorCode>();

export const createApiHandler = (dependencies: ApiHandlerDependencies): ApiHandler => {
  const now = dependencies.now ?? (() => new Date());
  const nowMs = dependencies.nowMs ?? (() => performance.now());
  const createProjectUseCase = new CreateProjectUseCase({
    projectRepository: dependencies.projectRepository,
    createId: dependencies.createId ?? defaultProjectId,
    now
  });

  return async (request) => {
    const context: BackendRequestContext = {
      corsAllowOrigin: corsAllowOriginFor(request, dependencies),
      correlationId: dependencies.createCorrelationId?.() ?? defaultCorrelationId(),
      startedAtMs: nowMs()
    };
    const url = new URL(request.url);
    const route = routeForPath(url.pathname);
    let response: Response;

    try {
      if (request.method === "OPTIONS") {
        const corsResponse = enforceCors(request, context, dependencies);
        if (corsResponse) {
          return await finalizeResponse(corsResponse, request, url, route, context, nowMs, dependencies);
        }

        response = new Response(null, {
          status: 204,
          headers: commonHeaders(context)
        });
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      const corsResponse = enforceCors(request, context, dependencies);
      if (corsResponse) {
        return await finalizeResponse(corsResponse, request, url, route, context, nowMs, dependencies);
      }

      const rateLimitResponse = await enforceRateLimit(
        request,
        url,
        context,
        dependencies,
        nowMs
      );
      if (rateLimitResponse) {
        return await finalizeResponse(
          rateLimitResponse,
          request,
          url,
          route,
          context,
          nowMs,
          dependencies
        );
      }

      const authResponse = enforceRouteAuth(request, url, context, dependencies);
      if (authResponse) {
        return await finalizeResponse(authResponse, request, url, route, context, nowMs, dependencies);
      }

      if (url.pathname === apiRoutes.health && request.method === "GET") {
        response = jsonResponse(200, context, {
          ok: true,
          data: {
            service: "figops-api",
            status: "ok"
          }
        });
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      if (url.pathname === apiRoutes.authStart && request.method === "GET") {
        throw new OAuthNotConfiguredError();
      }

      if (url.pathname === apiRoutes.authCallback && request.method === "GET") {
        throw new OAuthNotConfiguredError();
      }

      if (url.pathname === apiRoutes.pluginSession && request.method === "POST") {
        response = await createPluginSession(
          request,
          dependencies,
          now,
          context,
          dependencies.maxRequestBodyBytes
        );
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      if (url.pathname === apiRoutes.usage && request.method === "POST") {
        response = await recordUsageEvent(
          request,
          dependencies,
          now,
          context,
          dependencies.maxRequestBodyBytes
        );
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      if (url.pathname === apiRoutes.handoffSync && request.method === "POST") {
        response = await queueHandoffSync(
          request,
          dependencies,
          now,
          context,
          dependencies.maxRequestBodyBytes
        );
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      if (url.pathname === apiRoutes.providerWebhookEvent && request.method === "POST") {
        response = await ingestProviderWebhookEvent(
          request,
          dependencies,
          now,
          context,
          dependencies.maxRequestBodyBytes
        );
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      const jobId = backendJobIdFor(url.pathname);
      if (jobId && request.method === "GET") {
        response = await getBackendJobStatus(jobId, dependencies, context);
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      if (url.pathname === apiRoutes.realtimeSession && request.method === "GET") {
        response = await connectRealtimeSession(request, url, dependencies, context);
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      if (url.pathname === apiRoutes.projects && request.method === "POST") {
        response = await createProject(
          request,
          createProjectUseCase,
          context,
          dependencies.maxRequestBodyBytes
        );
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      if (isKnownRoute(url.pathname)) {
        response = errorResponse(
          405,
          "method-not-allowed",
          "Method is not allowed for this route.",
          context
        );
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      response = errorResponse(404, "not-found", "API route was not found.", context);
      return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
    } catch (error) {
      if (error instanceof ProjectStorageNotConfiguredError) {
        response = errorResponse(501, "storage-not-configured", error.message, context);
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      if (error instanceof BackendStateStorageNotConfiguredError) {
        response = errorResponse(501, "storage-not-configured", error.message, context);
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      if (error instanceof OAuthNotConfiguredError) {
        response = errorResponse(501, "oauth-not-configured", error.message, context);
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      if (error instanceof InvalidPluginSessionError) {
        response = errorResponse(401, "invalid-session", error.message, context);
        return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
      }

      response = errorResponse(500, "internal-error", "Internal API error.", context);
      return await finalizeResponse(response, request, url, route, context, nowMs, dependencies);
    }
  };
};

const backendStateUseCaseDependencies = (
  dependencies: ApiHandlerDependencies,
  now: () => Date
): BackendStateUseCaseDependencies => {
  if (!dependencies.backendStateRepository) {
    throw new BackendStateStorageNotConfiguredError();
  }

  return {
    pluginSessions: dependencies.backendStateRepository,
    usageEvents: dependencies.backendStateRepository,
    generatedAssets: dependencies.backendStateRepository,
    createSessionId: dependencies.createSessionId ?? defaultSessionId,
    createUsageEventId: dependencies.createUsageEventId ?? defaultUsageEventId,
    createAssetKey: dependencies.createAssetKey ?? defaultAssetKey,
    createJobId: dependencies.createJobId ?? defaultJobId,
    now,
    backendJobs: backendJobRepositoryFor(dependencies),
    workQueue: dependencies.workQueue
  };
};

const createProject = async (
  request: Request,
  useCase: CreateProjectUseCase,
  context: BackendRequestContext,
  maxRequestBodyBytes: number | undefined
): Promise<Response> => {
  const body = await parseJsonBody(request, context, maxRequestBodyBytes);
  if (!body.ok) {
    return body.response;
  }

  const parsed = createProjectRequestSchema.parse(body.value);
  if (!parsed.ok) {
    return errorResponse(
      400,
      "validation-failed",
      "Project request failed validation.",
      context,
      parsed.issues
    );
  }

  const project = await useCase.execute(parsed.value);
  return jsonResponse<ProjectResponse>(201, context, {
    ok: true,
    data: project
  });
};

const createPluginSession = async (
  request: Request,
  dependencies: ApiHandlerDependencies,
  now: () => Date,
  context: BackendRequestContext,
  maxRequestBodyBytes: number | undefined
): Promise<Response> => {
  const body = await parseJsonBody(request, context, maxRequestBodyBytes);
  if (!body.ok) {
    return body.response;
  }

  const parsed = pluginSessionRequestSchema.parse(body.value);
  if (!parsed.ok) {
    return errorResponse(
      400,
      "validation-failed",
      "Plugin session request failed validation.",
      context,
      parsed.issues
    );
  }

  const session = await new CreatePluginSessionUseCase(
    backendStateUseCaseDependencies(dependencies, now)
  ).execute(parsed.value);
  return jsonResponse<PluginSessionResponse>(201, context, {
    ok: true,
    data: session
  });
};

const recordUsageEvent = async (
  request: Request,
  dependencies: ApiHandlerDependencies,
  now: () => Date,
  context: BackendRequestContext,
  maxRequestBodyBytes: number | undefined
): Promise<Response> => {
  const body = await parseJsonBody(request, context, maxRequestBodyBytes);
  if (!body.ok) {
    return body.response;
  }

  const parsed = usageEventRequestSchema.parse(body.value);
  if (!parsed.ok) {
    return errorResponse(
      400,
      "validation-failed",
      "Usage event request failed validation.",
      context,
      parsed.issues
    );
  }

  const usageEvent = await new RecordUsageEventUseCase(
    backendStateUseCaseDependencies(dependencies, now)
  ).execute(parsed.value);
  return jsonResponse<UsageEventResponse>(202, context, {
    ok: true,
    data: usageEvent
  });
};

const queueHandoffSync = async (
  request: Request,
  dependencies: ApiHandlerDependencies,
  now: () => Date,
  context: BackendRequestContext,
  maxRequestBodyBytes: number | undefined
): Promise<Response> => {
  const body = await parseJsonBody(request, context, maxRequestBodyBytes);
  if (!body.ok) {
    return body.response;
  }

  const parsed = handoffSyncRequestSchema.parse(body.value);
  if (!parsed.ok) {
    return errorResponse(
      400,
      "validation-failed",
      "Handoff sync request failed validation.",
      context,
      parsed.issues
    );
  }

  const result = await new QueueHandoffSyncUseCase(
    backendStateUseCaseDependencies(dependencies, now)
  ).execute(parsed.value);
  return jsonResponse<HandoffSyncResponse>(202, context, {
    ok: true,
    data: result
  });
};

const ingestProviderWebhookEvent = async (
  request: Request,
  dependencies: ApiHandlerDependencies,
  now: () => Date,
  context: BackendRequestContext,
  maxRequestBodyBytes: number | undefined
): Promise<Response> => {
  const body = await parseJsonBody(request, context, maxRequestBodyBytes);
  if (!body.ok) {
    return body.response;
  }

  const parsed = providerWebhookEventRequestSchema.parse(body.value);
  if (!parsed.ok) {
    return errorResponse(
      400,
      "validation-failed",
      "Provider webhook request failed validation.",
      context,
      parsed.issues
    );
  }

  const result = await new IngestProviderWebhookEventUseCase(
    backendStateUseCaseDependencies(dependencies, now)
  ).execute(parsed.value);
  return jsonResponse<ProviderWebhookEventResponse>(202, context, {
    ok: true,
    data: result
  });
};

const getBackendJobStatus = async (
  jobId: string,
  dependencies: ApiHandlerDependencies,
  context: BackendRequestContext
): Promise<Response> => {
  const backendJobRepository = backendJobRepositoryFor(dependencies);
  if (!backendJobRepository) {
    throw new BackendStateStorageNotConfiguredError();
  }

  const result = await new GetBackendJobStatusUseCase(
    backendJobRepository
  ).execute(jobId);
  if (!result) {
    return errorResponse(404, "not-found", "Backend job was not found.", context);
  }

  return jsonResponse<BackendJobStatusResponse>(200, context, {
    ok: true,
    data: result
  });
};

const connectRealtimeSession = async (
  request: Request,
  url: URL,
  dependencies: ApiHandlerDependencies,
  context: BackendRequestContext
): Promise<Response> => {
  if (!dependencies.realtimeHub) {
    throw new BackendStateStorageNotConfiguredError();
  }

  return dependencies.realtimeHub.connect({
    request,
    sessionId: url.searchParams.get("sessionId") ?? undefined,
    jobId: url.searchParams.get("jobId") ?? undefined,
    context
  });
};

const parseJsonBody = async (
  request: Request,
  context: BackendRequestContext,
  maxRequestBodyBytes: number | undefined
): Promise<
  | {
      readonly ok: true;
      readonly value: unknown;
    }
  | {
      readonly ok: false;
      readonly response: Response;
    }
> => {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return {
      ok: false,
      response: errorResponse(400, "invalid-json", "Request body must be application/json.", context)
    };
  }

  const maxBytes = maxRequestBodyBytes ?? defaultMaxRequestBodyBytes;
  const contentLength = parseContentLength(request.headers.get("content-length"));
  if (contentLength !== undefined && contentLength > maxBytes) {
    return {
      ok: false,
      response: errorResponse(
        413,
        "payload-too-large",
        `Request body must be ${maxBytes} bytes or fewer.`,
        context
      )
    };
  }

  try {
    const reader = request.body?.getReader();
    const decoder = new TextDecoder();
    let text = "";
    let bodySize = 0;
    if (reader) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          bodySize += value.byteLength;
          if (bodySize > maxBytes) {
            await reader.cancel().catch(() => undefined);
            return {
              ok: false,
              response: errorResponse(
                413,
                "payload-too-large",
                `Request body must be ${maxBytes} bytes or fewer.`,
                context
              )
            };
          }
          text += decoder.decode(value, { stream: true });
        }
        text += decoder.decode();
      } finally {
        reader.releaseLock();
      }
    }

    return {
      ok: true,
      value: JSON.parse(text)
    };
  } catch {
    return {
      ok: false,
      response: errorResponse(400, "invalid-json", "Request body must be valid JSON.", context)
    };
  }
};

const jsonResponse = <T>(
  status: number,
  context: BackendRequestContext,
  envelope: ApiEnvelope<T>,
  headers: HeadersInit = {}
): Response =>
  new Response(JSON.stringify(envelope), {
    status,
    headers: {
      ...commonHeaders(context),
      ...headers
    }
  });

const errorResponse = (
  status: number,
  code: ApiErrorCode,
  message: string,
  context: BackendRequestContext,
  issues?: readonly ValidationIssue[],
  headers: HeadersInit = {}
): Response => {
  const response = jsonResponse(
    status,
    context,
    {
      ok: false,
      error: {
        code,
        message,
        ...(issues ? { issues } : {}),
        correlationId: context.correlationId
      }
    },
    headers
  );
  errorResponseCodes.set(response, code);
  return response;
};

const commonHeaders = (context: BackendRequestContext): HeadersInit => ({
  "access-control-allow-headers": "content-type, authorization, x-figops-webhook-secret",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-origin": context.corsAllowOrigin ?? "*",
  "cache-control": "no-store",
  "content-type": "application/json; charset=utf-8",
  "x-correlation-id": context.correlationId
});

const enforceCors = (
  request: Request,
  context: BackendRequestContext,
  dependencies: ApiHandlerDependencies
): Response | undefined => {
  const allowedOrigins = normalizedAllowedCorsOrigins(dependencies.allowedCorsOrigins);
  if (allowedOrigins.length === 0 || allowedOrigins.includes("*")) {
    return undefined;
  }

  const origin = request.headers.get("origin");
  if (!origin || allowedOrigins.includes(origin)) {
    return undefined;
  }

  return errorResponse(403, "forbidden", "Request origin is not allowed.", context);
};

const enforceRouteAuth = (
  request: Request,
  url: URL,
  context: BackendRequestContext,
  dependencies: ApiHandlerDependencies
): Response | undefined => {
  if (
    !isKnownRoute(url.pathname) ||
    url.pathname === apiRoutes.health ||
    url.pathname === apiRoutes.authStart ||
    url.pathname === apiRoutes.authCallback
  ) {
    return undefined;
  }

  if (url.pathname === apiRoutes.providerWebhookEvent) {
    return enforceWebhookSecret(request, context, dependencies);
  }

  return enforceBearerToken(request, context, dependencies);
};

const enforceWebhookSecret = (
  request: Request,
  context: BackendRequestContext,
  dependencies: ApiHandlerDependencies
): Response | undefined => {
  const requiredWebhookSecret = dependencies.requiredWebhookSecret?.trim();
  if (!requiredWebhookSecret) {
    return errorResponse(503, "internal-error", "Webhook authentication is not configured.", context);
  }

  const actualSecret = request.headers.get("x-figops-webhook-secret")?.trim() ?? "";
  if (actualSecret !== requiredWebhookSecret) {
    return errorResponse(401, "unauthorized", "Webhook credentials are missing or invalid.", context);
  }

  return undefined;
};

const enforceBearerToken = (
  request: Request,
  context: BackendRequestContext,
  dependencies: ApiHandlerDependencies
): Response | undefined => {
  const requiredToken = dependencies.requiredBearerToken?.trim();
  if (!requiredToken) {
    return errorResponse(503, "internal-error", "API authentication is not configured.", context);
  }

  const authorization = request.headers.get("authorization") ?? "";
  if (authorization !== `Bearer ${requiredToken}`) {
    return errorResponse(401, "unauthorized", "API credentials are missing or invalid.", context);
  }

  return undefined;
};

const enforceRateLimit = async (
  request: Request,
  url: URL,
  context: BackendRequestContext,
  dependencies: ApiHandlerDependencies,
  nowMs: () => number
): Promise<Response | undefined> => {
  if (!dependencies.rateLimiter || request.method === "GET" || request.method === "OPTIONS") {
    return undefined;
  }

  const decision = await dependencies.rateLimiter.check({
    key: `${clientAddressFor(request)}:${request.method}:${url.pathname}`,
    method: request.method,
    path: url.pathname,
    nowMs: nowMs()
  });

  if (decision.allowed) {
    return undefined;
  }

  return errorResponse(
    429,
    "rate-limited",
    "Too many requests. Retry after the indicated window.",
    context,
    undefined,
    {
      "retry-after": String(decision.retryAfterSeconds ?? 1)
    }
  );
};

const finalizeResponse = async (
  response: Response,
  request: Request,
  url: URL,
  route: string,
  context: BackendRequestContext,
  nowMs: () => number,
  dependencies: ApiHandlerDependencies
): Promise<Response> => {
  await dependencies.observer?.record({
    correlationId: context.correlationId,
    method: request.method,
    path: url.pathname,
    route,
    status: response.status,
    durationMs: Math.max(0, Math.round((nowMs() - context.startedAtMs) * 1000) / 1000),
    errorCode: await errorCodeFromResponse(response)
  });

  return response;
};

const errorCodeFromResponse = async (response: Response): Promise<ApiErrorCode | undefined> => {
  if (response.status < 400) {
    return undefined;
  }

  const knownErrorCode = errorResponseCodes.get(response);
  if (knownErrorCode) {
    return knownErrorCode;
  }

  try {
    const envelope = (await response.clone().json()) as ApiEnvelope<unknown>;
    return envelope.ok ? undefined : envelope.error.code;
  } catch {
    return "internal-error";
  }
};

const clientAddressFor = (request: Request): string =>
  request.headers.get("cf-connecting-ip") ??
  request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
  "anonymous";

const routeForPath = (pathname: string): string =>
  backendJobIdFor(pathname)
    ? `${apiRoutes.backendJobs}/:jobId`
    : Object.values(apiRoutes).includes(pathname as (typeof apiRoutes)[keyof typeof apiRoutes])
    ? pathname
    : "unmatched";

const defaultCorrelationId = (): string => `corr_${crypto.randomUUID().replaceAll("-", "")}`;

const defaultProjectId = (): string => `project_${crypto.randomUUID().replaceAll("-", "")}`;

const defaultSessionId = (): string => `session_${crypto.randomUUID().replaceAll("-", "")}`;

const defaultUsageEventId = (): string => `usage_${crypto.randomUUID().replaceAll("-", "")}`;

const defaultJobId = (): string => `job_${crypto.randomUUID().replaceAll("-", "")}`;

const defaultAssetKey = (request: HandoffSyncRequest): string => {
  const fileName = request.generatedArtifact?.fileName ?? "handoff.json";
  return `assets/${crypto.randomUUID().replaceAll("-", "")}-${fileName}`;
};

const isKnownRoute = (pathname: string): boolean =>
  backendJobIdFor(pathname) !== undefined ||
  Object.values(apiRoutes).some((route) => route === pathname);

const backendJobIdFor = (pathname: string): string | undefined => {
  const prefix = `${apiRoutes.backendJobs}/`;
  if (!pathname.startsWith(prefix)) {
    return undefined;
  }

  const encodedJobId = pathname.slice(prefix.length);
  if (!encodedJobId) {
    return undefined;
  }

  try {
    return decodeURIComponent(encodedJobId);
  } catch {
    return undefined;
  }
};

const parseContentLength = (value: string | null): number | undefined => {
  if (!value) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};

const corsAllowOriginFor = (
  request: Request,
  dependencies: ApiHandlerDependencies
): string | undefined => {
  const allowedOrigins = normalizedAllowedCorsOrigins(dependencies.allowedCorsOrigins);
  if (allowedOrigins.length === 0 || allowedOrigins.includes("*")) {
    return "*";
  }

  const origin = request.headers.get("origin");
  if (origin && allowedOrigins.includes(origin)) {
    return origin;
  }

  return allowedOrigins.includes("null") ? "null" : allowedOrigins[0];
};

const normalizedAllowedCorsOrigins = (origins: readonly string[] | undefined): readonly string[] =>
  origins?.reduce<string[]>((normalized, origin) => {
    const trimmed = origin.trim();
    if (trimmed.length > 0) {
      normalized.push(trimmed);
    }
    return normalized;
  }, []) ?? [];

const backendJobRepositoryFor = (
  dependencies: ApiHandlerDependencies
): BackendJobStatusRepository | undefined => {
  if (dependencies.backendJobRepository) {
    return dependencies.backendJobRepository;
  }

  const repository = dependencies.backendStateRepository as Partial<BackendJobStatusRepository> | undefined;
  if (
    typeof repository?.putBackendJob === "function" &&
    typeof repository.getBackendJob === "function"
  ) {
    return repository as BackendJobStatusRepository;
  }

  return undefined;
};
