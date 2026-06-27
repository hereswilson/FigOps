import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { sanitizeRichText } from "@core/security/RichTextSanitizer";
import { safeExternalHref, truncateProviderText } from "@core/security/TrustedContent";
import type { TaskAcceptanceCriteriaDto } from "../PublicAPI/contracts";

interface RichTextContentProps {
  readonly content: string;
  readonly format: TaskAcceptanceCriteriaDto["format"];
}

export const RichTextContent = ({ content, format }: RichTextContentProps) => {
  const [expandedState, setExpandedState] = useState<{
    readonly content: string;
    readonly expanded: boolean;
    readonly format: TaskAcceptanceCriteriaDto["format"];
  }>({ content, expanded: false, format });
  const expanded =
    expandedState.content === content && expandedState.format === format
      ? expandedState.expanded
      : false;
  const renderedContent = useMemo(
    () => renderRichText(content, format, expanded),
    [content, expanded, format]
  );

  return (
    <div className="rich-text">
      {renderedContent.nodes}
      {renderedContent.isTruncated ? (
        <button
          type="button"
          className="subtle-button"
          aria-label={expanded ? "Show less acceptance criteria" : "Show all acceptance criteria"}
          onClick={() => setExpandedState({ content, expanded: !expanded, format })}
        >
          {expanded ? "Show less" : "Show all"}
        </button>
      ) : null}
    </div>
  );
};

interface RenderedRichText {
  readonly nodes: ReactNode;
  readonly isTruncated: boolean;
}

const initialBlockLimit = 40;

const renderRichText = (
  content: string,
  format: TaskAcceptanceCriteriaDto["format"],
  expanded: boolean
): RenderedRichText => {
  if (format === "markdown") {
    return renderMarkdown(content, expanded);
  }

  if (format !== "html") {
    return renderPlainText(content, expanded);
  }

  const document = new DOMParser().parseFromString(
    sanitizeRichText(truncateProviderText(content)),
    "text/html"
  );
  const childNodes = Array.from(document.body.childNodes);
  const visibleNodes = expanded ? childNodes : childNodes.slice(0, initialBlockLimit);
  return {
    nodes: renderChildren(visibleNodes, "root"),
    isTruncated: childNodes.length > initialBlockLimit
  };
};

const renderMarkdown = (content: string, expanded: boolean): RenderedRichText => {
  const lines = truncateProviderText(content).split(/\r?\n/);
  const visibleLines = expanded ? lines : lines.slice(0, initialBlockLimit);

  return {
    nodes: renderMarkdownLines(visibleLines, "markdown"),
    isTruncated: lines.length > initialBlockLimit
  };
};

const renderPlainText = (content: string, expanded: boolean): RenderedRichText => {
  const lines = truncateProviderText(content).split(/\r?\n/);
  const visibleLines = expanded ? lines : lines.slice(0, initialBlockLimit);
  return {
    nodes: visibleLines.map((line, index) => (
      <p key={`${index}-${line.slice(0, 12)}`}>{line || "\u00a0"}</p>
    )),
    isTruncated: lines.length > initialBlockLimit
  };
};

const renderMarkdownLines = (lines: readonly string[], keyPrefix: string): ReactNode[] => {
  const renderedNodes: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (line.startsWith("```")) {
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !(lines[index] ?? "").startsWith("```")) {
        codeLines.push(lines[index] ?? "");
        index += 1;
      }
      if (index < lines.length) {
        index += 1;
      }
      renderedNodes.push(
        <pre key={`${keyPrefix}-${index}-code`}>
          <code>{codeLines.join("\n")}</code>
        </pre>
      );
      continue;
    }

    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      const HeadingTag = `h${Math.min(heading[1].length + 2, 6)}` as MarkdownHeadingTag;
      renderedNodes.push(
        <HeadingTag key={`${keyPrefix}-${index}-heading`}>
          {renderInlineMarkdown(heading[2], `${keyPrefix}-${index}-heading-inline`)}
        </HeadingTag>
      );
      index += 1;
      continue;
    }

    const unordered = unorderedListItem(line);
    if (unordered) {
      const items: ReactNode[] = [];
      while (index < lines.length) {
        const item = unorderedListItem(lines[index] ?? "");
        if (!item) {
          break;
        }
        items.push(
          <li key={`${keyPrefix}-${index}-li`}>
            {renderInlineMarkdown(item, `${keyPrefix}-${index}-li-inline`)}
          </li>
        );
        index += 1;
      }
      renderedNodes.push(<ul key={`${keyPrefix}-${index}-ul`}>{items}</ul>);
      continue;
    }

    const ordered = orderedListItem(line);
    if (ordered) {
      const items: ReactNode[] = [];
      while (index < lines.length) {
        const item = orderedListItem(lines[index] ?? "");
        if (!item) {
          break;
        }
        items.push(
          <li key={`${keyPrefix}-${index}-oli`}>
            {renderInlineMarkdown(item, `${keyPrefix}-${index}-oli-inline`)}
          </li>
        );
        index += 1;
      }
      renderedNodes.push(<ol key={`${keyPrefix}-${index}-ol`}>{items}</ol>);
      continue;
    }

    const paragraphLines: string[] = [];
    while (index < lines.length && isParagraphContinuation(lines[index] ?? "")) {
      paragraphLines.push((lines[index] ?? "").trim());
      index += 1;
    }
    renderedNodes.push(
      <p key={`${keyPrefix}-${index}-p`}>
        {renderInlineMarkdown(paragraphLines.join(" "), `${keyPrefix}-${index}-p-inline`)}
      </p>
    );
  }

  return renderedNodes;
};

const renderChildren = (nodes: readonly ChildNode[], keyPrefix: string): ReactNode[] => {
  const renderedNodes: ReactNode[] = [];
  nodes.forEach((node, index) => {
    const rendered = renderNode(node, `${keyPrefix}-${index}`);
    if (rendered !== null && rendered !== "") {
      renderedNodes.push(rendered);
    }
  });
  return renderedNodes;
};

const renderNode = (node: ChildNode, key: string): ReactNode => {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? "";
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const element = node as Element;
  const children = renderChildren(Array.from(element.childNodes), key);

  switch (element.tagName.toLowerCase()) {
    case "a":
      return renderLink(element, children, key);
    case "br":
      return <br key={key} />;
    case "code":
      return <code key={key}>{children}</code>;
    case "div":
      return <div key={key}>{children}</div>;
    case "em":
    case "i":
      return <em key={key}>{children}</em>;
    case "li":
      return <li key={key}>{children}</li>;
    case "ol":
      return <ol key={key}>{children}</ol>;
    case "p":
      return <p key={key}>{children}</p>;
    case "pre":
      return <pre key={key}>{children}</pre>;
    case "span":
      return <span key={key}>{children}</span>;
    case "strong":
    case "b":
      return <strong key={key}>{children}</strong>;
    case "ul":
      return <ul key={key}>{children}</ul>;
    default:
      return <span key={key}>{children}</span>;
  }
};

const renderLink = (element: Element, children: ReactNode[], key: string): ReactNode => {
  const href = safeExternalHref(element.getAttribute("href"), {
    allowAnchor: true,
    allowLocalhostHttp: true,
    allowMailto: true
  });
  if (!href) {
    return <span key={key}>{children}</span>;
  }

  return (
    <a href={href} key={key} rel="noreferrer" target="_blank">
      {children}
    </a>
  );
};

type MarkdownHeadingTag = "h3" | "h4" | "h5" | "h6";

const unorderedListItem = (line: string): string | null => {
  const match = /^\s*[-*]\s+(.+)$/.exec(line);
  return match?.[1] ?? null;
};

const orderedListItem = (line: string): string | null => {
  const match = /^\s*\d+[.)]\s+(.+)$/.exec(line);
  return match?.[1] ?? null;
};

const isParagraphContinuation = (line: string): boolean =>
  Boolean(
    line.trim() &&
      !line.startsWith("```") &&
      !/^(#{1,6})\s+/.test(line) &&
      !unorderedListItem(line) &&
      !orderedListItem(line)
  );

const markdownLinkPattern = /\[([^\]\n]{1,256})\]\(([^)\s]+)\)/g;

const renderInlineMarkdown = (text: string, keyPrefix: string): ReactNode[] => {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(markdownLinkPattern)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      nodes.push(...renderStrongText(text.slice(cursor, start), `${keyPrefix}-${cursor}`));
    }

    const label = match[1] ?? "";
    const href = safeExternalHref(match[2], {
      allowAnchor: true,
      allowLocalhostHttp: true,
      allowMailto: true
    });

    if (href) {
      nodes.push(
        <a href={href} key={`${keyPrefix}-${start}-link`} rel="noreferrer" target="_blank">
          {renderStrongText(label, `${keyPrefix}-${start}-link-label`)}
        </a>
      );
    } else {
      nodes.push(
        <span key={`${keyPrefix}-${start}-unsafe-link`}>
          {renderStrongText(label, `${keyPrefix}-${start}-unsafe-label`)}
        </span>
      );
    }

    cursor = start + match[0].length;
  }

  if (cursor < text.length) {
    nodes.push(...renderStrongText(text.slice(cursor), `${keyPrefix}-${cursor}`));
  }

  return nodes.length > 0 ? nodes : [text];
};

const strongTextPattern = /\*\*([^*\n]+)\*\*/g;

const renderStrongText = (text: string, keyPrefix: string): ReactNode[] => {
  const nodes: ReactNode[] = [];
  let cursor = 0;

  for (const match of text.matchAll(strongTextPattern)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      nodes.push(text.slice(cursor, start));
    }
    nodes.push(<strong key={`${keyPrefix}-${start}-strong`}>{match[1]}</strong>);
    cursor = start + match[0].length;
  }

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  return nodes.length > 0 ? nodes : [text];
};
