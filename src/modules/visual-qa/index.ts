// Compatibility barrel for tests and legacy imports; production code must use explicit layer paths or PublicAPI.
export * from "./Application/VisualQaHandlers";
export * from "./Application/VisualBaselineHandlers";
export * from "./Domain/StagingUrl";
export * from "./Domain/VisualBaselineApproval";
export * from "./Domain/VisualDiff";
export * from "./Domain/VisualQaTypes";
export * from "./Infrastructure/FigmaVisualQaRepository";
export * from "./Infrastructure/InMemoryVisualQaRepository";
export * from "./PublicAPI/messages";
export * from "./UI/VisualQaPanel";
