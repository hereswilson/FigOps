# FigOps Save Policy

This policy defines when FigOps should auto-save, require a manual save or explicit action, or wait for backend-only shared persistence. It exists to keep designer workflow smooth without hiding provider writes, canvas mutations, credential storage, or backend limitations.

Sources checked on 2026-06-27:

- Figma plugin runtime docs: https://developers.figma.com/docs/plugins/how-plugins-run/
- Figma plugin API `clientStorage` docs: https://developers.figma.com/docs/plugins/api/figma-clientStorage/
- Figma manifest docs: https://developers.figma.com/docs/plugins/manifest/
- Local runtime and backend-boundary evidence: `docs/figma-plugin-runtime-investigation.md`, `docs/deep-native-without-backend.md`, and `docs/backend-boundary-capability-matrix.md`.

## Policy

| Surface | Policy | Storage owner | User expectation | Backend boundary |
| --- | --- | --- | --- | --- |
| UI preferences, such as last workflow and panel size | Auto-save | Figma `clientStorage` | The plugin reopens where the user left it. | No shared/team claim. |
| Local handoff preview drafts | Auto-save after Analyze selection or Generate prepares a package | Figma `clientStorage` through the local preview backend client | The current user can return to the latest local package draft on the current device without clicking Save. | Shared team package history needs deployed backend storage and tenant evidence. |
| Last-known provider reads and local task cache | Auto-save as cache metadata | Figma `clientStorage` | Stale-but-useful reads can appear while the plugin is open and providers refresh. | Shared tenant cache and scheduled refresh are backend-only. |
| Local audit timeline and failed-write outbox | Auto-save when the user performs the action that created the event or failed write | Figma `clientStorage` | Pending Sync remains visible and recoverable on this device. | Centralized audit and durable queue processing are backend-only. |
| Provider credentials and setup | Manual save | Figma `clientStorage` | The user reviews provider choices, credentials, diagnostics, and warnings before they are stored. | OAuth custody, token vaulting, SSO, and rotation need backend implementation evidence. |
| Provider writes, such as comments, design specs, handoff status, branch links, and documentation publishing | Manual save or explicit action | Provider API, with failed writes queued locally | The user intentionally crosses a provider boundary. Failed writes are recoverable through Pending Sync. | Background sync and webhooks need deployed backend evidence. |
| Canvas mutations, such as linking a selected frame, relaunch data, Dev Resources, and Figma node plugin data | Manual save or explicit action | Figma node plugin data and document affordances | The user intentionally changes the current Figma document. | Cross-file or cross-user document state needs separate platform/backend evidence. |
| Team history publish | Manual publish after review | Deployed backend storage plus tenant auth when enabled | The user decides when a local draft becomes shared team history. | Shared team package history needs deployed backend storage, tenant isolation, and audit evidence before it can be claimed. |
| Team history, shared diagnostics, permission auditing, safe write probes, tenant policy, and shared package history | Backend-only shared persistence | Deployed backend storage, queues, tenant auth, and audit infrastructure | The UI may describe these as unavailable or future/backed-by-backend capabilities until evidenced. | Do not claim support until route, port, storage, tenant, security, tests, docs, and deployment evidence exist. |

## Implementation Rules

- Auto-save only for local, reversible, low-surprise state that helps the same user continue work.
- Require a visible user action before storing credentials, writing to providers, or mutating the Figma canvas.
- Use local-only copy for local storage: "on this device", "local preview", "Pending Sync", and "open the plugin to sync".
- Avoid copy that implies autonomous background sync, shared team history, OAuth custody, centralized audit, or deployed backend support without capability-specific evidence.
- Keep local storage bounded and redacted. Tokens, raw provider payloads, credentialed URLs, and stack traces must not be written to UI-visible diagnostics or copied text.
- Keep manual Figma runtime evidence separate from automated tests. A unit test can prove the bridge path, but real `clientStorage`, Figma node plugin data, relaunch, and Dev Resource behavior still require scoped manual evidence before release claims.

## Current Product Mapping

- UI preferences already auto-save to Figma `clientStorage`.
- Local handoff preview drafts now auto-save after Analyze selection or Generate prepares the handoff package.
- Settings and provider credentials remain manual-save.
- Provider writes remain explicit actions and fall back to the local outbox when they fail.
- Canvas linking and status sync remain explicit actions because they write Figma node plugin data, relaunch affordances, Dev Resources, or visible document state.
- Shared team package history, OAuth custody, webhooks, scheduled sync, shared diagnostics, centralized audit, permission auditing, safe write probes, tenant policy, and production high availability remain backend capability work.
