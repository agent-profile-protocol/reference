/**
 * Redaction transform function
 */

/**
 * Pure function to redact a value.
 * This handles simple full-value redaction where the entire value is replaced with [REDACTED]
 *
 * Note: More complex redaction strategies (line-by-line with a regex, pattern-based
 * surgical redaction) require path/regex context and are not implemented here.
 *
 * @param _value The value to redact (unused as we always return the same redacted string)
 * @returns The redacted string "[REDACTED]"
 */
export function transformRedact(_value: unknown): string {
  return "[REDACTED]";
}
