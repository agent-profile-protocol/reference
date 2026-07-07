/**
 * Retain fields transform function
 */
import type { RetainFieldsParams } from "../types.js";

/**
 * Pure function to retain only specified fields from objects
 *
 * SECURITY NOTE: Field names come from profile `actionParams` which are
 * configured by administrators. While these are user-provided values, they are only
 * used for string comparisons and do not pose an injection risk.
 *
 * @param obj The object to transform
 * @param params Parameters containing fields to retain
 * @returns Transformed object with only retained fields
 */
export function transformRetainFields(obj: unknown, params?: RetainFieldsParams): unknown {
  if (!params || !params.fields || params.fields.length === 0) {
    return obj;
  }

  const fieldsToRetain = params.fields;

  if (typeof obj !== "object" || obj === null) {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map((item) => transformRetainFields(item, params));
  }

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (fieldsToRetain.includes(key)) {
      result[key] = transformRetainFields(value, params);
    }
  }
  return result;
}
