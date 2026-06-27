import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

describe("Figma runtime smoke", () => {
  it("boots the plugin shell, bridges UI messages, and registers Dev Mode codegen", async () => {
    vi.resetModules();
    vi.stubGlobal("__html__", "<main id=\"root\"></main>");

    let codegenHandler:
      | ((event: { readonly node: SceneNode; readonly language: string }) => Promise<CodegenResult[]>)
      | undefined;
    let parameterInputHandler:
      | ((event: {
          readonly query: string;
          readonly result: { readonly setSuggestions: (suggestions: readonly unknown[]) => void };
        }) => void)
      | undefined;
    let runHandler:
      | ((event: {
          readonly command?: string;
          readonly parameters?: Record<string, string>;
        }) => void)
      | undefined;
    const figma = {
      codegen: {
        on: vi.fn((eventName: string, handler: typeof codegenHandler) => {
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
        selection: []
      },
      on: vi.fn((eventName: string, handler: typeof runHandler) => {
        if (eventName === "run") {
          runHandler = handler;
        }
      }),
      parameters: {
        on: vi.fn((eventName: string, handler: typeof parameterInputHandler) => {
          if (eventName === "input") {
            parameterInputHandler = handler;
          }
        })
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

    expect(figma.showUI).toHaveBeenCalledWith("<main id=\"root\"></main>", {
      height: 720,
      themeColors: true,
      width: 520
    });
    expect(figma.codegen.on).toHaveBeenCalledWith("generate", expect.any(Function));
    expect(figma.parameters.on).toHaveBeenCalledWith("input", expect.any(Function));
    expect(figma.on).toHaveBeenCalledWith("run", expect.any(Function));
    expect(figma.ui.onmessage).toEqual(expect.any(Function));

    figma.ui.onmessage?.({
      dispatch: "send",
      id: "settings-1",
      kind: "figops-request",
      message: { type: "settings.getActiveSettings" }
    });

    await vi.waitFor(() => {
      expect(figma.ui.postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "settings-1",
          kind: "figops-response",
          ok: true,
          value: expect.objectContaining({
            activeIssueTracker: "azure-devops"
          })
        })
      );
    });

    figma.ui.onmessage?.({
      dispatch: "send",
      id: "resize-1",
      kind: "figops-request",
      message: {
        preset: "wide",
        size: { height: 720, width: 720 },
        type: "app.resizePluginUi"
      }
    });

    expect(figma.ui.resize).toHaveBeenCalledWith(720, 720);
    expect(figma.ui.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "resize-1",
        kind: "figops-response",
        ok: true,
        value: true
      })
    );

    const setSuggestions = vi.fn();
    parameterInputHandler?.({
      query: "UX-42",
      result: { setSuggestions }
    });
    expect(setSuggestions).toHaveBeenCalledWith([
      expect.objectContaining({
        data: "UX-42",
        name: "Open UX-42"
      })
    ]);

    runHandler?.({
      command: "syncFigOps",
      parameters: { "work-item": "UX-42" }
    });
    expect(figma.ui.postMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        command: "syncFigOps",
        kind: "figops-runtime-event",
        parameters: { "work-item": "UX-42" },
        type: "app.relaunch"
      })
    );

    await expect(
      codegenHandler?.({
        language: "TYPESCRIPT",
        node: textNode("1:2", "Submit")
      })
    ).resolves.toEqual([
      expect.objectContaining({
        code: expect.stringContaining("Submit"),
        language: "TYPESCRIPT",
        title: "React JSX"
      })
    ]);

    vi.unstubAllGlobals();
  }, 15_000);

  it("provides URL globals when the Figma main sandbox omits browser URL APIs", async () => {
    vi.resetModules();
    const nativeUrl = globalThis.URL;
    const nativeUrlSearchParams = globalThis.URLSearchParams;
    const { ensureFigmaMainRuntimeGlobals } = await import("@app/figmaMainRuntimeGlobals");

    try {
      Object.defineProperty(globalThis, "URL", { configurable: true, value: undefined });
      Object.defineProperty(globalThis, "URLSearchParams", { configurable: true, value: undefined });

      ensureFigmaMainRuntimeGlobals();

      expect(new URL("https://example.test/path?token=redacted").hostname).toBe("example.test");
      expect(new URL("/child", "https://example.test/root/page").href).toBe("https://example.test/child");
      expect(new URLSearchParams({ q: "a b" }).toString()).toBe("q=a+b");
    } finally {
      Object.defineProperty(globalThis, "URL", { configurable: true, value: nativeUrl });
      Object.defineProperty(globalThis, "URLSearchParams", {
        configurable: true,
        value: nativeUrlSearchParams
      });
    }
  });

  it("declares Figma parameter and relaunch affordances in the manifest", async () => {
    const manifest = await import("../../manifest.json");

    expect(manifest.default.parameters).toEqual([
      expect.objectContaining({
        allowFreeform: true,
        key: "work-item",
        name: "Work item"
      })
    ]);
    expect(manifest.default.relaunchButtons).toEqual([
      expect.objectContaining({
        command: "syncFigOps",
        name: "Sync FigOps"
      })
    ]);
  });

  it("wires the packaged Figma runtime to the live provider registry", () => {
    const source = readFileSync("src/app/pluginRuntime.ts", "utf8");

    expect(source).toContain('from "./TaskProviderRegistrySetup"');
    expect(source).toContain("providerRegistryFactory: createTaskProviderRegistry");
    expect(source).toContain("liveWrites: true");
  });
});

const textNode = (id: string, text: string): SceneNode =>
  ({
    characters: text,
    id,
    name: "Button Label",
    type: "TEXT"
  }) as SceneNode;
