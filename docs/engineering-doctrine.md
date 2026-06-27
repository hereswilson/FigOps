# FigOps Engineering Doctrine

This doctrine turns durable software, product, and UI guidance into FigOps operating rules. Use it before feature work, architecture reviews, refactors, test planning, and release readiness. The goal is not to worship authors. The goal is to preserve their hard-won judgment in a form we can apply, test, and challenge.

## Source Hierarchy

1. **User and product reality wins.** Figma plugin constraints, enterprise customer workflows, security limits, and designer/developer jobs-to-be-done decide what the product must do.
2. **Safety and trust come next.** OWASP, WCAG, WAI-ARIA, NIST SSDF, ISO/IEC 27001 style governance, token redaction, least privilege, and provider trust boundaries override convenience.
3. **Architecture principles guide structure.** Clean Architecture, SOLID, DDD, Ports and Adapters, and vertical slices keep change local and testable.
4. **TDD and refactoring guide motion.** Prefer small red-green-refactor steps, characterization tests, and behavior-preserving changes.
5. **Product/design heuristics guide experience.** Nielsen, Norman, Shneiderman, Krug, Cooper, Torres, Cagan, Perri, and Shape Up keep the plugin usable and worth building.
6. **Local evidence beats preference.** Tests, diagnostics, performance reports, security probes, and manual Figma verification decide close calls.

## Engineering Value Gate

Use this gate before adding or keeping a new abstraction, new dependency, new provider, new test lane, workflow, helper, doctrine rule, or governance check. It answers the first question: **should this exist**?

1. **Does this make the product easier to use?**
2. **Does this reduce real risk?**
3. **Does this make provider implementation deeper?**
4. **Does this make future change cheaper?**
5. **Does this remove ambiguity for engineers?**

The gate is not a replacement for Clean Architecture, SOLID, TDD, security, accessibility, or provider honesty. It sits above them. If a change does not pass at least one question clearly, prefer deleting it, deferring it, or recording it as review-only discovery instead of adding more structure.

For architecture-specific traceability, use `docs/architecture-value-gate.md`. It records the major seams, shared-kernel packages, and test-harness lanes that must keep a Value Gate answer, verification lane, and refactor/removal trigger.

## Core Craft Council

| Voice | Durable Idea | FigOps Rule |
| --- | --- | --- |
| Ardalis | Clean Architecture is domain-centric, dependency-inverted, and practical only when boundaries are enforced. | Keep each slice layered. Domain stays pure. Infrastructure owns external APIs. App composition wires implementations. Shared kernel changes require restraint. |
| Uncle Bob | SOLID, Clean Architecture, use cases, and screaming architecture should make intent and dependencies obvious. | Handlers do one job. PublicAPI exposes commands/queries/events, not internals. Source code should reveal "handoff engine", "provider adapter", "visual QA", not generic technical buckets. |
| Kent Beck | TDD, Tidy First, simple design, implementation patterns, and XP values make change safe in tiny steps. | Add one failing test, make it pass simply, then refactor. Tidy only when it makes the next change cheaper. Prefer names and small methods that communicate. |
| Martin Fowler | Refactoring, enterprise patterns, bounded context, evolutionary design, and technical-debt framing keep systems adaptable. | Refactor through behavior-preserving steps. Keep provider gateways/mappers explicit. Use CQRS selectively. Migrate backend capabilities with Branch by Abstraction or Strangler Fig, not big rewrites. |

## Specialist Lenses

- **Michael Feathers:** Use seams and characterization tests before changing hard-to-test or large existing code. This applies to large provider adapter families and UI panels.
- **Gregor Hohpe and Bobby Woolf:** Treat provider integration as message construction, routing, translation, retry, correlation, and error-channel work. This applies to mediator events, outbox, diagnostics, and source-control/task-provider adapters.
- **Jez Humble and Dave Farley:** Continuous Delivery keeps software releasable through fast feedback, automated verification, and low-risk change. This applies to verification scripts, release smoke tests, feature flags, and Figma import preflight.
- **Eric Evans:** Keep Bounded Contexts and Ubiquitous Language explicit. A work item, handoff package, provider capability, visual mismatch, and component map are not the same model.
- **Alistair Cockburn:** Ports and Adapters should let the app exercise business behavior without real provider APIs, Figma runtime, or storage.
- **Don Norman:** Good UI makes affordances, feedback, constraints, and mappings obvious. Users should not need to guess what a setup action will do.
- **Jakob Nielsen:** Apply usability heuristics: visibility of status, match to real-world language, user control, consistency, error prevention, recognition over recall, flexibility, minimalist design, error recovery, and help.
- **Ben Shneiderman:** Favor consistency, shortcuts for frequent users, informative feedback, closure, error prevention, easy reversal, user control, and reduced memory load.
- **Steve Krug:** Do not make users think unnecessarily. Enterprise setup can be complex, but the next action should be obvious.
- **Alan Cooper:** Goal-directed design keeps the UI centered on what designers, developers, PMs, and QA users are trying to accomplish, not on provider mechanics.
- **Teresa Torres:** Connect features to outcomes, opportunities, solutions, and experiments. Do not let the integration catalog become a feature pile.
- **Marty Cagan:** Empowered product thinking keeps discovery, design, engineering, and business viability together. Use this lens to avoid shipping technically impressive features that do not solve a real product risk.
- **Melissa Perri:** Avoid the build trap. Shipping many integrations is not success unless it improves handoff, confidence, and designer/developer flow.
- **Ryan Singer:** Use product appetite. Decide how much time a problem deserves, then shape scope to fit.
- **OWASP, WCAG, WAI-ARIA, NIST SSDF, ISO/IEC 27001, and Figma docs:** These are not opinions. They set guardrails for security, accessibility, plugin runtime behavior, network access, privacy/security governance, and manual release verification.

## Lens Cards

Lens card fields: Source-backed idea, Why it matters for FigOps, Use when, Testable signals, Review judgment, Common misuse, and FigOps example.

### Architecture And Code Quality

#### Ardalis

- **Source-backed idea:** Clean Architecture is domain-centric and dependency-inverted; details like UI, storage, web APIs, and files belong outside the core model. Source: https://ardalis.com/clean-architecture-asp-net-core/
- **Why it matters for FigOps:** Provider APIs, Figma runtime APIs, storage, and codegen targets change often. The handoff domain should not.
- **Use when:** Adding a slice, provider, storage implementation, bridge message, or backend-ready port.
- **Testable signals:** Architecture tests block inward dependency leaks, app composition owns wiring, Infrastructure implements Domain ports, and PublicAPI stays DTO-oriented.
- **Review judgment:** Is Clean Architecture paying for itself here, or are we adding layers around a trivial helper?
- **Common misuse:** Treating folders as architecture while letting DTOs, provider clients, or UI assumptions leak inward.
- **FigOps example:** A GitHub adapter maps REST/GraphQL DTOs to a `TrackedItem` read model; the Task domain never imports GitHub types.

#### Uncle Bob

- **Source-backed idea:** The dependency rule keeps source dependencies pointing inward; SOLID keeps responsibilities and reasons to change separated. Source: https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html
- **Why it matters for FigOps:** A plugin with many integrations can become a service blob unless use cases, handlers, and boundaries stay explicit.
- **Use when:** Reviewing handler size, composition roots, PublicAPI contracts, naming, and module boundaries.
- **Testable signals:** No cross-slice internal imports, small composition functions, focused command/query handlers, and no root-barrel production imports.
- **Review judgment:** Does the code reveal the product use case, or only technical plumbing?
- **Common misuse:** Splitting every function into an interface and calling that SOLID.
- **FigOps example:** `LogVisualMismatchEvent` stays an event; Visual QA does not reach into Task Management to post an ADO comment.

#### Kent Beck

- **Source-backed idea:** TDD uses red, green, refactor to let design emerge from examples; Tidy First favors small structure improvements before a change when they reduce cost. Source: https://www.pearson.com/en-us/subject-catalog/p/Beck-Test-Driven-Development-By-Example/P200000009421/9780321146533
- **Why it matters for FigOps:** The product is broad. Tiny verified steps keep ambition from turning into risky rewrites.
- **Use when:** Refactoring large panels, splitting adapters, adding provider depth, or introducing a new abstraction.
- **Testable signals:** A failing test precedes behavior changes; characterization tests protect existing behavior; refactors keep focused tests green.
- **Review judgment:** Did the tidy make the next change cheaper, or did it just satisfy taste?
- **Common misuse:** Calling a large speculative rewrite "refactoring" without behavior-preserving tests.
- **FigOps example:** Before splitting `SettingsPanel`, add tests for the current wizard/capability behavior, then extract smaller components.

#### Martin Fowler

- **Source-backed idea:** Refactoring is behavior-preserving design improvement; bounded contexts, CQRS, Branch by Abstraction, Strangler Fig, feature toggles, and technical debt help systems evolve. Sources: https://www.martinfowler.com/books/refactoring.html and https://www.martinfowler.com/bliki/BoundedContext.html
- **Why it matters for FigOps:** The plugin-local architecture must evolve toward deeper providers and possible backend capabilities without a big rewrite.
- **Use when:** Migrating adapters, classifying debt, deciding CQRS scope, or planning backend-assisted features.
- **Testable signals:** Contract tests allow old/new providers to coexist; toggles have owners; backend-only todos are explicit; read models stay query-oriented.
- **Review judgment:** Is CQRS, a toggle, or a migration abstraction temporary and useful, or permanent ceremony?
- **Common misuse:** Using Fowler patterns as labels after the fact instead of as tools for reducing change risk.
- **FigOps example:** Introduce a backend diagnostics port behind the existing provider diagnostics interface, compare behavior, then gradually switch.

#### Michael Feathers

- **Source-backed idea:** Legacy code is code we are afraid to change; seams and characterization tests let us preserve observed behavior before refactoring. Source: https://www.pearson.com/en-us/subject-catalog/p/working-effectively-with-legacy-code/P200000008984
- **Why it matters for FigOps:** Large adapter families and large UI panels need safe splitting, not heroic edits.
- **Use when:** A file is big, poorly understood, or hard to unit test.
- **Testable signals:** Golden/fixture tests capture current mapping, diagnostics, queue behavior, and panel interactions before extraction.
- **Review judgment:** Does the characterization test protect meaningful behavior or merely snapshot incidental formatting?
- **Common misuse:** Freezing bad behavior forever because a golden test says so.
- **FigOps example:** Add provider fixture tests for a platform adapter before extracting mapper, transport, and diagnostic helpers.

#### Alistair Cockburn

- **Source-backed idea:** Ports and Adapters let an application be driven by users, tests, batch scripts, or external systems while staying isolated from runtime devices and databases. Source: https://alistair.cockburn.us/hexagonal-architecture
- **Why it matters for FigOps:** Figma APIs, provider APIs, local storage, and future backend services should all plug into stable ports.
- **Use when:** Adding storage, provider transport, Figma canvas access, codegen runtime, or backend-ready services.
- **Testable signals:** Application behavior runs with fake ports; Infrastructure adapters are swappable; no Figma/provider globals in Domain.
- **Review judgment:** Is this a real boundary with multiple drivers/adapters, or a needless interface around one pure function?
- **Common misuse:** Creating a port for every method and making the system harder to read.
- **FigOps example:** The same task sync use case runs against ADO, Jira, a mock tracker, or a future backend broker.

### Integration And Delivery

#### Gregor Hohpe and Bobby Woolf

- **Source-backed idea:** Enterprise integration patterns give names to message construction, routing, transformation, channels, correlation, error handling, and asynchronous flow. Source: https://www.enterpriseintegrationpatterns.com/gregor.html
- **Why it matters for FigOps:** Provider sync is an integration product: commands, events, outbox entries, diagnostics, retries, and safe envelopes are message problems.
- **Use when:** Designing mediator events, outbox replay, provider response mapping, diagnostics, and platform capability routing.
- **Testable signals:** Message envelopes are serializable, correlated, redacted, routed once, retryable, and safe under malformed payloads.
- **Review judgment:** Is async/outbox complexity necessary, or would a direct command be clearer?
- **Common misuse:** Over-building a message bus when local mediator events are enough.
- **FigOps example:** A failed ADO comment push becomes a local outbox message with correlation ID, safe diagnostics, retry, discard, and audit history.

#### Jez Humble and Dave Farley

- **Source-backed idea:** Continuous Delivery emphasizes rapid, reliable, low-risk releases through build, test, deployment automation, and fast feedback. Source: https://continuousdelivery.com/about/
- **Why it matters for FigOps:** A plugin must remain releasable even while provider support and backend paths are evolving.
- **Use when:** Adding verification scripts, release preflight, package checks, feature toggles, or CI lanes.
- **Testable signals:** Focused tests run quickly; full verification includes build/type/lint/runtime/security/performance lanes; release toggles have retirement rules.
- **Review judgment:** Does the verification lane increase confidence without making daily work grind to a halt?
- **Common misuse:** Treating one huge full-suite run as "continuous" feedback.
- **FigOps example:** `verify:fast` catches local regressions, while `verify:full` covers Figma import preflight, provider contracts, and release smoke.

### Domain And Product

#### Eric Evans

- **Source-backed idea:** DDD gives teams a vocabulary and patterns for complex domains; useful models, Ubiquitous Language, Bounded Contexts, aggregates, and context maps keep model meaning coherent. Source: https://www.domainlanguage.com/ddd/reference/
- **Why it matters for FigOps:** "Task", "handoff", "component map", "visual mismatch", "provider capability", and "design token" have different meanings in different slices.
- **Use when:** Naming domain types, deciding whether to share a model, adding domain behavior, or mapping provider concepts.
- **Testable signals:** Value objects protect invariants; PublicAPI DTOs stay separate; context-specific terms appear in tests; provider DTOs are translated through anticorruption mappers.
- **Review judgment:** Is the domain actually complex enough for richer modeling, or is a simple data shape sufficient for now?
- **Common misuse:** Creating elaborate aggregates for catalog metadata that has no behavior or invariants yet.
- **FigOps example:** A provider "issue" maps into a Task Management `TrackedItem`; Visual QA logs a `VisualMismatch`, not a generic task update.

#### Teresa Torres

- **Source-backed idea:** Continuous Discovery and Opportunity Solution Trees connect outcomes to customer opportunities, possible solutions, and experiments. Source: https://www.ideaplan.io/frameworks/opportunity-solution-tree
- **Why it matters for FigOps:** A long provider/framework catalog is not product progress unless it maps to real handoff outcomes.
- **Use when:** Prioritizing productized features, defining experiments, or deciding whether to deepen a provider.
- **Testable signals:** Roadmap/checklist items name outcome, opportunity, solution, and validation lane; productized features have workflow tests.
- **Review judgment:** Are we solving a user problem or just implementing a requested feature because it sounds powerful?
- **Common misuse:** Treating the tree as a prettier backlog instead of a learning structure.
- **FigOps example:** "Provider setup confidence" becomes the outcome; diagnostics wizard, scope checks, and examples are solutions to test.

#### Marty Cagan

- **Source-backed idea:** Product discovery should address value, usability, feasibility, and viability risks with empowered product, design, and engineering collaboration. Source: https://www.svpg.com/four-big-risks/
- **Why it matters for FigOps:** Deep-native integrations can be feasible but still fail value, usability, or enterprise viability.
- **Use when:** Deciding productized scope, evaluating provider depth, or reviewing feature readiness.
- **Testable signals:** Tests cover usability and feasibility; docs/checklists record value and viability assumptions; diagnostics expose provider capability limits.
- **Review judgment:** Did the team test the riskiest assumption, or only the easiest one to automate?
- **Common misuse:** Using "empowered team" language while still executing a feature list without outcome ownership.
- **FigOps example:** Before deepening GitLab support, validate that designers need merge request and branch context inside the handoff panel.

#### Melissa Perri

- **Source-backed idea:** The build trap is optimizing for shipping outputs instead of creating outcomes and customer/business value. Source: https://melissaperri.com/blog/2014/08/05/the-build-trap
- **Why it matters for FigOps:** "We added 30 providers" is output. "Teams can complete handoff without context switching" is outcome.
- **Use when:** Marking checklist items complete, evaluating roadmap scope, or adding platform catalog features.
- **Testable signals:** Productized features include workflow evidence, success criteria, and guardrails against marking scaffolded support as finished.
- **Review judgment:** Does the shipped work change user behavior or merely expand inventory?
- **Common misuse:** Counting integrations, snippets, or dashboards as value without evidence that they improve handoff.
- **FigOps example:** A provider is not "done" when cataloged; it is productized when setup, diagnostics, task read, write, source-control context, and UI recovery work coherently.

#### Ryan Singer

- **Source-backed idea:** Shape Up uses appetite, shaped bets, circuit breakers, and fixed time with variable scope to ship meaningful work. Source: https://basecamp.com/shapeup/0.3-chapter-01
- **Why it matters for FigOps:** Provider/product work can sprawl. Appetite keeps cycles bounded.
- **Use when:** Scoping a refactor pass, provider depth increment, UI productization pass, or backend experiment.
- **Testable signals:** Work has a shaped boundary, finish condition, explicit non-goals, and fallback scope.
- **Review judgment:** Did we choose the appetite before estimating, or are we just calling an estimate an appetite?
- **Common misuse:** Using "fixed time" to justify under-tested or unfinished behavior.
- **FigOps example:** Spend one cycle on GitHub Enterprise diagnostics and PR/branch depth, not every GitHub feature.

### UI, HCI, And Designer Experience

#### Don Norman

- **Source-backed idea:** Discoverability, feedback, signifiers, mapping, constraints, and error-aware design reduce the gulf between user intent and system behavior. Source: https://jnd.org/books/the-design-of-everyday-things-revised-and-expanded-edition/
- **Why it matters for FigOps:** Designers should understand what the plugin can do from the current selection and visible controls.
- **Use when:** Designing setup, visual QA, handoff status, sync actions, and error recovery.
- **Testable signals:** Controls have visible labels/states, feedback is immediate, disabled states explain why, and destructive actions are constrained.
- **Review judgment:** Does the UI make the right action discoverable without turning every control into a paragraph?
- **Common misuse:** Adding labels after unclear interaction design instead of fixing the interaction.
- **FigOps example:** "Retry sync" shows what will be retried, which provider is affected, and what happened after the click.

#### Jakob Nielsen

- **Source-backed idea:** Usability heuristics cover visibility of status, real-world language, user control, consistency, error prevention, recognition, efficiency, minimalism, recovery, and help. Source: https://www.nngroup.com/articles/ten-usability-heuristics/
- **Why it matters for FigOps:** Enterprise setup, provider health, and visual QA are failure-prone workflows that need clarity under stress.
- **Use when:** Reviewing UI flows, empty states, settings forms, status dashboards, and diagnostics.
- **Testable signals:** Status is visible, errors are actionable, common terms are used, keyboard paths exist, and advanced detail is progressively disclosed.
- **Review judgment:** Is the panel minimal because it is clear, or minimal because it hides needed context?
- **Common misuse:** Treating heuristics as a checklist after the UI is already locked.
- **FigOps example:** Provider diagnostics say "Token can read work items but cannot write comments" instead of "403".

#### Ben Shneiderman

- **Source-backed idea:** The Eight Golden Rules emphasize consistency, shortcuts, informative feedback, closure, error handling, reversal, user control, and reduced memory load. Source: https://www.cs.umd.edu/users/ben/goldenrules.html
- **Why it matters for FigOps:** Frequent plugin users need efficient workflows, while first-time enterprise users need clear closure and recovery.
- **Use when:** Designing command flows, keyboard-accessible controls, wizard completion, undo/retry/discard, and status transitions.
- **Testable signals:** Step flows have completion states, repeated actions have shortcuts or quick access, and queued writes can be retried/discarded.
- **Review judgment:** Does the workflow preserve user control, or does it surprise the user with hidden side effects?
- **Common misuse:** Adding shortcuts before the base workflow is understandable.
- **FigOps example:** A setup wizard ends with explicit read/write capability badges and a next action, not a silent close.

#### Steve Krug

- **Source-backed idea:** "Do not make me think" means users should not spend effort decoding navigation, labels, or next actions. Source: https://www.oreilly.com/library/view/dont-make-me/0789723107/
- **Why it matters for FigOps:** The plugin lives inside an already complex design environment. It should lower cognitive load, not add a second tool maze.
- **Use when:** Naming buttons, arranging tabs, writing empty states, and deciding what is visible vs advanced.
- **Testable signals:** UI copy tests assert literal terms; workflows have one primary next action; advanced provider details stay collapsed until needed.
- **Review judgment:** Would a designer know what to do in the first 10 seconds?
- **Common misuse:** Oversimplifying by hiding essential warnings or capability gaps.
- **FigOps example:** Prefer "Connect provider" and "Link selected frame" over abstract labels like "Configure integration object".

#### Alan Cooper

- **Source-backed idea:** Goal-directed design organizes software around user goals, personas, and interaction flow rather than system internals. Source: https://books.google.com/books/about/About_Face.html?id=htxQAAAAMAAJ
- **Why it matters for FigOps:** Designers, developers, PMs, and QA users come to the plugin with different goals even when touching the same task.
- **Use when:** Mapping workflows, deciding panel order, and naming modes.
- **Testable signals:** Workflow tests reflect user jobs: connect, link, prepare handoff, inspect code, compare build, sync, recover.
- **Review judgment:** Are we optimizing for the user's goal or exposing our provider/configuration architecture?
- **Common misuse:** Creating static personas without letting them shape interaction decisions.
- **FigOps example:** The default screen is a handoff workflow home, not a raw provider configuration dashboard.

### Standards, Security, And Platform Constraints

#### OWASP

- **Source-backed idea:** OWASP Top 10, ASVS, and cheat sheets provide risk catalogs and verification requirements for secure application behavior. Sources: https://owasp.org/Top10/2021/ and https://owasp.org/www-project-application-security-verification-standard/
- **Why it matters for FigOps:** Provider data, markdown, HTML, URLs, tokens, and bridge messages are untrusted even inside a plugin.
- **Use when:** Accepting input, rendering provider content, storing credentials, handling URLs, or crossing plugin/UI boundaries.
- **Testable signals:** Input validation, contextual sanitization, trusted URL checks, redaction, payload caps, dependency checks, and malicious payload tests.
- **Review judgment:** Are we treating the plugin as "frontend only" and therefore safe, or as a boundary that receives hostile data?
- **Common misuse:** Assuming validation alone prevents XSS or provider-response attacks.
- **FigOps example:** A schema-valid PR link to `javascript:` or an unexpected host is rejected or warning-classed before rendering.

#### WCAG and WAI-ARIA

- **Source-backed idea:** WCAG is a shared accessibility standard; WAI-ARIA/APG guides dynamic widgets, roles, states, properties, and keyboard behavior. Sources: https://www.w3.org/TR/wcag/ and https://www.w3.org/WAI/standards-guidelines/aria/
- **Why it matters for FigOps:** Plugin panels are compact, dynamic, status-heavy interfaces that must remain perceivable, operable, understandable, and robust.
- **Use when:** Building panels, tabs, dialogs, live status, forms, tables, progress indicators, and error notices.
- **Testable signals:** axe checks, labels, focus management, keyboard paths, live-region feedback, color-independent status, and reduced-motion support.
- **Review judgment:** Does ARIA clarify semantics, or are we adding ARIA to compensate for poor native markup?
- **Common misuse:** Using color-only badges or inaccessible custom controls because the UI is "just a plugin".
- **FigOps example:** Provider health badges include text labels and live-region updates, not only green/yellow/red color.

#### NIST SSDF and ISO/IEC 27001

- **Source-backed idea:** NIST SSDF focuses secure development practices across the SDLC; ISO/IEC 27001-style governance frames information-security management, controls, and continual improvement. Sources: https://csrc.nist.gov/pubs/sp/800/218/final and https://www.iso.org/iso/info_security.pdf
- **Why it matters for FigOps:** Enterprise adoption will ask how security decisions are made, documented, verified, and improved, not only whether individual tests pass.
- **Use when:** Planning enterprise readiness, backend custody, audit, incident response, dependency management, and secure release process.
- **Testable signals:** Security docs, dependency scans, redaction tests, release checks, backend-only todo tests, and documented manual controls.
- **Review judgment:** Are we implying compliance, or honestly using these standards as design inputs until formal certification exists?
- **Common misuse:** Treating a checklist as proof of enterprise security maturity.
- **FigOps example:** OAuth custody and tenant audit remain backend-only with todo tests and security rationale until backend controls exist.

#### Figma

- **Source-backed idea:** Figma plugins are manifest-defined, user-invoked, network-gated, UI-bridged extensions; Dev Mode codegen runs against current selection and plugin network access is controlled by `networkAccess.allowedDomains`. Sources: https://developers.figma.com/docs/plugins/manifest/ and https://developers.figma.com/docs/plugins/codegen-plugins/
- **Why it matters for FigOps:** Product promises must fit the actual plugin runtime: local `clientStorage`, selected-file context, manifest domains, iframe UI, Dev Mode, and no autonomous background worker after close.
- **Use when:** Designing persistence, provider setup, network diagnostics, Dev Mode codegen, relaunch flows, and manual release verification.
- **Testable signals:** Manifest tests, runtime smoke tests, bridge serialization tests, clientStorage/plugin-data tests, network-domain diagnostics, and Figma import preflight.
- **Review judgment:** Does the workflow honestly describe "open plugin to sync" behavior rather than implying always-on infrastructure?
- **Common misuse:** Designing SaaS/backend behavior and pretending the plugin runtime can do it alone.
- **FigOps example:** A self-managed ADO host must be present in the manifest allowlist or diagnostics explain that Figma CSP will block it.

## Decision Workflow

Use this workflow for feature work and refactors.

1. **Pass the Engineering Value Gate.** State which gate question justifies the change. If none does, stop or convert the idea to review-only discovery.
2. **Name the outcome.** Identify the product outcome, slice, bounded context, and user workflow. If the work is only cleanup, name the future change it enables.
3. **Characterize.** If existing behavior is risky or poorly understood, add characterization tests before refactoring.
4. **Red.** Add the smallest failing test that expresses the desired behavior or guardrail.
5. **Green.** Make the test pass with the simplest implementation that respects boundaries.
6. **Refactor.** Improve names, split responsibilities, remove duplication, and isolate side effects while keeping tests green.
7. **Govern.** Run focused tests, then architecture/security/performance/governance lanes appropriate to the change.
8. **Record debt honestly.** If something is deferred, classify it as backend-only, manual verification, product discovery, provider depth, or cleanup. Do not hide it as "done."

## Automate These

Turn principles into tests whenever the rule is observable.

- **Architecture:** dependency direction, no cross-slice internal imports, app composition ownership, generated DTO containment, Effect boundary policy.
- **SOLID and clean code:** handler size, composition function size, bridge validation split, panel entrypoint size, root-barrel import rules.
- **DDD and PublicAPI:** DTO/domain separation, serializable command/query/event contracts, bounded-context vocabulary, domain invariants.
- **Provider integration:** provider contract fixtures, API drift, capability probes, unsupported-adapter behavior, safe diagnostics, retry/timeout behavior.
- **Security:** OWASP-applicable input validation, trusted URL policy, HTML/markdown sanitization, secret redaction, payload caps, malicious-but-valid provider payloads.
- **Resilience:** local outbox, stale-while-revalidate cache, last-known data, replay/discard, audit timeline, handoff history, degraded provider states.
- **UI/HCI:** accessible labels, keyboard flows, live-region feedback, progressive disclosure, status text that is not color-only, responsive plugin panel behavior.
- **Performance:** hot-path budgets, provider call counts, cache-hit behavior, large fixture handling, p95 and p99 reports for meaningful latency distributions.
- **Release:** manifest/network-domain checks, plugin bridge serialization, Figma runtime preflight, browser/device smoke coverage, package verification.
- **Delivery governance:** fast verification scripts, continuous delivery readiness, feature-flag lifecycle checks, package/import smoke tests.

## Review These

Some wisdom does not translate cleanly into automated tests. Use review notes, checklists, docs, and manual verification.

Use this section for domain language, cognitive load, product appetite, architectural taste, technical debt, user trust, and manual Figma fit.

- **Domain language:** Does the code use the vocabulary of the slice, or generic names like manager, data, payload, and service?
- **Cognitive load:** Can a designer understand the next step without reading documentation?
- **Product appetite:** Is the scope appropriate, or did we turn a bounded improvement into an open-ended platform project?
- **Goal-directed design:** Is the workflow organized around the user's goal, or around our internal provider/configuration machinery?
- **Architectural taste:** Is a pattern earning its complexity, or are we adding ceremony because it sounds impressive?
- **Technical debt:** Is the shortcut deliberate, valuable, documented, and scheduled for repayment?
- **User trust:** Does the UI clearly explain local-only storage, token risk, provider capability gaps, and failed writes?
- **Product viability:** Does the feature reduce a real handoff/design-dev risk, or only expand the catalog?
- **Manual Figma fit:** Does the packaged plugin behave correctly inside real Figma Desktop/browser, not only in a test harness?

## Conflict Rules

When guidance conflicts, resolve it this way.

1. **Security, accessibility, and data safety beat convenience.**
2. **Working product evidence beats author preference.**
3. **Small tested change beats speculative architecture.**
4. **Clean boundaries beat clever reuse.**
5. **Plain TypeScript beats a framework abstraction unless failures, dependencies, retries, concurrency, or composition need more structure.**
6. **Shared kernel extraction waits for stable duplication.** Two repeats are a signal. Three or four repeats are evidence. Cross-slice shared kernel changes should stay small and dependency-free.
7. **Backend-only capabilities stay explicit.** OAuth custody, tenant audit, webhooks, scheduled sync, and HA need backend architecture, not plugin-local pretending.

## Known Tensions And Resolutions

Use this matrix when two good principles pull in different directions.

| Tension | Why It Conflicts | FigOps Resolution |
| --- | --- | --- |
| Clean Architecture vs Tidy First | Clean Architecture can encourage structure before the change needs it. Tidy First can encourage small local cleanup that misses larger boundaries. | Keep the five-layer slice boundary as the default constraint, but tidy only the code needed for the next tested change. Do not introduce a new abstraction unless a test, provider variation, or repeated responsibility needs it. |
| SOLID boundaries vs simple design | SOLID can turn into too many interfaces. Simple design can collapse responsibilities that should vary independently. | Add ports for external systems, side effects, provider variation, storage, runtime APIs, and test seams. Avoid ports for plain pure helpers or stable in-slice functions. |
| CQRS vs CRUD simplicity | CQRS clarifies command/query intent but can add ceremony to simple reads and writes. | Use CQRS at mediator/PublicAPI, write workflows, outbox/replay, provider health, and read-model boundaries. Keep simple local form state and pure transformations direct. |
| Effect vs plain TypeScript | Effect is strong for typed failures, retries, dependencies, and resourceful workflows. It can be overkill for pure domain logic and UI rendering. | Keep Domain plain. Use Effect in Application/Infrastructure when orchestration, dependency injection, retries, concurrency, or typed error channels are real. Convert to Promise-friendly boundaries at PublicAPI, mediator, and UI edges. |
| shared kernel vs bounded contexts | Shared kernel reduces duplication, but DDD warns that shared concepts can blur language between contexts. | Extract shared kernel only for truly generic, dependency-free concepts: mediator, AppError, IDs, storage/cache ports, security helpers, and tiny primitives. Keep business vocabulary inside slices unless several slices demonstrably use the same concept with the same meaning. |
| deep-native providers vs uniform adapters | Native provider depth exposes platform-specific power. Uniform adapters keep the app understandable and replaceable. | Use a common provider capability/read-model contract, then allow provider-specific diagnostics, URL builders, and capability details behind adapter boundaries. Never leak provider DTOs into Domain, Application, PublicAPI, or UI. |
| feature catalog vs product outcomes | A broad catalog makes the product feel powerful, but Perri/Torres/Cagan warn against building features detached from outcomes. | Provider catalog entries may be scaffolded, but productized work must map to a handoff outcome: less context switching, better setup confidence, safer sync, better codegen, clearer PR/status visibility, or faster visual QA. |
| plugin-local delivery vs backend enterprise needs | Figma plugin-local storage keeps the product deployable and private, but enterprise capabilities like OAuth custody, webhooks, scheduled sync, and tenant audit need backend capabilities. | Keep plugin-local behavior honest and resilient. Put backend-needed work behind ports, explicit todo tests, and Strangler Fig migration paths. Do not imply autonomous or tenant-wide behavior until the backend capability is implemented and evidenced. |
| security/accessibility vs delivery speed | Standards can slow feature delivery. Skipping them creates trust and usability debt that is expensive later. | Security, privacy, accessibility, and token safety win over speed. Automate OWASP/WCAG/WAI-ARIA-applicable checks where possible and document manual review where automation is insufficient. |
| governance tests vs developer flow | Governance prevents drift but can become noisy or punitive. Fast flow needs small local changes. | Governance should fail only for meaningful missing evidence: boundary, test lane, security, performance, runtime, or manual-verification decisions. Keep exceptions explicit and documented, and prefer focused verification before full-suite runs. |

## FigOps-Specific Operating Rules

- Keep the app a **vertically sliced modular monolith** because a Figma plugin ships as one bundle, while the code should still behave like isolated product capabilities.
- Keep **Domain** mostly pure TypeScript. Use Effect, HTTP, storage, logging, and provider details in Application/Infrastructure boundaries where they add typed failure/dependency value.
- Keep **CQRS pragmatic**. Commands and queries are useful at mediator and read-model boundaries; do not split every simple interaction into ceremony.
- Keep provider support **deep-native where possible without a backend**: read items, comments, PRs/MRs, branches, commits, capabilities, diagnostics, safe links, and provider-specific errors.
- Keep backend evolution **Strangler Fig** shaped: introduce backend-assisted diagnostics, OAuth custody, webhooks, tenant audit, and scheduled sync behind existing ports.
- Keep feature flags **temporary and named by purpose**. Retire release toggles once the feature is stable.
- Keep UI **designer-native**: current selection, components, variables, tokens, frames, variants, baselines, visual mismatches, handoff status, and build comparison.
- Keep docs and tests connected. A knowledge base without test or checklist evidence is decorative; a test without doctrine can become arbitrary.

## Refactor Triggers

Start a TDD refactor pass when one of these appears.

- A file grows large enough that one person cannot explain its responsibilities quickly.
- A handler orchestrates workflow, mapping, persistence, and UI/read-model shaping together.
- The same logic appears three or four times.
- Provider-specific DTOs leak inward.
- A UI panel mixes data loading, mutation orchestration, copy decisions, layout, and rendering.
- A feature flag, TODO, or backend-only marker no longer has an owner or next step.
- Tests require excessive setup because dependencies are not behind ports.
- Performance reports show p50/p95/p99 degradation or provider call counts grow with list size.

## Source Links

- Ardalis, Clean Architecture: https://ardalis.com/clean-architecture-asp-net-core/
- Ardalis, Clean Architecture Sucks: https://ardalis.com/clean-architecture-sucks/
- Uncle Bob, Clean Architecture: https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html
- Uncle Bob, Single Responsibility Principle: https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html
- Kent Beck, Test-Driven Development by Example: https://www.pearson.com/en-us/subject-catalog/p/Beck-Test-Driven-Development-By-Example/P200000009421/9780321146533
- Kent Beck, Tidy First?: https://www.shakespeareandcompany.com/books/tidy-first
- Martin Fowler, Refactoring: https://www.martinfowler.com/books/refactoring.html
- Martin Fowler, Bounded Context: https://www.martinfowler.com/bliki/BoundedContext.html
- Martin Fowler, CQRS: https://www.martinfowler.com/bliki/CQRS.html
- Martin Fowler, Branch by Abstraction: https://martinfowler.com/bliki/BranchByAbstraction.html
- Martin Fowler, Strangler Fig Application: https://martinfowler.com/bliki/StranglerFigApplication.html
- Martin Fowler, Feature Toggles: https://martinfowler.com/articles/feature-toggles.html
- Martin Fowler, Technical Debt Quadrant: https://martinfowler.com/bliki/TechnicalDebtQuadrant.html
- Michael Feathers, Working Effectively with Legacy Code: https://www.pearson.com/en-us/subject-catalog/p/working-effectively-with-legacy-code/P200000008984
- Gregor Hohpe, Enterprise Integration Patterns: https://www.enterpriseintegrationpatterns.com/gregor.html
- Nielsen Norman Group, 10 Usability Heuristics: https://www.nngroup.com/articles/ten-usability-heuristics/
- Ben Shneiderman, Eight Golden Rules: https://www.cs.umd.edu/users/ben/goldenrules.html
- Continuous Delivery, Jez Humble and Dave Farley: https://continuousdelivery.com/about/
- Alan Cooper, About Face / Goal-Directed Design overview: https://books.google.com/books/about/About_Face.html?id=htxQAAAAMAAJ
- Silicon Valley Product Group, Marty Cagan / product operating model: https://www.svpg.com/books/product-is-hard-svpg-box-set/
- W3C WAI-ARIA Overview: https://www.w3.org/WAI/standards-guidelines/aria/
- W3C WAI Accessibility Standards Overview: https://www.w3.org/WAI/standards-guidelines/
- NIST SSDF SP 800-218: https://csrc.nist.gov/pubs/sp/800/218/final
- ISO information security management overview: https://www.iso.org/iso/info_security.pdf
- Shape Up: https://basecamp.com/shapeup/0.3-chapter-01
