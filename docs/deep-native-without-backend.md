# Deep Native Without A Backend

This is the target direction for provider integrations after the breadth-first v1 implementation. The goal is to make each platform feel native inside Figma while keeping the current product backend-free.

## Depth Model

- **Basic Live:** reads native items, maps title/status/description/acceptance criteria/sprint, handles auth/rate-limit/decode failures, and supports sprint or list coverage.
- **Collaborative Live:** adds native collaboration or adjacent workflow operations such as comments, source-control metadata, branch linking, handoff status push, design-spec push, or documentation publishing.
- **Deep Native Plugin:** uses provider-specific semantics directly from the Figma plugin: custom fields, workflow states, hierarchy, dependencies, releases/milestones, labels/components, attachments/links, native docs, and native development metadata.
- **Backend Required:** capabilities that cannot be reliable in a plugin-only runtime, such as webhooks/service hooks, background sync, shared cross-user cache, tenant policy, audit trails, durable OAuth token custody, and scheduled refresh.

`platformProviderCatalog` now exposes:

- `implementedDepth`: what the current adapter actually supports.
- `backendFreeTargetDepth`: the deepest target that should be pursued without adding a backend.
- `nativeCapabilityGaps`: the visible backlog between the current depth and the backend-free target.

## Backend-Free Rules

Deep native plugin work can use:

- Direct provider REST or GraphQL calls from the Figma plugin UI/sandbox.
- User-provided tokens stored through Figma `clientStorage`.
- Short-lived local cache through the existing storage/cache ports.
- Provider-specific base URLs, as long as `manifest.json` allows those domains before plugin import.
- Explicit user actions for writes, publishing, and sync.
- Plugin-side trust controls: bridge message validation, shared URL validation, rich-text sanitization, provider text caps, JSON content-type checks, DTO schema decoding, timeout/retry limits, and provider drift diagnostics.

Deep native plugin work should not claim:

- Background updates when the plugin is closed.
- Webhook/service-hook handling.
- Shared team cache or cross-user state.
- Centralized audit logs.
- Enterprise OAuth/SSO token custody.
- Certificate pinning, TLS interception detection, or proof that a trusted enterprise proxy has not inspected traffic.
- Tenant-wide malicious-response anomaly detection or alert delivery.
- Provider events arriving without the user opening/running the plugin.

Those belong behind future backend ports, not inside the Figma-only v1 build.

## Plugin-Local Resilience Goals

The Figma-specific constraint is that plugins are excellent for interactive current-file workflows, not autonomous infrastructure. A user has to open the plugin in a file for plugin code to run. Scheduled jobs, cross-user sync, webhook processing, and external automation belong to a backend or provider REST/API automation path. Provider network access is also manifest-gated: requests to domains outside `networkAccess.allowedDomains` are blocked by the plugin CSP, and `figma.clientStorage` is local to the user's machine rather than shared tenant storage.

Within those limits, the backend-free product should pursue these plugin-local resilience goals:

- **Local resilient outbox:** queue failed comments, design-spec pushes, and handoff-status pushes in `clientStorage` with idempotency keys, redacted payload summaries, retry state, and explicit user-controlled replay.
- **Stale-while-revalidate provider cache:** show last-known task, sprint, and source-control data immediately while refreshing in the background when the plugin is open.
- **Provider health diagnostics:** surface recent provider failures, manifest-domain blockers, auth/scope issues, rate limits, and content/schema drift as degraded capability badges instead of generic failures.
- **Explicit retry/replay UI:** let users inspect failed writes, retry them, discard them, or copy diagnostic details without leaking tokens.
- **Local/file-scoped audit timeline:** record local user actions such as link, comment, spec push, status push, QA mismatch, retry, and discard, with redacted payloads and correlation IDs.
- **Reactive UI updates:** keep mediator events and TanStack Query invalidation as the local eventing model while the plugin is open.
- **Offline-ish last-known data:** make last-known task/source-control data visibly stale but still useful when providers are unreachable.
- **Document-scoped handoff history:** store bounded handoff history on Figma nodes through plugin data or dev resources, within size, privacy, and secret-redaction limits.
- **Open plugin to sync workflows:** make it clear when pending local work requires the user to open the plugin to refresh provider data or replay pending sync items.

Current backend-free implementation status:

- Outbox persistence, redacted summaries, idempotency, failed-write queueing, replay, discard, copy-safe diagnostics, mediator invalidation, and task-panel retry/discard/copy UI are implemented for comments, design specs, and handoff status pushes.
- Last-known task, sprint coverage, and source-control reads use stale-while-revalidate wrappers and fall back to cached data when providers are unreachable.
- Provider health snapshots, degraded capability read models, failure mapping, and panel-level stale/provider-unreachable badges are implemented.
- Local audit timeline is implemented with bounded/redacted `clientStorage`, PublicAPI query/command contracts, mediator update events, Task panel UI, and copy-safe diagnostics. Document-scoped handoff history primitives are implemented with bounded/redacted storage behavior.
- "Open plugin to sync" messaging is implemented for queued-write replay and stale provider data.

## Deep Native Workstreams

1. **Native Field Discovery**
   - Read provider-specific custom fields, statuses, workflow states, labels/tags, components, releases, milestones, boards, and lists.
   - Map acceptance criteria, design spec, handoff status, sprint, and staging URL fields without hard-coded guesses.
   - **Done for backend-free issue/work-item adapters:** ADO Cloud/Server, Jira Cloud/Data Center, GitHub/GitHub Enterprise, GitLab/GitLab Self-Managed, Bitbucket Cloud, Linear, Asana, monday/monday dev, Trello, ClickUp, Wrike, Basecamp, Shortcut, Height, YouTrack Cloud/Server, Zenhub, Productboard, Aha!, ServiceNow Agile, Jira Align, Rally, Targetprocess Cloud/On-Premise, Microsoft Planner/Project, Airtable, Smartsheet, Notion, and Coda now expose native field/status metadata through the `task.discoverNativeFields` port.
   - **Intentionally separate:** Confluence belongs to the documentation metadata path, and Bitbucket Data Center is source-control-first rather than a standalone task-field provider.

2. **Native Hierarchy And Relationships**
   - Read epics/features/stories/tasks/subtasks where the provider supports them.
   - Read dependencies, blockers, parent links, release trains, initiatives, and product areas.

3. **Native Collaboration**
   - Add comments/discussions/notes where currently read-only.
   - Preserve author/date/body mapping and provider markdown or rich-text rules.
   - Add attachment/link publishing only where the provider API supports it safely from the plugin.

4. **Native Handoff Publishing**
   - Push design specs and token snapshots to provider-native fields, comments, attachments, docs, or linked resources.
   - Keep handoff status push separate from comment/spec push so partial providers stay SOLID.

5. **Native Development Metadata**
   - Expand source-control feeds beyond generic PR/commit/branch lists to provider-native merge status, checks, reviewers, deployments, linked issues, and release tags.
   - Keep hybrid issue tracker/source-control merge logic in Application, not adapters.

6. **Native Setup UX**
   - Show provider-specific required scopes, example IDs, base URLs, manifest-domain warnings, and capability badges.
   - Use `implementedCapabilities`, `implementedDepth`, and `nativeCapabilityGaps` for honest UI copy.

## Suggested TDD Order

1. Deepen native hierarchy and relationships for providers that now expose field discovery.
2. Deepen native collaboration and publishing where the adapter already has safe comment/spec/status write paths.
3. Add provider-specific source-control relationship semantics for GitHub, GitLab, Bitbucket, ADO, Zenhub, and Jira development metadata.
4. Keep backend-required capabilities behind backend ports: webhooks/service hooks, shared tenant cache, scheduled health, OAuth/SSO token custody, audit, and safe write probes.
5. Confluence, Notion, and Coda docs: deepen documentation hierarchy, page search, versions, attachments, and update strategy.

Each step should follow red, green, refactor:

1. Add provider contract fixtures from official API docs.
2. Add failing Domain/Application expectations if the new concept is not provider-specific.
3. Implement the smallest Infrastructure adapter expansion.
4. Register the new capability only if it is reachable from the app.
5. Flip only the exact `implementedCapabilities` or depth metadata that is now true.
6. Update this document, `platform-readiness.md`, and `plan-checklist.md`.
