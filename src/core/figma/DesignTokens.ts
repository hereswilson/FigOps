import type { SelectionNodeSnapshot, SelectionSnapshot } from "./SelectionSnapshot";

export type DesignTokenRecord = Record<string, string>;

export const extractDesignTokensFromSnapshot = (
  snapshot: SelectionSnapshot
): DesignTokenRecord => {
  return snapshot.nodes.reduce<DesignTokenRecord>((tokens, node) => {
    collectNodeTokens(tokens, node);
    return tokens;
  }, {});
};

const collectNodeTokens = (tokens: DesignTokenRecord, node: SelectionNodeSnapshot): void => {
  Object.entries(node.boundVariables ?? {}).forEach(([property, value]) => {
    const tokenValue = Array.isArray(value) ? value.join(", ") : value;
    tokens[`${node.name}.${property}`] = String(tokenValue);
  });

  node.fills?.forEach((paint, index) => {
    if (!paint.color) {
      return;
    }

    tokens[`${node.name}.fill.${index + 1}`] = colorToCss(paint.color);
  });

  node.children?.forEach((child) => collectNodeTokens(tokens, child));
};

const colorToCss = (color: NonNullable<SelectionNodeSnapshot["fills"]>[number]["color"]): string => {
  if (!color) {
    return "";
  }

  const red = channelToByte(color.r);
  const green = channelToByte(color.g);
  const blue = channelToByte(color.b);
  const alpha = color.a ?? 1;

  return alpha === 1 ? `#${hex(red)}${hex(green)}${hex(blue)}` : `rgba(${red}, ${green}, ${blue}, ${trimAlpha(alpha)})`;
};

const channelToByte = (channel: number): number => Math.round(channel * 255);

const hex = (value: number): string => value.toString(16).padStart(2, "0");

const trimAlpha = (alpha: number): string => Number(alpha.toFixed(3)).toString();
