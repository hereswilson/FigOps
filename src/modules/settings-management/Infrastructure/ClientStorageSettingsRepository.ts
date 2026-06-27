import type { IStorageProvider } from "@core/storage/IStorageProvider";
import { createDefaultSettings, normalizeSettings, type AppSettings } from "../Domain/Settings";
import type { SettingsRepository } from "../Domain/SettingsRepository";

const SETTINGS_STORAGE_KEY = "figops.settings.v1";

export class ClientStorageSettingsRepository implements SettingsRepository {
  constructor(private readonly storage: IStorageProvider) {}

  async load(): Promise<AppSettings> {
    return normalizeSettings(
      (await this.storage.get<Partial<AppSettings>>(SETTINGS_STORAGE_KEY)) ?? createDefaultSettings()
    );
  }

  async save(settings: AppSettings): Promise<void> {
    await this.storage.set(SETTINGS_STORAGE_KEY, settings);
  }

  async clearCredentials(): Promise<AppSettings> {
    const settings = await this.load();
    const cleared: AppSettings = {
      ...settings,
      credentials: {}
    };

    await this.save(cleared);
    return cleared;
  }
}
