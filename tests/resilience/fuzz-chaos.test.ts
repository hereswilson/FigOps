import { Schema } from "effect";
import { describe, expect, it, vi } from "vitest";
import { StorageBackedCacheProvider } from "@core/cache/StorageBackedCacheProvider";
import { toAppError, serializeAppError } from "@core/errors/AppError";
import type { FetchLike } from "@core/http/FetchLike";
import { EffectJsonHttpClient } from "@core/http/EffectProviderHttp";
import { Mediator } from "@core/messaging/Mediator";
import type { PluginBridgeRequestEnvelope } from "@core/plugin-bridge/PluginBridge";
import { handlePluginBridgeMessage } from "@core/plugin-bridge/handlePluginBridgeMessage";
import { createGenericProviderProfile } from "@core/platform/ProviderProfile";
import type { IStorageProvider } from "@core/storage/IStorageProvider";
import { buildDesignAst } from "@modules/code-generation/Domain/DesignAst";
import { createDefaultSettings } from "@modules/settings-management";
import { createComponentMap } from "@modules/settings-management/Domain/ComponentMapFactory";
import { settingsDraftForSave } from "@modules/settings-management/UI/SettingsPanelModel";
import { sanitizeRichText } from "@modules/task-management/Domain/sanitizeRichText";
import { comparePixelBuffers } from "@modules/visual-qa";
import type { SelectionNodeSnapshot, SelectionSnapshot } from "@core/figma/SelectionSnapshot";

describe("fuzz and chaos resilience", () => {
  it("redacts fuzzed secret shapes before serializing app errors", () => {
    const secretCases = [
      { secret: "ghp_SECRET1234567890", message: "raw GitHub token ghp_SECRET1234567890" },
      { secret: "github_pat_SECRET1234567890", message: "raw fine-grained token github_pat_SECRET1234567890" },
      { secret: "glpat-SECRET1234567890", message: "raw GitLab token glpat-SECRET1234567890" },
      { secret: "bbt_SECRET1234567890", message: "raw Bitbucket token bbt_SECRET1234567890" },
      { secret: "private-secret", message: "PRIVATE-TOKEN: private-secret" },
      { secret: "api-secret", message: "x-api-key=api-secret" },
      { secret: "token-secret", message: "Authorization: token token-secret" }
    ];

    secretCases.forEach(({ secret, message }) => {
      const serialized = serializeAppError(
        toAppError(new Error(message), { operation: "fuzz.redaction", slice: "core" })
      );

      expect(JSON.stringify(serialized)).not.toContain(secret);
      expect(serialized.message).toContain("[redacted]");
    });
  });

  it("always posts a safe bridge response for malformed plugin messages", async () => {
    const mediator = new Mediator();
    const posted: unknown[] = [];
    const malformedMessages: PluginBridgeRequestEnvelope[] = [
      {
        id: "missing-message",
        kind: "figops-request",
        dispatch: "send",
        message: null as unknown as PluginBridgeRequestEnvelope["message"]
      },
      {
        id: "missing-type",
        kind: "figops-request",
        dispatch: "send",
        message: { token: "secret-token" } as unknown as PluginBridgeRequestEnvelope["message"]
      },
      {
        id: "bad-dispatch",
        kind: "figops-request",
        dispatch: "explode" as PluginBridgeRequestEnvelope["dispatch"],
        message: { type: "settings.getActive" } as PluginBridgeRequestEnvelope["message"]
      }
    ];

    for (const message of malformedMessages) {
      await handlePluginBridgeMessage(mediator, message, (response) => posted.push(response));
    }

    expect(posted).toHaveLength(malformedMessages.length);
    posted.forEach((response) => {
      expect(response).toMatchObject({
        kind: "figops-response",
        ok: false,
        error: expect.objectContaining({
          code: expect.stringContaining("core."),
          correlationId: expect.any(String),
          message: expect.any(String),
          slice: "core"
        })
      });
    });
    expect(JSON.stringify(posted)).not.toContain("secret-token");
  });

  it("treats corrupted or stale cache entries as misses without leaking storage-delete failures", async () => {
    const deleteFailure = vi.fn(async () => {
      throw new Error("clientStorage delete failed");
    });
    const corruptedStorage = storageWithGetValue({
      value: "corrupt",
      writtenAt: 1_000
    });
    const staleStorage = storageWithGetValue({
      value: "stale",
      writtenAt: 1_000,
      expiresAt: 1_001
    });
    staleStorage.delete = deleteFailure;

    await expect(new StorageBackedCacheProvider(corruptedStorage, () => 2_000).get("bad")).resolves
      .toBeNull();
    await expect(new StorageBackedCacheProvider(staleStorage, () => 2_000).get("stale")).resolves
      .toBeNull();
    expect(deleteFailure).toHaveBeenCalledWith("stale");
  });

  it("does not throw for fuzzed component-map JSON or malformed provider profiles", () => {
    const malformedComponentMaps = [
      "{}",
      "[null]",
      "[{}]",
      '[{"figmaComponentName":42,"targetComponentName":true}]',
      '[{"figmaComponentName":" Button ","targetComponentName":" ","imports":[null,42," ./Button "]}]'
    ];

    malformedComponentMaps.forEach((json) => {
      expect(() => settingsDraftForSave(json, createDefaultSettings())).not.toThrow();
      expect(settingsDraftForSave(json, createDefaultSettings()).ok).toBe(false);
    });

    const random = seededRandom(1337);
    for (let index = 0; index < 40; index += 1) {
      const profile = randomObject(random);
      expect(() => createGenericProviderProfile("github-enterprise-server", profile as any)).not
        .toThrow();
      expect(() => createComponentMap({ entries: [profile as any] })).not.toThrow();
    }
  });

  it("redacts token-like values from Effect schema decode failures", async () => {
    const secret = "ghp_SECRET1234567890";
    const fetcher = vi.fn<FetchLike>(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => ({ id: secret, title: "Checkout" })
    }));
    const schema = Schema.Struct({
      id: Schema.Number,
      title: Schema.String
    });

    const error = await new EffectJsonHttpClient(fetcher, "GitHub")
      .getJsonDecoded(
        "https://api.example.test/issue",
        schema
      )
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({ kind: "decode" });
    expect(error instanceof Error ? error.message : String(error)).not.toContain(secret);
  });

  it("keeps sanitizer, visual diff, and DesignAst invariants stable across fuzzed inputs", () => {
    const random = seededRandom(2026);

    for (let index = 0; index < 35; index += 1) {
      const html = fuzzHtml(random, index);
      const sanitized = sanitizeRichText(html);
      expect(sanitized).not.toMatch(/<\s*script/i);
      expect(sanitized).not.toMatch(/\son[a-z]+\s*=/i);
      expect(sanitized).not.toMatch(/javascript:/i);

      const baseline = randomPixelBuffer(random, 4, 3);
      const candidate = randomPixelBuffer(random, 4, 3);
      const left = comparePixelBuffers(baseline, candidate, { pixelThreshold: 0.05 });
      const right = comparePixelBuffers(candidate, baseline, { pixelThreshold: 0.05 });
      expect(left.differentPixels).toBe(right.differentPixels);
      expect(left.maxDelta).toBe(right.maxDelta);
      expect(comparePixelBuffers(baseline, baseline).passes).toBe(true);

      const snapshot = randomSnapshot(random, index);
      const ast = buildDesignAst(snapshot, { entries: [] });
      expect(ast.sourceNodeIds).toEqual(snapshot.selectedNodeIds);
      expect(ast.roots).toHaveLength(snapshot.nodes.length);
      expect(ast.warnings.every((warning) => warning.nodeId.length > 0)).toBe(true);
    }
  });
});

const storageWithGetValue = (value: unknown): IStorageProvider => ({
  get: async <TValue,>() => value as TValue | null,
  set: vi.fn(async () => undefined),
  delete: vi.fn(async () => undefined)
});

const seededRandom = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
};

const randomObject = (random: () => number): Record<string, unknown> => {
  const values: unknown[] = [
    undefined,
    null,
    "",
    "  value  ",
    42,
    true,
    ["", " ./Button ", 7],
    { nested: "shape" }
  ];
  return {
    baseUrl: pick(random, values),
    figmaComponentName: pick(random, values),
    imports: pick(random, values),
    targetComponentName: pick(random, values),
    token: pick(random, values),
    workspace: pick(random, values)
  };
};

const pick = <TValue>(random: () => number, values: readonly TValue[]): TValue =>
  values[Math.floor(random() * values.length)];

const fuzzHtml = (random: () => number, index: number): string => {
  const eventName = pick(random, ["onclick", "onload", "onmouseover"]);
  const tag = pick(random, ["p", "div", "span"]);
  return `<${tag} ${eventName}="steal('${index}')"><a href="javascript:alert(${index})">Label ${index}</a><script>token=${random()}</script></${tag}>`;
};

const randomPixelBuffer = (
  random: () => number,
  width: number,
  height: number
): { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray } => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < data.length; index += 1) {
    data[index] = Math.floor(random() * 256);
  }
  return { width, height, data };
};

const randomSnapshot = (random: () => number, index: number): SelectionSnapshot => {
  const root = randomNode(random, `root-${index}`, 0);
  return {
    selectedNodeIds: [root.id],
    nodes: [root]
  };
};

const randomNode = (
  random: () => number,
  id: string,
  depth: number
): SelectionNodeSnapshot => {
  const type = pick(random, ["FRAME", "INSTANCE", "RECTANGLE", "TEXT"] as const);
  const children =
    depth > 1 || random() < 0.45
      ? []
      : [randomNode(random, `${id}-a`, depth + 1), randomNode(random, `${id}-b`, depth + 1)];

  return {
    id,
    name: `${type} ${id}`,
    type,
    ...(type === "TEXT" ? { text: `Text ${id}` } : {}),
    ...(type === "INSTANCE" ? { componentName: `Component ${Math.floor(random() * 8)}` } : {}),
    ...(random() > 0.5
      ? { layoutMode: pick(random, ["HORIZONTAL", "VERTICAL", "GRID", "NONE"] as const) }
      : {}),
    ...(random() > 0.5 ? { itemSpacing: Math.floor(random() * 24) } : {}),
    ...(random() > 0.5
      ? { fills: [{ type: "SOLID" as const, color: { r: random(), g: random(), b: random() } }] }
      : {}),
    ...(random() > 0.5 ? { boundVariables: { fills: `Color/${id}` } } : {}),
    ...(children.length > 0 ? { children } : {})
  };
};
