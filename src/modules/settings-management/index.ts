// Compatibility barrel for tests and legacy imports; production code must use explicit layer paths or PublicAPI.
export * from "./Application/SettingsHandlers";
export * from "./Application/SettingsReadModel";
export * from "./Domain/AuthProvider";
export * from "./Domain/ComponentMapFactory";
export * from "./Domain/ConnectionDiagnostics";
export { createGenericProviderProfile } from "@core/platform/ProviderProfile";
export * from "./Domain/Settings";
export * from "./Domain/SettingsRepository";
export * from "./Domain/validateComponentMap";
export * from "./Domain/validateSettings";
export * from "./Infrastructure/ClientStorageSettingsRepository";
export * from "./Infrastructure/FigmaClientStorageProvider";
export * from "./Infrastructure/AuthProviders";
export * from "./Infrastructure/ProviderConnectionPermissionProbe";
export * from "./PublicAPI/messages";
export * from "./UI/SettingsPanel";
