/**
 * `GuardrailEvaluator` — the port this SDK evaluates guardrail rules through.
 *
 * The native evaluation engine (condition matching + outcome application —
 * block / redact / require-approval / allow — across the list/request/response
 * stages) is a deliberate GAP in this reference implementation. The old
 * evaluator (`@app/guardrail-module`'s `evaluate.ts` + `GuardrailHook`) was
 * civic-specific and is being replaced by a native engine (see ADR 0001).
 *
 * Supply your own implementation of this interface once that engine exists,
 * e.g. via `createProfiledProxy({ guardrailEvaluator })`. Until then,
 * `./stub.ts`'s `notImplementedGuardrailEvaluator` is wired in by default and
 * fails loud the moment a profile declares any `guardrails:`.
 */

import type { Guardrail } from "./schema.js";

export type GuardrailStage = "list" | "request" | "response";

export interface GuardrailDecision {
  /** Whether the rules allow the call/tool/response to proceed as-is. */
  decision: "allow" | "block";
  /** Present when `decision` is "block"; also useful for logging on allow. */
  reason?: string;
  /** True when `body` was mutated (e.g. by a `redact` outcome). */
  redacted?: boolean;
  /** The (possibly redacted) body. Only meaningful when `redacted` is true. */
  body?: unknown;
}

export interface GuardrailEvaluator {
  /**
   * Evaluate `rules` (already filtered to `stage` and the current tool's
   * target) against `body` — the call arguments for `request`, the tool
   * definition for `list`, or the result body for `response` — and return the
   * resulting decision.
   */
  evaluate(stage: GuardrailStage, rules: Guardrail[], body: unknown): GuardrailDecision;
}
