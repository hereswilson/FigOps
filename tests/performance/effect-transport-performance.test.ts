import { Schema } from "effect";
import { describe, expect, it, vi } from "vitest";
import type { FetchLike } from "@core/http/FetchLike";
import { EffectGraphQlClient, EffectJsonHttpClient } from "@core/http/EffectProviderHttp";
import {
  expectTailLatencyWithinBudget,
  measureTailLatency
} from "./latencyBudget";

const GitHubBranchListSchema = Schema.Array(
  Schema.Struct({
    name: Schema.String,
    commit: Schema.optional(
      Schema.Struct({
        sha: Schema.String
      })
    )
  })
);

const LinearIssueDataSchema = Schema.Struct({
  issue: Schema.Struct({
    id: Schema.String,
    identifier: Schema.String,
    title: Schema.String,
    description: Schema.optional(Schema.Union(Schema.String, Schema.Null))
  })
});

describe("Effect transport performance", () => {
  it("keeps schema-backed JSON transport within p95 and p99 budgets", async () => {
    const payload = Array.from({ length: 100 }, (_, index) => ({
      name: `feature/${index}`,
      commit: { sha: `sha-${index}` }
    }));
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => payload
    }));
    const client = new EffectJsonHttpClient(fetcher, "GitHub");
    let branchCount = 0;

    const metrics = await measureTailLatency(
      async () => {
        const branches = await client.getJsonDecoded(
          "https://api.github.com/repos/figops/app/branches",
          GitHubBranchListSchema,
          { timeoutMs: 1_000 }
        );
        branchCount = branches.length;
      },
      { samples: 30, warmup: 5 }
    );

    expect(branchCount).toBe(100);
    expectTailLatencyWithinBudget(metrics, { p50Ms: 23, p95Ms: 30, p99Ms: 60 });
  });

  it("keeps schema-backed GraphQL transport within p95 and p99 budgets", async () => {
    const payload = {
      data: {
        issue: {
          id: "linear-issue-uuid",
          identifier: "LIN-42",
          title: "Checkout",
          description: "Acceptance Criteria"
        }
      }
    };
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => payload
    }));
    const client = new EffectGraphQlClient(fetcher, {
      endpoint: "https://api.linear.app/graphql",
      provider: "Linear"
    });
    let title = "";

    const metrics = await measureTailLatency(
      async () => {
        const data = await client.sendDecoded(
          "query FigOpsLinearIssue($id: String!) { issue(id: $id) { id identifier title description } }",
          { id: "LIN-42" },
          LinearIssueDataSchema,
          { timeoutMs: 1_000 }
        );
        title = data.issue.title;
      },
      { samples: 30, warmup: 5 }
    );

    expect(title).toBe("Checkout");
    expectTailLatencyWithinBudget(metrics, { p50Ms: 23, p95Ms: 30, p99Ms: 60 });
  });
});
