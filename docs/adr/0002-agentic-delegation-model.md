# ADR 0002: Agentic Delegation Model

Status: Accepted

## Context

Agentic work can scale by delegating across areas of responsibility, but recursive delegation can also create conflicting edits, duplicated work, unverified claims, and non-terminating loops.

## Decision

Use a finite hierarchy:

- Executive Orchestrator
- Director
- Manager
- Lead
- Worker

Delegation must be finite, scoped, and evidence-producing. This policy is finite delegation. Every delegated task needs a spawn budget, area of responsibility, non-overlapping work package, roll-up evidence, and termination condition.

## Consequences

- Subagents can be useful for independent provider, UI, performance, documentation, or backend work.
- Subagents must not spawn further agents unless the parent grants explicit budget.
- The final integrator remains responsible for verification and claims.
- Recursive spawning is treated as unsafe by default.
