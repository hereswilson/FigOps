import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("backend D1 migrations", () => {
  it("defines the usage-event schema required by CloudflareBackendStorage", () => {
    const migration = readMigration("0001_backend_state.sql");

    expect(migration).toMatch(/create table if not exists usage_events/i);
    ["id", "session_id", "event_name", "occurred_at"].forEach((column) => {
      expect(migration, `missing usage_events.${column}`).toContain(column);
    });
    expect(migration).toMatch(/primary key\s*\(id\)/i);
    expect(migration).toMatch(/create index if not exists usage_events_session_id_idx/i);
    expect(migration).toMatch(/create index if not exists usage_events_occurred_at_idx/i);
  });

  it("defines the backend job schema required by queued transport workflows", () => {
    const migration = readMigration("0001_backend_state.sql");

    expect(migration).toMatch(/create table if not exists backend_jobs/i);
    ["id", "kind", "status", "message", "created_at", "updated_at"].forEach((column) => {
      expect(migration, `missing backend_jobs.${column}`).toContain(column);
    });
    expect(migration).toMatch(/primary key\s*\(id\)/i);
    expect(migration).toMatch(/create index if not exists backend_jobs_status_idx/i);
    expect(migration).toMatch(/create index if not exists backend_jobs_updated_at_idx/i);
  });

  it("keeps migrations free of token or secret columns by default", () => {
    const migration = readMigration("0001_backend_state.sql");

    expect(migration).not.toMatch(/token|secret|password|credential/i);
  });
});

const readMigration = (fileName: string): string =>
  readFileSync(join(process.cwd(), "apps/api/migrations", fileName), "utf8");
