import { afterEach, describe, expect, it, vi } from "vitest";
import type { PluginBridgeResponseEnvelope } from "@core/plugin-bridge/PluginBridge";

type CodegenHandler = (event: {
  readonly node: SceneNode;
  readonly language: string;
}) => CodegenResult[] | Promise<CodegenResult[]>;

interface RuntimeHarness {
  readonly figma: {
    readonly codegen: {
      readonly on: ReturnType<typeof vi.fn>;
    };
    readonly clientStorage: {
      readonly deleteAsync: ReturnType<typeof vi.fn>;
      readonly getAsync: ReturnType<typeof vi.fn>;
      readonly setAsync: ReturnType<typeof vi.fn>;
    };
    readonly currentPage: {
      selection: SceneNode[];
    };
    readonly on: ReturnType<typeof vi.fn>;
    readonly parameters: {
      readonly on: ReturnType<typeof vi.fn>;
    };
    readonly showUI: ReturnType<typeof vi.fn>;
    readonly ui: {
      onmessage: ((message: unknown) => void) | undefined;
      readonly postMessage: ReturnType<typeof vi.fn>;
      readonly resize: ReturnType<typeof vi.fn>;
    };
  };
  readonly generateCode: (event: { readonly node: SceneNode; readonly language: string }) => Promise<CodegenResult[]>;
}

describe("Figma selected-node Dev Mode codegen", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("generates TSX snippets from realistic selected frame, component, text, and auto-layout data", async () => {
    const runtime = await bootRuntime();

    const [generated] = await runtime.generateCode({
      language: "TYPESCRIPT",
      node: checkoutActionsFrame()
    });

    expect(generated).toMatchObject({
      language: "TYPESCRIPT",
      title: "React JSX"
    });
    expect(generated.code).toContain('<div className="stack stack-row"');
    expect(generated.code).toContain(
      'data-figops-constraints="horizontal:scale;vertical:top-bottom"'
    );
    expect(generated.code).toContain(
      'data-figops-resizing="horizontal:fill;vertical:hug;grow:1;align:stretch;positioning:auto"'
    );
    expect(generated.code).toContain("<button>Submit order</button>");
    expect(generated.code).toContain("<span>Cancel</span>");
  }, 60_000);

  it("falls back safely for unsupported selected node types in the Dev Mode callback", async () => {
    const runtime = await bootRuntime();

    await expect(
      runtime.generateCode({
        language: "TYPESCRIPT",
        node: vectorNode("20:1", "Decorative Divider")
      })
    ).resolves.toEqual([
      expect.objectContaining({
        code: "<div />",
        language: "TYPESCRIPT",
        title: "React JSX"
      })
    ]);
  }, 60_000);

  it("returns a safe bridge snippet for empty current selection", async () => {
    const runtime = await bootRuntime();

    runtime.figma.currentPage.selection = [];
    runtime.figma.ui.onmessage?.({
      dispatch: "send",
      id: "empty-codegen",
      kind: "figops-request",
      message: {
        framework: "reactJsx",
        type: "codegen.generateSnippet"
      }
    });

    const response = await postedResponse(runtime.figma.ui.postMessage, "empty-codegen");

    expect(response).toMatchObject({
      id: "empty-codegen",
      kind: "figops-response",
      ok: true,
      value: expect.objectContaining({
        framework: "reactJsx",
        language: "TYPESCRIPT",
        sourceNodeIds: []
      })
    });
    expect((response.value as { readonly code: string }).code).toContain("Select a Figma node");
  }, 60_000);
});

const bootRuntime = async (): Promise<RuntimeHarness> => {
  vi.resetModules();
  vi.stubGlobal("__html__", "<main id=\"root\"></main>");

  let codegenHandler: CodegenHandler | undefined;
  const figma = {
    codegen: {
      on: vi.fn((eventName: string, handler: CodegenHandler) => {
        if (eventName === "generate") {
          codegenHandler = handler;
        }
      })
    },
    clientStorage: {
      deleteAsync: vi.fn(async () => undefined),
      getAsync: vi.fn(async () => undefined),
      setAsync: vi.fn(async () => undefined)
    },
    currentPage: {
      selection: [] as SceneNode[]
    },
    on: vi.fn(),
    parameters: {
      on: vi.fn()
    },
    showUI: vi.fn(),
    ui: {
      onmessage: undefined as ((message: unknown) => void) | undefined,
      postMessage: vi.fn(),
      resize: vi.fn()
    }
  };
  vi.stubGlobal("figma", figma);

  const { figOpsPluginBoot } = await import("@app/plugin");
  await figOpsPluginBoot;

  expect(codegenHandler).toEqual(expect.any(Function));

  return {
    figma,
    generateCode: async (event) => {
      const result = codegenHandler?.(event);
      return Promise.resolve(result ?? []);
    }
  };
};

const postedResponse = async (
  postMessage: ReturnType<typeof vi.fn>,
  id: string
): Promise<PluginBridgeResponseEnvelope> => {
  await vi.waitFor(() => {
    expect(postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        id,
        kind: "figops-response"
      })
    );
  });

  const call = postMessage.mock.calls.find(
    ([message]) => (message as { readonly id?: string }).id === id
  );

  return call?.[0] as PluginBridgeResponseEnvelope;
};

const checkoutActionsFrame = (): SceneNode =>
  ({
    boundVariables: {
      fills: { id: "variable:color.surface.action" },
      itemSpacing: { id: "variable:space.300" }
    },
    children: [
      {
        children: [{ characters: "Submit order", id: "10:3", name: "Label", type: "TEXT" }],
        componentProperties: {
          Disabled: { type: "BOOLEAN", value: false },
          Label: { type: "TEXT", value: "Submit order" },
          Variant: { type: "VARIANT", value: "Primary" }
        },
        id: "10:2",
        getMainComponentAsync: async () => ({ name: "Primary Button" }),
        name: "Primary Button",
        type: "INSTANCE"
      },
      { characters: "Cancel", id: "10:4", name: "Secondary Action Label", type: "TEXT" }
    ],
    constraints: {
      horizontal: "SCALE",
      vertical: "TOP_BOTTOM"
    },
    counterAxisAlignItems: "CENTER",
    fills: [
      {
        color: { b: 0.98, g: 0.97, r: 0.96 },
        opacity: 1,
        type: "SOLID"
      }
    ],
    id: "10:1",
    itemSpacing: 12,
    layoutAlign: "STRETCH",
    layoutGrow: 1,
    layoutMode: "HORIZONTAL",
    layoutPositioning: "AUTO",
    layoutSizingHorizontal: "FILL",
    layoutSizingVertical: "HUG",
    name: "Checkout Actions",
    paddingBottom: 16,
    paddingLeft: 24,
    paddingRight: 24,
    paddingTop: 16,
    primaryAxisAlignItems: "SPACE_BETWEEN",
    type: "FRAME"
  }) as unknown as SceneNode;

const vectorNode = (id: string, name: string): SceneNode =>
  ({
    id,
    name,
    type: "VECTOR"
  }) as unknown as SceneNode;
