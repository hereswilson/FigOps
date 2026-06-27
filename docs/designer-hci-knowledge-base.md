# Designer, HCI, and UX Writing Knowledge Base

This knowledge base translates durable HCI research, Figma plugin constraints, accessibility standards, and product-writing guidance into concrete FigOps UI rules. Use it when designing UI, writing tests, naming controls, reviewing product language, or deciding whether a workflow should be visible, collapsed, automated, or deferred.

## Source Hierarchy

1. **Platform constraints first.** Figma plugin behavior, theming, manifest, parameters, Dev Mode, relaunch, and network rules define what the product can safely do inside Figma.
2. **Accessibility standards next.** WCAG 2.2 and WAI-ARIA APG guide semantics, keyboard behavior, status messages, target size, labels, and focus.
3. **HCI and usability principles next.** Nielsen heuristics, Fitts's Law, Hick/Hyman decision-time research, working-memory limits, and cognitive-load theory shape interaction cost.
4. **Product-writing and design-system guidance next.** Material, Atlassian, Carbon, and similar mature design systems guide concise, literal, inclusive, scannable UI copy.
5. **Product strategy evidence next.** Lenny's Newsletter and similar product sources can inform product judgment, workflow feel, and enterprise adoption hypotheses, but they are secondary evidence and not API/runtime authority.
6. **FigOps product evidence last.** Local tests, browser smoke checks, and designer feedback decide how these principles manifest in this exact plugin.

## Product Strategy Evidence

Lenny's Newsletter is secondary product evidence for FigOps. Use it to sharpen product taste, workflow sequencing, designer/developer collaboration, and pilot strategy. Do not use it as primary authority for Figma plugin APIs, provider API shape, Cloudflare behavior, OWASP/security requirements, dependency tooling, or release claims.

Relevant product lessons: service-oriented product mindset, software feel, familiarity, consistency, and performance, bidirectional design/code loop, PM and design partnership, balanced product velocity, design-system-backed prototypes, guided setup wizard, activation milestone clarity, simpler onboarding UI/UX, sales-assisted enterprise readiness, Figma roadmap claims, wedge and positioning, B2B validation signals, PLG funnel constraint, and demos before memos.

- **Service-oriented product mindset:** The Figma customer-obsession essay frames SaaS as a service experience. For FigOps this means setup, diagnostics, Pending Sync recovery, and QA mismatch logging should unblock the user in the current file instead of merely exposing system state.
- **Software feel:** The same Figma essay treats familiarity, consistency, and performance as core adoption factors for design tools. FigOps should preserve Figma-like vocabulary, stable controls, predictable workflow transitions, and p50/p95/p99 performance evidence for frequent paths.
- **Bidirectional design/code loop:** The Figma-to-code workflow discussion supports FigOps' direction toward structured intake, codegen, implementation comparison, and controlled design-approved updates rather than one-way static handoff.
- **Design-system-backed prototypes:** The Stripe Protodash discussion supports reviewable, design-system-grounded artifacts over generic output. For FigOps, code snippets, token packages, Storybook references, and Visual QA comparisons should preserve the selected team's design-system vocabulary and be inspectable by designers, PMs, and developers.
- **Demos before memos:** The same prototyping discussion supports visible workflow evidence over abstract status claims. FigOps should prefer a reviewable handoff package, build preview, screenshot/baseline, or QA decision to a text-only declaration that work is ready.
- **Guided setup wizard:** Airtable onboarding guidance reinforces sequencing setup by user state and learning need. FigOps provider setup should lead users through provider choice, examples, credential entry, diagnostics, capability checks, save, and retry instead of making users decode every enterprise option at once.
- **Activation milestone:** Activation evidence supports defining the earliest action that proves FigOps has delivered real value. For FigOps, candidate activation milestones should be concrete workflow wins such as "connected provider and linked current frame", "generated a usable handoff package from the current selection", or "logged a visual QA finding to the linked task".
- **Simpler onboarding UI/UX:** Activation research repeatedly points at fewer steps, fewer distracting CTAs, better defaults, and earlier value. FigOps setup screens should keep one contextual primary action, hide rare enterprise mechanics behind disclosure, and avoid duplicate Save/diagnostics buttons on the same view.
- **Sales-assisted enterprise readiness:** Sales-assisted B2B guidance supports honest enterprise readiness. FigOps can support an enterprise pilot before broad self-serve readiness only when support-safe diagnostics, provider scope, manifest-domain review, known limitations, and manual evidence are explicit.
- **Figma roadmap claims:** Figma product process evidence supports framing roadmap work as claims with qualitative and quantitative evidence instead of a long list of tasks. FigOps release docs should state the claim being proven, the evidence lane, and the remaining manual/provider evidence before calling a feature productized.
- **Wedge and positioning:** Wedge strategy supports focus even when the architecture is broad. FigOps can keep many provider/framework extension points while positioning the first strong wedge around designer-to-dev handoff inside Figma for enterprise teams using ADO/Jira/GitHub-style workflows.
- **B2B validation signals:** B2B validation evidence supports design partners, continued usage, willingness to spend time or money, strong pain with incumbents, and cold inbound interest. FigOps should treat these as product-learning evidence before deepening costly provider integrations.
- **PLG funnel constraint:** PLG guidance supports mapping acquisition, activation, conversion, and retention before adding more surface area. For FigOps, the first optimization target should usually be activation and conversion inside the plugin: connect, link, prepare, generate, sync, verify.
- **PM and design partnership:** Product/design collaboration guidance supports including designers early, using shared goals, and keeping designer expertise visible in workflow copy and handoff decisions.
- **Balanced product velocity:** Core 4-style velocity thinking supports measuring speed, quality, direction, and developer experience together. FigOps should not optimize build/test speed while ignoring workflow clarity, release evidence, security posture, or designer confidence.

Guardrail: these sources can justify a workflow audit question or UI hypothesis, but every platform-dependent implementation still needs primary documentation, local tests, runtime evidence, or credentialed provider evidence.

## Completeness Matrix

Use this matrix to decide whether a UI or workflow change has enough design coverage.

| Dimension | What It Protects | FigOps Evidence To Add |
| --- | --- | --- |
| Platform fit | Plugin runtime, manifest, selection, Dev Mode, local storage, network access | Figma runtime tests, manifest tests, manual Figma checklist |
| Designer mental model | Selected frame, variables, components, variants, breakpoints, visual QA | UI copy tests, Design AST tests, token/readiness tests |
| Workflow and information architecture | Clear path from requirement to handoff to QA | Workflow shell tests, browser E2E tab flow |
| Visual hierarchy and Gestalt | Scannability, grouping, priority, recognition | Visual-state regression, screenshot/browser smoke |
| Typography and legibility | Compact but readable plugin panels | CSS/token tests, responsive panel checks |
| Responsiveness | Compact/standard/wide plugin panel and responsive handoff intent | Viewport tests, AST breakpoint/resizing tests |
| Accessibility | Perceivable, operable, understandable, robust, cognitive, motion, localization | axe, keyboard, live-region, label, color-independent status tests |
| Content design | Literal action labels, useful empty states, calm recovery | UI copy tests and vocabulary ledger |
| Forms, settings, and diagnostics | Enterprise setup success and clear failure explanations | Settings wizard, provider diagnostics, form validation tests |
| Data visualization and status | Dashboards, meters, badges, capability matrices, health summaries | Status badge tests, table/meter accessibility checks |
| Trust, privacy, and security UX | Least-privilege tokens, redaction, safe diagnostics, local storage limits | OWASP/security tests, redaction tests, trusted URL tests |
| Ethical choice architecture | No manipulation, no hidden risk, reversible actions | Negative tests for unsafe defaults or hidden destructive actions |
| Perceived performance | Fast feedback, predictable loading, no layout shift | async activity tests, p50/p95/p99 performance tests |
| Resilience and offline-ish behavior | Last-known data, pending sync, retry/replay | outbox/cache/provider-health tests |
| Collaboration and handoff | Shared context between designers, PMs, developers, and QA | task/PR/comment/history tests |
| Research validation | Evidence from designer/developer tasks, not internal preference | manual test scripts, usability-study backlog, analytics-free observations |
| Design-system governance | Component, token, variant, and copy consistency over time | checklist, source-test obligations, doc guard tests |

## Figma-Native Product Rules

- Use Figma CSS variables and `figma.showUI(..., { themeColors: true })` for plugin UI theming. Avoid hard-coded UI colors except user/design data such as token swatches.
- Treat `networkAccess.allowedDomains` as part of the user experience. If a provider cannot connect because the manifest blocks a host, say that directly in diagnostics.
- Prefer Figma-native entry points for speed: parameters, relaunch buttons, selected-frame context, Dev Mode codegen, and plugin-data history.
- Remember that the plugin is interactive and user-invoked. Avoid copy that implies autonomous background sync unless the backend scaffold has capability-specific backend evidence for that workflow.
- Keep UI dense and useful. Designers are already in a rich visual tool; the plugin should feel like a focused inspector and handoff surface, not a marketing page.

## Designer Mental Model

Designers think in selected frames, components, variants, variables, tokens, breakpoints, annotations, specs, and visual comparison. FigOps should mirror that world.

- Start from **Current selection**, not from an abstract database object.
- Show visual evidence where possible: token swatches, status badges, grouped differences, visual baselines, preview links, and ghost overlays.
- Prefer design-system nouns over engineering nouns: component map, token, variant, breakpoint, baseline, handoff package.
- Keep provider mechanics available, but secondary. ADO/Jira/GitHub details matter, but the primary job is still "read the requirement, prepare the handoff, compare the build, verify visually."
- Put destructive or irreversible actions behind review states. Use designer-approved intents before mutating the canvas or pushing provider updates.

## Responsiveness And Adaptive Layout

Responsiveness has two meanings in FigOps:

1. **The plugin panel must adapt to Figma's plugin iframe.** It needs to work in compact, standard, wide, and manually resized panels without horizontal scrolling, clipped controls, or overlapping text.
2. **The handoff content must understand responsive design intent.** It should capture frame groups, breakpoints, resizing constraints, auto-layout direction, variable modes, and code-target layout behavior.

### Plugin Panel Responsiveness

- Design every panel for compact width first. A Figma plugin often runs beside the canvas, so density matters.
- Use stable grid/flex dimensions for tabs, toolbar buttons, status badges, meters, and list rows.
- Avoid viewport-scaled typography. Prefer Figma-like compact type with stable line heights.
- Text must wrap before it clips. Long provider names, branch names, work-item titles, URLs, and diagnostics need truncation or wrapping rules.
- Use progressive disclosure rather than adding more columns when space is tight.
- Keep icon buttons square, labeled by accessible name, and stable through loading states.
- Test at minimum compact width, standard width, wide panel, and tall/short panel heights.
- Avoid layout shift when a query loads, a mutation starts, or advanced details expand.

### Handoff Responsiveness

- Treat Figma auto layout, constraints, resizing metadata, and variable modes as design intent, not decorative metadata.
- Capture mobile, tablet, desktop, and wide frames as a responsive package when they represent the same screen.
- Use Figma variable modes as evidence for responsive or themed token sets.
- Surface missing breakpoints or ambiguous resizing as readiness gaps.
- Compare implementation responsiveness against the design model where possible: layout direction, spacing, wrapping, resizing, and state differences.
- Code generation should prefer target-framework layout primitives that preserve the design intent rather than fixed pixel-only output.

## Workflow And Information Architecture

FigOps is not a generic admin dashboard. It is a task flow that starts in the canvas and ends in a reviewed handoff or QA decision.

- Keep the primary workflow ordered as: Overview, Connect, Link, Prepare, Map, Generate, Sync, Verify, Status.
- Do not add a top-level tab unless it represents a durable user goal. Prefer sections, disclosures, or command buttons for sub-goals.
- Keep settings separate from work. Connect owns provider setup; Link, Prepare, Map, Generate, Sync, Verify, and Status help users complete handoff work.
- Make cross-slice consequences visible. Example: a Visual QA mismatch can become a task comment, but the UI should name the target task and provider.
- Prefer task-oriented headings over system nouns: "Map" instead of "Implementation Intake"; "Pending Sync" instead of "Outbox".
- Preserve escape hatches. Users should be able to copy diagnostics, skip a provider action, or keep a design decision without losing context.
- Every workflow screen must answer four orientation questions: where am I, how did I get here, what do I click next, and what does this do.

## Visual Hierarchy, Gestalt, And Legibility

Designers will notice visual awkwardness quickly. The UI does not need to be decorative, but it needs to be disciplined.

- Group related controls by proximity and shared boundaries. Do not put UI cards inside other cards.
- Use hierarchy sparingly: one panel heading, compact section headings, and dense body text.
- Keep badges visually secondary unless they represent a blocking state.
- Use alignment and spacing to create scan paths. Avoid scattered controls at different horizontal starts.
- Token swatches, status badges, and meters should support recognition, not replace text.
- Use icons for familiar actions, but keep accessible names and tooltips.
- Avoid one-note palettes. Let Figma theme tokens drive the app chrome and let design-token swatches carry color-specific meaning.
- Keep line length readable in wider panels; avoid making text span the entire wide panel when it is meant to be read.

## Forms, Settings, And Diagnostics

Enterprise setup is one of the riskiest user experiences in this product. Users will fail because of token scopes, base URLs, manifest domains, repo formats, provider permissions, and on-premise network rules.

- Use wizard steps for setup: choose providers, add credentials, run diagnostics, save.
- Show examples next to fields whose format is easy to misunderstand.
- Use labels as the primary instruction. Hint text is secondary and cannot replace a label.
- Validate before saving when possible.
- Diagnose in layers: local form shape, manifest domain, credential presence, provider reachability, token scope, capability permission.
- Show implemented versus permitted capabilities separately.
- Avoid preselecting risky write capabilities. Reads can be default; writes should be explicit and reversible.
- Keep sensitive fields clearable and explain local `figma.clientStorage` persistence.
- Error copy should include problem, likely cause, and next action.

## Data Visualization And Status Design

FigOps has dashboards, meters, coverage summaries, capability matrices, provider health, PR status, and Visual QA baselines. These should support decisions, not decorate the panel.

- Every metric needs an action or interpretation. If no one acts on it, do not promote it.
- Use badges for discrete state, meters for bounded progress, tables for capability matrices, and lists for event history.
- Do not rely on color alone for health or severity.
- Keep legends and labels close to the data.
- Avoid misleading precision. If data is stale or partial, label it as last-known or unavailable.
- Prefer small multiples or grouped rows over dense mixed charts in compact plugin panels.
- Give users drill-down paths from summary to detail: health badge -> diagnostic row -> safe diagnostics.
- For future charts, provide text summary and tabular equivalent.

## Trust, Privacy, Security, And Ethical UX

Security is user experience here. Designers and enterprise admins need to understand what is stored, what is sent, what failed, and what remains local.

- Explain that credentials are stored locally in Figma `clientStorage` for the current user/machine.
- Avoid raw provider errors in UI; map them into safe diagnostics.
- Redact tokens, credentials, private URLs with secrets, and provider payloads.
- Show least-privilege token guidance in setup.
- Never imply tenant audit logs, shared sync, or autonomous background sync are active merely because the backend scaffold exists; each backend-assisted capability needs route, storage, tenant, security, test, and deployment evidence.
- Make destructive actions reversible or confirmed.
- Avoid deceptive patterns: no hidden write actions, no prechecked write permissions, no disabled-looking active controls, no buried security caveats.
- Make opt-in and opt-out equally understandable for future telemetry, backend sync, or remote storage.

## Performance And Perceived Speed

Perceived performance is part of usability. Users forgive slower operations when the system is responsive, honest, and recoverable.

- Show immediate feedback for actions that cross the plugin bridge or provider network.
- Avoid blocking the whole panel when only one section is loading.
- Prefer stale-while-revalidate for provider reads where last-known data is useful.
- Keep long lists virtualized or bounded.
- Use p95 to guide common slow paths and p99 to expose rare outliers.
- Label provider delays honestly: loading, stale, unreachable, retrying, needs attention.
- Do not let loading text resize buttons or shift layout.

## Research, Validation, And Product Learning

The knowledge base should be tested against users, not only source material.

- Test the handoff workflow with designers, developers, and PMs separately; each group has different failure points.
- Use task-based studies: connect provider, link frame, read acceptance criteria, prepare handoff, compare build, log QA mismatch.
- Run small qualitative tests early and repeatedly rather than one large late test.
- Include accessibility users and assistive-technology checks before calling workflows mature.
- Capture observed language. If users say "the build" instead of "implementation," the UI should probably say "build."
- Record failures in checklist form so TDD can convert them into tests.
- Separate usability findings from product preference. A confusing flow is a defect; a disliked label may need more evidence.

## Design-System And Component Governance

FigOps touches design-system data, so the plugin UI should model the same discipline it expects from handoff output.

- Treat component names, variants, props, states, and token paths as governed vocabulary.
- Prefer component-map suggestions with confidence and reason over silent automatic mapping.
- Preserve manual overrides and explain why a mapping was suggested.
- Keep token naming and delivery profiles explicit.
- Avoid creating one-off UI controls if an existing component pattern fits.
- Add source-test obligations when a new UI component, panel, or helper is added.
- Keep design-system governance separate from provider setup. Component mappings are not credentials.

## HCI Principles Applied To FigOps

### Visibility Of System Status

Users need to know what just happened, what is happening, and what needs attention. NN/g's first heuristic emphasizes timely feedback and system status.

FigOps rules:

- Every bridge-backed mutation gets immediate pending, success, or recovery feedback.
- Provider health shows degraded capability badges instead of a generic failure.
- Background activity is announced through a live region.
- Stale data must say it is last-known data.
- Pending sync must show count, operation label, retry, discard, and safe diagnostics.

### Match The Designer's Language

NN/g's "match between system and real world" maps directly to product wording. Avoid internal layer names, transport mechanics, and backend concepts in visible UI.

FigOps rules:

- Use "Map" for the workflow stage even if the internal slice remains `implementation-intake`.
- Use "Compare build source" for the optional build-source comparison action inside Map.
- Use "Pending Sync" in the UI even if the internal model is an outbox.
- Use "Handoff Package" in the UI even if the internal model is an artifact bundle.
- Use "Handoff Status" in the UI even if the domain supports lifecycle states.

### Recognition Over Recall

Designers should not have to remember provider IDs, token names, branch formats, or workflow order across panels.

FigOps rules:

- Keep the guided workflow visible: Overview, Connect, Link, Prepare, Map, Generate, Sync, Verify, Status.
- Use visible labels, examples, placeholders, and provider-specific diagnostics.
- Show token swatches next to token names.
- Use grouped differences and status badges instead of raw JSON or unstructured logs.

### Progressive Disclosure

The default panel should expose the next useful move, not every capability. Advanced details should stay reachable without taking over the page.

FigOps rules:

- Use details/disclosure for delivery mechanics, raw payloads, advanced provider metadata, and diagnostics.
- Keep first-view panels compact: one heading, one short status summary, one primary next action.
- Prefer setup wizard steps for enterprise provider setup.
- Keep long acceptance criteria and large lists progressively rendered.

### Error Prevention And Recovery

The plugin should prevent high-cost mistakes first, then make recovery explicit.

FigOps rules:

- Validate provider credentials, base URLs, manifest-domain requirements, and component-map JSON before saving.
- Sanitize rich text and provider URLs before rendering.
- Never show raw tokens, provider stack traces, or unredacted payloads.
- Use "Retry", "Discard", "Copy diagnostics", and "Open plugin to sync" as recoverable actions.
- Explain errors with problem plus fix: "GitHub Enterprise is configured for this host, but the manifest does not allow it. Add the host to `networkAccess.allowedDomains` before importing the manifest."

### Fitts's Law And Motor Effort

Common actions should be easy to hit, near their context, and not shift around.

FigOps rules:

- Keep icon buttons stable in size.
- Use full-width or clearly grouped controls for repeated workflow actions.
- Place retry/discard beside the failed item.
- Avoid layout shift when loading, hovering, or expanding lists.
- On compact panels, avoid tiny text-only targets for high-frequency actions.

### Hick/Hyman Decision Cost

Choice time increases with the number and complexity of choices. Enterprise platform support can easily overwhelm users.

FigOps rules:

- Split provider setup into issue tracker, source control, and documentation targets.
- Use progressive diagnostic steps instead of one enormous settings form.
- Filter provider choices with examples and capability labels.
- Put rare provider-specific fields behind the selected provider section.

### Cognitive Load

Complex handoff work already carries high intrinsic load. FigOps should reduce extraneous load.

FigOps rules:

- Keep panel copy short and scannable.
- Do not repeat the same concept under multiple labels.
- Avoid making users remember whether "queued write", "outbox", and "sync" mean the same thing.
- Use defaults, examples, and read models.
- Collapse low-frequency technical details.

## Accessibility Rules

Accessibility should be treated as a set of dimensions, not a single checklist item.

### Perceivable

- Use Figma theme tokens for text, background, border, and icon colors.
- Do not rely on color alone for status; pair color with text, icon, or shape.
- Check text contrast and non-text contrast for badges, focus rings, dividers, meters, and token-state indicators.
- Token swatches need adjacent text labels because color alone is not enough.
- Long acceptance criteria should remain readable when zoomed or reflowed.

### Operable

- Use WAI-ARIA APG patterns for tabs, dialogs, disclosures, listboxes, tables, and status regions.
- Prefer native HTML controls before custom ARIA.
- Every interactive icon-only control needs an accessible name and tooltip/title.
- Keyboard focus must be visible, sequential, and not trapped.
- Pointer targets should follow WCAG 2.2 target-size guidance as much as compact plugin panels allow.
- Drag interactions, such as the ghost overlay, need keyboard alternatives.
- Loading states should prevent duplicate actions without removing the user's current context.

### Understandable

- Labels must be visible for form fields; placeholder text is not a label.
- Errors should identify the problem and suggest a fix.
- Avoid jargon, idioms, and claims like "easy" or "simple".
- Keep help in context. Do not send users to another document when the fix can be stated in the panel.
- Use consistent names for the same thing across tabs, diagnostics, and history.

### Robust

- Every visible status that changes after a user action needs a semantic status or live-region path.
- Bridge errors must serialize to safe envelopes before crossing into React UI.
- Rich text, provider links, and diagnostics must be sanitized before rendering.
- Automated `jest-axe` checks are a floor, not a substitute for keyboard and screen-reader smoke checks.

### Cognitive Accessibility

- Use short, literal sentences and scannable headings.
- Keep the primary path obvious and defer advanced controls.
- Avoid requiring users to remember data from another tab.
- Prefer examples and previews over abstract configuration.
- Use calm recovery language and avoid blame.

### Motion And Sensory Accessibility

- Avoid decorative animation in plugin panels.
- If motion is added for loading, transitions, or Visual QA, support reduced-motion preferences.
- Do not use flashing or rapid visual changes.
- Keep ghost-overlay interactions controllable and reversible.

### Internationalization And Localization

- Avoid idioms, metaphors, and culturally specific jokes in operational UI.
- Use sentence case and concise labels that can expand when translated.
- Do not embed grammar-sensitive values into hard-coded strings when structured formatting is possible.
- Dates, times, and counts should be localizable once the product moves beyond pilot usage.


## Product Language Rules

Use literal, present-tense, action-oriented language.

- Buttons use imperative verbs: Connect, Save, Retry, Discard, Copy, Compare, Generate, Sync.
- Empty states say what is missing and what to do next.
- Avoid "easy", "simple", or "just"; those words can make a difficult workflow feel like the user's fault.
- Avoid idioms and metaphors in operational UI; they are harder to translate and can be confusing.
- Use sentence case for headings and labels unless existing component conventions require title case.
- Use designer-facing terms in visible UI and engineering terms in code only where they are architecturally meaningful.
- Use "you" sparingly for direct guidance. Avoid "we" unless an actual person/team will act.
- Prefer specific labels over vague ones: "Run diagnostics" beats "Check"; "Build source" beats "Input".

## Common Platform Vocabulary

Use the vocabulary that Figma and the connected platforms already use when there is a clear shared term. When providers disagree, use the broad neutral term in the default UI and show the provider-specific term in context.

### Figma terms

Prefer Figma canvas and design-system terms when the user is working with the current file: current selection, frame, component, variant, variable, mode, auto layout, Dev Mode, plugin, relaunch, and codegen.

### Tracking terms

Prefer broad task-tracking language for cross-provider UI: task, work item / issue, status, comment, acceptance criteria, description, sprint / iteration, coverage, and handoff status. Provider-specific labels are allowed when the selected provider makes them clearer, such as Azure DevOps work item, Jira issue, GitHub issue, or Linear issue.

### Source-control terms

Prefer terms that source-control tools share: repository, branch, commit, pull request / merge request, reviewer, check, status, and merged. Show provider-specific terms in detail rows when needed, such as GitLab merge request or Azure DevOps pull request.

| Concept | Default FigOps UI Term | Provider-Specific Terms Allowed | Why |
| --- | --- | --- | --- |
| Canvas object | Current selection | Frame, component, variant, variable, mode | Starts from Figma's mental model before provider data. |
| Tracked requirement | Task | Work item / issue, card, story | Short enough for tabs while still mapping to provider records. |
| Provider record ID | Ticket ID / key | Work item ID, issue key, issue number | Avoids forcing one provider's record model on all others. |
| Requirement text | Acceptance criteria | Description, issue body, story details | Mirrors handoff language and provider field names. |
| Lifecycle | Status | State, workflow state, column | Status is common in design, tracking, and source-control surfaces. |
| Conversation | Comment | Note, update, activity | Comment is the most common cross-provider write action. |
| Agile grouping | Sprint / iteration | Cycle, milestone, board, section | Shows the common Agile concept while allowing provider vocabulary. |
| Source location | Repository | Project, repo | Repository is the clearest source-control noun. |
| Code line of work | Branch | Ref, head branch | Branch is shared by GitHub, GitLab, Bitbucket, and ADO Git. |
| Source change | Commit | Change, revision | Commit is common Git vocabulary. |
| Review artifact | Pull request / merge request | PR, MR, review | GitLab uses merge request; most other configured source tools use pull request. |
| Setup/auth state | Provider access | Credential, token, auth state | Keeps setup user-facing while allowing secure diagnostic detail. |
| Recovery/debug output | Safe diagnostics | Logs, debug payload | Names redaction and safety directly. |

## FigOps Vocabulary Ledger

| Use in UI | Avoid in UI | Why |
| --- | --- | --- |
| Start handoff | Handoff Home, Dashboard, Control Center | Starts from the workflow, not metrics theater. |
| Current selection | Active node object | Matches Figma canvas language. |
| Connect | Authenticate | Designers need the outcome; credentials are details. |
| Provider access | Auth state | Plain-language enterprise setup term. |
| Link | Bind work item | Matches the designer action without overloading the button label. |
| Prepare | Generate artifacts | Centers handoff readiness before output. |
| Map | Implementation Intake | Names the design-to-implementation mapping job, not the internal slice. |
| Compare build source | Raw implementation diff | Names the optional comparison action inside Map. |
| Generate | Export | Matches codegen tools while avoiding full app-builder overclaiming. |
| Sync | Outbox, queued writes | Names write replay, staged provider pushes, and recovery work. |
| Verify | Visual QA | Names the user decision rather than the technical QA module. |
| Status | Lifecycle state | Status is visible and actionable; lifecycle can stay domain-level. |
| Build source | Implementation source | Shorter and less architectural. |
| Component map suggestions | Workbench | Describes the actual output. |
| Handoff Package | Artifact Bundle | "Package" is still concrete but less engineering-heavy. |
| Advanced delivery details | Generation profile / delivery profile | Keeps mechanics accessible but secondary. |
| Pending Sync | Outbox, queued writes | Describes user-visible recovery work. |
| Needs attention | Failed, errored | Softer but still clear for recovery surfaces. |
| Last-known data | Cached data | Honest without making the user reason about caching. |
| Visual baseline | Screenshot record | Matches visual QA vocabulary. |
| Safe diagnostics | Debug payload | Sets expectation that secrets are redacted. |

## Panel Pattern Checklist

Use this before adding or revising a panel:

- The panel has one clear heading and one primary job.
- The panel answers where am I, how did I get here, what do I click next, and what does this do.
- The first visible content explains status or the next useful action.
- Empty states include the reason and next step.
- Advanced details are disclosed, not dumped.
- Repeated lists are bounded or virtualized.
- The layout works at compact, standard, and wide plugin sizes.
- Long names, URLs, diagnostics, and provider labels wrap or truncate cleanly.
- Async work has pending feedback and a live-region path.
- Errors say what happened and how to recover.
- Provider names and capability states are visible when they affect the user's action.
- UI copy uses the vocabulary ledger.
- Controls have stable dimensions, visible labels, and keyboard/focus behavior.
- Colors use Figma CSS variables unless the color is user/design data.
- Status is never conveyed by color alone.

## TDD Implications

UI tests should encode designer-facing behavior, not implementation jargon.

- Add tests for the exact visible terms when wording is part of UX: `Map`, `Generate`, `Sync`, `Verify`, `Status`, `Pending Sync`, `Handoff Package`, `Handoff Status`.
- Add tests or workflow-map assertions for the four orientation questions whenever a workflow screen is added or renamed.
- Add negative assertions for leaked internal terms where useful: no visible `Outbox`, no visible `Implementation Intake` tab.
- Keep accessibility tests for tabs, disclosures, live regions, and form labels.
- Keep visual-state regression tests for shell structure and selected workflow state.
- Browser smoke checks should cover the first-view home state, tab switching, and one recovery path.
- When a new feature adds advanced provider detail, first write a test proving the default panel is still scannable and the detail is disclosed on demand.
- Add responsive UI tests for compact, standard, and wide plugin sizes when panel structure changes.
- Add accessibility tests for keyboard navigation, live-region updates, visible labels, focus behavior, target stability, and color-independent statuses.
- Add handoff-responsiveness tests when a feature touches breakpoints, variable modes, resizing metadata, layout direction, or generated layout code.

## Source Map

| Topic | Sources |
| --- | --- |
| Figma plugin theming | [Figma CSS variables and theming](https://developers.figma.com/docs/plugins/css-variables/) |
| Figma plugin constraints | [Figma plugin intro](https://developers.figma.com/docs/plugins), [plugin manifest and network access](https://developers.figma.com/docs/plugins/manifest/), [plugin parameters](https://developers.figma.com/docs/plugins/plugin-parameters/) |
| Figma responsive design signals | [Figma auto layout overview](https://www.figma.com/blog/announcing-auto-layout/), [Figma responsive constraints](https://www.figma.com/blog/creating-responsive-layout-templates-in-figma/), [Figma variable modes](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables) |
| Figma design-system signals | [Figma typography systems](https://www.figma.com/best-practices/typography-systems-in-figma/), [Figma variants](https://www.figma.com/best-practices/creating-and-organizing-variants/), [Figma plugin variables API](https://developers.figma.com/docs/plugins/working-with-variables/) |
| Accessibility patterns | [WAI-ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/), [WCAG 2.2 Understanding docs](https://www.w3.org/WAI/WCAG22/Understanding/) |
| Accessibility criteria | [WCAG 2.2 Recommendation](https://www.w3.org/TR/wcag/), [WAI-ARIA tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/), [GOV.UK accessibility testing](https://www.gov.uk/service-manual/technology/testing-for-accessibility), [Apple accessibility guidance](https://developer.apple.com/design/human-interface-guidelines/accessibility) |
| Usability heuristics | [Nielsen Norman Group: 10 usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) |
| Product writing | [Material Design writing](https://m1.material.io/style/writing.html), [Atlassian empty-state guidance](https://atlassian.design/foundations/content/designing-messages/empty-state), [Atlassian inclusive writing](https://atlassian.design/foundations/content/inclusive-writing), [GOV.UK error message guidance](https://design-system.service.gov.uk/components/error-message/) |
| Settings and forms | [Material settings pattern](https://m1.material.io/patterns/settings.html), [GOV.UK labels and form components](https://design-system.service.gov.uk/components/), [GOV.UK checkboxes guidance](https://design-system.service.gov.uk/components/checkboxes/) |
| Empty states | [Atlassian empty-state guidance](https://atlassian.design/foundations/content/designing-messages/empty-state), [Carbon empty states](https://carbondesignsystem.com/patterns/empty-states-pattern/) |
| Data visualization and status | [Atlassian data visualization color](https://atlassian.design/foundations/color/data-visualization-color/), [Carbon accessibility color guidance](https://v10.carbondesignsystem.com/guidelines/accessibility/color), [Carbon simple charts](https://carbondesignsystem.com/data-visualization/simple-charts/) |
| Trust and privacy | [NIST Privacy Framework](https://www.nist.gov/privacy-framework/privacy-framework), [W3C Privacy Principles](https://www.w3.org/TR/privacy-principles/), [OWASP improper error handling](https://owasp.org/www-community/Improper_Error_Handling) |
| Ethical design and deceptive patterns | [FTC dark patterns report](https://www.ftc.gov/reports/bringing-dark-patterns-light), [OECD dark commercial patterns](https://www.oecd.org/en/topics/dark-commercial-patterns.html), [W3C Privacy Principles](https://www.w3.org/TR/privacy-principles/) |
| Perceived performance | [NN/g response-time limits](https://www.nngroup.com/articles/response-times-3-important-limits/), FigOps p50/p95/p99 performance reports |
| Research validation | [NN/g user research methods PDF](https://media.nngroup.com/media/articles/attachments/User_Research_Methods_A4-compressed.pdf), [GOV.UK accessibility testing](https://www.gov.uk/service-manual/technology/testing-for-accessibility) |
| Product strategy evidence | [Lenny's Newsletter: What working at Figma taught me about customer obsession](https://www.lennysnewsletter.com/p/what-working-at-figma-taught-me-about), [Lenny's Newsletter: From Figma to Claude Code and back](https://www.lennysnewsletter.com/p/from-figma-to-claude-code-and-back), [Lenny's Newsletter: The PM Design Partnership](https://www.lennysnewsletter.com/p/design-product-management-partnership), [Lenny's Newsletter: Introducing Core 4](https://www.lennysnewsletter.com/p/introducing-core-4-the-best-way-to), [Lenny's Newsletter: The internal AI tool that's transforming how Stripe designs products](https://www.lennysnewsletter.com/p/the-internal-ai-tool-thats-transforming), [Lenny's Podcast: Mastering onboarding](https://www.lennysnewsletter.com/p/mastering-onboarding-lauryn-isford), [Lenny's Newsletter: Layering sales onto a bottom-up self-serve product](https://www.lennysnewsletter.com/p/sales-bottom-up), [Lenny's Newsletter: What is a good activation rate](https://www.lennysnewsletter.com/p/what-is-a-good-activation-rate), [Lenny's Newsletter: How Figma builds product](https://www.lennysnewsletter.com/p/how-figma-builds-product), [Lenny's Newsletter: Picking a wedge](https://www.lennysnewsletter.com/p/wedge), [Lenny's Newsletter: Five steps to starting your PLG motion](https://www.lennysnewsletter.com/p/five-steps-to-starting-your-plg-motion), [Lenny's Newsletter: How to validate your B2B startup idea](https://www.lennysnewsletter.com/p/how-to-validate-your-b2b-startup) |
| Platform vocabulary | [Figma variables](https://help.figma.com/hc/en-us/articles/15339657135383-Guide-to-variables-in-Figma), [Figma components and variants](https://www.figma.com/best-practices/creating-and-organizing-variants/), [Azure DevOps work items](https://learn.microsoft.com/en-us/azure/devops/boards/work-items/about-work-items?view=azure-devops), [Jira issues](https://support.atlassian.com/jira-software-cloud/docs/what-is-an-issue/), [GitHub issues](https://docs.github.com/en/issues/tracking-your-work-with-issues/about-issues) |
| Source-control vocabulary | [GitHub pull requests](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/about-pull-requests), [GitHub branches and Git basics](https://docs.github.com/en/get-started/using-git/about-git), [GitLab merge requests](https://docs.gitlab.com/user/project/merge_requests/), [Azure DevOps pull requests](https://learn.microsoft.com/en-us/azure/devops/repos/git/about-pull-requests?view=azure-devops) |
| Motor effort | [Fitts 1954 paper mirror](https://www2.psychology.uiowa.edu/faculty/mordkoff/infoproc/pdfs/Fitts%201954.pdf), [Fitts's Law review in PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC3250970/) |
| Decision cost | [Memory-based model of Hick's Law](https://pmc.ncbi.nlm.nih.gov/articles/PMC3031137/) |
| Working memory | [Miller 1956 record, Max Planck Institute](https://www.mpi.nl/publications/item2364276/magical-number-seven-plus-or-minus-two-some-limits-our-capacity-processing) |
| Cognitive load | [Cognitive Load Theory review](https://link.springer.com/article/10.1007/s10648-010-9145-4) |

## Current FigOps Decisions Backed By This Knowledge Base

- `Pending Sync` replaces visible `Outbox` or `queued writes`.
- `Map` replaces the visible `Implementation Intake` workflow label.
- `Compare build source` remains the visible action for comparing pasted or loaded implementation source.
- Token references include swatches so designers can recognize design data visually.
- Handoff delivery mechanics live under `Advanced delivery details`.
- The app shell starts at `Start handoff` with one guided workflow navigation surface and one contextual primary action.
- Provider setup uses wizard steps, examples, diagnostics, and capability matrices.
- Settings header keeps credential clearing only; setup Save and Run diagnostics stay in the setup wizard to avoid duplicated setup CTAs.
- Last-known provider data is labeled as stale instead of appearing fresh.
- Product-strategy sources can support designer-native workflow hypotheses, but Figma/API/runtime/security implementation still follows primary docs and checked-in evidence.
