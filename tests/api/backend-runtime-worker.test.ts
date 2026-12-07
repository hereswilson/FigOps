import { describe, expect, it, vi } from "vitest";
import apiWorker from "@figops/api/index";
import { apiRoutes } from "@figops/contracts";
import type {
  CloudflareD1Database,
  CloudflareKvNamespace,
  CloudflareR2Bucket
} from "@figops/api/Infrastructure/CloudflareBackendStorage";

describe("backend Worker runtime entrypoint", () => {
  it("wires Cloudflare bindings through the default fetch entrypoint", async () => {
    const env = fakeCloudflareEnv();

    const response = await apiWorker.fetch(
      new Request(`https://api.figops.test${apiRoutes.pluginSession}`, {
        body: JSON.stringify({
          figmaUserId: "user-123",
          figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
          pluginVersion: "0.1.0"
        }),
        headers: { "content-type": "application/json", authorization: "Bearer plugin-api-token" },
        method: "POST"
      }),
      env
    );

    expect(response.status).toBe(201);
    expect(env.PLUGIN_SESSIONS_KV.put).toHaveBeenCalledWith(
      expect.stringMatching(/^plugin-session:session_/),
      expect.stringContaining('"figmaFileKey":"AbCdEfGhIjKlMnOpQrStUv"'),
      { expirationTtl: 3600 }
    );
  });

  it("fails storage-backed routes explicitly when Worker bindings are absent", async () => {
    const response = await apiWorker.fetch(
      new Request(`https://api.figops.test${apiRoutes.pluginSession}`, {
        body: JSON.stringify({
          figmaUserId: "user-123",
          figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv"
        }),
        headers: { "content-type": "application/json", authorization: "Bearer plugin-api-token" },
        method: "POST"
      }),
      { FIGOPS_PLUGIN_API_TOKEN: "plugin-api-token" }
    );

    expect(response.status).toBe(501);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: { code: "storage-not-configured" }
    });
  });
});

const fakeCloudflareEnv = (): {
  readonly FIGOPS_PLUGIN_API_TOKEN: string;
  readonly PLUGIN_SESSIONS_KV: CloudflareKvNamespace;
  readonly USAGE_D1: CloudflareD1Database;
  readonly GENERATED_ASSETS_R2: CloudflareR2Bucket;
} => {
  const run = vi.fn(async () => ({ success: true }));
  const bind = vi.fn(() => ({ run }));
  return {
    FIGOPS_PLUGIN_API_TOKEN: "plugin-api-token",
    PLUGIN_SESSIONS_KV: {
      get: vi.fn(async () => null),
      put: vi.fn(async () => undefined)
    },
    USAGE_D1: {
      prepare: vi.fn(() => ({ bind }))
    },
    GENERATED_ASSETS_R2: {
      put: vi.fn(async () => undefined)
    }
  };
};
