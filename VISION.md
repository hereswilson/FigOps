# A design handoff that stays connected

A designer should be able to choose a frame in Figma, explain its intended
behavior to an engineer, then review what shipped against that same design.
A useful handoff lets both people see which tokens and components are mapped,
what the implementation changed and which decisions still need a human.

## From one selection to a team workflow

1. **Inspect the file.** Keep current-file inspection and snippet generation
   useful without a backend. Preserve design intent across targets by sharing
   a structured design model. Flag ambiguous layout and missing tokens.
2. **Follow the implementation.** Connect the selection to work items and
   reviewable code where each adapter supports it. Show the source and
   freshness of each observation. A partial provider response should leave
   local work usable.
3. **Review the difference.** Compare the design to implementation evidence.
   Make a mismatch reproducible and let the designer decide what to change.
   For example, show the expected spacing token beside the observed value
   before anyone publishes feedback.

The Cloudflare Worker scaffold provides a place for optional team services.
Shared state, credential custody and scheduled sync each need their own
implementation and deployment evidence. The [checklist](docs/plan-checklist.md)
tracks scope and [the roadmap](docs/next-quality-jump-roadmap.md) describes
the design choices. See [PLAN.md](PLAN.md) before making readiness claims.
