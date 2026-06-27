import { useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import type { PluginBridgeClient } from "@core/plugin-bridge/PluginBridge";
import {
  documentationProviderKinds,
  type DocumentationProviderKind
} from "@core/platform/TrackerProviderKind";
import { PublishDocumentationCommand, type PublishedDocumentationDto } from "../PublicAPI";

interface DocumentationPanelProps {
  readonly bridge: PluginBridgeClient;
}

interface DocumentationPanelState {
  readonly provider: DocumentationProviderKind;
  readonly title: string;
  readonly baseUrl: string;
  readonly workspace: string;
  readonly token: string;
  readonly existingPageId: string;
  readonly markdown: string;
  readonly message: string;
  readonly error: string;
  readonly publishing: boolean;
}

const initialDocumentationPanelState: DocumentationPanelState = {
  provider: "confluence",
  title: "",
  baseUrl: "",
  workspace: "",
  token: "",
  existingPageId: "",
  markdown: "",
  message: "",
  error: "",
  publishing: false
};

export const DocumentationPanel = ({ bridge }: DocumentationPanelProps) => {
  const [state, setState] = useState<DocumentationPanelState>(initialDocumentationPanelState);
  const patchState = (patch: Partial<DocumentationPanelState>) =>
    setState((current) => ({ ...current, ...patch }));

  const publishDocumentation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = state.title.trim();
    const markdown = state.markdown.trim();
    const workspace = state.workspace.trim();
    const token = state.token.trim();
    const baseUrl = state.baseUrl.trim();
    const existingPageId = state.existingPageId.trim();

    if (!title || !markdown) {
      patchState({
        error: "Add a title and markdown content before publishing.",
        message: ""
      });
      return;
    }

    patchState({ error: "", message: "", publishing: true });

    try {
      const published = await bridge.send<PublishedDocumentationDto>(
        new PublishDocumentationCommand({
          connection: {
            provider: state.provider,
            profile: {
              ...(baseUrl ? { baseUrl } : {}),
              ...(token ? { token } : {}),
              ...(workspace ? { workspace } : {})
            }
          },
          title,
          markdown,
          ...(workspace ? { parentId: workspace } : {}),
          ...(existingPageId ? { existingPageId } : {})
        })
      );

      patchState({
        message: `Published ${published.title} to ${published.provider}.`,
        publishing: false
      });
    } catch {
      patchState({
        error: "Documentation publishing failed. Check credentials and provider setup.",
        publishing: false
      });
    }
  };

  return (
    <section aria-labelledby="documentation-management-heading" className="panel stack">
      <div className="panel-header">
        <div>
          <h2 id="documentation-management-heading">Publish docs</h2>
        </div>
      </div>

      <form className="stack" onSubmit={publishDocumentation}>
        <div className="toolbar">
          <button className="button-primary" disabled={state.publishing} type="submit">
            <Send size={16} />
            {state.publishing ? "Publishing..." : "Publish documentation"}
          </button>
        </div>

        <details className="compact-disclosure">
          <summary>Publishing details</summary>
          <div className="stack">
            <div className="field-grid">
              <label>
                Documentation provider
                <select
                  value={state.provider}
                  onChange={(event) =>
                    patchState({ provider: event.target.value as DocumentationProviderKind })
                  }
                >
                  {documentationProviderKinds.map((provider) => (
                    <option key={provider} value={provider}>
                      {provider}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Documentation title
                <input
                  value={state.title}
                  onChange={(event) => patchState({ title: event.target.value })}
                  placeholder="Checkout Handoff"
                />
              </label>
            </div>

            <div className="field-grid">
              <label>
                Workspace or space
                <input
                  value={state.workspace}
                  onChange={(event) => patchState({ workspace: event.target.value })}
                  placeholder="SPACE or workspace ID"
                />
              </label>

              <label>
                Existing page ID
                <input
                  value={state.existingPageId}
                  onChange={(event) => patchState({ existingPageId: event.target.value })}
                  placeholder="Optional"
                />
              </label>
            </div>

            <div className="field-grid">
              <label>
                Base URL
                <input
                  value={state.baseUrl}
                  onChange={(event) => patchState({ baseUrl: event.target.value })}
                  placeholder="https://confluence.company.test"
                />
              </label>

              <label>
                Access token
                <input
                  type="password"
                  value={state.token}
                  onChange={(event) => patchState({ token: event.target.value })}
                  placeholder="Stored only in the request"
                />
              </label>
            </div>

            <label>
              Markdown content
              <textarea
                value={state.markdown}
                onChange={(event) => patchState({ markdown: event.target.value })}
                placeholder="Paste or generate documentation content."
              />
            </label>
          </div>
        </details>

        {state.message ? <p role="status">{state.message}</p> : null}
        {state.error ? <p role="alert">{state.error}</p> : null}
      </form>
    </section>
  );
};
