import type { Command, Event, Query } from "@core/messaging/contracts";
import type {
  ConnectionDiagnostics,
  ConnectionDiagnosticTarget,
  AppSettings,
  SettingsPanelReadModel,
  SettingsValidationResult
} from "./contracts";

export const SettingsMessageTypes = {
  getActiveSettings: "settings.getActiveSettings",
  getSettingsPanelReadModel: "settings.getSettingsPanelReadModel",
  saveSettings: "settings.saveSettings",
  clearCredentials: "settings.clearCredentials",
  validateCredentials: "settings.validateCredentials",
  runConnectionDiagnostics: "settings.runConnectionDiagnostics",
  loaded: "settings.loaded",
  updated: "settings.updated"
} as const;

export class GetActiveSettingsQuery implements Query<AppSettings> {
  readonly type = SettingsMessageTypes.getActiveSettings;
  readonly __response?: AppSettings;
}

export class GetSettingsPanelReadModelQuery implements Query<SettingsPanelReadModel> {
  readonly type = SettingsMessageTypes.getSettingsPanelReadModel;
  readonly __response?: SettingsPanelReadModel;
}

export class SaveSettingsCommand implements Command<AppSettings> {
  readonly type = SettingsMessageTypes.saveSettings;
  readonly __response?: AppSettings;

  constructor(readonly settings: AppSettings) {}
}

export class ClearCredentialsCommand implements Command<AppSettings> {
  readonly type = SettingsMessageTypes.clearCredentials;
  readonly __response?: AppSettings;
}

export class ValidateCredentialsQuery implements Query<SettingsValidationResult> {
  readonly type = SettingsMessageTypes.validateCredentials;
  readonly __response?: SettingsValidationResult;

  constructor(readonly settings: AppSettings) {}
}

export class RunConnectionDiagnosticsQuery implements Query<ConnectionDiagnostics> {
  readonly type = SettingsMessageTypes.runConnectionDiagnostics;
  readonly __response?: ConnectionDiagnostics;

  constructor(
    readonly settings: AppSettings,
    readonly target: ConnectionDiagnosticTarget = "issueTracker"
  ) {}
}

export class SettingsLoadedEvent implements Event {
  readonly type = SettingsMessageTypes.loaded;

  constructor(readonly settings: AppSettings) {}
}

export class SettingsUpdatedEvent implements Event {
  readonly type = SettingsMessageTypes.updated;

  constructor(readonly settings: AppSettings) {}
}
