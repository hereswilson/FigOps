import type { GenericPlatformProfile } from "@core/platform/ProviderProfile";
import type { DocumentationProviderKind } from "@core/platform/TrackerProviderKind";

export interface DocumentationConnection {
  readonly provider: DocumentationProviderKind;
  readonly profile: GenericPlatformProfile;
}

export interface PublishDocumentationRequest {
  readonly connection: DocumentationConnection;
  readonly title: string;
  readonly markdown: string;
  readonly parentId?: string;
  readonly existingPageId?: string;
}

export interface PublishedDocumentation {
  readonly provider: DocumentationProviderKind;
  readonly id: string;
  readonly title: string;
  readonly url?: string;
  readonly updated: boolean;
}

export interface IDocumentationPublisher {
  publish(request: PublishDocumentationRequest): Promise<PublishedDocumentation>;
}

export interface DocumentationProviderRegistry {
  publisherFor(provider: DocumentationProviderKind): IDocumentationPublisher;
}

export interface LivingTokenDocumentationRequest {
  readonly title: string;
  readonly taskLinks: readonly string[];
  readonly tokenReferences: readonly LivingTokenReference[];
  readonly providerDiagnostics: readonly string[];
  readonly qaFindings: readonly string[];
}

export interface LivingTokenReference {
  readonly nodeName: string;
  readonly property: string;
  readonly tokenName: string;
  readonly fallbackValue?: string;
  readonly implementationStatus?: "match" | "mismatch" | "missing" | "not-compared";
}

export interface DocumentationPayload {
  readonly title: string;
  readonly markdown: string;
}

export interface DesignSystemReleaseDocumentationRequest {
  readonly title: string;
  readonly releaseSummary: string;
  readonly components: readonly DesignSystemComponentStatus[];
}

export interface DesignSystemComponentStatus {
  readonly name: string;
  readonly status: string;
  readonly changedLinks: readonly string[];
  readonly tokenCoveragePercent: number;
  readonly implementationLinks: readonly string[];
}

export const buildLivingTokenDocumentation = (
  request: LivingTokenDocumentationRequest
): DocumentationPayload => ({
  title: request.title,
  markdown: [
    markdownHeading(1, request.title),
    markdownListSection("Linked Work", request.taskLinks),
    markdownListSection(
      "Tokens",
      request.tokenReferences.map((reference) => tokenReferenceLine(reference))
    ),
    markdownListSection("Provider Diagnostics", request.providerDiagnostics),
    markdownListSection("Visual QA", request.qaFindings)
  ]
    .filter(Boolean)
    .join("\n\n")
});

export const buildDesignSystemReleaseDocumentation = (
  request: DesignSystemReleaseDocumentationRequest
): DocumentationPayload => ({
  title: request.title,
  markdown: [
    markdownHeading(1, request.title),
    request.releaseSummary,
    `${markdownHeading(2, "Component Status")}\n\n${[
      "| Component | Status | Token Coverage | Changed Links | Implementation Links |",
      "| --- | --- | ---: | --- | --- |",
      ...request.components.map(componentStatusRow)
    ].join("\n")}`
  ].join("\n\n")
});

const markdownHeading = (level: 1 | 2, text: string): string =>
  `${"#".repeat(level)} ${text}`;

const markdownListSection = (title: string, items: readonly string[]): string =>
  `${markdownHeading(2, title)}\n\n${items.map((item) => `- ${item}`).join("\n")}`;

const tokenReferenceLine = (reference: LivingTokenReference): string => {
  const fallback = reference.fallbackValue ? ` (fallback \`${reference.fallbackValue}\`` : "";
  const status = reference.implementationStatus ? `, ${reference.implementationStatus})` : ")";
  const suffix = fallback ? `${fallback}${status}` : "";
  return `${reference.nodeName} \`${reference.property}\` -> \`${reference.tokenName}\`${suffix}`;
};

const componentStatusRow = (component: DesignSystemComponentStatus): string =>
  `| ${component.name} | ${component.status} | ${component.tokenCoveragePercent}% | ${component.changedLinks.join(
    ", "
  )} | ${component.implementationLinks.join(", ")} |`;
