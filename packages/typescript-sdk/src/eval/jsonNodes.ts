/**
 * Minimal JSONPath node resolver built on `jsonpath-plus`.
 *
 * Used by the spec's detection-semantics layers (guardrails, processors) that
 * need not just the matched VALUES but their locations, so a redact can walk up
 * to a parent node (`^`) and replace a subtree.
 *
 * Scope: standard JSONPath (`$`, `.`, `[*]`, filters).
 */

import { JSONPath } from "jsonpath-plus";

export interface JsonNode {
  value: unknown;
  /** RFC 6901 JSON Pointer to this node, e.g. `/to/0` or `` (root). */
  pointer: string;
}

/** Resolve a JSONPath against `root`, returning each match with its pointer. */
export function resolveNodes(root: unknown, path: string): JsonNode[] {
  const results = JSONPath({
    path,
    json: root as object,
    resultType: "all",
    wrap: true,
  }) as Array<{ value: unknown; pointer: string }>;
  return results.map((r) => ({ value: r.value, pointer: r.pointer ?? "" }));
}

/** Split a JSON Pointer into its decoded reference tokens. */
function pointerTokens(pointer: string): string[] {
  if (pointer === "" || pointer === "/") return [];
  return pointer
    .split("/")
    .slice(1)
    .map((t) => t.replace(/~1/g, "/").replace(/~0/g, "~"));
}

function tokensToPointer(tokens: string[]): string {
  if (tokens.length === 0) return "";
  return "/" + tokens.map((t) => t.replace(/~/g, "~0").replace(/\//g, "~1")).join("/");
}

/** Walk a pointer up `levels` parents. `pointerUp("/items/0/x", 2)` → `/items`. */
export function pointerUp(pointer: string, levels: number): string {
  const tokens = pointerTokens(pointer);
  return tokensToPointer(tokens.slice(0, Math.max(0, tokens.length - levels)));
}

/** Read the value at a JSON Pointer. */
export function getAtPointer(root: unknown, pointer: string): unknown {
  const tokens = pointerTokens(pointer);
  let cur: unknown = root;
  for (const t of tokens) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[t];
  }
  return cur;
}

/**
 * Return a deep clone of `root` with the node at `pointer` replaced by
 * `value`. A root pointer ("") replaces the whole document.
 */
export function setAtPointer<T>(root: T, pointer: string, value: unknown): T {
  const tokens = pointerTokens(pointer);
  if (tokens.length === 0) return value as T;
  const clone = structuredClone(root);
  let cur = clone as unknown as Record<string, unknown> | unknown[];
  for (let i = 0; i < tokens.length - 1; i++) {
    const key = tokens[i];
    cur = (cur as Record<string, unknown>)[key] as Record<string, unknown> | unknown[];
    if (cur == null || typeof cur !== "object") return clone;
  }
  const last = tokens[tokens.length - 1];
  if (Array.isArray(cur)) {
    cur[Number(last)] = value;
  } else {
    (cur as Record<string, unknown>)[last] = value;
  }
  return clone;
}
