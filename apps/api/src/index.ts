import {
  CloudflareBackendStateRepository,
  type CloudflareD1Database,
  type CloudflareKvNamespace,
  type CloudflareR2Bucket
} from "./Infrastructure/CloudflareBackendStorage";
import {
  CloudflareBackendWorkQueue,
  type CloudflareQueueBinding
} from "./Infrastructure/CloudflareBackendWorkQueue";
import { InMemoryRateLimiter } from "./Infrastructure/InMemoryRateLimiter";
import { UnconfiguredProjectRepository } from "./Infrastructure/UnconfiguredProjectRepository";
import { createApiHandler } from "./Presentation/ApiRouter";

export { createApiHandler } from "./Presentation/ApiRouter";

// shortcut: limits are isolate-local, use a deployed rate-limit binding for cross-isolate protection.
const rateLimiter = new InMemoryRateLimiter({ limit: 120, windowMs: 60_000 });

interface ApiEnvironment {
  readonly PLUGIN_SESSIONS_KV?: CloudflareKvNamespace;
  readonly USAGE_D1?: CloudflareD1Database;
  readonly GENERATED_ASSETS_R2?: CloudflareR2Bucket;
  readonly BACKEND_WORK_QUEUE?: CloudflareQueueBinding;
  readonly FIGOPS_PLUGIN_API_TOKEN?: string;
  readonly FIGOPS_WEBHOOK_SECRET?: string;
  readonly FIGOPS_ALLOWED_CORS_ORIGINS?: string;
}

export default {
  fetch(request: Request, env: ApiEnvironment = {}): Promise<Response> {
    const handleRequest = createApiHandler({
      projectRepository: new UnconfiguredProjectRepository(),
      backendStateRepository: createBackendStateRepository(env),
      requiredBearerToken: env.FIGOPS_PLUGIN_API_TOKEN,
      requiredWebhookSecret: env.FIGOPS_WEBHOOK_SECRET,
      allowedCorsOrigins: parseAllowedCorsOrigins(env.FIGOPS_ALLOWED_CORS_ORIGINS),
      rateLimiter,
      workQueue: env.BACKEND_WORK_QUEUE
        ? new CloudflareBackendWorkQueue(env.BACKEND_WORK_QUEUE)
        : undefined
    });

    return handleRequest(request);
  }
};

const createBackendStateRepository = (
  env: ApiEnvironment
): CloudflareBackendStateRepository | undefined => {
  if (!env.PLUGIN_SESSIONS_KV || !env.USAGE_D1 || !env.GENERATED_ASSETS_R2) {
    return undefined;
  }

  return new CloudflareBackendStateRepository(
    {
      pluginSessionsKv: env.PLUGIN_SESSIONS_KV,
      usageD1: env.USAGE_D1,
      generatedAssetsR2: env.GENERATED_ASSETS_R2
    },
    {
      sessionTtlSeconds: 60 * 60
    }
  );
};

const parseAllowedCorsOrigins = (value: string | undefined): readonly string[] =>
  value
    ?.split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0) ?? ["null"];
