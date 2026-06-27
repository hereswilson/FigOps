import {
  buildDesignSystemReleaseDocumentation,
  buildLivingTokenDocumentation,
  type DocumentationConnection,
  type DocumentationPayload,
  type DocumentationProviderRegistry,
  type PublishedDocumentation,
  type PublishDocumentationRequest
} from "../Domain/DocumentationPorts";
import type {
  DocumentationConnectionDto,
  DocumentationPublishTargetDto,
  PublishedDocumentationDto,
  PublishDocumentationRequestDto
} from "../PublicAPI/contracts";
import type {
  PublishDesignSystemReleaseDocumentationCommand,
  PublishDocumentationCommand,
  PublishLivingTokenDocumentationCommand
} from "../PublicAPI/messages";

export class PublishDocumentationHandler {
  constructor(private readonly registry: DocumentationProviderRegistry) {}

  async handle(command: PublishDocumentationCommand): Promise<PublishedDocumentationDto> {
    return publishDocumentation(this.registry, command.request);
  }
}

export class PublishLivingTokenDocumentationHandler {
  constructor(private readonly registry: DocumentationProviderRegistry) {}

  async handle(
    command: PublishLivingTokenDocumentationCommand
  ): Promise<PublishedDocumentationDto> {
    const payload = buildLivingTokenDocumentation(command.documentation);
    return publishGeneratedDocumentation(this.registry, command.target, payload);
  }
}

export class PublishDesignSystemReleaseDocumentationHandler {
  constructor(private readonly registry: DocumentationProviderRegistry) {}

  async handle(
    command: PublishDesignSystemReleaseDocumentationCommand
  ): Promise<PublishedDocumentationDto> {
    const payload = buildDesignSystemReleaseDocumentation(command.documentation);
    return publishGeneratedDocumentation(this.registry, command.target, payload);
  }
}

const publishGeneratedDocumentation = (
  registry: DocumentationProviderRegistry,
  target: DocumentationPublishTargetDto,
  payload: DocumentationPayload
): Promise<PublishedDocumentationDto> =>
  publishDocumentation(registry, {
    connection: target.connection,
    title: payload.title,
    markdown: payload.markdown,
    ...(target.parentId ? { parentId: target.parentId } : {}),
    ...(target.existingPageId ? { existingPageId: target.existingPageId } : {})
  });

const publishDocumentation = async (
  registry: DocumentationProviderRegistry,
  request: PublishDocumentationRequestDto
): Promise<PublishedDocumentationDto> => {
  const domainRequest = toDomainPublishRequest(request);
  const publisher = registry.publisherFor(domainRequest.connection.provider);
  const published = await publisher.publish(domainRequest);

  return toPublishedDocumentationDto(published);
};

const toDomainPublishRequest = (
  request: PublishDocumentationRequestDto
): PublishDocumentationRequest => ({
  connection: toDomainConnection(request.connection),
  title: request.title,
  markdown: request.markdown,
  ...(request.parentId ? { parentId: request.parentId } : {}),
  ...(request.existingPageId ? { existingPageId: request.existingPageId } : {})
});

const toDomainConnection = (connection: DocumentationConnectionDto): DocumentationConnection => ({
  provider: connection.provider,
  profile: connection.profile
});

const toPublishedDocumentationDto = (
  published: PublishedDocumentation
): PublishedDocumentationDto => ({
  provider: published.provider,
  id: published.id,
  title: published.title,
  ...(published.url ? { url: published.url } : {}),
  updated: published.updated
});
