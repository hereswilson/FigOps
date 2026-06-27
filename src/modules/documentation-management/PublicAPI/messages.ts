import type { Command, Event } from "@core/messaging/contracts";
import type {
  DesignSystemReleaseDocumentationRequestDto,
  DocumentationPublishTargetDto,
  LivingTokenDocumentationRequestDto,
  PublishedDocumentationDto,
  PublishDocumentationRequestDto
} from "./contracts";

export const DocumentationMessageTypes = {
  publishDocumentation: "documentation.publishDocumentation",
  publishLivingTokenDocumentation: "documentation.publishLivingTokenDocumentation",
  publishDesignSystemReleaseDocumentation:
    "documentation.publishDesignSystemReleaseDocumentation",
  published: "documentation.published"
} as const;

export class PublishDocumentationCommand implements Command<PublishedDocumentationDto> {
  readonly type = DocumentationMessageTypes.publishDocumentation;
  readonly __response?: PublishedDocumentationDto;

  constructor(readonly request: PublishDocumentationRequestDto) {}
}

export class PublishLivingTokenDocumentationCommand implements Command<PublishedDocumentationDto> {
  readonly type = DocumentationMessageTypes.publishLivingTokenDocumentation;
  readonly __response?: PublishedDocumentationDto;

  constructor(
    readonly target: DocumentationPublishTargetDto,
    readonly documentation: LivingTokenDocumentationRequestDto
  ) {}
}

export class PublishDesignSystemReleaseDocumentationCommand
  implements Command<PublishedDocumentationDto>
{
  readonly type = DocumentationMessageTypes.publishDesignSystemReleaseDocumentation;
  readonly __response?: PublishedDocumentationDto;

  constructor(
    readonly target: DocumentationPublishTargetDto,
    readonly documentation: DesignSystemReleaseDocumentationRequestDto
  ) {}
}

export class DocumentationPublishedEvent implements Event {
  readonly type = DocumentationMessageTypes.published;

  constructor(readonly published: PublishedDocumentationDto) {}
}
