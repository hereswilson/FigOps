# Provider API Contract Inventory

FigOps does not treat every provider API the same way. The provider adapter should choose the lightest typing/generation strategy that preserves Clean Architecture boundaries and keeps provider DTOs inside Infrastructure.

## Strategy Types

| Strategy | Meaning | Tool |
| --- | --- | --- |
| `orval-ready` | A focused OpenAPI contract is already generated, or the provider has a stable enough static OpenAPI/REST reference to justify focused local generation. | Orval |
| `graphql` | The provider is GraphQL-first for the implemented surface. | gql.tada |
| `tenant-swagger` | The provider exposes instance/base/tenant-specific schema metadata, so static repo-wide generation would hide customer-version differences. | Tenant-specific workflow later |
| `handwritten-rest` | REST docs exist, but current adapter calls are narrow enough that Effect-backed schema DTOs are clearer than generated clients. | Effect schema REST |
| `not-applicable` | No external provider API applies. | None |

## Current Generated Orval Targets

- Azure DevOps Cloud/Server: `azure-devops-work-tracking`, `azure-devops-source-control`
- Jira Cloud/Data Center: `jira-cloud-issues`, `jira-data-center-issues`
- GitHub: `github-issues`, `github-source-control`
- GitLab: `gitlab-issues`, `gitlab-source-control`
- Bitbucket Cloud: `bitbucket-issues`, `bitbucket-source-control`
- Asana: `asana-tasks`
- ClickUp: `clickup-tasks`
- Microsoft Planner: `microsoft-planner`
- Smartsheet: `smartsheet-sheets`
- Confluence: `confluence-pages`
- GitHub Enterprise Cloud/Server and GitLab Self-Managed share the generated family DTOs while the adapters own base URL behavior.
- Bitbucket Data Center currently shares the Bitbucket source-control generated target for pull requests, commits, and branches.
- Azure DevOps Server shares the Azure DevOps generated DTO family while the adapter owns collection and API-version behavior.

## Orval Rollout Rule

The current static Orval candidate backlog is empty. New generated-provider work should still be migrated one family at a time with TDD:

1. Add or extend focused local OpenAPI specs for only the adapter surface FigOps uses.
2. Generate with `pnpm generate:openapi`.
3. Refactor Infrastructure adapters to import generated DTOs and URL helpers only.
4. Keep auth, base URLs, retries, Effect transport, schema decoding, provider quirks, and Domain mapping inside Infrastructure.
5. Add architecture tests so generated provider DTOs never leak into Domain, Application, PublicAPI, or UI.

Source of truth: `src/core/platform/ProviderApiContractInventory.ts`.
