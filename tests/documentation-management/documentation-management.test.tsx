import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it, vi } from "vitest";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import {
  PublishDesignSystemReleaseDocumentationHandler,
  PublishDocumentationHandler,
  PublishLivingTokenDocumentationHandler
} from "@modules/documentation-management/Application/DocumentationHandlers";
import { DocumentationPanel } from "@modules/documentation-management/UI/DocumentationPanel";
import {
  DocumentationMessageTypes,
  PublishDesignSystemReleaseDocumentationCommand,
  PublishDocumentationCommand,
  PublishLivingTokenDocumentationCommand
} from "@modules/documentation-management/PublicAPI";

describe("documentation-management slice", () => {
  it("publishes raw markdown documentation through an application handler and provider registry", async () => {
    const publisher = {
      publish: vi.fn(async () => ({
        provider: "notion" as const,
        id: "page-1",
        title: "Checkout Handoff",
        url: "https://notion.example.test/page-1",
        updated: false
      }))
    };
    const registry = {
      publisherFor: vi.fn(() => publisher)
    };

    const result = await new PublishDocumentationHandler(registry).handle(
      new PublishDocumentationCommand({
        connection: {
          provider: "notion",
          profile: {
            token: "secret-token",
            workspace: "workspace-1"
          }
        },
        markdown: "## Acceptance Criteria\n\n- Submit button exists.",
        parentId: "workspace-1",
        title: "Checkout Handoff"
      })
    );

    expect(registry.publisherFor).toHaveBeenCalledWith("notion");
    expect(publisher.publish).toHaveBeenCalledWith({
      connection: {
        provider: "notion",
        profile: {
          token: "secret-token",
          workspace: "workspace-1"
        }
      },
      markdown: "## Acceptance Criteria\n\n- Submit button exists.",
      parentId: "workspace-1",
      title: "Checkout Handoff"
    });
    expect(result).toEqual({
      provider: "notion",
      id: "page-1",
      title: "Checkout Handoff",
      url: "https://notion.example.test/page-1",
      updated: false
    });
  });

  it("builds living-token documentation in Domain and publishes it through Application", async () => {
    const publisher = {
      publish: vi.fn(async () => ({
        provider: "coda" as const,
        id: "doc-2",
        title: "Living Tokens",
        updated: true
      }))
    };
    const registry = {
      publisherFor: vi.fn(() => publisher)
    };

    await new PublishLivingTokenDocumentationHandler(registry).handle(
      new PublishLivingTokenDocumentationCommand(
        {
          connection: {
            provider: "coda",
            profile: {
              repository: "doc-123",
              token: "secret-token"
            }
          },
          existingPageId: "page-2"
        },
        {
          title: "Living Tokens",
          taskLinks: ["ADO #42"],
          tokenReferences: [
            {
              nodeName: "Primary Button",
              property: "fills",
              tokenName: "color.action.primary",
              fallbackValue: "#004cff",
              implementationStatus: "match"
            }
          ],
          providerDiagnostics: ["GitHub source-control token is read-only."],
          qaFindings: ["Desktop baseline accepted."]
        }
      )
    );

    expect(publisher.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        existingPageId: "page-2",
        markdown: expect.stringContaining(
          "Primary Button `fills` -> `color.action.primary` (fallback `#004cff`, match)"
        ),
        title: "Living Tokens"
      })
    );
  });

  it("builds design-system release documentation in Domain and publishes it through Application", async () => {
    const publisher = {
      publish: vi.fn(async () => ({
        provider: "confluence" as const,
        id: "doc-3",
        title: "Design System Release",
        updated: false
      }))
    };
    const registry = {
      publisherFor: vi.fn(() => publisher)
    };

    await new PublishDesignSystemReleaseDocumentationHandler(registry).handle(
      new PublishDesignSystemReleaseDocumentationCommand(
        {
          connection: {
            provider: "confluence",
            profile: {
              baseUrl: "https://confluence.example.test",
              token: "secret-token",
              workspace: "DS"
            }
          },
          parentId: "DS"
        },
        {
          title: "Design System Release",
          releaseSummary: "Button primitives are ready.",
          components: [
            {
              name: "Button",
              status: "implemented",
              changedLinks: ["https://figma.com/file/demo?node-id=1-2"],
              tokenCoveragePercent: 100,
              implementationLinks: ["https://github.com/acme/web/pull/42"]
            }
          ]
        }
      )
    );

    expect(publisher.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        markdown: expect.stringContaining("| Button | implemented | 100% |"),
        title: "Design System Release"
      })
    );
  });

  it("keeps documentation PublicAPI messages serializable and typed", () => {
    expect(DocumentationMessageTypes).toEqual({
      publishDocumentation: "documentation.publishDocumentation",
      publishLivingTokenDocumentation: "documentation.publishLivingTokenDocumentation",
      publishDesignSystemReleaseDocumentation:
        "documentation.publishDesignSystemReleaseDocumentation",
      published: "documentation.published"
    });
    expect(
      JSON.parse(
        JSON.stringify(
          new PublishDocumentationCommand({
            connection: {
              provider: "notion",
              profile: { token: "redacted" }
            },
            markdown: "Ready for review.",
            title: "Checkout Handoff"
          })
        )
      )
    ).toEqual({
      type: "documentation.publishDocumentation",
      request: {
        connection: {
          provider: "notion",
          profile: { token: "redacted" }
        },
        markdown: "Ready for review.",
        title: "Checkout Handoff"
      }
    });
  });

  it("lets designers publish documentation from a focused panel without business logic in UI", async () => {
    const send = vi.fn(async () => ({
      provider: "confluence",
      id: "doc-4",
      title: "Checkout Handoff",
      updated: false
    }));
    const bridge: PluginBridgeClient = {
      send: send as unknown as PluginBridgeClient["send"],
      publish: vi.fn()
    };

    const { container } = render(<DocumentationPanel bridge={bridge} />);

    const accessibility = await axe(container);
    expect(accessibility.violations).toHaveLength(0);
    fireEvent.change(screen.getByLabelText("Documentation provider"), {
      target: { value: "confluence" }
    });
    fireEvent.change(screen.getByLabelText("Documentation title"), {
      target: { value: "Checkout Handoff" }
    });
    fireEvent.change(screen.getByLabelText("Workspace or space"), {
      target: { value: "DS" }
    });
    fireEvent.change(screen.getByLabelText("Access token"), {
      target: { value: "secret-token" }
    });
    fireEvent.change(screen.getByLabelText("Markdown content"), {
      target: { value: "Ready for review." }
    });
    fireEvent.click(screen.getByRole("button", { name: "Publish documentation" }));

    await waitFor(() =>
      expect(send).toHaveBeenCalledWith(
        expect.objectContaining({
          type: "documentation.publishDocumentation",
          request: {
            connection: {
              provider: "confluence",
              profile: {
                token: "secret-token",
                workspace: "DS"
              }
            },
            markdown: "Ready for review.",
            parentId: "DS",
            title: "Checkout Handoff"
          }
        })
      )
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Published Checkout Handoff to confluence."
    );
  });
});
