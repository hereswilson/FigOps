import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { GitHubSourceControlAdapter } from "@modules/task-management/Infrastructure/GitHubSourceControlAdapter";
import type { SourceControlConnection } from "@modules/task-management/Domain/TrackerConnection";

describe("Effect-backed GitHub source-control contract", () => {
  it("rejects malformed GitHub source-control DTOs before domain mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://api.github.com/repos/figops/app/pulls?state=all&per_page=20": [
        {
          number: "not-a-number",
          title: "Implement checkout",
          state: "open"
        }
      ],
      "https://api.github.com/repos/figops/app/commits?per_page=20": [],
      "https://api.github.com/repos/figops/app/branches?per_page=20": []
    });
    const connection: SourceControlConnection = {
      provider: "github",
      profile: { repository: "figops/app", token: "ghp_contract" }
    };

    await expect(
      new GitHubSourceControlAdapter(fetcher).getDevelopmentFeed({
        connection,
        itemId: "42"
      })
    ).rejects.toMatchObject({
      kind: "decode",
      name: "ProviderHttpError",
      provider: "GitHub"
    });
  });
});

const fixtureFetcher = (fixtures: Record<string, unknown>): FetchLike =>
  vi.fn(async (input: string) => {
    if (!(input in fixtures)) {
      throw new Error(`Missing provider contract fixture for ${input}`);
    }

    return {
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => fixtures[input]
    };
  });
