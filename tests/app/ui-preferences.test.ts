import { describe, expect, it } from "vitest";
import { InMemoryStorageProvider } from "@core/storage/InMemoryStorageProvider";
import {
  ClientStorageUiPreferencesRepository,
  GetUiPreferencesQuery,
  UI_PREFERENCES_STORAGE_KEY,
  UiPreferencesMessageTypes,
  UpdateUiPreferencesCommand,
  createDefaultUiPreferences
} from "@app/UiPreferences";
import { registerUiPreferencesComposition } from "@app/composition/UiPreferencesComposition";
import {
  createMediatorRegistration,
  type MediatorRegistration
} from "@app/composition/MediatorRegistration";
import { Mediator } from "@core/messaging/Mediator";

describe("app UI preferences", () => {
  it("persists UI chrome preferences separately from domain settings", async () => {
    const storage = new InMemoryStorageProvider();
    const repository = new ClientStorageUiPreferencesRepository(storage);

    await expect(repository.load()).resolves.toEqual(createDefaultUiPreferences());

    await repository.save({
      lastWorkflow: "code",
      sizePreset: "compact"
    });

    await expect(repository.load()).resolves.toEqual({
      lastWorkflow: "code",
      sizePreset: "compact"
    });

    await expect(storage.get(UI_PREFERENCES_STORAGE_KEY)).resolves.toEqual({
      lastWorkflow: "code",
      sizePreset: "compact"
    });
  });

  it("normalizes unreadable or stale UI preference values back to defaults", async () => {
    const storage = new InMemoryStorageProvider();
    await storage.set(UI_PREFERENCES_STORAGE_KEY, {
      lastWorkflow: "delete-file",
      sizePreset: "fullscreen"
    });

    const repository = new ClientStorageUiPreferencesRepository(storage);

    await expect(repository.load()).resolves.toEqual(createDefaultUiPreferences());
  });

  it("registers UI preference request handlers and merges updates", async () => {
    const storage = new InMemoryStorageProvider();
    const mediator = new Mediator();
    const registration = createMediatorRegistration(mediator);

    registerUiPreferencesComposition({
      registration,
      storage
    });

    await expect(mediator.send(new GetUiPreferencesQuery())).resolves.toEqual({
      lastWorkflow: "home",
      sizePreset: "standard"
    });

    await expect(
      mediator.send(new UpdateUiPreferencesCommand({ lastWorkflow: "tasks" }))
    ).resolves.toEqual({
      lastWorkflow: "tasks",
      sizePreset: "standard"
    });

    await expect(
      mediator.send(new UpdateUiPreferencesCommand({ sizePreset: "compact" }))
    ).resolves.toEqual({
      lastWorkflow: "tasks",
      sizePreset: "compact"
    });
  });

  it("keeps UI preference composition registration slice-local", () => {
    const registration = createRecordingRegistration();

    registerUiPreferencesComposition({
      registration,
      storage: new InMemoryStorageProvider()
    });

    expect(registration.requests).toEqual([
      UiPreferencesMessageTypes.getUiPreferences,
      UiPreferencesMessageTypes.updateUiPreferences
    ]);
    expect(registration.events).toEqual([]);
  });
});

const createRecordingRegistration = (): MediatorRegistration & {
  readonly events: string[];
  readonly requests: string[];
} => {
  const requests: string[] = [];
  const events: string[] = [];

  return {
    events,
    requests,
    registerEvent: (type) => {
      events.push(type);
    },
    registerRequest: (type) => {
      requests.push(type);
    }
  };
};
