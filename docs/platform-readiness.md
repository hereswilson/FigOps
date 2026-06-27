# Platform Readiness Matrix

This matrix keeps FigOps honest for the enterprise pilot. "Ready" here means the platform is cataloged, selectable where relevant, has a generic credential profile shape, has setup guidance, and has live adapter code for the capability listed. It does not mean every platform supports every possible operation.

For deep-native work, the platform catalog also tracks current implementation depth, backend-free target depth, native capability gaps, and implemented capability evidence. See [deep-native-without-backend.md](deep-native-without-backend.md) for the no-backend integration strategy, [deep-native-with-backend.md](deep-native-with-backend.md) for backend-only capabilities, and `src/core/platform/ProviderCapabilityEvidence.ts` for the current adapter/fixture/setup/sample/diagnostic evidence behind each implemented capability.

## Status Legend

- **Live issue tracking:** implemented task/issue reads or writes through a live adapter.
- **Live source control:** implemented PR/MR, commit, branch, and branch-link metadata through a live adapter.
- **Live issue reads:** implemented task/issue reads and sprint coverage through a live adapter.
- **Live documentation publishing:** implemented page creation/update through a live documentation adapter.
- **Comment-backed design-spec push:** implemented through a provider comment writer for local handoff continuity; this does not satisfy native attachment, provider-field, or design-spec object parity.
- **Deep native plugin target:** provider-specific native semantics that can be reached from the plugin without webhooks, shared backend state, or server-side OAuth custody.

## Support Tier Legend

Provider support has separate tiers so catalog visibility cannot be mistaken for release evidence:

- **cataloged:** the provider is selectable or documented, has setup guidance, and has capability metadata. This alone is not live support.
- **fixture-backed:** adapter behavior is covered by checked-in DTO fixtures and local tests, but no live external provider proof is implied.
- **public-canary-backed:** public unauthenticated or low-risk live checks are available. These do not prove tenant permissions, writes, enterprise hosts, or customer-specific scope.
- **credentialed-sandbox-required:** the provider or capability needs a real sandbox credential before pilot or release promotion.
- **customer-evidence-required:** the provider or capability can only be promoted with customer-owned demo evidence because public or generic sandboxes cannot prove the target environment.
- **docs-fixture-only:** official docs and fixtures exist, but live provider execution is intentionally deferred.

## Live Evidence Status

`src/core/platform/ProviderCapabilityEvidence.ts` is the source of truth for implemented capability evidence. The readiness matrix exposes that evidence in product language, while the provider tests verify the adapter, fixture, setup, sample, diagnostic, live-evidence mode, and release-evidence status behind each implemented capability.

| Evidence status | What it proves | What it does not prove |
| --- | --- | --- |
| fixture-backed | Local adapter contract, DTO decoding, mapping, and registration work for the checked-in fixture shape. | Live provider availability, tenant permissions, token scopes, enterprise domains, or write safety. |
| public-canary-backed | Public live endpoints or safe read-only checks still match the expected shape. | Credentialed writes, private tenant permissions, enterprise host behavior, or customer scope policy. |
| credentialed-sandbox-required | A capability is not ready for customer pilot claims until sandbox auth and scopes are verified. | Production tenant readiness, unless the sandbox accurately represents the customer environment. |
| customer-evidence-required | A capability needs customer-owned proof before promotion. | Broad platform support beyond the verified customer scope. |
| docs-fixture-only | The provider is backed by official docs and local fixtures only. | Any live-provider support claim. |

Provider Tier Evidence rule: Credentialed sandbox evidence is required before any enterprise provider tier is promoted. Public canaries, docs, and local fixtures can support development confidence, but they cannot satisfy customer/provider release claims for credentialed reads, writes, enterprise hosts, manifest-domain allowlists, or provider-specific permissions.

## Source Control

| Platform | Deployment | Readiness Status | Setup Key |
| --- | --- | --- | --- |
| Azure DevOps | Cloud | Live issue tracking and source control | organization, project, repository ID |
| Azure DevOps Server | Server | Live issue tracking and source control | server URL, collection, project, repository ID |
| GitHub | Cloud | Live issue tracking and source control | `owner/repo` |
| GitHub Enterprise Cloud | Enterprise Cloud | Live issue tracking and source control | `owner/repo` |
| GitHub Enterprise Server | Server | Live issue tracking and source control | `/api/v3` base URL, `owner/repo` |
| GitLab.com | Cloud | Live issue tracking and source control | project path or project ID |
| GitLab Self-Managed | Self-managed | Live issue tracking and source control | base URL, project path or project ID |
| Bitbucket Cloud | Cloud | Live issue tracking and source control | workspace/repository |
| Bitbucket Data Center | Data Center | Live source control | base URL, project/repository |

## Issue Trackers

| Platform | Deployment | Readiness Status | Setup Key |
| --- | --- | --- | --- |
| Azure DevOps | Cloud | Live issue tracking and source control | organization, project, PAT |
| Azure DevOps Server | Server | Live issue tracking and source control | server URL, collection, project, PAT |
| Jira Cloud | Cloud | Live issue tracking | site URL, email, API token |
| Jira Data Center | Data Center | Live issue tracking | base URL, token |
| GitHub Issues | Cloud/Enterprise | Live issue reads and comment writes; design-spec/status push future | `owner/repo` |
| GitLab Issues | Cloud/Self-managed | Live issue reads and comment writes; design-spec/status push future | project path or project ID |
| Bitbucket Issues | Cloud | Live issue reads and comment writes; design-spec/status push future | workspace/repository |
| monday.com | Cloud | Live issue reads and comment writes; design-spec/status push future | board ID |
| monday dev | Cloud | Live issue reads and comment writes; design-spec/status push future | board ID |
| Linear | Cloud | Live issue reads and comment writes; design-spec/status push future | team key |
| Asana | Cloud | Live issue reads and comment writes; design-spec/status push future | workspace and project GID |
| Trello | Cloud | Live card reads and comment writes; design-spec/status push future | list ID |
| ClickUp | Cloud | Live task reads and comment writes; design-spec/status push future | list ID |
| Notion | Cloud | Live issue reads and comment writes; documentation publishing | data source ID |
| Wrike | Cloud | Live issue reads; comments/design-spec/status push future | folder or project ID |
| Basecamp | Cloud | Live issue reads and comment writes; design-spec/status push future | account and to-do list ID |
| Zenhub | Cloud | Live issue reads and sprint coverage; comments future | workspace ID, numeric GitHub repository ID |
| Shortcut | Cloud | Live issue reads and comment writes; design-spec/status push future | project ID optional |
| Height | Cloud | Live issue reads and comment writes; design-spec/status push future | list ID |
| YouTrack Cloud | Cloud | Live issue reads, search-based coverage, and comment writes; design-spec/status push future | base URL, project key |
| YouTrack Server | Server | Live issue reads, search-based coverage, and comment writes; design-spec/status push future | base URL, project key |
| Productboard | Cloud | Live issue reads; comments/design-spec/status push future | workspace/features |
| Aha! Roadmaps | Cloud | Live issue reads; comments/design-spec/status push future | workspace/product |
| ServiceNow Agile | Cloud | Live issue reads; comments/design-spec/status push future | instance/table |
| Jira Align | Cloud | Live issue reads; comments/design-spec/status push future | program/team |
| Rally by Broadcom | Cloud | Live issue reads; comments/design-spec/status push future | workspace/project |
| Targetprocess | Cloud | Live issue reads; comments/design-spec/status push future | account/project |
| Targetprocess On-Premise | On-premise | Live issue reads; comments/design-spec/status push future | base URL, project ID |
| Microsoft Planner | Cloud | Live issue reads; comments/design-spec/status push future | plan ID |
| Microsoft Project | Cloud | Live issue reads; comments/design-spec/status push future | Dataverse/project ID |
| Airtable | Cloud | Live issue reads and comment writes; design-spec/status push future | base/table |
| Smartsheet | Cloud | Live issue reads and comment writes; design-spec/status push future | sheet ID |
| Coda | Cloud | Live issue reads; documentation publishing; comments/design-spec/status push future | doc/table |

## Documentation Targets

| Platform | Deployment | Readiness Status | Setup Key |
| --- | --- | --- | --- |
| Confluence | Cloud | Live documentation publishing | space/page |
| Notion | Cloud | Live documentation publishing and issue tracking | data source or parent page |
| Coda | Cloud | Live documentation publishing and issue tracking | doc/table |

## Enterprise Manifest Notes

Figma plugin network access is defined statically in `manifest.json`. The Settings UI can store a provider base URL, but it cannot update `networkAccess.allowedDomains` after the plugin is imported.

Enterprise pilot decision:

- Default to customer-specific manifests with explicit enterprise domains for external pilots.
- Use broad or wildcard domains only for controlled internal pilots where the security tradeoff is accepted and documented.
- Keep provider-specific customer domains out of the public/default manifest unless they are public cloud API domains.
- Move dynamic provider access behind a fixed backend domain once OAuth, token custody, audit, and tenant management are needed.

## Adapter Rollout Recipe

See [provider-adapter-rollout.md](provider-adapter-rollout.md) for the test harness, fixture contract, and tiered verification scripts.

For each new provider or new provider capability:

1. Add or update the provider sample profile with official docs, sample request paths, and the live-test mode.
2. Add provider DTO fixtures for success, empty result, pagination, auth failure, and rate limits.
   Match the fixture set to the cataloged native gap category when the work is deeper than reads: comments/activity writes, design-spec attachments, handoff status updates, source-control metadata, documentation hierarchy/search/attachments, or version history.
3. Implement the adapter behind the existing Domain port.
4. Register the adapter in the app composition root.
5. Flip only the matching `implementedCapabilities`.
6. Add one UI/provider-status test if visible behavior changes.
7. Extract shared helpers only after the same logic appears across 3-4 provider adapters.
