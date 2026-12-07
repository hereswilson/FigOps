import { describe, expect, it, vi } from "vitest";
import { createPluginBackendClient } from "@app/backend/PluginBackendClient";
import { InMemoryBackendStateRepository } from "@figops/api/Infrastructure/InMemoryBackendStateRepository";
import { InMemoryProjectRepository } from "@figops/api/Infrastructure/InMemoryProjectRepository";
import { createApiHandler } from "@figops/api/Presentation/ApiRouter";

describe("plugin backend API integration", () => {
  it("uses shared contracts to create plugin sessions against the API handler", async () => {
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      projectRepository: new InMemoryProjectRepository(),
      backendStateRepository: new InMemoryBackendStateRepository(),
      createSessionId: () => "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      now: () => new Date("2026-06-05T12:00:00.000Z")
    });
    const client = createPluginBackendClient({
      authToken: "plugin-api-token",
      baseUrl: "https://api.figops.test/",
      fetch: handleRequest
    });

    await expect(
      client.createPluginSession({
        figmaUserId: "user-123",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
        pluginVersion: "0.1.0"
      })
    ).resolves.toEqual({
      sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
      figmaUserId: "user-123",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
      licensePlan: "free",
      expiresAt: "2026-06-05T13:00:00.000Z"
    });
  });

  it("attaches configured backend auth and rejects unsafe backend URLs", async () => {
    const fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          ok: true,
          data: {
            sessionId: "session_01hzzzzzzzzzzzzzzzzzzzzzzz",
            figmaUserId: "user-123",
            figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
            licensePlan: "free",
            expiresAt: "2026-06-05T13:00:00.000Z"
          }
        }),
        { status: 201, headers: { "content-type": "application/json" } }
      )
    );
    const client = createPluginBackendClient({
      authToken: "plugin-api-token",
      baseUrl: "https://api.figops.test/",
      fetch
    });

    await client.createPluginSession({
      figmaUserId: "user-123",
      figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv"
    });

    expect(fetch).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: expect.any(Headers)
      })
    );
    const [[request]] = fetch.mock.calls as unknown as [[Request]];
    expect(request.headers.get("authorization")).toBe("Bearer plugin-api-token");
    expect(() =>
      createPluginBackendClient({ baseUrl: "http://api.figops.test", fetch })
    ).toThrow("HTTPS");
    expect(() =>
      createPluginBackendClient({ baseUrl: "https://user:pass@api.figops.test", fetch })
    ).toThrow("credentials");
  });

  it("converts backend error envelopes into plugin-safe client errors", async () => {
    const client = createPluginBackendClient({
      baseUrl: "https://api.figops.test",
      fetch: vi.fn(async () => {
        return new Response(
          JSON.stringify({
            ok: false,
            error: {
              code: "validation-failed",
              message: "Request failed.",
              correlationId: "corr_01hzzzzzzzzzzzzzzzzzzzzzzz"
            }
          }),
          {
            status: 400,
            headers: { "content-type": "application/json" }
          }
        );
      })
    });

    await expect(
      client.createPluginSession({
        figmaUserId: "user-123",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv"
      })
    ).rejects.toMatchObject({
      code: "validation-failed",
      correlationId: "corr_01hzzzzzzzzzzzzzzzzzzzzzzz",
      status: 400
    });
  });

  it("rejects non-JSON and oversized backend responses safely", async () => {
    const nonJsonClient = createPluginBackendClient({
      baseUrl: "https://api.figops.test",
      fetch: vi.fn(async () =>
        new Response("<html>down</html>", {
          status: 502,
          headers: {
            "content-type": "text/html",
            "x-correlation-id": "corr_01hzzzzzzzzzzzzzzzzzzzzzzz"
          }
        })
      )
    });
    const oversizedClient = createPluginBackendClient({
      baseUrl: "https://api.figops.test",
      fetch: vi.fn(async () =>
        new Response(JSON.stringify({ ok: true, data: {} }), {
          status: 200,
          headers: {
            "content-length": "4096",
            "content-type": "application/json"
          }
        })
      ),
      maxResponseBodyBytes: 16
    });

    await expect(
      nonJsonClient.createPluginSession({
        figmaUserId: "user-123",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv"
      })
    ).rejects.toMatchObject({
      code: "internal-error",
      correlationId: "corr_01hzzzzzzzzzzzzzzzzzzzzzzz",
      status: 502
    });
    await expect(
      oversizedClient.createPluginSession({
        figmaUserId: "user-123",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv"
      })
    ).rejects.toMatchObject({
      code: "payload-too-large"
    });
  });
});
