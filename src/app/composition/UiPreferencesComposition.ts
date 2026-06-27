import type { IStorageProvider } from "@core/storage/IStorageProvider";
import {
  ClientStorageUiPreferencesRepository,
  GetUiPreferencesQuery,
  UiPreferencesMessageTypes,
  UpdateUiPreferencesCommand
} from "@app/UiPreferences";
import type { MediatorRegistration } from "./MediatorRegistration";

export interface UiPreferencesCompositionOptions {
  readonly registration: MediatorRegistration;
  readonly storage: IStorageProvider;
}

export const registerUiPreferencesComposition = ({
  registration,
  storage
}: UiPreferencesCompositionOptions): void => {
  const repository = new ClientStorageUiPreferencesRepository(storage);

  registration.registerRequest(
    UiPreferencesMessageTypes.getUiPreferences,
    (_query: GetUiPreferencesQuery) => repository.load()
  );
  registration.registerRequest(
    UiPreferencesMessageTypes.updateUiPreferences,
    (command: UpdateUiPreferencesCommand) => repository.update(command.preferences)
  );
};
