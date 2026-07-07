/**
 * JSON to CSV transform function
 */
import Papa from "papaparse";
import type { JsonToCsvParams } from "../types.js";

/**
 * Flattens a nested object using dot notation for keys.
 *
 * @example
 * flattenObject({ name: "John", address: { city: "NYC", zip: "10001" } })
 * // Returns: { "name": "John", "address.city": "NYC", "address.zip": "10001" }
 *
 * @param obj The object to flatten
 * @param prefix The prefix for nested keys (used internally for recursion)
 * @returns A flat object with dot-notation keys
 */
function flattenObject(obj: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const key of Object.keys(obj)) {
    const value = obj[key];
    const newKey = prefix ? `${prefix}.${key}` : key;

    if (Array.isArray(value)) {
      // Handle arrays by joining elements with "|" separator
      // Objects within arrays are serialized as JSON
      result[newKey] = value
        .map((item) =>
          typeof item === "object" && item !== null ? JSON.stringify(item) : String(item),
        )
        .join("|");
    } else if (value !== null && typeof value === "object") {
      // Recursively flatten nested objects
      const nested = flattenObject(value as Record<string, unknown>, newKey);
      Object.assign(result, nested);
    } else {
      // Primitive value - keep as-is
      result[newKey] = value;
    }
  }

  return result;
}

/**
 * Pure function to transform JSON array to CSV
 *
 * SECURITY NOTE: Field names (if specified) come from profile `actionParams`
 * which are configured by administrators. These are passed to Papa.unparse() which
 * safely handles them as column specifications.
 *
 * When flatten=true (default), nested objects are flattened using dot notation.
 * All unique fields from all objects are included as columns, preventing data loss
 * from inconsistent object structures.
 *
 * @param jsonContent The JSON array to transform
 * @param params Optional parameters for the transformation
 * @returns CSV string
 */
export function transformJsonToCsv(jsonContent: unknown[], params?: JsonToCsvParams): string {
  // Default flatten to true
  const shouldFlatten = params?.flatten !== false;

  // Flatten each object if needed
  const processedContent = shouldFlatten
    ? jsonContent.map((item) => {
        if (item !== null && typeof item === "object" && !Array.isArray(item)) {
          return flattenObject(item as Record<string, unknown>);
        }
        return item;
      })
    : jsonContent;

  // If fields are not explicitly specified, collect all unique field names
  // from all objects to prevent data loss with inconsistent structures
  let columns = params?.fields;
  if (!columns && processedContent.length > 0) {
    const allFields = new Set<string>();
    for (const item of processedContent) {
      if (item !== null && typeof item === "object" && !Array.isArray(item)) {
        for (const key of Object.keys(item)) {
          allFields.add(key);
        }
      }
    }
    columns = Array.from(allFields);
  }

  return Papa.unparse(processedContent, {
    header: params?.headers !== false, // Default to true
    columns: columns, // All unique fields or user-specified fields
  });
}
