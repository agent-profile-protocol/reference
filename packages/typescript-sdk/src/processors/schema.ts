/**
 * Zod schema for the Agent Profile Protocol `processors` list.
 *
 * Source of truth: spec/03-processors.md
 *
 * A processor reshapes a request or response body without changing the tool
 * definition. Processors are best-effort: a failing processor is logged and
 * skipped, never aborts the call — the one exception is `action: block`, which
 * intentionally refuses the call.
 *
 * The discriminator is `stage:` (matching guardrails); the actual operation
 * lives in `action:`.
 */

import { z } from "zod";

import { TargetSchema } from "../profile/target.js";

/**
 * Operators for the optional `when` condition. Superset of the spec's
 * "equals | exists | includes | regex | …", shared with guardrails.
 */
export const PROCESSOR_OPERATORS = [
  "equals",
  "not_equals",
  "includes",
  "excludes",
  "in",
  "not_in",
  "starts_with",
  "not_starts_with",
  "ends_with",
  "not_ends_with",
  "regex",
  "not_regex",
  "exists",
  "not_exists",
  "less_than",
  "less_than_or_equal",
  "greater_than",
  "greater_than_or_equal",
] as const;
export const OperatorSchema = z.enum(PROCESSOR_OPERATORS);
export type Operator = z.infer<typeof OperatorSchema>;

export const WhenSchema = z.object({
  /** JSONPath into the request or response body. */
  schemaPath: z.string().min(1),
  operator: OperatorSchema,
  /** Operator-dependent; optional (e.g. `exists` needs none). */
  value: z.unknown().optional(),
});
export type When = z.infer<typeof WhenSchema>;

/** v1 action catalogue (03-processors.md "Action catalogue"). */
export const PROCESSOR_ACTIONS = [
  // response actions
  "htmlToMarkdown",
  "jsonToCSV",
  "removeFields",
  "pickFields",
  "abbreviate",
  "mapRename",
  // request actions
  "setDefault",
  "coerce",
  "enforceFormat",
  "block",
] as const;
export const ActionSchema = z.enum(PROCESSOR_ACTIONS);
export type Action = z.infer<typeof ActionSchema>;

export const ProcessorSchema = z.object({
  /** Which leg of the chain this attaches to. */
  stage: z.enum(["request", "response"]),
  /** Omitted → every tool in the matched connection. By current (agent-facing) name. */
  target: TargetSchema,
  enabled: z.boolean().default(true),
  /** Within-stage ordering; processors default to 1000 (after transforms/guardrails). */
  executionIndex: z.number().int().default(1000),
  /** Optional gate — the processor only runs when this condition holds. */
  when: WhenSchema.optional(),
  action: ActionSchema,
  /** JSONPath where the action applies; defaults to `$`. */
  actionPath: z.string().optional(),
  /** Action-specific config. */
  actionParams: z.record(z.string(), z.unknown()).optional(),
});
export type Processor = z.infer<typeof ProcessorSchema>;
