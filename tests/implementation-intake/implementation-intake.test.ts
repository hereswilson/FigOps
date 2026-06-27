import { describe, expect, it, vi } from "vitest";
import type { DesignAst } from "@modules/code-generation";
import {
  ApproveDesignUpdateCommand,
  ApproveDesignUpdateHandler,
  CompareImplementationHandler,
  CompareImplementationQuery,
  ComponentTagImplementationParser,
  DomSnapshotImplementationParser,
  AngularFrameworkImplementationParser,
  ImplementationParserRegistry,
  RazorImplementationParser,
  ReactFrameworkImplementationParser,
  StorybookCsfImplementationParser,
  SvelteFrameworkImplementationParser,
  VueFrameworkImplementationParser,
  InMemoryImplementationApprovalIntentRepository,
  compareImplementationToDesign
} from "@modules/implementation-intake";

const designAst: DesignAst = {
  sourceNodeIds: ["design-button"],
  warnings: [],
  roots: [
    {
      id: "design-button",
      kind: "component",
      name: "Primary Button",
      sourceType: "INSTANCE",
      tokens: [],
      children: [],
      component: {
        figmaComponentName: "Primary Button",
        targetComponentName: "BaseButton",
        variants: [{ name: "Variant", value: "Primary" }],
        props: { disabled: false, label: "Submit order" }
      }
    }
  ]
};

describe("implementation-intake", () => {
  it("compares implementation components to design AST with stable difference IDs", () => {
    const result = compareImplementationToDesign(designAst, {
      sourceId: "storybook:checkout",
      components: [
        {
          id: "impl-0",
          name: "BaseButton",
          props: { variant: "Secondary", disabled: false, label: "Submit order" }
        }
      ]
    });

    expect(result.differences).toEqual([
      {
        id: "variant-mismatch:design-button:variant",
        kind: "variant-mismatch",
        severity: "review",
        designNodeId: "design-button",
        implementationNodeId: "impl-0",
        path: "BaseButton.variant",
        designValue: "Primary",
        implementationValue: "Secondary",
        message: "BaseButton variant differs: design is Primary, implementation is Secondary."
      }
    ]);
  });

  it("parses simple JSX/Razor component tags into implementation AST", () => {
    const ast = new ComponentTagImplementationParser().parse({
      sourceId: "pr:42",
      sourceKind: "jsx",
      source: '<BaseButton variant="Primary" disabled={false} label="Submit order" />'
    });

    expect(ast).toEqual({
      sourceId: "pr:42",
      components: [
        {
          id: "pr:42:BaseButton:0",
          name: "BaseButton",
          props: {
            variant: "Primary",
            disabled: false,
            label: "Submit order"
          }
        }
      ]
    });
  });

  it("parses Storybook CSF args and render components into implementation AST", () => {
    const ast = new StorybookCsfImplementationParser().parse({
      sourceId: "storybook:checkout",
      sourceKind: "storybook",
      source: `
        export const Primary = {
          args: {
            variant: "Primary",
            disabled: false,
            label: "Submit order"
          },
          render: (args) => <BaseButton {...args} />
        };
      `
    });

    expect(ast).toEqual({
      sourceId: "storybook:checkout",
      components: [
        {
          id: "storybook:checkout:BaseButton:0",
          name: "BaseButton",
          props: {
            variant: "Primary",
            disabled: false,
            label: "Submit order"
          }
        }
      ]
    });
  });

  it("parses Razor component edge cases into implementation AST", () => {
    const ast = new RazorImplementationParser().parse({
      sourceId: "razor:checkout",
      sourceKind: "razor",
      source: `
        <MudButton Variant="Variant.Filled" Disabled="true">Submit order</MudButton>
        <RadzenButton Text="Cancel" Disabled="false" />
      `
    });

    expect(ast).toEqual({
      sourceId: "razor:checkout",
      components: [
        {
          id: "razor:checkout:MudButton:0",
          name: "MudButton",
          props: {
            variant: "Filled",
            disabled: true,
            text: "Submit order"
          }
        },
        {
          id: "razor:checkout:RadzenButton:1",
          name: "RadzenButton",
          props: {
            text: "Cancel",
            disabled: false
          }
        }
      ]
    });
  });

  it("parses exported DOM snapshots into implementation AST", () => {
    const ast = new DomSnapshotImplementationParser().parse({
      sourceId: "dom:checkout",
      sourceKind: "dom",
      source: `
        <section>
          <button data-component="BaseButton" data-variant="Primary" disabled class="btn primary">
            Submit order
          </button>
          <article data-component="CheckoutCard" data-size="Large"></article>
        </section>
      `
    });

    expect(ast).toEqual({
      sourceId: "dom:checkout",
      components: [
        {
          id: "dom:checkout:BaseButton:0",
          name: "BaseButton",
          props: {
            variant: "Primary",
            disabled: true,
            className: "btn primary",
            text: "Submit order"
          }
        },
        {
          id: "dom:checkout:CheckoutCard:1",
          name: "CheckoutCard",
          props: {
            size: "Large"
          }
        }
      ]
    });
  });

  it("captures implementation tokens, layout, resizing, and states from DOM snapshots", () => {
    const ast = new DomSnapshotImplementationParser().parse({
      sourceId: "dom:checkout",
      sourceKind: "dom",
      source: `
        <div
          data-component="CheckoutShell"
          data-layout-direction="row"
          data-layout-gap="12"
          data-resizing-horizontal="fill"
          data-resizing-vertical="hug"
          data-token-fills="Color/Surface:#fafaf5"
          data-state-selected="true"
        ></div>
      `
    });

    expect(ast.components[0]).toMatchObject({
      name: "CheckoutShell",
      tokens: [{ property: "fills", name: "Color/Surface", value: "#fafaf5" }],
      layout: {
        direction: "row",
        gap: 12,
        resizing: { horizontal: "fill", vertical: "hug" }
      },
      states: [{ name: "selected", value: true }]
    });
  });

  it("reports token, layout, state, and resizing differences with stable IDs", () => {
    const result = compareImplementationToDesign(
      {
        sourceNodeIds: ["layout-1"],
        warnings: [],
        roots: [
          {
            id: "layout-1",
            kind: "layout",
            name: "CheckoutShell",
            sourceType: "FRAME",
            tokens: [{ property: "fills", name: "Color/Surface", fallbackValue: "#fafaf5" }],
            constraints: { horizontal: "scale", vertical: "top-bottom" },
            resizing: { horizontal: "fill", vertical: "hug" },
            layout: {
              direction: "row",
              gap: 12,
              padding: { top: 0, right: 0, bottom: 0, left: 0 }
            },
            children: [
              {
                id: "button-1",
                kind: "component",
                name: "Primary Button",
                sourceType: "INSTANCE",
                tokens: [],
                children: [],
                component: {
                  figmaComponentName: "Primary Button",
                  targetComponentName: "BaseButton",
                  states: [{ name: "Selected", value: true }]
                }
              }
            ]
          }
        ]
      },
      {
        sourceId: "dom:checkout",
        components: [
          {
            id: "impl-shell",
            name: "CheckoutShell",
            tokens: [{ property: "fills", name: "Color/Surface", value: "#ffffff" }],
            layout: {
              direction: "column",
              gap: 8,
              resizing: { horizontal: "hug", vertical: "hug" }
            }
          },
          {
            id: "impl-button",
            name: "BaseButton",
            states: [{ name: "selected", value: false }]
          }
        ]
      }
    );

    expect(result.differences).toEqual([
      {
        id: "token-mismatch:layout-1:fills",
        kind: "token-mismatch",
        severity: "review",
        designNodeId: "layout-1",
        implementationNodeId: "impl-shell",
        path: "CheckoutShell.tokens.fills",
        designValue: "#fafaf5",
        implementationValue: "#ffffff",
        message: "CheckoutShell token fills differs: design is #fafaf5, implementation is #ffffff."
      },
      {
        id: "layout-direction-mismatch:layout-1",
        kind: "layout-direction-mismatch",
        severity: "review",
        designNodeId: "layout-1",
        implementationNodeId: "impl-shell",
        path: "CheckoutShell.layout.direction",
        designValue: "row",
        implementationValue: "column",
        message: "CheckoutShell layout direction differs: design is row, implementation is column."
      },
      {
        id: "spacing-mismatch:layout-1:gap",
        kind: "spacing-mismatch",
        severity: "review",
        designNodeId: "layout-1",
        implementationNodeId: "impl-shell",
        path: "CheckoutShell.layout.gap",
        designValue: 12,
        implementationValue: 8,
        message: "CheckoutShell layout gap differs: design is 12, implementation is 8."
      },
      {
        id: "resizing-mismatch:layout-1:horizontal",
        kind: "resizing-mismatch",
        severity: "review",
        designNodeId: "layout-1",
        implementationNodeId: "impl-shell",
        path: "CheckoutShell.resizing.horizontal",
        designValue: "fill",
        implementationValue: "hug",
        message: "CheckoutShell resizing horizontal differs: design is fill, implementation is hug."
      },
      {
        id: "state-mismatch:button-1:selected",
        kind: "state-mismatch",
        severity: "review",
        designNodeId: "button-1",
        implementationNodeId: "impl-button",
        path: "BaseButton.state.selected",
        designValue: true,
        implementationValue: false,
        message: "BaseButton state selected differs: design is true, implementation is false."
      }
    ]);
  });

  it.each([
    [
      "React",
      new ReactFrameworkImplementationParser(),
      "react" as const,
      'export const Checkout = () => <BaseButton variant="Primary" disabled={false} label="Submit order" />;'
    ],
    [
      "Vue",
      new VueFrameworkImplementationParser(),
      "vue" as const,
      '<template><BaseButton variant="Primary" :disabled="false" label="Submit order" /></template>'
    ],
    [
      "Svelte",
      new SvelteFrameworkImplementationParser(),
      "svelte" as const,
      '<script>import BaseButton from "./BaseButton.svelte";</script><BaseButton variant="Primary" disabled={false} label="Submit order" />'
    ],
    [
      "Angular",
      new AngularFrameworkImplementationParser(),
      "angular" as const,
      '<base-button [variant]="\'Primary\'" [disabled]="false" label="Submit order"></base-button>'
    ]
  ])("parses %s framework source into implementation AST", (_label, parser, sourceKind, source) => {
    expect(
      parser.parse({
        sourceId: `${sourceKind}:checkout`,
        sourceKind,
        source
      })
    ).toEqual({
      sourceId: `${sourceKind}:checkout`,
      components: [
        {
          id: `${sourceKind}:checkout:BaseButton:0`,
          name: "BaseButton",
          props: {
            variant: "Primary",
            disabled: false,
            label: "Submit order"
          }
        }
      ]
    });
  });

  it("compares parsed implementation source without writing approval intents", async () => {
    const repository = new InMemoryImplementationApprovalIntentRepository();
    const handler = new CompareImplementationHandler(new ComponentTagImplementationParser());

    const result = await handler.handle(
      new CompareImplementationQuery(
        designAst,
        '<BaseButton variant="Secondary" disabled={false} label="Submit order" />',
        "jsx",
        "pr:42"
      )
    );

    expect(result.differences).toHaveLength(1);
    await expect(repository.list()).resolves.toEqual([]);
  });

  it("routes parser selection by implementation source kind", async () => {
    const handler = new CompareImplementationHandler(
      new ImplementationParserRegistry({
        jsx: new ComponentTagImplementationParser(),
        storybook: new StorybookCsfImplementationParser()
      })
    );

    const result = await handler.handle(
      new CompareImplementationQuery(
        designAst,
        `
          export const Primary = {
            args: { variant: "Secondary", disabled: false, label: "Submit order" },
            render: (args) => <BaseButton {...args} />
          };
        `,
        "storybook",
        "storybook:checkout"
      )
    );

    expect(result.differences[0]).toMatchObject({
      id: "variant-mismatch:design-button:variant",
      implementationValue: "Secondary"
    });
  });

  it("stores explicit designer approval intents only through the approval command", async () => {
    const repository = new InMemoryImplementationApprovalIntentRepository();
    const published = vi.fn();
    const handler = new ApproveDesignUpdateHandler(repository, published);

    const intent = await handler.handle(
      new ApproveDesignUpdateCommand("variant-mismatch:design-button:variant", "accept-implementation", "Approved in QA")
    );

    expect(intent).toMatchObject({
      differenceId: "variant-mismatch:design-button:variant",
      action: "accept-implementation",
      note: "Approved in QA"
    });
    await expect(repository.list()).resolves.toEqual([intent]);
    expect(published).toHaveBeenCalledWith(intent);
  });
});
