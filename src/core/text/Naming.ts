export const toCamelCase = (value: string): string => {
  const words = value.split(/[^a-zA-Z0-9]+/).filter(Boolean);
  if (words.length === 0) return value;

  return words
    .map((word, index) =>
      index === 0
        ? `${word[0].toLowerCase()}${word.slice(1)}`
        : `${word[0].toUpperCase()}${word.slice(1)}`
    )
    .join("");
};

export const normalizeMetadataValue = (value: string): string =>
  value.toLowerCase().replaceAll("_", "-");

export const toKebabCase = (value: string): string =>
  value
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[\s_]+/g, "-")
    .toLowerCase();
