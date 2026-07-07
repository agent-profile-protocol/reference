/**
 * Parameter types for the eval transform functions in `./transforms`.
 *
 * Lifted out of the old `@app/guardrail-engine`'s `types.ts`, which carried a
 * lot of civic-specific constraint/evaluator machinery this SDK does not use.
 * Only the `*Params` aliases the transform functions themselves need are kept
 * here.
 */

export type HtmlToMarkdownParams = {
  preserveLinks?: boolean;
  preserveImages?: boolean;
};

export type JsonToCsvParams = {
  /** Which fields to include in CSV (supports dot notation for nested fields). */
  fields?: string[];
  /** Whether to include headers. Defaults to true. */
  headers?: boolean;
  /** Whether to flatten nested objects using dot notation. Defaults to true. */
  flatten?: boolean;
};

export type RemoveFieldsParams = {
  /** Fields to remove. */
  fields: string[];
};

export type RetainFieldsParams = {
  /** Fields to retain (all others removed). */
  fields: string[];
};

export type AbbreviateParams = {
  /** Maximum length. */
  maxLength: number;
  /** Suffix to append (default: "..."). */
  suffix?: string;
};
