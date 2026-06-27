import * as v from "valibot";
import type { BaseIssue, GenericSchema, InferOutput } from "valibot";

export interface ValidationIssue {
  readonly path: string;
  readonly code: string;
  readonly message: string;
}

export type ValidationResult<T> =
  | {
      readonly ok: true;
      readonly value: T;
    }
  | {
      readonly ok: false;
      readonly issues: readonly ValidationIssue[];
    };

export interface RuntimeSchema<T> {
  readonly parse: (input: unknown) => ValidationResult<T>;
}

export type ValidationCodeOverrides = Readonly<
  Record<string, string | Readonly<Record<string, string>>>
>;

export const createValibotRuntimeSchema = <TSchema extends GenericSchema>(
  schema: TSchema,
  codeOverrides: ValidationCodeOverrides = {}
): RuntimeSchema<InferOutput<TSchema>> => ({
  parse(input) {
    const parsed = v.safeParse(schema, input);

    if (parsed.success) {
      return {
        ok: true,
        value: parsed.output
      };
    }

    return {
      ok: false,
      issues: parsed.issues.map((validationIssue) =>
        toValidationIssue(validationIssue, codeOverrides)
      )
    };
  }
});

export const isRecord = (input: unknown): input is Record<string, unknown> =>
  typeof input === "object" && input !== null && !Array.isArray(input);

export const issue = (path: string, code: string, message: string): ValidationIssue => ({
  path,
  code,
  message
});

export const stringField = (
  input: Record<string, unknown>,
  path: string
): string | undefined => {
  const value = input[path];
  return typeof value === "string" ? value : undefined;
};

const toValidationIssue = (
  validationIssue: BaseIssue<unknown>,
  codeOverrides: ValidationCodeOverrides
): ValidationIssue => {
  const path = v.getDotPath(validationIssue) ?? "body";

  return {
    path,
    code: validationCodeForIssue(validationIssue, path, codeOverrides),
    message: validationIssue.message
  };
};

const validationCodeForIssue = (
  validationIssue: BaseIssue<unknown>,
  path: string,
  codeOverrides: ValidationCodeOverrides
): string => {
  const override = codeOverrides[path];
  if (typeof override === "string") {
    return override;
  }

  if (override?.[validationIssue.type]) {
    return override[validationIssue.type];
  }

  if (validationIssue.input === undefined && path !== "body") {
    return "required";
  }

  switch (validationIssue.type) {
    case "non_empty":
    case "non_optional":
      return "required";
    case "max_length":
    case "max_size":
    case "max_bytes":
      return "max-length";
    case "regex":
    case "picklist":
    case "literal":
    case "union":
      return "format";
    default:
      return "type";
  }
};
