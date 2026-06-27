# Typesafe Tooling

This repo tracks selected packages from [awesome-typesafe](https://github.com/jellydn/awesome-typesafe) when they directly improve FigOps' Clean Architecture boundaries, provider safety, or generated-client workflow.

| Tool | Dependency bucket | Priority | FigOps use |
| --- | --- | --- | --- |
| TS-Pattern | `dependencies` | High | Exhaustive pattern matching for provider states, diagnostics, outbox status, capability matrices, local sync states, and mediator/event handling. Use when a union branch must be handled deliberately. |
| typeid-js | `dependencies` | High | Strong, prefixed IDs for outbox entries, correlation IDs, local audit events, provider diagnostics, handoff history, and implementation-difference IDs. Use where traceability matters more than anonymous strings. |
| Orval | `devDependencies` | Medium-high | Dev-time OpenAPI client/model/mock generation for providers with stable OpenAPI or Swagger specs. Current focused provider targets cover ADO, Jira, GitHub, GitLab, Bitbucket, Asana, ClickUp, Microsoft Planner, Smartsheet, and Confluence. Generated output should be reviewed and adapted behind Infrastructure ports. |
| gql.tada | `dependencies` | Medium | Type-safe GraphQL documents for Linear, GitHub GraphQL, Zenhub, monday, and any future GraphQL-backed provider. Use to reduce query/schema drift, while keeping runtime calls behind provider adapters. |
| Valibot | `dependencies` | Medium | Runtime validation for shared plugin/backend contract payloads in `packages/contracts`. Use behind the local `RuntimeSchema<T>` adapter so API routers, plugin callers, Domain, PublicAPI, and UI code do not depend on Valibot directly. |
| type-fest | `devDependencies` | Medium | Type-only utility types for stricter PublicAPI contracts, configuration shapes, generated-client adapters, and shared read models. Import with `import type` only. |

## Boundary Rules

- Do not import Orval runtime code into `src`; Orval is a generation tool.
- Keep `type-fest` type-only. If a file needs runtime behavior, choose a runtime dependency or local helper instead.
- Use TS-Pattern where exhaustiveness improves safety. Avoid replacing simple `if` statements that are already clear.
- Use typeid-js for IDs that appear in diagnostics, outbox replay, audit trails, or cross-boundary messages. Keep generated IDs redaction-safe.
- Use gql.tada inside Infrastructure/provider GraphQL modules, not Domain entities or PublicAPI contracts.
- Use Valibot only for boundary payload validation in `packages/contracts`, mediated through `createValibotRuntimeSchema(...)`. Do not leak Valibot schema objects into API routers, plugin bridge code, Domain entities, or PublicAPI messages.
- Generated OpenAPI or GraphQL artifacts must still map into Domain ports/read models; generated provider DTOs should not leak into UI or PublicAPI.

## Dev-Time Generation

- `orval.config.ts` defines the `figops-provider-diagnostics` generation target from `docs/openapi/figops-provider-diagnostics.openapi.yaml`.
- `orval.config.ts` defines source-control, issue/work-item, task, grid, and documentation provider targets for ADO, Jira, GitHub, GitLab, Bitbucket, Asana, ClickUp, Microsoft Planner, Smartsheet, and Confluence from focused local OpenAPI contracts in `docs/openapi`.
- `src/core/platform/ProviderApiContractInventory.ts` classifies every cataloged provider as `orval-ready`, `graphql`, `tenant-swagger`, `handwritten-rest`, or `not-applicable` so generated-client work stays deliberate.
- Generated OpenAPI clients belong behind Infrastructure adapters. They should be treated as DTO clients, then mapped into Domain ports/read models before crossing into Application, PublicAPI, or UI.
- Generated DTOs and URL helpers are consumed by the relevant Infrastructure adapters only; each adapter still owns authentication, base URL handling, Effect transport, schema decoding, provider-specific URL quirks, and Domain mapping.
- The provider diagnostics OpenAPI file is a backend-ready contract only; the current plugin still uses Figma `clientStorage`, manifest-gated provider calls, and local diagnostics without requiring a backend.
