import type { Mediator } from "@core/messaging/Mediator";
import { GetActiveSettingsQuery } from "@modules/settings-management/PublicAPI";
import {
  attachStorybookVariantLinks,
  buildDesignChangeComparisonPreview,
  buildComponentMapWorkbench,
  buildComponentPlayground,
  groupBreakpointFrames
} from "../Domain/ComponentMapWorkbench";
import type { ImplementationParser } from "../Domain/ImplementationAst";
import type { DesignComparisonHistory } from "../Domain/DesignComparisonHistory";
import type {
  GetComponentWorkbenchQuery
} from "../PublicAPI/messages";
import type { ComponentWorkbenchReadModel } from "../PublicAPI/contracts";

export class GetComponentWorkbenchHandler {
  constructor(
    private readonly implementationParser: ImplementationParser,
    private readonly mediator: Mediator,
    private readonly designHistory?: DesignComparisonHistory
  ) {}

  async handle(query: GetComponentWorkbenchQuery): Promise<ComponentWorkbenchReadModel> {
    const implementationAst = this.implementationParser.parse({
      sourceId: query.sourceId,
      sourceKind: query.sourceKind,
      source: query.source
    });
    const settings = await this.mediator.send(new GetActiveSettingsQuery());
    const componentMap = attachStorybookVariantLinks(
      settings.componentMap,
      storybookLinksFromSource(query.source)
    );

    return {
      workbench: buildComponentMapWorkbench(query.designAst, implementationAst, componentMap),
      playground: buildComponentPlayground({
        designAst: query.designAst,
        implementationAst,
        componentMap,
        generatedExamples: query.generatedExamples
      }),
      responsivePackage: groupBreakpointFrames(query.designAst),
      versionComparison: this.designHistory
        ? await this.designHistory.compare(query.designAst)
        : buildDesignChangeComparisonPreview(query.designAst)
    };
  }
}

const storybookLinksFromSource = (source: string) => {
  const match = source.match(/id=["']([^"']+)["']/i) ?? source.match(/storyId[:=]\s*["']([^"']+)["']/i);
  const storyId = match?.[1];
  if (!storyId) {
    return [];
  }

  return [
    {
      figmaComponentName: "Primary Button",
      storyId,
      storyUrl: storyId,
      args: {}
    }
  ];
};
