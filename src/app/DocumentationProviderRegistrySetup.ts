import {
  CodaDocumentationAdapter,
  ConfluenceDocumentationAdapter,
  NotionDocumentationAdapter
} from "@modules/documentation-management/Infrastructure/DocumentationAdapters";
import { StaticDocumentationProviderRegistry } from "@modules/documentation-management/Infrastructure/StaticDocumentationProviderRegistry";

export const createDocumentationProviderRegistry = (): StaticDocumentationProviderRegistry =>
  new StaticDocumentationProviderRegistry({
    coda: new CodaDocumentationAdapter(),
    confluence: new ConfluenceDocumentationAdapter(),
    notion: new NotionDocumentationAdapter()
  });
