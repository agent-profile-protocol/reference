import { describe, it, expect } from "vitest";
import { transformJsonToCsv } from "./jsonToCsv.js";

describe("transformJsonToCsv", () => {
  describe("flat objects", () => {
    it("should convert a simple array of flat objects to CSV", () => {
      const data = [
        { name: "Alice", age: 30 },
        { name: "Bob", age: 25 },
      ];
      const result = transformJsonToCsv(data);
      expect(result).toBe("name,age\r\nAlice,30\r\nBob,25");
    });

    it("should include headers by default", () => {
      const data = [{ name: "Alice" }];
      const result = transformJsonToCsv(data);
      expect(result).toContain("name");
    });

    it("should omit headers when headers: false", () => {
      const data = [{ name: "Alice", age: 30 }];
      const result = transformJsonToCsv(data, { headers: false });
      expect(result).toBe("Alice,30");
    });

    it("should filter to specific fields when fields param is provided", () => {
      const data = [
        { name: "Alice", age: 30, city: "NYC" },
        { name: "Bob", age: 25, city: "LA" },
      ];
      const result = transformJsonToCsv(data, { fields: ["name", "city"] });
      expect(result).toBe("name,city\r\nAlice,NYC\r\nBob,LA");
    });
  });

  describe("nested objects with dot notation", () => {
    it("should flatten nested objects using dot notation", () => {
      const data = [
        { name: "Alice", address: { city: "NYC", zip: "10001" } },
        { name: "Bob", address: { city: "LA", zip: "90001" } },
      ];
      const result = transformJsonToCsv(data);
      expect(result).toBe("name,address.city,address.zip\r\nAlice,NYC,10001\r\nBob,LA,90001");
    });

    it("should handle deeply nested objects", () => {
      const data = [
        {
          id: 1,
          user: {
            name: "Alice",
            contact: {
              email: "alice@example.com",
              phone: { home: "123", work: "456" },
            },
          },
        },
      ];
      const result = transformJsonToCsv(data);
      expect(result).toBe(
        "id,user.name,user.contact.email,user.contact.phone.home,user.contact.phone.work\r\n1,Alice,alice@example.com,123,456",
      );
    });

    it("should filter nested fields using dot notation in fields param", () => {
      const data = [
        { name: "Alice", address: { city: "NYC", zip: "10001" } },
        { name: "Bob", address: { city: "LA", zip: "90001" } },
      ];
      const result = transformJsonToCsv(data, {
        fields: ["name", "address.city"],
      });
      expect(result).toBe("name,address.city\r\nAlice,NYC\r\nBob,LA");
    });

    it("should handle mixed flat and nested fields", () => {
      const data = [
        { id: 1, name: "Product A", price: 100, meta: { category: "Electronics" } },
        { id: 2, name: "Product B", price: 200, meta: { category: "Books" } },
      ];
      const result = transformJsonToCsv(data);
      expect(result).toBe(
        "id,name,price,meta.category\r\n1,Product A,100,Electronics\r\n2,Product B,200,Books",
      );
    });
  });

  describe("flatten parameter", () => {
    it("should flatten by default (flatten: true)", () => {
      const data = [{ name: "Alice", address: { city: "NYC" } }];
      const result = transformJsonToCsv(data);
      expect(result).toContain("address.city");
      expect(result).toContain("NYC");
    });

    it("should not flatten when flatten: false", () => {
      const data = [{ name: "Alice", address: { city: "NYC" } }];
      const result = transformJsonToCsv(data, { flatten: false });
      // When not flattened, Papa will stringify the object
      expect(result).not.toContain("address.city");
    });

    it("should flatten when flatten: true is explicit", () => {
      const data = [{ name: "Alice", address: { city: "NYC" } }];
      const result = transformJsonToCsv(data, { flatten: true });
      expect(result).toContain("address.city");
    });
  });

  describe("edge cases", () => {
    it("should handle empty array", () => {
      const result = transformJsonToCsv([]);
      expect(result).toBe("");
    });

    it("should handle null values in nested objects", () => {
      const data = [{ name: "Alice", address: { city: "NYC", zip: null } }];
      const result = transformJsonToCsv(data);
      expect(result).toBe("name,address.city,address.zip\r\nAlice,NYC,");
    });

    it("should handle undefined values", () => {
      const data = [{ name: "Alice", age: undefined }];
      const result = transformJsonToCsv(data);
      expect(result).toContain("name");
    });

    it("should join array of primitives with | separator", () => {
      const data = [{ name: "Alice", tags: ["a", "b", "c"] }];
      const result = transformJsonToCsv(data);
      // Arrays should be joined with | separator (Papa doesn't quote unless necessary)
      expect(result).toBe("name,tags\r\nAlice,a|b|c");
    });

    it("should serialize arrays of objects with | separator", () => {
      const data = [
        {
          key: "process.command_args",
          value: {
            arrayValue: {
              values: [
                { stringValue: "/usr/local/bin/node" },
                { stringValue: "/app/apps/authz/manager/dist/src/index.js" },
              ],
            },
          },
        },
      ];
      const result = transformJsonToCsv(data);
      // Arrays of objects should be serialized as JSON and joined with |
      // Papa Parse wraps the entire field in quotes and doubles internal quotes
      expect(result).toContain("value.arrayValue.values");
      expect(result).toContain('""stringValue"":""/usr/local/bin/node""');
      expect(result).toContain("|");
    });

    it("should handle empty nested objects", () => {
      const data = [{ name: "Alice", metadata: {} }];
      const result = transformJsonToCsv(data);
      // Empty objects should result in no additional columns
      expect(result).toBe("name\r\nAlice");
    });

    it("should handle objects with special characters in values", () => {
      const data = [{ name: "Alice, Bob", address: { city: "New York" } }];
      const result = transformJsonToCsv(data);
      // Papa should properly quote fields with commas
      expect(result).toContain('"Alice, Bob"');
    });

    it("should handle numeric keys in nested objects", () => {
      const data = [{ id: 1, scores: { "2024": 100, "2023": 90 } }];
      const result = transformJsonToCsv(data);
      // Object key order is not guaranteed, so check for presence of both keys
      expect(result).toContain("scores.2024");
      expect(result).toContain("scores.2023");
      expect(result).toContain("100");
      expect(result).toContain("90");
    });

    it("should handle boolean values", () => {
      const data = [{ name: "Alice", active: true, verified: false }];
      const result = transformJsonToCsv(data);
      expect(result).toBe("name,active,verified\r\nAlice,true,false");
    });

    it("should handle objects with inconsistent structures", () => {
      const data = [
        { name: "Alice", address: { city: "NYC" } },
        { name: "Bob", address: { city: "LA", zip: "90001" } },
      ];
      const result = transformJsonToCsv(data);
      // All unique fields from all objects should be included to prevent data loss
      expect(result).toContain("address.city");
      expect(result).toContain("address.zip");
      expect(result).toContain("Alice");
      expect(result).toContain("Bob");
      expect(result).toContain("90001");
      // Alice's zip should be empty in the CSV
      const lines = result.split("\r\n");
      expect(lines[0]).toContain("address.zip"); // Header includes zip
      expect(lines[1]).toMatch(/Alice,NYC,$/); // Alice row ends with empty zip field
    });

    it("should include all fields from inconsistent structures when fields are specified", () => {
      const data = [
        { name: "Alice", address: { city: "NYC" } },
        { name: "Bob", address: { city: "LA", zip: "90001" } },
      ];
      const result = transformJsonToCsv(data, {
        fields: ["name", "address.city", "address.zip"],
      });
      // With explicit fields, all columns appear
      expect(result).toContain("address.city");
      expect(result).toContain("address.zip");
      expect(result).toContain("90001");
    });
  });

  describe("real-world scenarios", () => {
    it("should handle API response with nested user data", () => {
      const data = [
        {
          id: 1,
          user: { firstName: "John", lastName: "Doe" },
          order: { total: 150.5, status: "completed" },
        },
        {
          id: 2,
          user: { firstName: "Jane", lastName: "Smith" },
          order: { total: 200.0, status: "pending" },
        },
      ];
      const result = transformJsonToCsv(data);
      expect(result).toBe(
        "id,user.firstName,user.lastName,order.total,order.status\r\n1,John,Doe,150.5,completed\r\n2,Jane,Smith,200,pending",
      );
    });

    it("should handle database query results with nested metadata", () => {
      const data = [
        {
          id: 1,
          name: "Record A",
          metadata: { createdAt: "2024-01-01", updatedAt: "2024-01-02" },
        },
      ];
      const result = transformJsonToCsv(data, {
        fields: ["id", "name", "metadata.createdAt"],
      });
      expect(result).toBe("id,name,metadata.createdAt\r\n1,Record A,2024-01-01");
    });
  });
});
