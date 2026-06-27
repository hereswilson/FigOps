import type { Mediator } from "@core/messaging/Mediator";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import {
  ClearCredentialsHandler,
  GetActiveSettingsHandler,
  GetSettingsPanelReadModelHandler,
  RunConnectionDiagnosticsHandler,
  SaveSettingsHandler,
  ValidateCredentialsHandler
} from "@modules/settings-management/Application/SettingsHandlers";
import {
  ClearCredentialsCommand,
  GetActiveSettingsQuery,
  GetSettingsPanelReadModelQuery,
  RunConnectionDiagnosticsQuery,
  SaveSettingsCommand,
  SettingsMessageTypes,
  ValidateCredentialsQuery
} from "@modules/settings-management/PublicAPI";
import type { ConnectionPermissionProbe } from "@modules/settings-management/Domain/ConnectionDiagnostics";
import { ClientStorageSettingsRepository } from "@modules/settings-management/Infrastructure/ClientStorageSettingsRepository";
import type { MediatorRegistration } from "./MediatorRegistration";
import manifest from "../../../manifest.json";

export interface SettingsCompositionOptions {
  readonly mediator: Mediator;
  readonly permissionProbe?: ConnectionPermissionProbe;
  readonly registration: MediatorRegistration;
  readonly storage: IStorageProvider;
}

export const registerSettingsComposition = ({
  mediator,
  permissionProbe,
  registration,
  storage
}: SettingsCompositionOptions): void => {
  const settingsRepository = new ClientStorageSettingsRepository(storage);
  const getSettings = new GetActiveSettingsHandler(settingsRepository, mediator);
  const getSettingsPanelReadModel = new GetSettingsPanelReadModelHandler(
    settingsRepository,
    mediator
  );
  const saveSettings = new SaveSettingsHandler(settingsRepository, mediator);
  const clearCredentials = new ClearCredentialsHandler(settingsRepository, mediator);
  const validateCredentials = new ValidateCredentialsHandler();
  const runConnectionDiagnostics = new RunConnectionDiagnosticsHandler(
    {
      allowedDomains: manifest.networkAccess.allowedDomains
    },
    permissionProbe
  );

  registration.registerRequest(SettingsMessageTypes.getActiveSettings, (query: GetActiveSettingsQuery) =>
    getSettings.handle(query)
  );
  registration.registerRequest(SettingsMessageTypes.getSettingsPanelReadModel, (query: GetSettingsPanelReadModelQuery) =>
    getSettingsPanelReadModel.handle(query)
  );
  registration.registerRequest(SettingsMessageTypes.saveSettings, (command: SaveSettingsCommand) =>
    saveSettings.handle(command)
  );
  registration.registerRequest(SettingsMessageTypes.clearCredentials, (command: ClearCredentialsCommand) =>
    clearCredentials.handle(command)
  );
  registration.registerRequest(SettingsMessageTypes.validateCredentials, (query: ValidateCredentialsQuery) =>
    validateCredentials.handle(query)
  );
  registration.registerRequest(SettingsMessageTypes.runConnectionDiagnostics, (query: RunConnectionDiagnosticsQuery) =>
    runConnectionDiagnostics.handle(query)
  );
};
