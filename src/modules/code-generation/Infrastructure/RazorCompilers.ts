import type { SelectionNodeSnapshot } from "@core/figma/SelectionSnapshot";
import type { CodegenFramework } from "@core/codegen/ComponentMap";
import type { CodegenRequest, ICodeCompiler } from "../Domain/CodegenTypes";
import {
  childrenCode,
  escapeAttribute,
  escapeText,
  indent,
  isButtonLike,
  layoutMetadataAttributes,
  mappedComponent,
  mappedComponentTagForNode,
  snippet,
  stackDirection,
  textContent
} from "./compilerHelpers";

export class PlainRazorCompiler implements ICodeCompiler {
  readonly framework: CodegenFramework = "plainRazor";

  compile(request: CodegenRequest) {
    return snippet("Plain Razor", this.framework, request.snapshot.nodes.map((node) => this.node(node, request)).join("\n"), request);
  }

  protected node(node: SelectionNodeSnapshot, request: CodegenRequest): string {
    const mapped = mappedComponent(node, request);
    if (mapped) return mappedComponentTagForNode(node, request, mapped, { syntax: "markup" });
    if (node.type === "TEXT") return escapeText(textContent(node));
    if (isButtonLike(node)) return `<button>${escapeText(textContent(node))}</button>`;
    const children = childrenCode(node, (child) => this.node(child, request));
    const attributes = layoutMetadataAttributes(node, request);
    return children ? `<div${attributes}>\n${indent(children)}\n</div>` : `<div${attributes}></div>`;
  }
}

export class MudBlazorCompiler extends PlainRazorCompiler {
  readonly framework: CodegenFramework = "mudBlazor";

  compile(request: CodegenRequest) {
    return snippet("MudBlazor", this.framework, request.snapshot.nodes.map((node) => this.node(node, request)).join("\n"), request);
  }

  protected override node(node: SelectionNodeSnapshot, request: CodegenRequest): string {
    const mapped = mappedComponent(node, request);
    if (mapped) return mappedComponentTagForNode(node, request, mapped, { syntax: "markup" });
    if (isButtonLike(node)) return `<MudButton Variant="Variant.Filled">${escapeText(textContent(node))}</MudButton>`;
    const direction = stackDirection(node, request);
    if (direction) {
      const children = childrenCode(node, (child) => this.node(child, request));
      const attributes = layoutMetadataAttributes(node, request);
      return children
        ? `<MudStack Direction="${direction}"${attributes}>\n${indent(children)}\n</MudStack>`
        : `<MudStack Direction="${direction}"${attributes} />`;
    }
    return super.node(node, request);
  }
}

export class RadzenCompiler extends PlainRazorCompiler {
  readonly framework: CodegenFramework = "radzen";

  compile(request: CodegenRequest) {
    return snippet("Radzen", this.framework, request.snapshot.nodes.map((node) => this.node(node, request)).join("\n"), request);
  }

  protected override node(node: SelectionNodeSnapshot, request: CodegenRequest): string {
    const mapped = mappedComponent(node, request);
    if (mapped) return mappedComponentTagForNode(node, request, mapped, { syntax: "markup" });
    if (isButtonLike(node)) return `<RadzenButton Text="${escapeAttribute(textContent(node))}" />`;
    const direction = stackDirection(node, request);
    if (direction) {
      const children = childrenCode(node, (child) => this.node(child, request));
      const orientation = direction === "Row" ? "Horizontal" : "Vertical";
      const attributes = layoutMetadataAttributes(node, request);
      return children
        ? `<RadzenStack Orientation="Orientation.${orientation}"${attributes}>\n${indent(children)}\n</RadzenStack>`
        : `<RadzenStack Orientation="Orientation.${orientation}"${attributes} />`;
    }
    return super.node(node, request);
  }
}
