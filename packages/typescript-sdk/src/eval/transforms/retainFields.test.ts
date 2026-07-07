import { describe, it, expect } from "vitest";
import { transformRetainFields } from "./retainFields.js";

describe("transformRetainFields", () => {
  it("should return object unchanged if no params provided", () => {
    const obj = { a: 1, b: 2, c: 3 };
    const result = transformRetainFields(obj);
    expect(result).toEqual(obj);
  });

  it("should return object unchanged if fields array is empty", () => {
    const obj = { a: 1, b: 2, c: 3 };
    const result = transformRetainFields(obj, { fields: [] });
    expect(result).toEqual(obj);
  });

  it("should retain only specified fields from object", () => {
    const obj = { a: 1, b: 2, c: 3, d: 4 };
    const result = transformRetainFields(obj, { fields: ["a", "c"] });
    expect(result).toEqual({ a: 1, c: 3 });
  });

  it("should handle nested objects recursively", () => {
    const obj = {
      a: 1,
      b: { x: 10, y: 20, z: 30 },
      c: 3,
    };
    const result = transformRetainFields(obj, { fields: ["b", "x"] });
    expect(result).toEqual({
      b: { x: 10 },
    });
  });

  it("should handle arrays of objects", () => {
    const obj = [
      { a: 1, b: 2, c: 3 },
      { a: 4, b: 5, c: 6 },
    ];
    const result = transformRetainFields(obj, { fields: ["a", "c"] });
    expect(result).toEqual([
      { a: 1, c: 3 },
      { a: 4, c: 6 },
    ]);
  });

  it("should handle deeply nested structures", () => {
    const obj = {
      metadata: {
        id: 1,
        name: "test",
        internal: "secret",
        debug: "info",
      },
      data: {
        value: 100,
        timestamp: "2024-01-01",
      },
    };
    const result = transformRetainFields(obj, { fields: ["metadata", "id", "name", "data"] });
    expect(result).toEqual({
      metadata: {
        id: 1,
        name: "test",
      },
      data: {},
    });
  });

  it("should handle non-object values", () => {
    expect(transformRetainFields(null, { fields: ["a"] })).toBeNull();
    expect(transformRetainFields(undefined, { fields: ["a"] })).toBeUndefined();
    expect(transformRetainFields("string", { fields: ["a"] })).toBe("string");
    expect(transformRetainFields(123, { fields: ["a"] })).toBe(123);
    expect(transformRetainFields(true, { fields: ["a"] })).toBe(true);
  });

  it("should handle fields that don't exist in object", () => {
    const obj = { a: 1, b: 2 };
    const result = transformRetainFields(obj, { fields: ["a", "nonexistent"] });
    expect(result).toEqual({ a: 1 });
  });

  it("should handle empty object", () => {
    const obj = {};
    const result = transformRetainFields(obj, { fields: ["a", "b"] });
    expect(result).toEqual({});
  });

  it("should retain all fields if all are specified", () => {
    const obj = { a: 1, b: 2, c: 3 };
    const result = transformRetainFields(obj, { fields: ["a", "b", "c"] });
    expect(result).toEqual(obj);
  });

  it("should handle mixed nested arrays and objects", () => {
    const obj = {
      items: [
        { id: 1, name: "Alice", email: "alice@example.com" },
        { id: 2, name: "Bob", email: "bob@example.com" },
      ],
      metadata: {
        total: 2,
        page: 1,
        internal: "secret",
      },
    };
    const result = transformRetainFields(obj, {
      fields: ["items", "id", "name", "metadata", "total"],
    });
    expect(result).toEqual({
      items: [
        { id: 1, name: "Alice" },
        { id: 2, name: "Bob" },
      ],
      metadata: {
        total: 2,
      },
    });
  });
});
