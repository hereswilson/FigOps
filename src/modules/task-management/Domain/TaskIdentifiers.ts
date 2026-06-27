type ValueObjectResult =
  | {
      readonly ok: true;
      readonly value: string;
    }
  | {
      readonly ok: false;
      readonly errors: readonly string[];
    };

export const TrackedItemId = {
  create(value: string): ValueObjectResult {
    const normalized = value.trim();
    const errors: string[] = [];

    if (!normalized) {
      errors.push("Tracked item ID is required.");
    }

    if (hasControlCharacters(normalized)) {
      errors.push("Tracked item ID cannot contain control characters.");
    }

    return errors.length > 0 ? { ok: false, errors } : { ok: true, value: normalized };
  },
  assert(value: string): string {
    return assertValue(this.create(value));
  }
} as const;

export const BranchName = {
  create(value: string): ValueObjectResult {
    const normalized = value.trim();
    const errors: string[] = [];

    if (!normalized) {
      errors.push("Branch name is required.");
    }

    if (/\s/.test(normalized)) {
      errors.push("Branch name cannot contain whitespace.");
    }

    if (normalized.includes("..")) {
      errors.push("Branch name cannot contain '..'.");
    }

    if (/[~^:?*[\\\]]/.test(normalized)) {
      errors.push("Branch name contains unsupported Git ref characters.");
    }

    if (normalized.endsWith(".") || normalized.endsWith(".lock")) {
      errors.push("Branch name cannot end with '.' or '.lock'.");
    }

    if (hasControlCharacters(normalized)) {
      errors.push("Branch name cannot contain control characters.");
    }

    return errors.length > 0 ? { ok: false, errors } : { ok: true, value: normalized };
  },
  assert(value: string): string {
    return assertValue(this.create(value));
  }
} as const;

const assertValue = (result: ValueObjectResult): string => {
  if (result.ok) return result.value;
  throw new Error(result.errors.join(" "));
};

const hasControlCharacters = (value: string): boolean =>
  [...value].some((character) => {
    const code = character.charCodeAt(0);
    return code <= 31 || code === 127;
  });
