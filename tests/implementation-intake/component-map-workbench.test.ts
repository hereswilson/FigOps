import { describe, expect, it } from "vitest";
import type { ComponentMap } from "@core/codegen/ComponentMap";
import type { DesignAst } from "@modules/code-generation";
import type { ImplementationAst } from "@modules/implementation-intake";
import {
  attachStorybookVariantLinks,
  buildComponentMapWorkbench,
  buildComponentPlayground,
  groupBreakpointFrames
} from "@modules/implementation-intake";

const designAst: DesignAst = {
  sourceNodeIds: ["mobile", "desktop"],
  warnings: [],
  roots: [
    {
      id: "mobile",
      kind: "layout",
      name: "Checkout Mobile",
      sourceType: "FRAME",
      tokens: [],
      children: [
        {
          id: "mobile-button",
          kind: "component",
          name: "Primary Button",
          sourceType: "INSTANCE",
          tokens: [],
          children: [],
          component: {
            figmaComponentName: "Primary Button",
            variants: [{ name: "Variant", value: "Primary" }],
            states: [{ name: "Disabled", value: false }],
            props: { label: "Pay now" }
          }
        }
      ],
      layout: {
        direction: "column",
        padding: { top: 16, right: 16, bottom: 16, left: 16 }
      }
    },
    {
      id: "desktop",
      kind: "layout",
      name: "Checkout Desktop",
      sourceType: "FRAME",
      tokens: [],
      children: [],
      layout: {
        direction: "row",
        padding: { top: 24, right: 24, bottom: 24, left: 24 }
      }
    }
  ]
};

const implementationAst: ImplementationAst = {
  sourceId: "storybook:checkout",
  components: [
    {
      id: "impl-button",
      name: "Button",
      props: { variant: "Primary", disabled: false, label: "Pay now", size: "lg" }
    }
  ]
};

const existingMap: ComponentMap = {
  entries: [
    {
      figmaComponentName: "Primary Button",
      targetComponentName: "Button",
      framework: "reactJsx",
      defaultProps: { variant: "primary" }
    }
  ]
};

describe("ComponentMapWorkbench", () => {
  it("suggests component mappings with confidence, manual override state, and maintenance diagnostics", () => {
    expect(buildComponentMapWorkbench(designAst, implementationAst, existingMap)).toMatchObject({
      suggestions: [
        {
          figmaComponentName: "Primary Button",
          suggestedTargetComponentName: "Button",
          confidence: 0.92,
          reason: "Existing component-map entry matches an implemented component.",
          manualOverride: false
        }
      ],
      diagnostics: [
        {
          kind: "mapped",
          figmaComponentName: "Primary Button",
          targetComponentName: "Button"
        }
      ]
    });
  });

  it("builds component playground rows from Figma variants, implementation props, snippets, and Storybook links", () => {
    const linkedMap = attachStorybookVariantLinks(existingMap, [
      {
        figmaComponentName: "Primary Button",
        variant: { name: "Variant", value: "Primary" },
        storyId: "checkout-button--primary",
        storyUrl: "https://storybook.example.com/?path=/story/checkout-button--primary",
        args: { variant: "Primary", disabled: false }
      }
    ]);

    expect(
      buildComponentPlayground({
        designAst,
        implementationAst,
        componentMap: linkedMap,
        generatedExamples: {
          Button: "<Button variant=\"primary\">Pay now</Button>"
        }
      })
    ).toEqual([
      {
        figmaComponentName: "Primary Button",
        targetComponentName: "Button",
        variants: [{ name: "Variant", value: "Primary" }],
        states: [{ name: "Disabled", value: false }],
        implementationProps: {
          disabled: false,
          label: "Pay now",
          size: "lg",
          variant: "Primary"
        },
        generatedExample: "<Button variant=\"primary\">Pay now</Button>",
        storybookLinks: [
          {
            storyId: "checkout-button--primary",
            storyUrl: "https://storybook.example.com/?path=/story/checkout-button--primary",
            args: { variant: "Primary", disabled: false },
            variant: { name: "Variant", value: "Primary" }
          }
        ]
      }
    ]);
  });

  it("matches nested implementation children when building component playground rows", () => {
    const nestedImplementationAst: ImplementationAst = {
      sourceId: "storybook:nested",
      components: [
        {
          id: "impl-shell",
          name: "Shell",
          children: [
            {
              id: "impl-button-nested",
              name: "Button",
              props: { variant: "Primary", disabled: false, label: "Pay now" }
            }
          ]
        }
      ]
    };

    expect(
      buildComponentPlayground({
        designAst,
        implementationAst: nestedImplementationAst,
        componentMap: existingMap
      })
    ).toEqual([
      expect.objectContaining({
        targetComponentName: "Button",
        implementationProps: {
          disabled: false,
          label: "Pay now",
          variant: "Primary"
        }
      })
    ]);
  });

  it("groups mobile, tablet, desktop, and wide frames into one responsive handoff package", () => {
    expect(
      groupBreakpointFrames({
        sourceNodeIds: ["m", "t", "d", "w"],
        warnings: [],
        roots: [
          frame("m", "Account Mobile"),
          frame("t", "Account Tablet"),
          frame("d", "Account Desktop"),
          frame("w", "Account Wide")
        ]
      })
    ).toEqual({
      packageName: "Account",
      frames: [
        { breakpoint: "mobile", nodeId: "m", frameName: "Account Mobile" },
        { breakpoint: "tablet", nodeId: "t", frameName: "Account Tablet" },
        { breakpoint: "desktop", nodeId: "d", frameName: "Account Desktop" },
        { breakpoint: "wide", nodeId: "w", frameName: "Account Wide" }
      ],
      missingBreakpoints: []
    });
  });
});

const frame = (id: string, name: string): DesignAst["roots"][number] => ({
  id,
  kind: "layout",
  name,
  sourceType: "FRAME",
  tokens: [],
  children: [],
  layout: {
    direction: "row",
    padding: { top: 0, right: 0, bottom: 0, left: 0 }
  }
});
