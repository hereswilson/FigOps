import type { SelectionNodeSnapshot } from "@core/figma/SelectionSnapshot";
import type { CodegenRequest, ICodeCompiler } from "../Domain/CodegenTypes";
import {
  childrenCode,
  indent,
  isButtonLike,
  layoutMetadataAttributes,
  mappedComponent,
  mappedComponentTagForNode,
  snippet,
  stackDirection,
  textContent
} from "./compilerHelpers";

export class ReactJsxCompiler implements ICodeCompiler {
  readonly framework = "reactJsx" as const;

  compile(request: CodegenRequest) {
    return snippet(
      "React JSX",
      this.framework,
      request.snapshot.nodes.map((node) => this.node(node, request)).join("\n"),
      request
    );
  }

  private node(node: SelectionNodeSnapshot, request: CodegenRequest): string {
    const mapped = mappedComponent(node, request);
    if (mapped) return mappedComponentTagForNode(node, request, mapped, { syntax: "jsx" });
    if (node.type === "TEXT") return `<span>${escapeText(textContent(node))}</span>`;
    if (isButtonLike(node)) return `<button>${escapeText(textContent(node))}</button>`;
    const direction = stackDirection(node, request);
    if (direction) {
      const className = direction === "Row" ? "stack stack-row" : "stack stack-column";
      const children = childrenCode(node, (child) => this.node(child, request));
      const attributes = layoutMetadataAttributes(node, request);
      return children ? `<div className="${className}"${attributes}>\n${indent(children)}\n</div>` : `<div className="${className}"${attributes} />`;
    }
    const children = childrenCode(node, (child) => this.node(child, request));
    const attributes = layoutMetadataAttributes(node, request);
    return children ? `<div${attributes}>\n${indent(children)}\n</div>` : `<div${attributes} />`;
  }
}

const escapeText = (value: string): string => value.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
