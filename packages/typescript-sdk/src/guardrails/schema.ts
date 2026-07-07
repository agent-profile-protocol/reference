/**
 * Zod schema for the Agent Profile Protocol `Guardrail` shape.
 *
 * Source of truth: spec/04-guardrails.md
 *
 * A guardrail is a GATE with DETECTION semantics: the `when` condition FIRES
 * when it evaluates true, and `outcome` is what to do when it fires.
 *
 * Targeting is `string | string[] | omitted` — the spec's shared `target`
 * shape (see `../profile/target.js`). There is no `sourceId` / `tags`;
 * connection scope is the document's `matches` block.
 *
 * Ported from the old `@app/guardrail-module`'s schema. The evaluation engine
 * behind this schema (`GuardrailEngine` / `schemaEvaluatorV2` / the
 * civic-coupled `GuardrailHook` + `evaluate.ts`) is a deliberate GAP in this
 * reference implementation — see `./port.ts` and `./stub.ts`.
 */

import { z } from "zod";

import { SPEC_OPERATORS } from "../eval/index.js";
import { TargetSchema } from "../profile/target.js";

/** Condition clause. Fires (true) per detection semantics. */
export const GuardrailWhenSchema = z.object({
  /** JSONPath into the relevant body (arguments for request, result for response). */
  schemaPath: z.string().min(1),
  operator: z.enum(SPEC_OPERATORS),
  /** Operator-dependent; optional (e.g. `exists`). */
  value: z.unknown().optional(),
});
export type GuardrailWhen = z.infer<typeof GuardrailWhenSchema>;

/** Full guardrail rule. */
export const GuardrailSchema = z.object({
  enabled: z.boolean().default(true),
  executionIndex: z.number().int().default(0),
  /** `list` materialises the tool list; `request`/`response` gate a call. */
  stage: z.enum(["list", "request", "response"]),
  /** Scope to specific tool(s) by current name. Omit for all. */
  target: TargetSchema,
  when: GuardrailWhenSchema,
  /** What to do when zero nodes match `schemaPath`. Defaults depend on outcome. */
  onNoMatch: z.enum(["fail-closed", "allow"]).optional(),
  outcome: z.enum(["allow", "block", "redact", "require-approval"]),
  /** Outcome-specific config (e.g. redact `path`/`replacement`, approval `prompt`). */
  outcomeParams: z.record(z.string(), z.unknown()).optional(),
  /** Agent-facing explanation when the outcome triggers. */
  reason: z.string().optional(),
  /** Informational only; no enforcement. */
  severityLevel: z.enum(["info", "warn", "critical"]).optional(),
});
export type Guardrail = z.infer<typeof GuardrailSchema>;

/** Resolve the effective `onNoMatch` for a rule given the spec defaults. */
export function effectiveOnNoMatch(g: Guardrail): "fail-closed" | "allow" {
  if (g.onNoMatch) return g.onNoMatch;
  // Defaults (04-guardrails.md): block/redact → fail-closed; approval/allow → allow.
  return g.outcome === "block" || g.outcome === "redact" ? "fail-closed" : "allow";
}
