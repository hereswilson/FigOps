# Product Activation And Pilot Success

This ledger turns product activation and enterprise pilot success into evidence-backed gates. It is intentionally not an analytics implementation plan. FigOps can run without a backend, so the current proof is workflow evidence, manual pilot observation, and release/readiness gates. Backend analytics, telemetry, tenant reporting, and A/B tests stay deferred until the backend capability exists and is explicitly enabled.

## Source Basis

External product sources used for this increment:

- Lenny's Newsletter activation-rate guidance: https://www.lennysnewsletter.com/p/what-is-a-good-activation-rate
- Lenny's Newsletter multi-player B2B activation guidance: https://www.lennysnewsletter.com/p/how-to-determine-your-activation
- Lenny's Newsletter PLG onboarding guidance: https://www.lennysnewsletter.com/p/five-steps-to-starting-your-plg-motion
- Lenny's Newsletter Linear B2B product-quality guidance: https://www.lennysnewsletter.com/p/linears-secret-to-building-beloved-b2b-products-nan-yu
- Lenny's Newsletter Figma product-process guidance: https://www.lennysnewsletter.com/p/how-figma-builds-product
- Lenny's Newsletter bidirectional design/code workflow discussion: https://www.lennysnewsletter.com/p/from-figma-to-claude-code-and-back
- Lenny's Newsletter B2B product-market-fit guidance: https://www.lennysnewsletter.com/p/finding-product-market-fit
- Lenny's Newsletter B2B growth guidance: https://www.lennysnewsletter.com/p/scaling-your-b2b-growth-engine
- Lenny's Newsletter UX research guidance: https://www.lennysnewsletter.com/p/the-ux-research-reckoning-is-here
- Lenny's Podcast bullseye-customer guidance: https://www.lennysnewsletter.com/p/finding-your-bullseye-customer-michael-margolis
- Lenny's Newsletter Stripe Protodash discussion: https://www.lennysnewsletter.com/p/the-internal-ai-tool-thats-transforming
- Lenny's Podcast Airtable onboarding discussion: https://www.lennysnewsletter.com/p/mastering-onboarding-lauryn-isford
- Lenny's Newsletter sales-assisted enterprise transition guidance: https://www.lennysnewsletter.com/p/sales-bottom-up

Checked-in FigOps sources used for this increment:

- `docs/designer-hci-knowledge-base.md`
- `docs/workflows/market-backed-workflow.md`
- `src/app/workflows/WorkflowMap.ts`
- `productActivationPath`
- `docs/figma-runtime-release-evidence.md`
- `docs/platform-readiness.md`
- `docs/provider-live-testing.md`
- `docs/testing-governance.md`

Interpretation for FigOps: activation should be a leading indicator that a real design-dev handoff loop is working, not sign-in, install, a settings save, or NPS. For this product, the first useful milestone is designer-visible value inside Figma: a real selected design is connected to a real work item and produces a reviewable handoff artifact.

## Productized Workflow Lessons

The Lenny/Figma material is useful because it points at workflow product quality, not implementation mechanics. The governing product heuristic is to show value earlier while keeping setup, evidence, and release claims honest. FigOps should use it this way:

- **Show value earlier:** activation should move the user quickly from current selection to linked requirement, visible acceptance criteria, and a first handoff artifact before advanced provider mechanics take over.
- **Treat activation as multi-player B2B activation:** FigOps should prove that designer, PM, developer, and QA context can stay connected through one handoff loop, not only that one user can save settings.
- **Use simpler onboarding UI/UX:** setup should remove distracting CTAs, reduce repeated buttons, and keep the next useful action visible instead of exposing every integration detail at once.
- **Keep showing value earlier:** first-run workflow should prioritize current selection, linked requirements, and a reviewable handoff package before optional automation or advanced configuration.
- **Avoid enterprise bloat:** enterprise capability should appear as diagnostics, permissions, provider scope, and safe evidence gates, not as always-visible configuration that slows the core handoff path.
  The working rule is to avoid enterprise bloat while still making enterprise risk visible.
- **Use the option space:** setup, mapping, generation, sync, and visual verification should expose clear alternatives and tradeoffs where the user has to decide, instead of hiding meaningful choices behind a generic action.
- **Preserve a bidirectional design-code loop:** FigOps should support design-to-code handoff, implementation comparison, designer-approved updates, and QA decisions as one loop rather than a one-way export.
- **Treat this as an enterprise pilot, not a broad self-serve launch:** self-serve activation still matters, but the first release claim should focus on a narrow design-system/product-design team with real Figma runtime evidence and credentialed provider evidence.
- **Use design partner evidence before broad claims:** the first product bar is one company to love FigOps, then a small set of design partner teams that can finish the workflow with real files, real provider constraints, and observable handoff value.
- **Keep one contextual primary action:** the UI should guide users through the next useful move for the current stage, while secondary details stay progressively disclosed.
- **Use design-system-backed prototypes as the model for handoff artifacts:** generated snippets, token summaries, Storybook/implementation references, and Visual QA evidence should be reviewable artifacts grounded in the team's design system, not generic export output.
- **Prefer demos before memos:** workflow evidence should move toward visible handoff packages, implementation previews, and build comparisons that a designer, PM, or developer can inspect together before production work is claimed done.
- **Treat setup as a guided setup wizard:** provider connection should sequence target choice, credential entry, diagnostics, permission/capability checks, and save/retry states instead of placing every enterprise option in one dense form.
- **Use sales-assisted enterprise readiness without overclaiming:** enterprise pilot readiness needs support-safe diagnostics, provider scope evidence, manifest-domain review, and known-limitations language before sales or customer-success workflows imply broad self-serve support.

## Bullseye Pilot User

The initial enterprise pilot should target design systems or product-design teams that:

- Work in Figma on production application screens.
- Use Azure DevOps, Jira, GitHub, GitLab, or another cataloged tracker/source-control pair.
- Need acceptance criteria, branch/PR status, code snippets, design tokens, and visual QA to stay close to the canvas.
- Can provide a customer-specific manifest domain list when enterprise/self-managed hosts are required.
- Can run manual Figma Desktop/Web import and credentialed provider sandbox checks before pilot readiness is claimed.

This keeps the pilot narrower than broad public SaaS and aligns with the current plugin-first product reality.

## Activation Path

The first useful FigOps activation is complete when one user can finish this path with real or sandboxed data:

1. **Connect provider**: choose issue tracker/source-control/documentation targets, add credentials or sandbox credentials, and run setup diagnostics.
2. **Link real work item**: connect the current Figma selection or frame to a real work item/issue.
3. **Read acceptance criteria**: view PM or product requirements from the linked item without leaving the plugin.
4. **Generate first handoff package**: produce a framework snippet, token/spec summary, or reviewable handoff package from the selected design.
5. **Review pending sync**: see whether comments, design-spec pushes, or handoff-status writes are synced, pending, retryable, or intentionally skipped.
6. **Verify build or record QA decision**: load/compare a build when available, capture a ghost overlay or mismatch, or record that QA evidence is deferred.

This is not sign-in. It is not NPS. It is not "settings saved." It is a leading indicator that the workflow is predictive of continued use because the designer has already received designer-visible value in the core handoff loop.

## Milestone Evidence Matrix

Each activation milestone must carry a value signal, evidence required, and release rule in `productActivationPath`. This table is the human release-review version of that code-owned model.

| Milestone | Value signal | Evidence required | Release rule |
| --- | --- | --- | --- |
| **Connect provider** | The user can see whether provider access is usable, degraded, or blocked before investing in handoff work. | Settings diagnostics tests, manual pilot walkthrough, and credentialed provider sandbox when provider support is claimed. | Pilot claims require actionable diagnostics for the configured provider and manifest-domain review for the target host. |
| **Link real work item** | The selected Figma frame is tied to a real tracked requirement instead of an abstract local note. | Task linking tests, manual Figma runtime evidence with a selected frame, and manual pilot walkthrough. | Do not claim activation if the target Figma environment cannot link a real or sandboxed work item to the selected frame. |
| **Read acceptance criteria** | The designer can read PM/product requirements inside Figma without switching to the tracker. | Task read and acceptance-criteria tests, credentialed provider sandbox when provider read support is claimed, and manual pilot walkthrough. | Provider-specific release claims require fixture and sandbox evidence that acceptance criteria or equivalent requirement text renders safely. |
| **Generate first handoff package** | The selected design produces a reviewable handoff artifact a designer, PM, or developer can inspect. | Code generation tests, manual Figma runtime evidence for selected-node codegen, and manual pilot walkthrough. | Do not claim first-handoff activation until the package is generated from a real selected frame or explicitly scoped sandbox fixture. |
| **Review pending sync** | Failed or deferred writes are visible, recoverable, and safe instead of silently disappearing. | Outbox and pending-sync tests, manual pilot walkthrough, and credentialed provider sandbox for provider write claims. | Write-capable provider claims require retry/discard evidence and safe diagnostics before pilot promotion. |
| **Verify build or record QA decision** | The handoff loop ends with build comparison evidence, a visual mismatch, or an explicit QA deferral. | Visual QA tests, manual Figma runtime evidence for the target preview path, and manual pilot walkthrough. | Do not claim visual QA activation when CSP, manifest access, or staging evidence is pending for the target environment. |

The governing automated evidence for this matrix is `tests/app/workflow-map.test.ts`; manual and sandbox evidence remains governed by the release evidence ledger.

## Pilot Success Signals

| Signal | What It Proves | Evidence Lane | Release/Pilot Rule |
| --- | --- | --- | --- |
| Activation completion | A target user can finish the core handoff loop with real or sandboxed data. | `pnpm test:e2e`, workflow tests, manual Figma Desktop/Web import. | Do not call the pilot workflow ready until the manual runtime row is recorded for the target Figma environment. |
| Time to first handoff | The setup and handoff path is not too slow or confusing for first value. | UI/workflow tests, `pnpm test:performance`, moderated pilot observation. | Treat long setup time as product risk, not only performance risk. |
| Setup diagnostic resolution | Enterprise users can understand and fix token, base URL, manifest, provider, or permission failures. | `pnpm test:providers`, settings diagnostics tests, provider setup docs. | Provider-specific failures must show problem, likely cause, and next action. |
| Manual Figma runtime evidence | The plugin actually imports, opens, persists settings, handles selected nodes, and runs in real Figma. | `pnpm test:runtime`, `pnpm figma:preflight`, `docs/figma-runtime-release-evidence.md`, manual Figma Desktop/Web import. | Pending rows block release readiness; Desktop evidence cannot imply Web/published behavior. |
| Credentialed provider sandbox evidence | Tenant-specific auth, scopes, reads, and writes work for the provider tier being claimed. | `pnpm test:providers`, `test:provider-live:sandbox`, provider fixture tests. | Public canaries cannot prove tenant permissions, writes, or enterprise hosts. |
| CSAT | Pilot users can directly report whether the workflow was understandable and useful. | `pnpm test:governance`, manual pilot interview notes, or opt-in survey later. | Prefer CSAT or task-completion feedback for pilot learning; do not use NPS as proof of activation. |

## Designer Walkthrough Evidence

The `designer-walkthrough-review` manual evidence row can pass only after a
real or moderated walkthrough records evidence from a designer and, when the
pilot claim depends on cross-functional handoff quality, a developer and PM. The
review should use the activation path above and record:

- participant role and target workflow stage;
- Figma environment, file type, and provider configuration used;
- activation milestone for Connect provider, Link real work item, Read acceptance criteria, Generate first handoff package, Review pending sync, and Verify build or record QA decision;
- observed activation path status from the Home workflow details, especially whether the milestone is Current, Available, Later, hidden, confusing, or not applicable;
- value signal understood for the current Home workflow detail, including whether the participant can explain why the current milestone matters;
- expected action and actual action at each activation milestone;
- task completion result for Connect, Link, Generate, Sync, and Verify;
- time to first handoff, including any setup delay or provider-diagnostic delay;
- confusion points, repeated buttons, unclear labels, or hidden recovery paths;
- whether critical confusion remains unresolved for where am I, how did I get here, what do I click next, or what does this do;
- release evidence status: pass only when unresolved critical confusion is absent.

This row is a release blocker for internal pilot and public release claims. Do
not mark it passed from automated tests, internal preference, or an unobserved
happy-path demo.

## Product Governance Rules

- Keep the activation path tied to the market-backed workflow stages: Overview, Connect, Link, Prepare, Map, Generate, Sync, Verify, Status.
- Keep one contextual primary action per stage. Repeated generic buttons lower activation because users lose the next action.
- Show value earlier by making Current selection, linked work item, acceptance criteria, generated handoff package, pending sync, and QA state visible before advanced provider details.
- Measure and review failure points by task: setup failure, link failure, handoff generation failure, sync failure, QA/preview failure, and provider evidence failure.
- Use a customer-specific manifest for external enterprise pilots when self-managed or enterprise domains are needed.
- Treat backend analytics, A/B tests, tenant dashboards, and automated activation reporting as backend-enabled future work, not plugin-local proof.

## Open Evidence

- Manual Figma Web/published import is still pending in `docs/figma-runtime-release-evidence.md`; pending rows block release readiness.
- Real Dev Mode codegen manual evidence is still pending in `docs/figma-runtime-release-evidence.md`.
- Plugin-data/relaunch manual evidence is still pending in `docs/figma-runtime-release-evidence.md`.
- Credentialed provider sandbox evidence is still required before any provider tier is promoted for a customer pilot.
- Pilot CSAT/task-completion notes require actual pilot users and must not be fabricated from automated tests.
