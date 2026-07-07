/**
 * Abbreviate transform function
 */

/**
 * Pure function to abbreviate a value (string or object) to a maximum length
 * @param value The value to abbreviate
 * @param maxLength Maximum length of the output
 * @param suffix Suffix to append (defaults to "...")
 * @returns Abbreviated value
 */
export function transformAbbreviate(value: unknown, maxLength: number, suffix = "..."): unknown {
  if (typeof value === "string") {
    if (value.length <= maxLength) {
      return value;
    }
    return value.substring(0, maxLength - suffix.length) + suffix;
  }

  if (typeof value === "object" && value !== null) {
    // For objects/arrays, convert to JSON and abbreviate
    const jsonString = JSON.stringify(value);
    if (jsonString.length <= maxLength) {
      return value;
    }
    const abbreviated = jsonString.substring(0, maxLength - suffix.length) + suffix;
    return abbreviated;
  }

  // For other types, convert to string and abbreviate
  const stringValue = String(value);
  if (stringValue.length <= maxLength) {
    return value;
  }
  return stringValue.substring(0, maxLength - suffix.length) + suffix;
}
