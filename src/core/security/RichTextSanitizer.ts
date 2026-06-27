const blockedElementContents =
  /<(script|style|iframe|object|embed|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi;
const blockedTags = /<\/?(script|style|iframe|object|embed|link|meta|base|svg|math)[^>]*>/gi;
const eventAttributes = /\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const styleAttributes = /\sstyle\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const unsafeUrls =
  /\s(href|src|xlink:href|action|formaction|poster|srcset)\s*=\s*(?:"\s*(?:javascript|data|file|vbscript):[^"]*"|'\s*(?:javascript|data|file|vbscript):[^']*'|(?:javascript|data|file|vbscript):[^\s>]+)/gi;

const blockedElementNames = new Set([
  "base",
  "embed",
  "iframe",
  "link",
  "math",
  "meta",
  "object",
  "script",
  "style",
  "svg"
]);
const blockedAttributeNames = new Set(["srcdoc", "style"]);
const urlAttributeNames = new Set([
  "action",
  "background",
  "cite",
  "formaction",
  "href",
  "poster",
  "src",
  "xlink:href"
]);
const unsafeProtocols = ["javascript:", "data:", "file:", "vbscript:"] as const;
const domSanitizerSignals =
  /&(?:#\d+|#x[0-9a-f]+|colon|Tab|NewLine);|<\s*(?:svg|math)\b|\s(?:style|srcdoc|xlink:href)\s*=|\b(?:data|file|vbscript):/i;

export const sanitizeRichText = (html: string): string => {
  if (typeof document !== "undefined" && domSanitizerSignals.test(html)) {
    const template = document.createElement("template");
    template.innerHTML = html;
    sanitizeChildNodes(template.content);
    return template.innerHTML;
  }

  return html
    .replace(blockedElementContents, "")
    .replace(blockedTags, "")
    .replace(eventAttributes, "")
    .replace(styleAttributes, "")
    .replace(unsafeUrls, "");
};

const sanitizeChildNodes = (root: ParentNode): void => {
  Array.from(root.childNodes).forEach((node) => sanitizeNode(node));
};

const sanitizeNode = (node: ChildNode): void => {
  if (node.nodeType !== 1) {
    return;
  }

  const element = node as Element;
  if (blockedElementNames.has(element.tagName.toLowerCase())) {
    element.remove();
    return;
  }

  sanitizeAttributes(element);
  sanitizeChildNodes(element);
};

const sanitizeAttributes = (element: Element): void => {
  Array.from(element.attributes).forEach((attribute) => {
    const name = attribute.name.toLowerCase();
    if (
      name.startsWith("on") ||
      blockedAttributeNames.has(name) ||
      hasUnsafeAttributeValue(name, attribute.value)
    ) {
      element.removeAttribute(attribute.name);
    }
  });
};

const hasUnsafeAttributeValue = (name: string, value: string): boolean => {
  const normalized = normalizeAttributeValue(value);
  if (name === "srcset") {
    return unsafeProtocols.some((protocol) => normalized.includes(protocol));
  }

  return (
    urlAttributeNames.has(name) &&
    unsafeProtocols.some((protocol) => normalized.startsWith(protocol))
  );
};

const normalizeAttributeValue = (value: string): string =>
  Array.from(value)
    .filter((character) => !isAttributeValueNoise(character))
    .join("")
    .toLowerCase();

const isAttributeValueNoise = (character: string): boolean => {
  const codePoint = character.codePointAt(0) ?? 0;
  return codePoint <= 31 || codePoint === 127 || character.trim().length === 0;
};
