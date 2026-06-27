import type { Mediator } from "@core/messaging/Mediator";
import { defaultCodegenFramework } from "@core/codegen/ComponentMap";
import {
  GetActiveSettingsQuery,
  SaveSettingsCommand,
  type AppSettings
} from "@modules/settings-management/PublicAPI";
import type {
  GenerateSnippetQuery,
  GetSelectionSnapshotQuery,
  SetCodegenFrameworkCommand
} from "../PublicAPI/messages";
import type {
  CodegenSelectionProvider,
  CompilerFactory,
  ComponentMapProvider,
  DesignAstBuilder,
  GeneratedSnippet
} from "../Domain/CodegenTypes";

export class GenerateSnippetHandler {
  constructor(
    private readonly mediator: Mediator,
    private readonly selectionProvider: CodegenSelectionProvider,
    private readonly componentMapProvider: ComponentMapProvider,
    private readonly compilerFactory: CompilerFactory,
    private readonly designAstBuilder?: DesignAstBuilder
  ) {}

  async handle(query: GenerateSnippetQuery): Promise<GeneratedSnippet> {
    const settingsPromise = query.framework
      ? Promise.resolve(undefined)
      : this.mediator.send(new GetActiveSettingsQuery());
    const snapshotPromise = query.snapshot
      ? Promise.resolve(query.snapshot)
      : this.selectionProvider.getCurrentSelection();
    const [settings, snapshot, componentMap] = await Promise.all([
      settingsPromise,
      snapshotPromise,
      this.componentMapProvider.getComponentMap()
    ]);
    const framework = query.framework ?? settings?.defaultFramework ?? defaultCodegenFramework;
    const compiler = this.compilerFactory.getCompiler(framework);
    const designAst = this.designAstBuilder?.build(snapshot, componentMap);

    return compiler.compile({
      framework,
      snapshot,
      componentMap,
      ...(designAst ? { designAst } : {})
    });
  }
}

export class GetSelectionSnapshotHandler {
  constructor(private readonly selectionProvider: CodegenSelectionProvider) {}

  async handle(_query: GetSelectionSnapshotQuery) {
    return this.selectionProvider.getCurrentSelection();
  }
}

export class SetCodegenFrameworkHandler {
  constructor(private readonly mediator: Mediator) {}

  async handle(command: SetCodegenFrameworkCommand): Promise<void> {
    const settings = await this.mediator.send(new GetActiveSettingsQuery());
    const nextSettings: AppSettings = {
      ...settings,
      defaultFramework: command.framework
    };
    await this.mediator.send(new SaveSettingsCommand(nextSettings));
  }
}
