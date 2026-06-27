import { Schema } from "effect";
import type { FetchLike } from "@core/http/FetchLike";
import { defaultFetch } from "@core/http/FetchLike";
import { EffectJsonHttpClient } from "@core/http/EffectProviderHttp";
import {
  getCreateConfluencePageUrl,
  getGetConfluencePageUrl,
  getUpdateConfluencePageUrl,
  type ConfluencePageDto,
  type ConfluencePageRequestDto
} from "@generated/openapi/confluence-pages";
import type {
  DocumentationConnection,
  IDocumentationPublisher,
  PublishedDocumentation,
  PublishDocumentationRequest
} from "../Domain/DocumentationPorts";

type NotionConnection = DocumentationConnection & { readonly provider: "notion" };
type CodaConnection = DocumentationConnection & { readonly provider: "coda" };
type ConfluenceConnection = DocumentationConnection & { readonly provider: "confluence" };

export class NotionDocumentationAdapter implements IDocumentationPublisher {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Notion");
  }

  async publish(request: PublishDocumentationRequest): Promise<PublishedDocumentation> {
    const connection = assertNotion(request.connection);
    if (request.existingPageId) {
      await this.http.requestOk(`${notionApiBaseUrl(connection)}/blocks/${encodePathSegment(request.existingPageId)}/children`, {
        method: "PATCH",
        headers: notionHeaders(connection),
        body: {
          children: notionBlocks(request.markdown)
        },
        retryTransientFailures: 1,
        timeoutMs: 10_000
      });

      return {
        provider: "notion",
        id: request.existingPageId,
        title: request.title,
        updated: true
      };
    }

    const page = await this.http.getJsonDecoded(
      `${notionApiBaseUrl(connection)}/pages`,
      NotionPageResponseSchema,
      {
        method: "POST",
        headers: notionHeaders(connection),
        body: {
          parent: notionParent(connection, request.parentId),
          properties: {
            Name: {
              title: [{ text: { content: request.title } }]
            }
          },
          children: notionBlocks(request.markdown)
        },
        retryTransientFailures: 1,
        timeoutMs: 10_000
      }
    );

    return {
      provider: "notion",
      id: page.id,
      title: request.title,
      ...(page.url ? { url: page.url } : {}),
      updated: false
    };
  }
}

export class CodaDocumentationAdapter implements IDocumentationPublisher {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Coda");
  }

  async publish(request: PublishDocumentationRequest): Promise<PublishedDocumentation> {
    const connection = assertCoda(request.connection);
    const docId = codaDocId(connection);
    if (request.existingPageId) {
      const page = await this.http.getJsonDecoded(
        `${codaApiBaseUrl(connection)}/docs/${encodePathSegment(docId)}/pages/${encodePathSegment(request.existingPageId)}`,
        CodaPageResponseSchema,
        {
          method: "PUT",
          headers: codaHeaders(connection),
          body: {
            name: request.title,
            subtitle: request.markdown
          },
          retryTransientFailures: 1,
          timeoutMs: 10_000
        }
      );

      return mapCodaPage(page, true);
    }

    const page = await this.http.getJsonDecoded(
      `${codaApiBaseUrl(connection)}/docs/${encodePathSegment(docId)}/pages`,
      CodaPageResponseSchema,
      {
        method: "POST",
        headers: codaHeaders(connection),
        body: {
          name: request.title,
          subtitle: request.markdown
        },
        retryTransientFailures: 1,
        timeoutMs: 10_000
      }
    );

    return mapCodaPage(page, false);
  }
}

export class ConfluenceDocumentationAdapter implements IDocumentationPublisher {
  private readonly http: EffectJsonHttpClient;

  constructor(fetcher: FetchLike = defaultFetch) {
    this.http = new EffectJsonHttpClient(fetcher, "Confluence");
  }

  async publish(request: PublishDocumentationRequest): Promise<PublishedDocumentation> {
    const connection = assertConfluence(request.connection);
    if (request.existingPageId) {
      const current = await this.http.getJsonDecoded(
        confluenceApiUrl(
          connection,
          getGetConfluencePageUrl(encodePathSegment(request.existingPageId))
        ),
        ConfluencePageResponseSchema,
        {
          headers: confluenceHeaders(connection),
          retryTransientFailures: 1,
          timeoutMs: 10_000
        }
      );
      const page = await this.http.getJsonDecoded(
        confluenceApiUrl(
          connection,
          getUpdateConfluencePageUrl(encodePathSegment(request.existingPageId))
        ),
        ConfluencePageResponseSchema,
        {
          method: "PUT",
          headers: confluenceHeaders(connection),
          body: confluencePageBody(connection, request, nextConfluenceVersion(current)),
          retryTransientFailures: 1,
          timeoutMs: 10_000
        }
      );

      return mapConfluencePage(connection, page, true);
    }

    const page = await this.http.getJsonDecoded(
      confluenceApiUrl(connection, getCreateConfluencePageUrl()),
      ConfluencePageResponseSchema,
      {
        method: "POST",
        headers: confluenceHeaders(connection),
        body: confluencePageBody(connection, request, 1),
        retryTransientFailures: 1,
        timeoutMs: 10_000
      }
    );

    return mapConfluencePage(connection, page, false);
  }
}

const NotionPageResponseSchema = Schema.Struct({
  id: Schema.String,
  url: Schema.optional(Schema.String)
});

const CodaPageResponseSchema = Schema.Struct({
  id: Schema.String,
  name: Schema.optional(Schema.String),
  browserLink: Schema.optional(Schema.String)
});

const ConfluencePageResponseSchema = Schema.Struct({
  id: Schema.String,
  title: Schema.optional(Schema.String),
  version: Schema.optional(
    Schema.Struct({
      number: Schema.optional(Schema.Number)
    })
  ),
  _links: Schema.optional(
    Schema.Struct({
      webui: Schema.optional(Schema.String)
    })
  )
});
type CodaPageResponse = Schema.Schema.Type<typeof CodaPageResponseSchema>;
type ConfluencePageResponse = ConfluencePageDto;

const assertNotion = (connection: DocumentationConnection): NotionConnection => {
  if (connection.provider !== "notion") {
    throw new Error("NotionDocumentationAdapter received a non-Notion connection.");
  }

  return connection as NotionConnection;
};

const assertCoda = (connection: DocumentationConnection): CodaConnection => {
  if (connection.provider !== "coda") {
    throw new Error("CodaDocumentationAdapter received a non-Coda connection.");
  }

  return connection as CodaConnection;
};

const assertConfluence = (connection: DocumentationConnection): ConfluenceConnection => {
  if (connection.provider !== "confluence") {
    throw new Error("ConfluenceDocumentationAdapter received a non-Confluence connection.");
  }

  return connection as ConfluenceConnection;
};

const notionHeaders = (connection: NotionConnection): Record<string, string> => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  "Notion-Version": connection.profile.apiVersion ?? "2026-03-11",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

const notionApiBaseUrl = (connection: NotionConnection): string => {
  const baseUrl = trimSlash(connection.profile.baseUrl ?? "https://api.notion.com/v1");
  return baseUrl.endsWith("/v1") ? baseUrl : `${baseUrl}/v1`;
};

const notionParent = (
  connection: NotionConnection,
  parentId: string | undefined
): Record<string, string> => {
  const dataSourceId = parentId ?? connection.profile.repository;
  if (dataSourceId) {
    return { data_source_id: dataSourceId };
  }
  const pageId = connection.profile.project ?? connection.profile.workspace;
  if (pageId) {
    return { page_id: pageId };
  }

  throw new Error("Notion parent page or data source must be configured.");
};

const notionBlocks = (markdown: string): readonly unknown[] => [
  {
    object: "block",
    type: "paragraph",
    paragraph: {
      rich_text: [{ type: "text", text: { content: markdown } }]
    }
  }
];

const codaHeaders = (connection: CodaConnection): Record<string, string> => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  ...(connection.profile.token ? { Authorization: `Bearer ${connection.profile.token}` } : {})
});

const codaApiBaseUrl = (connection: CodaConnection): string => {
  const baseUrl = trimSlash(connection.profile.baseUrl ?? "https://coda.io/apis/v1");
  return baseUrl.endsWith("/apis/v1") ? baseUrl : `${baseUrl}/apis/v1`;
};

const codaDocId = (connection: CodaConnection): string => {
  const docId = connection.profile.project ?? connection.profile.repository;
  if (!docId) {
    throw new Error("Coda doc ID must be configured as project or repository.");
  }

  return docId;
};

const mapCodaPage = (page: CodaPageResponse, updated: boolean): PublishedDocumentation => ({
  provider: "coda",
  id: page.id,
  title: page.name ?? page.id,
  ...(page.browserLink ? { url: page.browserLink } : {}),
  updated
});

const confluenceHeaders = (connection: ConfluenceConnection): Record<string, string> => ({
  Accept: "application/json",
  "Content-Type": "application/json",
  ...(connection.profile.username && connection.profile.token
    ? { Authorization: `Basic ${btoa(`${connection.profile.username}:${connection.profile.token}`)}` }
    : {}),
  ...(!connection.profile.username && connection.profile.token
    ? { Authorization: `Bearer ${connection.profile.token}` }
    : {})
});

const confluenceApiBaseUrl = (connection: ConfluenceConnection): string => {
  const baseUrl = trimSlash(
    connection.profile.baseUrl ??
      (connection.profile.workspace ? `https://${connection.profile.workspace}.atlassian.net` : "")
  );
  if (!baseUrl) {
    throw new Error("Confluence base URL or workspace must be configured.");
  }
  if (baseUrl.endsWith("/wiki/api/v2")) {
    return baseUrl;
  }

  return `${baseUrl}/wiki/api/v2`;
};

const confluenceApiUrl = (connection: ConfluenceConnection, path: string): string =>
  `${confluenceApiBaseUrl(connection)}/${path
    .replace(/^\/?wiki\/api\/v2\/?/, "")
    .replace(/^\/+/, "")}`;

const confluencePageBody = (
  connection: ConfluenceConnection,
  request: PublishDocumentationRequest,
  versionNumber: number
): ConfluencePageRequestDto => ({
  spaceId: confluenceSpaceId(connection, request.parentId),
  status: "current",
  title: request.title,
  body: {
    representation: "storage",
    value: markdownToStorage(request.markdown)
  },
  ...(request.existingPageId ? { id: request.existingPageId, version: { number: versionNumber } } : {})
});

const confluenceSpaceId = (
  connection: ConfluenceConnection,
  parentId: string | undefined
): string => {
  const spaceId = parentId ?? connection.profile.project ?? connection.profile.repository;
  if (!spaceId) {
    throw new Error("Confluence space ID must be configured as project or repository.");
  }

  return spaceId;
};

const mapConfluencePage = (
  connection: ConfluenceConnection,
  page: ConfluencePageResponse,
  updated: boolean
): PublishedDocumentation => ({
  provider: "confluence",
  id: page.id,
  title: page.title ?? page.id,
  ...(page._links?.webui ? { url: `${confluenceSiteBaseUrl(connection)}${page._links.webui}` } : {}),
  updated
});

const confluenceSiteBaseUrl = (connection: ConfluenceConnection): string =>
  confluenceApiBaseUrl(connection).replace(/\/wiki\/api\/v2$/, "");

const nextConfluenceVersion = (page: ConfluencePageResponse): number =>
  (page.version?.number ?? 1) + 1;

const markdownToStorage = (markdown: string): string =>
  markdown
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, "<br />")}</p>`)
    .join("");

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const encodePathSegment = (value: string): string => encodeURIComponent(value);

const trimSlash = (value: string): string => value.replace(/\/+$/, "");
