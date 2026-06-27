# FigOps UI/UX Grading Rubric

This rubric turns FigOps UI review into a TDD loop. A 5/5 is the target score, not a release claim. Release readiness still requires the relevant automated tests, manual Figma runtime evidence, provider evidence when provider behavior is claimed, and current release-governance signoff.

Source basis: `docs/designer-hci-knowledge-base.md`, `docs/testing-governance.md`, `src/app/workflows/WorkflowMap.ts`, workflow UI tests, and browser/E2E evidence.

## TDD Use

1. **Red:** Pick one surface and one dimension, then add or activate the smallest failing test that proves why the current UI is below 5/5.
2. **Green:** Change the UI, copy, state handling, or interaction model just enough to satisfy the failing behavior.
3. **Refactor:** Simplify layout, wording, and shared components while keeping the test green.
4. **Verify:** Run the focused UI/docs lane first, then the broader lane implied by the touched surface. Add manual Figma/runtime evidence when automation cannot prove the criterion.

## Score Scale

| Score | Meaning |
| --- | --- |
| 1/5 | Blocks or misleads the user; core task cannot be completed safely. |
| 2/5 | Task is possible only with guesswork, excessive reading, or fragile recovery. |
| 3/5 | Task works, but friction, ambiguity, or missing states are visible. |
| 4/5 | Task is clear and reliable with minor polish, copy, or edge-state gaps. |
| 5/5 | Task is obvious, efficient, accessible, recoverable, and evidenced for the intended FigOps workflow. |

## Plain-Language Rule Map

Good FigOps UI should make the user think: "I know what this does, I know where to go next, and I'm not afraid of messing up."

Do not score these as separate dimensions. Use them as a quick review map that points to the formal rubric dimensions below, so the same issue is not double-counted.

| Grouped rule | Plain-language rules covered | Score under | Tension guard |
| --- | --- | --- | --- |
| Clarity of next action | Make the main action obvious; Use visual hierarchy; Reduce clutter | Usability; Visual hierarchy; Copy clarity | Keep one primary action, but do not hide required status or recovery. |
| Predictable patterns | Keep it consistent; Use familiar patterns | Consistency; Information architecture | Prefer a universal convention when local consistency conflicts with user expectation. |
| Visible feedback | Give feedback; Show system status | Feedback and status; Performance and perceived speed | Show meaningful state without adding duplicate banners or noisy chrome. |
| Safe recovery | Prevent mistakes; Make errors easy to fix | Error prevention and recovery | Use confirmations for risky or destructive actions, not routine work. |
| Accessible reach | Support accessibility; Work across screen sizes; Work without perfect vision, motor control, or a mouse | Accessibility; Responsiveness | Compact density cannot remove labels, keyboard paths, readable contrast, or reachable controls. |
| Efficient flow | Design for speed; Save preferences; Remove unnecessary steps | Efficiency; Performance and perceived speed | Speed must not bypass validation, redaction, or review states. |
| Real-user validation | Test with real users; Test with someone who did not design it | Outcome fit; Learnability | Automation can prove the floor, but comprehension claims need user evidence. |

Plain-language checklist:

1. Can a new user understand what to do in a few seconds?
2. Is the most important action visually clear?
3. Are labels simple and specific?
4. Is the layout consistent?
5. Are mistakes hard to make and easy to fix?
6. Does it work well on different screen sizes?
7. Can someone use it without perfect vision, perfect motor control, or a mouse?
8. Has it been tested by someone who did not design it?

## Tension Rules

- Status beats decluttering when the state affects trust or safety.
- Speed must not bypass validation, redaction, or review states.
- One primary action can coexist with visible recovery actions.
- Universal conventions beat local consistency when they conflict.
- Automation is the floor; real-user evidence is still required for comprehension claims.

## Dimensions

| Dimension | 5/5 acceptance | Automated evidence | Manual evidence |
| --- | --- | --- | --- |
| Usability | The primary job and next action are obvious without reading explanatory copy. | Workflow shell, panel, and browser E2E tests. | Designer walkthrough of the target task. |
| Learnability | A first-time user can tell where they are, why they are there, and what to do next. | Workflow map screen-question tests and visible label assertions. | First-run walkthrough with no implementation briefing. |
| Efficiency | Common paths use one contextual primary action, compact scan paths, and secondary mechanics behind disclosure. | UI regression tests for duplicated CTAs, disclosure behavior, and compact layout. | Timed task walkthrough for connect, link, prepare, generate, sync, verify. |
| Accessibility | Controls are labeled, keyboard reachable, focus-visible, status-aware, and not color-only. | jsx-a11y, jest-axe where practical, UI keyboard/status tests. | Keyboard-only and assistive-technology spot checks. |
| Information architecture | The guided path remains Overview, Connect, Link, Prepare, Map, Generate, Sync, Verify, Status, with clear exits. | Workflow map tests and E2E navigation tests. | Designer and PM walkthrough of the full handoff loop. |
| Visual hierarchy | The view presents one dominant task, clear status, stable spacing, and scannable grouped details. | Visual-state and designer-polish tests. | Screenshot review across compact and default plugin sizes. |
| Copy clarity | Visible text is short, designer-facing, literal, and free of internal architecture jargon. | Copy assertions in UI and workflow alignment tests. | UX writing review against observed user language. |
| Consistency | Shared buttons, tabs, badges, disclosures, forms, and empty states behave the same across views. | Shared component and panel tests. | Cross-view interaction review. |
| Feedback and status | Pending, success, failure, stale, degraded, and queued states are visible and support-safe. | Async guard, outbox, diagnostics, and panel state tests. | Manual retry/failure walkthrough with safe diagnostics copied. |
| Error prevention and recovery | Risky writes validate first, never leak secrets, and offer retry, discard, or safe fallback. | Security/redaction, trusted URL, outbox, and provider error tests. | Provider-sandbox or simulated failure review when provider claims are made. |
| Responsiveness | The plugin remains usable at compact and desktop-like widths with no horizontal overflow. | Browser E2E snapshots and overflow checks. | Manual Figma Desktop and Figma Web resize pass. |
| Performance and perceived speed | Core flows avoid unnecessary waits and show useful progress for async work. | UI behavior tests plus performance lane when hot paths change. | Manual slow-network or mocked-delay walkthrough for provider-backed flows. |
| Visual polish | Alignment, density, type scale, spacing, and color contrast look deliberate, not noisy. | Visual-state regression and designer-polish tests. | Screenshot review by at least one design-minded reviewer. |
| Outcome fit | The surface advances designer-to-dev handoff instead of exposing implementation mechanics as the main value. | Product activation, workflow map, and panel behavior tests. | Pilot-task observation for the target role. |

## Workflow View Scorecards

Every workflow view starts with Target: 5/5 across all dimensions. A failed dimension should create a new red test before UI changes.

| View | Panel | Job to grade | Target | Automated evidence | Manual evidence | First red test when below 5/5 |
| --- | --- | --- | --- | --- | --- | --- |
| Overview | Overview | Orient the user around the selected frame, linked task, and pending sync state. | Target: 5/5 | `tests/ui/workflow-shell.test.tsx`; `tests/app/workflow-map.test.ts` | Figma runtime smoke with no selection, selected frame, linked task, and pending sync. | Add a workflow shell test for unclear next action, overflow, or noisy details. |
| Connect | Connect | Use a guided setup wizard to configure provider access, run diagnostics, and save local settings safely. | Target: 5/5 | `tests/ui/settings-workflow-configuration.test.tsx`; `tests/settings-management/connection-diagnostics.test.ts` | Manual setup walkthrough with valid, invalid, and manifest-blocked provider settings. | Add a settings workflow test for duplicated CTAs, unclear diagnostics, or unsafe credential copy. |
| Link | Link | Link the canvas to task context, read acceptance criteria, and push safe task updates. | Target: 5/5 | `tests/task-management/task-management-core.test.ts`; `tests/ui/task-panel-doctrine-pass.test.tsx` | Manual task-link walkthrough with last-known data and queued write recovery. | Add a task panel test for missing acceptance criteria, unsafe write feedback, or ambiguous task state. |
| Prepare | Prepare | Review selected-frame readiness, tokens, and component-map inputs before output. | Target: 5/5 | `tests/code-generation/code-generation.test.ts`; `tests/ui/codegen-progressive-disclosure.test.tsx` | Manual selected-frame readiness walkthrough with valid frame, no frame, and token warnings. | Add a codegen disclosure test for buried readiness warnings or unclear analysis action. |
| Map | Map | Review component-map suggestions, implementation references, and design-to-code differences before generation. | Target: 5/5 | `tests/implementation-intake/implementation-intake.test.ts`; `tests/ui/competitive-productization.test.tsx` | Manual mapping walkthrough with source parse failure and approved component-map suggestions. | Add an implementation-intake UI test for unclear difference grouping or missing map confidence. |
| Generate | Generate | Create a design-system-backed, reviewable handoff package from the approved map so the team can inspect demos before memos. | Target: 5/5 | `tests/code-generation/code-generation.test.ts`; `tests/ui/codegen-progressive-disclosure.test.tsx` | Manual generation walkthrough for selected frame, target framework, copy, and failed generation. | Add a codegen UI test for non-reviewable output, hidden framework choice, or weak copy feedback. |
| Sync | Sync | Publish handoff documentation, retry Pending Sync items, or stage updates without losing local work. | Target: 5/5 | `tests/ui/workflow-shell.test.tsx`; `tests/documentation-management/documentation-management.test.tsx`; `tests/task-management/outbox-application.test.ts` | Manual Pending Sync retry/discard walkthrough and documentation publish review. | Add an outbox or docs UI test for invisible queued work, unsafe diagnostics, or destructive ambiguity. |
| Verify | Verify | Load the live build, capture build comparison reviewable evidence, and record QA decisions safely. | Target: 5/5 | `tests/visual-qa/visual-qa.test.ts`; `tests/ui/async-action-guards.test.tsx` | Manual staging-preview walkthrough with allowed URL, blocked URL, overlay adjustment, and queued QA write. | Add a visual QA test for blocked iframe recovery, keyboard overlay control, or unclear QA decision state. |
| Status | Status | Review the linked work item, source-control feed, handoff status, provider scope, known limitations, and sales-assisted enterprise readiness. | Target: 5/5 | `tests/task-management/task-management-core.test.ts`; `tests/ui/task-panel-doctrine-pass.test.tsx` | Manual status walkthrough with degraded provider health and last-known source-control data. | Add a task/status UI test for missing degraded state, hidden limitations, or ambiguous handoff status. |

## Shared Surface Scorecards

Shared surfaces also start with Target: 5/5 because a weak shared pattern lowers every view that uses it.

| Shared surface | Used by | Target | 5/5 acceptance | Automated evidence | Manual evidence | First red test when below 5/5 |
| --- | --- | --- | --- | --- | --- | --- |
| App shell | All views | Target: 5/5 | Topbar, resize, app region, and page density stay quiet, stable, and task-focused. | `tests/ui/workflow-shell.test.tsx`; `tests/e2e/plugin-ui.e2e.ts`; `tests/e2e/workflow-map.e2e.ts` | Figma Desktop and Web smoke at compact/default sizes. | Add a shell or E2E overflow test for clipped text, noisy chrome, or layout shift. |
| Workflow navigation | All workflow views | Target: 5/5 | Current step, progress, next/back actions, and details disclosure make orientation obvious without verbosity. | `tests/ui/workflow-map-ui-alignment.test.tsx`; `tests/ui/workflow-shell.test.tsx` | Manual full-path walkthrough from Overview to Status and back to Overview. | Add a navigation test for missing current-step context, duplicated actions, or excessive visible guidance. |
| Pending Sync drawer | Overview, Link, Sync, Verify, Status | Target: 5/5 | Queued work is visible, retryable, discardable, redacted, and recoverable. | `tests/task-management/outbox-application.test.ts`; `tests/ui/workflow-shell.test.tsx`; `tests/ui/async-action-guards.test.tsx` | Manual failed-write walkthrough with copied safe diagnostics. | Add an outbox UI test for hidden queued writes, unsafe payloads, or missing recovery actions. |
| Async feedback | Provider reads, provider writes, diagnostics, generation, visual QA | Target: 5/5 | Pending, success, failure, disabled, and recovery states are explicit and do not rely on color alone. | `tests/ui/async-action-guards.test.tsx`; `tests/ui/panels.test.tsx` | Manual slow/failure walkthrough for one provider-backed and one local action. | Add an async guard test for double-submit, unlabeled status, or missing failure recovery. |
| Forms and progressive details | Connect, Link, Prepare, Map, Generate, Verify | Target: 5/5 | Required fields, validation, examples, advanced details, and destructive actions are sequenced by user need. | `tests/ui/settings-progressive-disclosure.test.tsx`; `tests/ui/codegen-progressive-disclosure.test.tsx`; `tests/ui/panels.test.tsx` | Manual form walkthrough with invalid data, advanced details collapsed, and recovery actions. | Add a form/disclosure test for always-visible enterprise mechanics, unclear labels, or unsafe save behavior. |
| Status badges, meters, and tables | Overview, Connect, Link, Sync, Status | Target: 5/5 | Status is readable, text-backed, color-safe, and stable across empty, degraded, stale, and loaded states. | `tests/ui/visual-state-regression.test.tsx`; `tests/ui/designer-polish.test.tsx`; `tests/ui/panels.test.tsx` | Screenshot review across empty, loaded, degraded, and compact states. | Add a visual/state test for color-only status, unstable columns, or unclear empty states. |
| Provider content and rich text | Link, Sync, Status, diagnostics | Target: 5/5 | Provider payloads are sanitized, bounded, redacted, and converted into designer-readable summaries. | Security/redaction tests; provider DTO tests; `tests/ui/task-panel-doctrine-pass.test.tsx` | Provider-sandbox review only when claiming provider-specific rendering. | Add a security/UI test for unsafe HTML, leaked tokens, raw stack traces, or unbounded content. |

## Fix-Until-5 Workflow

Use this loop for each view or shared surface:

1. Score the current surface against every dimension.
2. Pick the lowest dimension with the highest workflow risk.
3. Write the smallest failing test that captures the 5/5 gap.
4. Make the smallest UI or state change that passes.
5. Re-score only after the evidence passes.
6. Repeat until every dimension is 5/5 or the remaining gap is explicitly marked as manual/backend/provider evidence required.

Do not mark a surface 5/5 when the only evidence is intent. The score needs deterministic tests where possible, and named manual evidence where the behavior depends on Figma runtime, provider credentials, assistive technology, or human comprehension.
