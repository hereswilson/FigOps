import type { SelectionNodeSnapshot } from "@core/figma/SelectionSnapshot";
import type { CodegenRequest, ICodeCompiler } from "../Domain/CodegenTypes";
import {
  childrenCode,
  escapeText,
  indent,
  isButtonLike,
  mappedComponent,
  mappedComponentTagForNode,
  snippet,
  stackDirection,
  textContent
} from "./compilerHelpers";

export class VueCompiler implements ICodeCompiler {
  readonly framework = "vue" as const;

  compile(request: CodegenRequest) {
    const template = request.snapshot.nodes.map((node) => this.node(node, request)).join("\n");

    return snippet("Vue SFC", this.framework, `<template>\n${indent(template)}\n</template>`, request);
  }

  private node(node: SelectionNodeSnapshot, request: CodegenRequest): string {
    const mapped = mappedComponent(node, request);
    if (mapped) return mappedComponentTagForNode(node, request, mapped, { syntax: "vue" });
    if (node.type === "TEXT") return `<span>${escapeText(textContent(node))}</span>`;
    if (isButtonLike(node)) return `<button>${escapeText(textContent(node))}</button>`;

    const direction = stackDirection(node, request);
    if (direction) {
      const className = direction === "Row" ? "stack stack-row" : "stack stack-column";
      const children = childrenCode(node, (child) => this.node(child, request));
      return children
        ? `<div class="${className}">\n${indent(children)}\n</div>`
        : `<div class="${className}"></div>`;
    }

    const children = childrenCode(node, (child) => this.node(child, request));
    return children ? `<div>\n${indent(children)}\n</div>` : "<div></div>";
  }
}
