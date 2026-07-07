/**
 * Remove fields transform function
 */
import type { RemoveFieldsParams } from "../types.js";

/**
 * Pure function to remove specified fields from objects
 *
 * SECURITY NOTE: Field names come from profile `actionParams` which are
 * configured by administrators. While these are user-provided values, they are only
 * used for string comparisons and do not pose an injection risk.
 *
 * @param obj The object to transform
 * @param params Parameters containing fields to remove
 * @returns Transformed object with fields removed
 */
export function transformRemoveFields(obj: unknown, params?: RemoveFieldsParams): unknown {
  if (!params || !params.fields || params.fields.length === 0) {
    return obj;
  }

  const fieldsToRemove = params.fields;

  if (typeof obj !== "object" || obj === null) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => transformRemoveFields(item, params));
  }

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (!fieldsToRemove.includes(key)) {
      result[key] = transformRemoveFields(value, params);
    }
  }
  return result;
}
