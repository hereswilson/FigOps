import { Effect } from "effect";
import type { Mediator } from "@core/messaging/Mediator";
import type {
  ClearCredentialsCommand,
  GetActiveSettingsQuery,
  GetSettingsPanelReadModelQuery,
  RunConnectionDiagnosticsQuery,
  SaveSettingsCommand,
  ValidateCredentialsQuery
} from "../PublicAPI/messages";
import { SettingsLoadedEvent, SettingsUpdatedEvent } from "../PublicAPI/messages";
import {
  buildConnectionDiagnostics,
  type ConnectionDiagnostics,
  type ConnectionPermissionProbe,
  type ManifestNetworkAccess
} from "../Domain/ConnectionDiagnostics";
import type { AppSettings } from "../Domain/Settings";
import type { SettingsRepository } from "../Domain/SettingsRepository";
import { validateSettings } from "../Domain/validateSettings";
import { buildSettingsPanelReadModel } from "./SettingsReadModel";

export class GetActiveSettingsHandler {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly mediator: Mediator
  ) {}

  async handle(_query: GetActiveSettingsQuery): Promise<AppSettings> {
    const settings = await this.repository.load();
    await this.mediator.publish(new SettingsLoadedEvent(settings));
    return settings;
  }
}

export class GetSettingsPanelReadModelHandler {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly mediator: Mediator
  ) {}

  async handle(_query: GetSettingsPanelReadModelQuery) {
    const settings = await this.repository.load();
    await this.mediator.publish(new SettingsLoadedEvent(settings));
    return buildSettingsPanelReadModel(settings);
  }
}

export class SaveSettingsHandler {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly mediator: Mediator
  ) {}

  async handle(command: SaveSettingsCommand): Promise<AppSettings> {
    await this.repository.save(command.settings);
    await this.mediator.publish(new SettingsUpdatedEvent(command.settings));
    return command.settings;
  }
}

export class ClearCredentialsHandler {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly mediator: Mediator
  ) {}

  async handle(_command: ClearCredentialsCommand): Promise<AppSettings> {
    const settings = await this.repository.clearCredentials();
    await this.mediator.publish(new SettingsUpdatedEvent(settings));
    return settings;
  }
}

export class ValidateCredentialsHandler {
  async handle(query: ValidateCredentialsQuery) {
    return validateSettings(query.settings);
  }
}

export class RunConnectionDiagnosticsHandler {
  constructor(
    private readonly manifest: ManifestNetworkAccess,
    private readonly permissionProbe?: ConnectionPermissionProbe
  ) {}

  async handle(query: RunConnectionDiagnosticsQuery): Promise<ConnectionDiagnostics> {
    return Effect.runPromise(this.handleEffect(query));
  }

  handleEffect(
    query: RunConnectionDiagnosticsQuery
  ): Effect.Effect<ConnectionDiagnostics, unknown> {
    const localDiagnostics = buildConnectionDiagnostics({
      manifest: this.manifest,
      settings: query.settings,
      target: query.target
    });

    if (
      !this.permissionProbe ||
      localDiagnostics.checks.some((check) => check.severity === "error")
    ) {
      return Effect.succeed(localDiagnostics);
    }

    return Effect.tryPromise({
      try: () =>
        this.permissionProbe!.probe({
          provider: localDiagnostics.provider,
          settings: query.settings,
          target: query.target
        }),
      catch: (error) => error
    }).pipe(
      Effect.map((probeResult) =>
        buildConnectionDiagnostics({
          extraChecks: probeResult.checks,
          manifest: this.manifest,
          permissionProbe: probeResult.permissions,
          settings: query.settings,
          target: query.target
        })
      )
    );
  }
}
