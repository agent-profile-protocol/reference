/**
 * Detection-semantics condition evaluator, shared by the spec's `when` clause
 * in processors (03) and guardrails (04).
 *
 * A condition FIRES when it is true. For a multi-valued `schemaPath`
 * (`$.to[*]`) it fires when ANY resolved node satisfies the operator. The
 * `matched` nodes (those that individually satisfy the operator) are returned
 * so a redact can navigate from each.
 */

import { type JsonNode, resolveNodes } from "./jsonNodes.js";
import { operatorMatches, PRESENCE_OPERATORS, type SpecOperator } from "./specOperators.js";

export interface Condition {
  schemaPath: string;
  operator: SpecOperator;
  value?: unknown;
}

export interface ConditionResult {
  /** Whether the condition is true (the guardrail/processor should act). */
  fires: boolean;
  /** Nodes that individually satisfy the operator (redact/transform targets). */
  matched: JsonNode[];
  /** Total nodes the schemaPath resolved to (for onNoMatch handling). */
  nodeCount: number;
}

export function evaluateCondition(root: unknown, when: Condition): ConditionResult {
  const nodes = resolveNodes(root, when.schemaPath);

  if (PRESENCE_OPERATORS.has(when.operator)) {
    const present = nodes.length > 0;
    // `exists` (value !== false) fires when present; `not_exists`/`exists:false`
    // fires when absent.
    const wantPresent = when.operator === "exists" && when.value !== false;
    const fires = wantPresent ? present : !present;
    return { fires, matched: fires ? nodes : [], nodeCount: nodes.length };
  }

  const matched = nodes.filter((n) => operatorMatches(n.value, when.operator, when.value));
  return { fires: matched.length > 0, matched, nodeCount: nodes.length };
}
