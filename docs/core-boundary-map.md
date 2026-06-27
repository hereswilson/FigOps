# Core Boundary Map

`src/core` is the shared kernel and shared support area for FigOps. Code enters core only when it is useful across slices, has focused tests, and does not encode a single feature module's policy. This map keeps shared-kernel growth intentional.

| Package | Role | Allowed To Contain | Should Not Contain |
| --- | --- | --- | --- |
| `src/core/cache` | Shared resilience support | Cache ports and storage-backed cache helpers used by multiple slices. | Provider-specific cache policy or UI state. |
| `src/core/codegen` | Shared codegen domain vocabulary | Framework/catalog types and component-map contracts used across codegen/settings. | Concrete compiler implementations. |
| `src/core/design` | Shared design-intake model | Design AST/value shapes that normalize Figma input for multiple output targets. | Target-framework compiler policy or provider-specific design rules. |
| `src/core/errors` | Shared boundary contract | Safe `AppError` envelope, redaction, serialization, and error metadata. | Slice-specific recovery policy or raw provider responses. |
| `src/core/figma` | Figma runtime value models | Figma snapshot, design-token, and dev-resource shapes needed by multiple slices. | Direct `figma` side effects beyond portable runtime helpers. |
| `src/core/http` | Infrastructure support | Fetch-like ports, provider HTTP/GraphQL transport helpers, schema/error handling. | Domain behavior, React code, or generated provider DTO leakage. |
| `src/core/ids` | Traceability support | Typed IDs for correlation, outbox, diagnostics, audit, and plugin bridge traceability. | Feature-specific ID parsing rules that belong in a slice Domain. |
| `src/core/implementation` | Shared implementation-intake model | Implementation AST/value shapes used to compare returned code against design intent. | Provider adapters, compiler implementations, or UI rendering behavior. |
| `src/core/messaging` | Application support | Mediator contracts, command/query/event routing, and boundary normalization. | Slice handlers or feature-specific event meaning. |
| `src/core/platform` | Platform metadata | Catalogs, setup guides, API sample profiles, and provider drift/readiness metadata. | Live provider HTTP clients or adapter-specific mapping. |
| `src/core/plugin-bridge` | Runtime boundary support | Safe bridge envelopes, UI/sandbox message validation, and bridge client types. | React panel behavior or Figma canvas business rules. |
| `src/core/product` | Product strategy metadata | Competitive feature envelope and product-stage classifications. | Feature implementation or provider adapters. |
| `src/core/security` | Shared security policy | Trusted URL/content policies, provider text caps, and defensive sanitization helpers. | Provider-specific secrets or tenant/backend-only enforcement claims. |
| `src/core/storage` | Shared persistence ports | Storage interfaces, in-memory storage, namespaced storage wrappers. | Concrete Figma repository behavior for one slice. |
| `src/core/text` | Shared pure text helpers | Naming/string helpers that are deterministic and broadly reusable. | UI copy or provider-specific prose. |
| `src/core/types` | Shared type-only contracts | Readonly DTO and type-safety helpers. | Runtime behavior or feature-specific DTOs. |
| `src/core/ui` | Shared UI support | Query keys/invalidation helpers and generic UI primitives used by multiple panels. | Slice-specific React workflows, provider forms, or Application orchestration. |
| `src/core/validation` | Shared runtime guards | Tiny primitive guards reused at Application/Infrastructure boundaries. | Slice-specific validation policy, provider schemas, or Domain invariants. |

## Boundary Rules

- Core must not import from `@modules/*`; feature modules depend inward on core, not the reverse.
- Core UI helpers must stay generic and must not know about feature-module messages.
- Core HTTP helpers are Infrastructure support and must map into Domain/Application contracts before data reaches UI or PublicAPI.
- Core platform metadata describes capability/readiness; concrete provider behavior remains in Infrastructure adapters.
- Core security policies can be shared, but slice-specific error meaning remains inside the slice.
- Shared-kernel extraction requires repeated equivalent logic, focused tests, and a small API surface.
