import type { DocumentationProviderKind } from "@core/platform/TrackerProviderKind";
import type {
  DocumentationProviderRegistry,
  IDocumentationPublisher,
  PublishedDocumentation,
  PublishDocumentationRequest
} from "../Domain/DocumentationPorts";

export class StaticDocumentationProviderRegistry implements DocumentationProviderRegistry {
  constructor(
    private readonly publishers: Record<DocumentationProviderKind, IDocumentationPublisher>
  ) {}

  publisherFor(provider: DocumentationProviderKind): IDocumentationPublisher {
    return this.publishers[provider];
  }
}

export class InMemoryDocumentationPublisher implements IDocumentationPublisher {
  private readonly publishedDocuments: PublishedDocumentation[] = [];

  async publish(request: PublishDocumentationRequest): Promise<PublishedDocumentation> {
    const published: PublishedDocumentation = {
      provider: request.connection.provider,
      id: request.existingPageId ?? `memory-doc-${this.publishedDocuments.length + 1}`,
      title: request.title,
      updated: Boolean(request.existingPageId)
    };

    this.publishedDocuments.push(published);
    return published;
  }

  listPublished(): readonly PublishedDocumentation[] {
    return this.publishedDocuments;
  }
}

export const createInMemoryDocumentationProviderRegistry =
  (): StaticDocumentationProviderRegistry => {
    const publisher = new InMemoryDocumentationPublisher();
    return new StaticDocumentationProviderRegistry({
      coda: publisher,
      confluence: publisher,
      notion: publisher
    });
  };
