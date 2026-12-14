# Verifying the plugin in Figma

Use [AGENTS.md](AGENTS.md) for source and test requirements and the
[plan checklist](docs/plan-checklist.md) for unresolved acceptance. A checked
scaffold can still have open manual tests. The first pilot question is
whether a designer can import and reopen the actual built plugin.

1. From the repo root, run `pnpm test:governance` for documentation changes.
   For the import check, run `pnpm test:runtime`, `pnpm build` and
   `pnpm figma:preflight`. Record failures before changing behavior.
2. In a development file, import `dist/manifest.json`. Save a harmless
   setting and reopen the plugin. Confirm the value survives and a selected
   frame produces a local snippet without a backend. Record the build,
   client, steps, expected result and observed result without file contents
   or credentials. Leave manual checks open if the client is unavailable.
3. If a step fails, reduce it to one runtime or bridge regression before
   fixing it. If it passes, record only the checks exercised. Each provider
   and deployment still needs its own evidence before pilot sign-off.

For later work, the [roadmap](docs/next-quality-jump-roadmap.md) separates
design modeling, implementation comparison, provider coverage and sync.
An optional ANVL experiment could compare synthetic spacing-token pairs
offline against hand-labeled matches, mismatches and missing values. Keep
the TypeScript path as the baseline. Consider adoption only if the comparison
is easier to maintain and the plugin still runs independently.
