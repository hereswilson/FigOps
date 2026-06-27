import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import type { DocumentationConnection } from "@modules/documentation-management/Domain/DocumentationPorts";
import {
  CodaDocumentationAdapter,
  ConfluenceDocumentationAdapter,
  NotionDocumentationAdapter
} from "@modules/documentation-management/Infrastructure/DocumentationAdapters";

describe("documentation provider contracts", () => {
  it("publishes a Notion page under a configured data source", async () => {
    const fetcher = fixtureFetcher({
      "https://api.notion.com/v1/pages": {
        id: "page-1",
        url: "https://notion.so/page-1"
      }
    });

    await expect(
      new NotionDocumentationAdapter(fetcher).publish({
        connection: notionConnection,
        title: "Checkout handoff",
        markdown: "Acceptance Criteria"
      })
    ).resolves.toEqual({
      provider: "notion",
      id: "page-1",
      title: "Checkout handoff",
      url: "https://notion.so/page-1",
      updated: false
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.notion.com/v1/pages",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer notion-token",
          "Notion-Version": "2026-03-11"
        })
      })
    );
  });

  it("updates existing Notion documentation by appending block children", async () => {
    const fetcher = fixtureFetcher({
      "https://api.notion.com/v1/blocks/page-1/children": { object: "list", results: [] }
    });

    await expect(
      new NotionDocumentationAdapter(fetcher).publish({
        connection: notionConnection,
        existingPageId: "page-1",
        title: "Checkout handoff",
        markdown: "Updated notes"
      })
    ).resolves.toEqual({
      provider: "notion",
      id: "page-1",
      title: "Checkout handoff",
      updated: true
    });
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.notion.com/v1/blocks/page-1/children",
      expect.objectContaining({ method: "PATCH" })
    );
  });

  it("publishes and updates Coda pages inside a configured doc", async () => {
    const fetcher = fixtureFetcher({
      "https://coda.io/apis/v1/docs/doc-1/pages": {
        id: "page-1",
        name: "Checkout handoff",
        browserLink: "https://coda.io/d/doc-1/page-1"
      },
      "https://coda.io/apis/v1/docs/doc-1/pages/page-1": {
        id: "page-1",
        name: "Checkout handoff updated",
        browserLink: "https://coda.io/d/doc-1/page-1"
      }
    });
    const adapter = new CodaDocumentationAdapter(fetcher);

    await expect(
      adapter.publish({
        connection: codaConnection,
        title: "Checkout handoff",
        markdown: "Acceptance Criteria"
      })
    ).resolves.toMatchObject({
      provider: "coda",
      id: "page-1",
      updated: false
    });
    await expect(
      adapter.publish({
        connection: codaConnection,
        existingPageId: "page-1",
        title: "Checkout handoff updated",
        markdown: "Updated notes"
      })
    ).resolves.toMatchObject({
      provider: "coda",
      id: "page-1",
      title: "Checkout handoff updated",
      updated: true
    });
  });

  it("publishes and updates Confluence pages through REST v2", async () => {
    const fetcher = fixtureFetcher({
      "https://figops.atlassian.net/wiki/api/v2/pages": {
        id: "1001",
        title: "Checkout handoff",
        _links: { webui: "/spaces/WEB/pages/1001" },
        version: { number: 1 }
      },
      "https://figops.atlassian.net/wiki/api/v2/pages/1001": [
        {
          id: "1001",
          title: "Checkout handoff",
          version: { number: 1 }
        },
        {
          id: "1001",
          title: "Checkout handoff updated",
          _links: { webui: "/spaces/WEB/pages/1001" },
          version: { number: 2 }
        }
      ]
    });
    const adapter = new ConfluenceDocumentationAdapter(fetcher);

    await expect(
      adapter.publish({
        connection: confluenceConnection,
        title: "Checkout handoff",
        markdown: "Acceptance Criteria"
      })
    ).resolves.toMatchObject({
      provider: "confluence",
      id: "1001",
      updated: false,
      url: "https://figops.atlassian.net/spaces/WEB/pages/1001"
    });
    await expect(
      adapter.publish({
        connection: confluenceConnection,
        existingPageId: "1001",
        title: "Checkout handoff updated",
        markdown: "Updated notes"
      })
    ).resolves.toMatchObject({
      provider: "confluence",
      id: "1001",
      title: "Checkout handoff updated",
      updated: true
    });
  });

  it("maps documentation auth and rate-limit responses into provider HTTP errors", async () => {
    await expect(
      new NotionDocumentationAdapter(statusFetcher(401, "Unauthorized")).publish({
        connection: notionConnection,
        title: "Checkout handoff",
        markdown: "Acceptance Criteria"
      })
    ).rejects.toMatchObject({
      kind: "auth",
      provider: "Notion"
    });

    await expect(
      new CodaDocumentationAdapter(statusFetcher(429, "Too Many Requests")).publish({
        connection: codaConnection,
        title: "Checkout handoff",
        markdown: "Acceptance Criteria"
      })
    ).rejects.toMatchObject({
      kind: "rate-limit",
      provider: "Coda"
    });
  });

  it("rejects malformed documentation provider DTOs before mapping", async () => {
    const fetcher = fixtureFetcher({
      "https://api.notion.com/v1/pages": {
        id: 123
      }
    });

    await expect(
      new NotionDocumentationAdapter(fetcher).publish({
        connection: notionConnection,
        title: "Checkout handoff",
        markdown: "Acceptance Criteria"
      })
    ).rejects.toMatchObject({
      kind: "decode",
      provider: "Notion"
    });
  });
});

const notionConnection: DocumentationConnection = {
  provider: "notion",
  profile: {
    repository: "data-source-1",
    token: "notion-token"
  }
};

const codaConnection: DocumentationConnection = {
  provider: "coda",
  profile: {
    project: "doc-1",
    token: "coda-token"
  }
};

const confluenceConnection: DocumentationConnection = {
  provider: "confluence",
  profile: {
    baseUrl: "https://figops.atlassian.net",
    project: "WEB",
    username: "designer@example.com",
    token: "confluence-token"
  }
};

const fixtureFetcher = (fixtures: Record<string, unknown | readonly unknown[]>): FetchLike => {
  const counts = new Map<string, number>();
  return vi.fn(async (input: string) => {
    if (!(input in fixtures)) {
      throw new Error(`Missing documentation fixture for ${input}`);
    }
    const fixture = fixtures[input];
    const count = counts.get(input) ?? 0;
    counts.set(input, count + 1);
    const body = Array.isArray(fixture) ? fixture[Math.min(count, fixture.length - 1)] : fixture;

    return {
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => body
    };
  });
};

const statusFetcher = (status: number, statusText: string): FetchLike =>
  vi.fn(async () => ({
    ok: false,
    status,
    statusText,
    json: async () => ({ message: statusText })
  }));
