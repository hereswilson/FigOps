import type { GenericPlatformProfile } from "@core/platform/ProviderProfile";
import type { DocumentationProviderKind } from "@core/platform/TrackerProviderKind";

export type { GenericPlatformProfile } from "@core/platform/ProviderProfile";

export interface DocumentationConnectionDto {
  readonly provider: DocumentationProviderKind;
  readonly profile: GenericPlatformProfile;
}

export interface PublishDocumentationRequestDto {
  readonly connection: DocumentationConnectionDto;
  readonly title: string;
  readonly markdown: string;
  readonly parentId?: string;
  readonly existingPageId?: string;
}

export interface PublishedDocumentationDto {
  readonly provider: DocumentationProviderKind;
  readonly id: string;
  readonly title: string;
  readonly url?: string;
  readonly updated: boolean;
}

export interface DocumentationPublishTargetDto {
  readonly connection: DocumentationConnectionDto;
  readonly parentId?: string;
  readonly existingPageId?: string;
}

export interface LivingTokenDocumentationRequestDto {
  readonly title: string;
  readonly taskLinks: readonly string[];
  readonly tokenReferences: readonly LivingTokenReferenceDto[];
  readonly providerDiagnostics: readonly string[];
  readonly qaFindings: readonly string[];
}

export interface LivingTokenReferenceDto {
  readonly nodeName: string;
  readonly property: string;
  readonly tokenName: string;
  readonly fallbackValue?: string;
  readonly implementationStatus?: "match" | "mismatch" | "missing" | "not-compared";
}

export interface DesignSystemReleaseDocumentationRequestDto {
  readonly title: string;
  readonly releaseSummary: string;
  readonly components: readonly DesignSystemComponentStatusDto[];
}

export interface DesignSystemComponentStatusDto {
  readonly name: string;
  readonly status: string;
  readonly changedLinks: readonly string[];
  readonly tokenCoveragePercent: number;
  readonly implementationLinks: readonly string[];
}
