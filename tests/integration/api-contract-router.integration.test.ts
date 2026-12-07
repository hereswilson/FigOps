import { describe, expect, it } from "vitest";
import { InMemoryProjectRepository } from "@figops/api/Infrastructure/InMemoryProjectRepository";
import { createApiHandler } from "@figops/api/Presentation/ApiRouter";
import { apiRoutes, type ApiEnvelope, type ProjectResponse } from "@figops/contracts";

describe("shared contracts to API router integration", () => {
  it("normalizes contract payloads before the API use case writes through the repository", async () => {
    const repository = new InMemoryProjectRepository();
    const handleRequest = createApiHandler({
      requiredBearerToken: "plugin-api-token",
      createId: () => "project_01hzzzzzzzzzzzzzzzzzzzzzzz",
      now: () => new Date("2026-06-05T12:00:00.000Z"),
      projectRepository: repository
    });

    const response = await handleRequest(
      new Request(`https://api.figops.test${apiRoutes.projects}`, {
        body: JSON.stringify({
          figmaFileKey: " AbCdEfGhIjKlMnOpQrStUv ",
          ignored: "does-not-cross-contract-boundary",
          name: " Checkout redesign "
        }),
        headers: { "content-type": "application/json", authorization: "Bearer plugin-api-token" },
        method: "POST"
      })
    );

    const body = (await response.json()) as ApiEnvelope<ProjectResponse>;

    expect(response.status).toBe(201);
    expect(body).toEqual({
      ok: true,
      data: {
        createdAt: "2026-06-05T12:00:00.000Z",
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
        id: "project_01hzzzzzzzzzzzzzzzzzzzzzzz",
        name: "Checkout redesign"
      }
    });
    expect(repository.projects).toEqual([
      {
        createdAt: new Date("2026-06-05T12:00:00.000Z"),
        figmaFileKey: "AbCdEfGhIjKlMnOpQrStUv",
        id: "project_01hzzzzzzzzzzzzzzzzzzzzzzz",
        name: "Checkout redesign"
      }
    ]);
  });
});
