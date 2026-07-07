/**
 * Default `GuardrailEvaluator` — always throws.
 *
 * This SDK ships without a native guardrail evaluation engine (see
 * `./port.ts`). Wiring this stub in by default means a profile that declares
 * `guardrails:` fails LOUD at load time instead of silently having its
 * guardrails ignored.
 */

import type { GuardrailEvaluator } from "./port.js";

export const GUARDRAILS_NOT_IMPLEMENTED_MESSAGE =
  "Guardrail evaluation is not yet implemented in @agent-profile-protocol/reference " +
  "(pending the native evaluation engine — see ADR 0001). Profiles using " +
  "`guardrails:` are not supported yet.";

export const notImplementedGuardrailEvaluator: GuardrailEvaluator = {
  evaluate(): never {
    throw new Error(GUARDRAILS_NOT_IMPLEMENTED_MESSAGE);
  },
};
