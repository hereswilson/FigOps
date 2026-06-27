# Uncle Bob Clean Code Pass

This pass turns Robert C. Martin's SOLID, Clean Architecture, and Clean Code guidance into repo-specific checks and refactor lanes.

## Guidance Used

- **SRP:** Group code that changes for the same reason; separate code that changes for different actors or business concerns.
- **OCP:** Prefer extension points and plugin-like registration over shotgun modification across old code.
- **Dependency Rule:** Inner policy cannot depend on outer framework, UI, storage, or provider details.
- **Screaming Architecture:** Top-level structure should communicate FigOps handoff use cases, not React, Figma, HTTP, or provider mechanics.
- **Clean Functions:** Composition and orchestration functions should be small enough that one reason to change is obvious.
- **Testable Architecture:** Use cases should be testable without Figma, live providers, or a backend.

## Current Assessment

Uncle Bob would likely call the architecture direction solid: vertical slices, PublicAPI boundaries, mediator routing, provider ports, and fast unit/application tests all align with the dependency rule and testable-use-case design.

He would still critique large procedural assembly surfaces. The highest-value violation was `registerTaskComposition`, which mixed read-model registration, outbox replay/discard, canvas linking, task writes, source-control wiring, local audit, and the Visual QA bridge service in one exported function.

## TDD Changes Made

- Added `tests/architecture/uncle-bob-clean-code.test.ts`.
- The guard fails when exported app composition functions exceed the clean-code body budget.
- Split `registerTaskComposition` into named cohesive registration helpers:
  - `registerTaskReadRequests`
  - `registerLocalSyncRequests`
  - `registerCanvasHandoffRequests`
  - `registerTaskWriteRequests`
  - `registerSourceControlRequests`
  - `createTaskCompositionServices`
- Extracted audit helpers so write/outbox/canvas audit policy is not repeated across registration callbacks.
- Extended the clean-code guard so `FigOpsPluginBridgeValidation.ts` must stay a small boundary orchestrator instead of importing every slice PublicAPI directly.
- Split plugin bridge validation by message family:
  - `CodegenBridgeValidators`
  - `ImplementationIntakeBridgeValidators`
  - `SettingsBridgeValidators`
  - `TaskBridgeValidators`
  - `VisualQaBridgeValidators`
  - shared primitive validators in `BridgeValidationShared`
- Extended the clean-code guard so `WorkflowShell.tsx` must stay focused on workflow orchestration.
- Split workflow shell details into cohesive UI modules:
  - `WorkflowNavigation`
  - `WorkflowHomePanel`
  - `WorkflowStepper`
  - `WorkflowShellControls`
  - `SyncCenterDrawer`
  - `useOutboxReadModel`

## Remaining Uncle Bob Critique Lanes

- **Large provider adapter files:** Several adapter-family files are long because they contain many native provider endpoints. Refactor only behind provider-contract tests so URL/header/DTO behavior stays fixed.
- **Large UI panels:** `SettingsPanel`, `TaskPanel`, and `CodeGenerationPanel` still carry multiple user workflows. Split into presenter/model/component seams only with UI behavior tests in place.
- **Generated clients:** Do not hand-refactor generated OpenAPI files; improve source specs/generation config instead.
