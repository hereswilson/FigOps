# FigOps Workflow Map

The workflow map is the auditable product graph for the plugin UI. It keeps the visible shell, next actions, provider dependencies, error recovery, and test evidence in one declarative model at `src/app/workflows/WorkflowMap.ts`.

## Primary Workflow

| Step | User Goal | Main Risks Audited |
| --- | --- | --- |
| Overview | Understand current selection, linked task, and pending sync state. | dead-end flows, hidden pending work, unclear next action |
| Connect | Configure provider access and validate capabilities. | provider capabilities, manifest-domain failures, token-scope ambiguity |
| Link | Link the selected frame to task context and read acceptance criteria. | missing provider capabilities, unsafe write actions, stale task/source-control state |
| Prepare | Scan selection, token, and handoff readiness before mapping or generation. | invalid selection snapshots, unsupported framework targets, hidden component-map assumptions |
| Map | Map design components, tokens, and stories to implementation references. | unreviewed mapping changes, parser failures, buried difference groups |
| Generate | Generate target-framework snippets and handoff artifacts. | stale settings, unsupported compilers, copying incomplete output |
| Sync | Review diffs, stage writes, and replay queued provider work. | lost local writes, unsafe retries, hidden provider failures |
| Verify | Load the build, align the ghost overlay, and record QA decisions. | blocked iframe/CSP, unsafe staging URLs, provider comment-write failures |
| Status | Review task, branch, commit, PR, provider health, and handoff status. | stale status, unclear source-control state, degraded capabilities |

Sync is a first-class workflow step. The Pending Sync drawer remains the concrete queue-recovery UI, but the audited product model treats sync and replay as part of the main workflow.

## Audit Rules

`src/app/workflows/WorkflowAudit.ts` checks the map for product anti-patterns:

- Every workflow needs a primary goal, entry condition, primary action, success state, error state, exit transition, market evidence, and test evidence.
- Exit transitions must target a real workflow.
- Provider-dependent actions must declare required provider capabilities.
- Write actions must model pending, success, failure, and recovery states.
- Backend-required actions must be explicitly marked backend-assisted so plugin-only UI does not overclaim.
- Error states must include at least one recovery action.
- Workflow IDs and action IDs must stay unique.
- Market evidence must point to comparable platform/tool behavior documented in `docs/workflows/market-backed-workflow.md`.
- Every workflow screen must explicitly answer the four orientation questions below.

These rules are intentionally product-facing. They are not a replacement for UI tests, provider tests, security tests, or manual Figma verification. They make workflow assumptions visible enough to test and review.

## TDD Usage

When adding or changing a workflow:

1. Add or update a failing test in `tests/app/workflow-map.test.ts`.
2. Add or update UI alignment coverage in `tests/ui/workflow-map-ui-alignment.test.tsx` when visible shell behavior changes.
3. Update `WorkflowMap.ts` only after the red test describes the intended behavior.
4. Keep `WorkflowNavigation.ts` derived from the map so shell labels and next actions cannot drift.
5. Add concrete market and test evidence for any new workflow step.

## Product Activation Path

`productActivationPath` in `src/app/workflows/WorkflowMap.ts` is the code-owned
version of the first useful activation path described in
`docs/product-activation-pilot-success.md`. Each milestone must point to a real
workflow, a real workflow `actionId`, a real `successStateId`, and source
references. It must also describe the `valueSignal`, `evidenceRequired`, and
`releaseRule` so pilot reviewers know why the milestone matters, what proves it,
and when it can be claimed. The action does not have to be the stage's primary
CTA because one stage can contribute more than one activation milestone, but it
must remain truthful about the work being proven.

Activation milestones are plugin-local unless explicitly deferred. If a future
milestone needs OAuth custody, scheduled sync, webhook handling, shared tenant
state, or another backend-only capability, the action must be marked
backend-assisted and the release claim must stay deferred until backend evidence
exists.

## Screen Orientation Questions

Every workflow screen must answer these questions in `WorkflowMap.ts` through `screenQuestions`:

| Question | Requirement |
| --- | --- |
| Where am I? | Name the current workflow stage in user-facing language. |
| How did I get here? | Explain the normal entry path or trigger for the current stage. |
| What do I click next? | Name the primary CTA or the contextual recovery action. |
| What does this do? | Explain the consequence of the screen/action without implementation jargon. |

These answers are used as product requirements for the visible UI. The current implementation may render them as headings, helper text, CTAs, disabled-state explanations, menus, or panel summaries, but each screen must make the answers discoverable without forcing the user to infer them.

## Market-Backed UI Rule

The workflow follows the product research summarized in `docs/workflows/market-backed-workflow.md`:

- one global workflow navigation surface,
- one contextual primary action per stage,
- every screen answers where am I, how did I get here, what do I click next, and what does this do,
- short designer-facing stage labels,
- setup separate from work,
- generation separate from readiness,
- sync separate from status review.

The workflow also carries the product strategy evidence from
`docs/product-activation-pilot-success.md`: Connect is modeled as a guided setup
wizard with support-safe diagnostics and manifest-domain review cues; Generate
must produce a design-system-backed reviewable handoff package; Verify must
produce build comparison reviewable evidence and a QA decision; Status must keep
provider scope, known limitations, and sales-assisted enterprise readiness
visible before broader release or customer-success claims.

## Backend-Assisted Boundaries

Backend-assisted actions are allowed in the map, but they must be marked explicitly. Examples include OAuth token custody, scheduled sync, webhooks, hosted tenant audit, and provider operations that require secrets or durable background work.

Plugin-local actions should stay honest about Figma constraints: the plugin runs when the user opens it, network access is manifest-gated, and `figma.clientStorage` is local to the user machine.
