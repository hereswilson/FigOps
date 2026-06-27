// Compatibility barrel for tests and legacy imports; production code must use explicit layer paths or PublicAPI.
export * from "./Application/ComponentWorkbenchHandlers";
export * from "./Application/ImplementationIntakeHandlers";
export * from "./Domain/ComponentMapWorkbench";
export * from "./Domain/ImplementationAst";
export * from "./Infrastructure/ComponentTagImplementationParser";
export * from "./Infrastructure/DomSnapshotImplementationParser";
export * from "./Infrastructure/FrameworkImplementationParsers";
export * from "./Infrastructure/InMemoryImplementationApprovalIntentRepository";
export * from "./Infrastructure/ImplementationParserRegistry";
export * from "./Infrastructure/RazorImplementationParser";
export * from "./Infrastructure/StorybookCsfImplementationParser";
export * from "./PublicAPI/messages";
export * from "./UI/implementationDifferenceGroups";
export * from "./UI/ImplementationIntakePanel";
