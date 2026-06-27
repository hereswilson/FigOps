# ADR 0001: Testing Governance Harness

Status: Accepted

## Context

FigOps has many architectural surfaces: Figma plugin runtime, React UI, provider adapters, backend scaffold, shared contracts, security, performance, resilience, generated clients, and manual Figma verification. A flat test suite would make it difficult for humans or agents to decide which tests to add or run.

## Decision

Use a governed testing harness made of:

- test harness manifest
- test evidence registry
- source-test obligations
- docs and meta tests
- release/manual verification docs
- ADR-backed exceptions

Governance tests should fail for missing evidence, unsafe claims, untested source surfaces, stale docs, unsupported provider capabilities, and untracked exceptions.

## Consequences

- New production source requires evidence.
- New test lanes require manifest and documentation updates.
- Exceptions need an ADR-backed explanation instead of silent omission.
- The harness has maintenance cost, but that cost is intentional because FigOps targets enterprise-grade workflows.
