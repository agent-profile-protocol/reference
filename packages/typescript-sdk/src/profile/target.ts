/**
 * `target:` — the one and only way the spec points an overlay entry at a tool.
 *
 * Source of truth: spec/02-tool-transforms.md ("Targeting"), reused verbatim
 * by processors (_03_) and guardrails (_04_).
 *
 *   target: foo            → one tool named `foo`
 *   target: [foo, bar]     → several tools, by exact name
 *   target: <omitted>      → every tool in the matched connection
 *
 * There is no `sourceId`, no `tags`, no `scope`. Connection scope is the
 * document's `matches` block (see ./matches.ts), never the target.
 *
 * Targeting is always by the **current** tool name — the name the agent sees
 * at the point the entry runs (i.e. after earlier transforms have aliased /
 * cloned). Callers pass the name they currently hold.
 */

import { z } from "zod";

/** `string | string[]` — omit the field for "all tools". */
export const TargetSchema = z
  .union([z.string(), z.array(z.string())])
  .optional();
export type Target = z.infer<typeof TargetSchema>;

/**
 * `_meta` key under which a request-rewriting transform (alias / clone)
 * preserves the ORIGINAL agent-facing tool name. Processors and guardrails
 * target by agent-facing name, but run after the rewrite — they read this so a
 * rule written against the aliased name still fires.
 */
export const AGENT_NAME_META = "com.civic.app-proxy/agentName";

/** The agent-facing name for a call: the preserved original, else the current name. */
export function agentFacingName(params: {
  name: string;
  _meta?: Record<string, unknown>;
}): string {
  const preserved = params._meta?.[AGENT_NAME_META];
  return typeof preserved === "string" ? preserved : params.name;
}

/** Normalise a `target` to an explicit name list, or `undefined` for "all". */
export function targetNames(target: Target): string[] | undefined {
  if (target === undefined) return undefined;
  return Array.isArray(target) ? target : [target];
}

/** True when `target` selects `name`. An omitted target matches every tool. */
export function targetMatchesName(target: Target, name: string): boolean {
  const names = targetNames(target);
  return names === undefined ? true : names.includes(name);
}

/**
 * The single source name for `alias` / `clone`, which the spec restricts to a
 * lone string (you cannot alias/clone several tools into one name). Returns
 * `undefined` if the target is a list or omitted — callers treat that as a
 * load-time error.
 */
export function singleTargetName(target: Target): string | undefined {
  return typeof target === "string" ? target : undefined;
}
