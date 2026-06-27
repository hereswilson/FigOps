import type { AppSettings } from "./Settings";

export interface SettingsRepository {
  load(): Promise<AppSettings>;
  save(settings: AppSettings): Promise<void>;
  clearCredentials(): Promise<AppSettings>;
}
