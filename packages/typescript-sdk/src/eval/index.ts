/**
 * `eval` — the native, civic-free core of the Agent Profile Protocol's
 * detection-semantics evaluation: JSONPath node resolution, the shared
 * `when` condition evaluator, the spec's operator vocabulary, and the
 * content-transform functions the `processors` layer applies.
 *
 * Ported from the old `@app/guardrail-engine` package, keeping only the parts
 * that are protocol-native. NOT ported: `GuardrailEngine`, `schemaEvaluatorV2`,
 * the legacy `operators/operators.ts` (validation-polarity) evaluator, and the
 * `utils/*` JSONPath/path machinery those depended on.
 */

export { SPEC_OPERATORS, PRESENCE_OPERATORS, operatorMatches, type SpecOperator } from "./specOperators.js";

export { resolveNodes, pointerUp, getAtPointer, setAtPointer, type JsonNode } from "./jsonNodes.js";

export { evaluateCondition, type Condition, type ConditionResult } from "./condition.js";

export { transformRedact } from "./transforms/redact.js";
export { transformAbbreviate } from "./transforms/abbreviate.js";
export { transformRemoveFields } from "./transforms/removeFields.js";
export { transformRetainFields } from "./transforms/retainFields.js";
export { transformHtmlToMarkdown } from "./transforms/htmlToMarkdown.js";
export { transformJsonToCsv } from "./transforms/jsonToCsv.js";

export type {
  HtmlToMarkdownParams,
  JsonToCsvParams,
  RemoveFieldsParams,
  RetainFieldsParams,
  AbbreviateParams,
} from "./types.js";
