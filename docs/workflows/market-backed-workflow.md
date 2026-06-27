# Market-Backed Workflow Model

FigOps uses a 9-stage workflow because the strongest comparable tools split setup, linking, mapping, generation, synchronization, verification, and status review into distinct jobs. The UI rule is: one global workflow navigation surface, one contextual primary action per stage, no duplicate global "Next" buttons, and every screen answers four orientation questions: where am I, how did I get here, what do I click next, and what does this do.

## Evidence Matrix

| FigOps Stage | Product Pattern | Evidence |
| --- | --- | --- |
| Overview | Start with current file state, selection state, and the next useful action. | Figma plugin panels are file-contextual; Figma Jira linking keeps work context close to design. [Figma Jira integration](https://help.figma.com/hc/en-us/articles/360039827834-Jira-and-Figma) |
| Connect | Provider setup, token validation, capability diagnostics, and manifest/domain clarity are separate from handoff work. Treat the flow as a guided setup wizard, not a dense settings dump. | Tokens Studio separates remote sync settings; Anima exposes code settings before export; Airtable onboarding guidance supports sequencing complex setup by user state and learning need. [Tokens Studio remote storage](https://docs.tokens.studio/token-storage/remote/), [Anima code settings](https://docs.animaapp.com/docs/1-code-settings), [Lenny's Podcast: Mastering onboarding](https://www.lennysnewsletter.com/p/mastering-onboarding-lauryn-isford) |
| Link | Bind a design object to a work item or implementation reference before deeper handoff work. | Figma Jira links design and issue context; Figma Dev Resources attach implementation references to nodes. [Figma Jira integration](https://help.figma.com/hc/en-us/articles/360039827834-Jira-and-Figma), [Figma DevResource API](https://developers.figma.com/docs/plugins/api/DevResource/) |
| Prepare | Check selection readiness, token readiness, and handoff package quality before mapping or export. | Codegen plugins expose preferences and generated output based on selected nodes. [Figma codegen plugins](https://developers.figma.com/docs/plugins/codegen-plugins/) |
| Map | Connect design components, tokens, stories, and implementation references before generating artifacts. | Figma Code Connect and Storybook design integrations center design-to-code mapping. [Figma Code Connect](https://developers.figma.com/docs/code-connect/), [Storybook design integrations](https://storybook.js.org/docs/sharing/design-integrations/) |
| Generate | Generate target-framework snippets and design-system-backed reviewable handoff artifacts after configuration and mapping are ready. | Code-export products make generation a dedicated action after settings; Stripe Protodash-style design-system-backed prototypes support demos before memos. [Figma codegen plugins](https://developers.figma.com/docs/plugins/codegen-plugins/), [Locofy classic workflow](https://www.dev.locofy.ai/docs/classic/), [Lenny's Newsletter: Stripe Protodash discussion](https://www.lennysnewsletter.com/p/the-internal-ai-tool-thats-transforming) |
| Sync | Review local diffs, staged writes, and queued provider updates before replaying or pushing. | Token and repo-sync tools separate sync/recovery from editing. [Tokens Studio remote storage](https://docs.tokens.studio/token-storage/remote/), [GitFig](https://gitfig.com/) |
| Verify | Compare the live implementation against the design and record QA decisions as reviewable evidence. | Storybook and visual implementation tools support design/build comparison. [Storybook design integrations](https://storybook.js.org/docs/sharing/design-integrations/), [story.to.design](https://story.to.design/), [UXPin Merge Storybook](https://www.uxpin.com/merge/storybook-integration) |
| Status | Review task, branch, commit, PR, provider health, provider scope, known limitations, and handoff state after the handoff loop. | Issue trackers and Dev Resources expose implementation/status context alongside design; sales-assisted enterprise readiness needs visible scope and limitations before customer-success or sales claims. [Figma DevResource API](https://developers.figma.com/docs/plugins/api/DevResource/), [Figma Jira integration](https://help.figma.com/hc/en-us/articles/360039827834-Jira-and-Figma), [Lenny's Newsletter: Layering sales onto a bottom-up self-serve product](https://www.lennysnewsletter.com/p/sales-bottom-up) |

## Design Rules

- Keep the visible labels short: Overview, Connect, Link, Prepare, Map, Generate, Sync, Verify, Status.
- Keep setup out of work panels. Connect owns credentials, provider choices, diagnostics, and capability explanations.
- Keep Generate separate from Prepare. Prepare answers "is this ready"; Generate performs output.
- Keep Sync separate from Status. Sync handles queued/staged writes; Status reads work item and source-control state.
- Keep internal slice names out of workflow labels when they are not user language. For example, the implementation-intake slice appears as Map in the shell.
- Keep the stepper stable across all panels. Stage changes must not resize buttons or reveal duplicate navigation controls.
- Each stage must make orientation explicit enough that users do not ask: where am I, how did I get here, what do I click next, or what does this do.
