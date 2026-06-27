import type { Command, Query } from "@core/messaging/contracts";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import type { PluginUiSizePreset } from "./PluginUiRuntimeMessages";
import { workflowSteps, type WorkflowId } from "./WorkflowNavigation";

export const UI_PREFERENCES_STORAGE_KEY = "figops.ui-preferences.v1";

export interface UiPreferences {
  readonly lastWorkflow: WorkflowId;
  readonly sizePreset: PluginUiSizePreset;
}

export type UiPreferencesPatch = Partial<UiPreferences>;

export const UiPreferencesMessageTypes = {
  getUiPreferences: "app.getUiPreferences",
  updateUiPreferences: "app.updateUiPreferences"
} as const;

export const pluginUiSizePresetValues = ["compact", "standard", "wide"] as const;
export const workflowIdValues: readonly WorkflowId[] = workflowSteps.map((step) => step.target);

const sizePresets = new Set<PluginUiSizePreset>(pluginUiSizePresetValues);
const workflowIds = new Set<WorkflowId>(workflowIdValues);

export const createDefaultUiPreferences = (): UiPreferences => ({
  lastWorkflow: "home",
  sizePreset: "standard"
});

export const normalizeUiPreferences = (
  value: Partial<UiPreferences> | null | undefined
): UiPreferences => {
  const defaults = createDefaultUiPreferences();

  return {
    lastWorkflow: isWorkflowId(value?.lastWorkflow) ? value.lastWorkflow : defaults.lastWorkflow,
    sizePreset: isPluginUiSizePreset(value?.sizePreset)
      ? value.sizePreset
      : defaults.sizePreset
  };
};

export class ClientStorageUiPreferencesRepository {
  constructor(private readonly storage: IStorageProvider) {}

  async load(): Promise<UiPreferences> {
    return normalizeUiPreferences(
      await this.storage.get<Partial<UiPreferences>>(UI_PREFERENCES_STORAGE_KEY)
    );
  }

  async save(preferences: UiPreferences): Promise<UiPreferences> {
    const normalized = normalizeUiPreferences(preferences);
    await this.storage.set(UI_PREFERENCES_STORAGE_KEY, normalized);
    return normalized;
  }

  async update(preferences: UiPreferencesPatch): Promise<UiPreferences> {
    return this.save({
      ...(await this.load()),
      ...preferences
    });
  }
}

export class GetUiPreferencesQuery implements Query<UiPreferences> {
  readonly type = UiPreferencesMessageTypes.getUiPreferences;
  readonly __response?: UiPreferences;
}

export class UpdateUiPreferencesCommand implements Command<UiPreferences> {
  readonly type = UiPreferencesMessageTypes.updateUiPreferences;
  readonly __response?: UiPreferences;

  constructor(readonly preferences: UiPreferencesPatch) {}
}

const isPluginUiSizePreset = (value: unknown): value is PluginUiSizePreset =>
  typeof value === "string" && sizePresets.has(value as PluginUiSizePreset);

const isWorkflowId = (value: unknown): value is WorkflowId =>
  typeof value === "string" && workflowIds.has(value as WorkflowId);
