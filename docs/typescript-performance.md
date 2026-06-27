# TypeScript Performance

This runbook explains how FigOps tracks compiler performance and how to respond when type-level cost starts rising. It is operational guidance, not a copy of TypeScript's documentation.

## Commands

- `pnpm typecheck`: normal project typecheck. This can use incremental `.tsbuildinfo` cache files for local speed.
- `pnpm typecheck:diagnostics`: cold root diagnostics with `tsc --extendedDiagnostics`, budget checks, and ranked source-complexity hints.
- `pnpm typecheck:diagnostics:all`: cold diagnostics for root, API, and contracts projects so compiler cost can be localized by lane.

Diagnostics are intentionally cold. They pass `--incremental false` so the report measures type complexity instead of cache behavior.

## Budget Policy

FigOps uses three TypeScript compiler-performance gates:

- **Hard budgets:** release-blocking ceilings for severe compiler bloat. These remain intentionally roomy so routine local timing variance does not fail the build.
- **Warning budgets:** tighter early-warning thresholds. These do not fail the diagnostics lane, but they make type growth visible before it reaches a hard ceiling.
- **Tracked baselines:** per-project metrics in `scripts/typescript-diagnostics-baseline.json`. A run fails when a metric regresses beyond its configured multiplier from the tracked baseline.

Current warning budgets:

- files: `2200`
- types: `220000`
- instantiations: `650000`
- memory: `950000K`
- check time: `12000ms`
- total time: `35000ms`

Current regression thresholds:

- files: `1.15x`
- types: `1.20x`
- instantiations: `1.25x`
- memory: `1.20x`
- check time: `1.50x`
- total time: `1.50x`

This means a hard budget proves only that the codebase is not catastrophically slow. Warning budgets and baseline thresholds are the app-specific signals that catch gradual drift. When an intentional refactor improves or knowingly expands the type surface, update the baseline with:

```bash
node scripts/check-typescript-diagnostics.mjs --all-projects --write-baseline scripts/typescript-diagnostics-baseline.json
```

Only update the baseline after reviewing the source-complexity hints and confirming the new numbers are intentional.

## Metrics

- **Types:** number of types created by the compiler. Growth usually means wider source inclusion, generated type reach, large inferred structures, or broad ambient type exposure.
- **Instantiations:** number of generic/conditional/mapped type instantiations. This is the main signal for runaway type-level work.
- **Memory:** compiler memory used. High memory can indicate too many files, too much generated type surface, or expensive relationship checks.
- **Check time:** time spent type-checking after parsing and binding. This is the main wall-clock cost to optimize.
- **Total time:** full compiler run time, including parse, bind, check, and program setup.

The budget guard is not the only signal. A result can be green while still showing a trend that should guide refactoring.

## Current Hotspot Signals

The diagnostics source scan ranks patterns that commonly inflate TypeScript work:

- recursive generated DTO wrappers
- schema-derived types
- generated OpenAPI imports
- large `as const satisfies` catalogs

Treat these as investigation leads, not automatic failures. Confirm with `typecheck:diagnostics:all`, focused typecheck runs, and local diffs before changing architecture.

## Preferred Fixes

Use this order before raising budgets:

1. Use narrow imports. Avoid importing generated OpenAPI surfaces into files that only need a small stable shape.
2. Keep generated DTOs in Infrastructure. Do not let generated types leak into Domain, Application, UI, or PublicAPI.
3. Use the `name complex types` rule: prefer explicit named interfaces or aliases for large inferred return values and schema outputs.
4. Reduce repeated schema-derived types. Derive once, export a named type, and reuse it where that keeps code readable.
5. Keep project boundaries explicit. Root, API, and contracts should be measurable separately.
6. Recombine or simplify files if a split creates heavy barrel imports, circular relationship checks, or unclear responsibility boundaries.
7. Prefer interfaces over large intersections where practical, especially for composed object shapes.
8. Keep `skipLibCheck` enabled unless there is a specific reason to inspect dependency declaration files.

Do not simplify a type if it weakens a real boundary. For example, `ReadonlyApiDto` stays deeply readonly because decoded provider payloads contain readonly nested arrays, and adapters rely on that shape.

## When To Investigate

Investigate when any of these happen:

- `typecheck:diagnostics` fails a budget.
- `Types`, `Instantiations`, memory, or check time jumps after a refactor.
- a new provider or generated client expands the root diagnostics noticeably.
- a file split introduces broad imports, re-export chains, or repeated large type derivations.
- editor responsiveness gets worse even though tests pass.
- diagnostics show warning findings, even if the hard budget still passes.
- baseline regression findings fail after a dependency update, code-generation change, provider rollout, or schema refactor.

## Source Links

- TypeScript performance guidance: https://github.com/microsoft/TypeScript/wiki/Performance
- TypeScript performance tracing: https://github.com/microsoft/TypeScript/wiki/Performance-Tracing
- `extendedDiagnostics` TSConfig option: https://www.typescriptlang.org/tsconfig/extendedDiagnostics.html
