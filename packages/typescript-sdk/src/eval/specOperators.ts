/**
 * Spec operator vocabulary + DETECTION-semantics predicate.
 *
 * Source of truth:
 *   spec/03-processors.md (when.operator)
 *   spec/04-guardrails.md  (when.operator)
 *
 * The spec uses **detection** semantics: a `when` condition FIRES when it is
 * true, and the outcome/action then applies. `operatorMatches` returns whether
 * a single resolved value satisfies the operator — i.e. whether the condition
 * is true for that value. A multi-valued path (`$.to[*]`) fires when ANY
 * resolved value matches; callers fold over the values with OR.
 */

export const SPEC_OPERATORS = [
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
export type SpecOperator = (typeof SPEC_OPERATORS)[number];

/** Operators that assert on presence rather than a resolved value. */
export const PRESENCE_OPERATORS: ReadonlySet<SpecOperator> = new Set(["exists", "not_exists"]);

function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  if (Array.isArray(v)) return v.length;
  return Number(v);
}

/** Parse `/pattern/flags` or a bare pattern into a RegExp. */
function toRegExp(pattern: string): RegExp {
  const m = pattern.match(/^\/(.*)\/([gimsuy]*)$/);
  // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp
  return m ? new RegExp(m[1], m[2]) : new RegExp(pattern);
}

function asString(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

/**
 * Does `actual` satisfy `operator` against `expected`? (Detection semantics.)
 *
 * `exists` / `not_exists` are handled by the caller from node presence and
 * should not reach here, but are defined for completeness.
 */
export function operatorMatches(actual: unknown, operator: SpecOperator, expected: unknown): boolean {
  switch (operator) {
    case "equals":
      return actual === expected;
    case "not_equals":
      return actual !== expected;

    case "includes": {
      // When `expected` is a list, this is membership ("actual is one of …") —
      // e.g. `transition.name includes [Done, Closed]`. Otherwise it is
      // containment: substring (string actual) or element (array actual).
      if (Array.isArray(expected)) return expected.map(String).includes(String(actual));
      if (typeof actual === "string") return actual.includes(String(expected));
      if (Array.isArray(actual)) return actual.includes(expected as never);
      return false;
    }
    case "excludes":
      return !operatorMatches(actual, "includes", expected);

    case "in":
      // actual is one of expected (expected is a list).
      return Array.isArray(expected) ? expected.includes(actual as never) : actual === expected;
    case "not_in":
      return !operatorMatches(actual, "in", expected);

    case "starts_with": {
      const a = asString(actual);
      const e = asString(expected);
      return a !== undefined && e !== undefined && a.startsWith(e);
    }
    case "not_starts_with":
      return !operatorMatches(actual, "starts_with", expected);

    case "ends_with": {
      const a = asString(actual);
      const e = asString(expected);
      return a !== undefined && e !== undefined && a.endsWith(e);
    }
    case "not_ends_with":
      return !operatorMatches(actual, "ends_with", expected);

    case "regex": {
      const a = asString(actual);
      const e = asString(expected);
      if (a === undefined || e === undefined) return false;
      try {
        return toRegExp(e).test(a);
      } catch {
        return false;
      }
    }
    case "not_regex":
      return !operatorMatches(actual, "regex", expected);

    case "exists":
      // Reached only when a node is present; presence == true.
      return expected !== false;
    case "not_exists":
      return expected === false ? true : false;

    case "less_than":
      return toNumber(actual) < toNumber(expected);
    case "less_than_or_equal":
      return toNumber(actual) <= toNumber(expected);
    case "greater_than":
      return toNumber(actual) > toNumber(expected);
    case "greater_than_or_equal":
      return toNumber(actual) >= toNumber(expected);

    default:
      return false;
  }
}
