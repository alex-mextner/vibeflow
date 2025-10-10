import { test, expect, describe } from "bun:test";
import { generateUniqueNodeName, generateUniqueNodeNameFromExisting } from "./nodeNames";

describe("generateUniqueNodeName", () => {
  test("generates base name from node type", () => {
    const result = generateUniqueNodeName("n8n-nodes-base.code", []);
    expect(result).toBe("Code");
  });

  test("converts camelCase to Title Case", () => {
    const result = generateUniqueNodeName("n8n-nodes-base.httpRequest", []);
    expect(result).toBe("Http Request");
  });

  test("adds counter when base name exists", () => {
    const existingNodes = [{ name: "Code" }];
    const result = generateUniqueNodeName("n8n-nodes-base.code", existingNodes);
    expect(result).toBe("Code 1");
  });

  test("finds next available counter", () => {
    const existingNodes = [{ name: "Code" }, { name: "Code 1" }, { name: "Code 2" }];
    const result = generateUniqueNodeName("n8n-nodes-base.code", existingNodes);
    expect(result).toBe("Code 3");
  });

  test("handles gaps in numbering", () => {
    const existingNodes = [{ name: "Code" }, { name: "Code 1" }, { name: "Code 3" }];
    const result = generateUniqueNodeName("n8n-nodes-base.code", existingNodes);
    expect(result).toBe("Code 2");
  });

  test("handles single word node types", () => {
    const result = generateUniqueNodeName("webhook", []);
    expect(result).toBe("Webhook");
  });
});

describe("generateUniqueNodeNameFromExisting", () => {
  describe("basic functionality", () => {
    test("returns original name if unique", () => {
      const result = generateUniqueNodeNameFromExisting("Status", []);
      expect(result).toBe("Status");
    });

    test("adds counter 1 to name without number", () => {
      const existingNodes = [{ name: "Status" }];
      const result = generateUniqueNodeNameFromExisting("Status", existingNodes);
      expect(result).toBe("Status 1");
    });
  });

  describe("zero-padded numbers", () => {
    test("increments zero-padded number: 01 -> 02", () => {
      const existingNodes = [{ name: "Status 01" }];
      const result = generateUniqueNodeNameFromExisting("Status 01", existingNodes);
      expect(result).toBe("Status 02");
    });

    test("preserves padding: 09 -> 10", () => {
      const existingNodes = [{ name: "Status 09" }];
      const result = generateUniqueNodeNameFromExisting("Status 09", existingNodes);
      expect(result).toBe("Status 10");
    });

    test("handles three-digit padding: 001 -> 002", () => {
      const existingNodes = [{ name: "Node 001" }];
      const result = generateUniqueNodeNameFromExisting("Node 001", existingNodes);
      expect(result).toBe("Node 002");
    });

    test("finds next available in sequence", () => {
      const existingNodes = [
        { name: "Status 01" },
        { name: "Status 02" },
        { name: "Status 03" },
      ];
      const result = generateUniqueNodeNameFromExisting("Status 01", existingNodes);
      expect(result).toBe("Status 04");
    });

    test("handles gaps in zero-padded sequence", () => {
      const existingNodes = [{ name: "Status 01" }, { name: "Status 03" }];
      const result = generateUniqueNodeNameFromExisting("Status 01", existingNodes);
      expect(result).toBe("Status 02");
    });
  });

  describe("plain numbers", () => {
    test("increments plain number: 1 -> 2", () => {
      const existingNodes = [{ name: "Code 1" }];
      const result = generateUniqueNodeNameFromExisting("Code 1", existingNodes);
      expect(result).toBe("Code 2");
    });

    test("handles large numbers: 99 -> 100", () => {
      const existingNodes = [{ name: "Node 99" }];
      const result = generateUniqueNodeNameFromExisting("Node 99", existingNodes);
      expect(result).toBe("Node 100");
    });

    test("finds next available in plain sequence", () => {
      const existingNodes = [{ name: "Test 1" }, { name: "Test 2" }, { name: "Test 3" }];
      const result = generateUniqueNodeNameFromExisting("Test 2", existingNodes);
      expect(result).toBe("Test 4");
    });
  });

  describe("edge cases", () => {
    test("handles names with multiple spaces", () => {
      const existingNodes = [{ name: "My Cool Node 01" }];
      const result = generateUniqueNodeNameFromExisting("My Cool Node 01", existingNodes);
      expect(result).toBe("My Cool Node 02");
    });

    test("handles names with trailing spaces", () => {
      const result = generateUniqueNodeNameFromExisting("Status  ", []);
      // Trailing spaces are preserved in original name
      expect(result).toBe("Status  ");
    });

    test("handles empty existing nodes array", () => {
      const result = generateUniqueNodeNameFromExisting("Node 01", []);
      expect(result).toBe("Node 01");
    });

    test("handles very large counter", () => {
      const existingNodes = [{ name: "Node 999" }];
      const result = generateUniqueNodeNameFromExisting("Node 999", existingNodes);
      expect(result).toBe("Node 1000");
    });

    test("preserves original name if no conflict", () => {
      const existingNodes = [{ name: "Other Node" }];
      const result = generateUniqueNodeNameFromExisting("Status 01", existingNodes);
      expect(result).toBe("Status 01");
    });
  });

  describe("real-world scenarios", () => {
    test("copy-paste workflow: Status 01 exists, paste creates Status 02", () => {
      const existingNodes = [{ name: "Status 01" }];
      const result = generateUniqueNodeNameFromExisting("Status 01", existingNodes);
      expect(result).toBe("Status 02");
    });

    test("multiple pastes: creates Status 02, 03, 04...", () => {
      let existingNodes = [{ name: "Status 01" }];

      const result1 = generateUniqueNodeNameFromExisting("Status 01", existingNodes);
      expect(result1).toBe("Status 02");

      existingNodes = [...existingNodes, { name: result1 }];
      const result2 = generateUniqueNodeNameFromExisting("Status 01", existingNodes);
      expect(result2).toBe("Status 03");

      existingNodes = [...existingNodes, { name: result2 }];
      const result3 = generateUniqueNodeNameFromExisting("Status 01", existingNodes);
      expect(result3).toBe("Status 04");
    });

    test("paste after Status 09 creates Status 10", () => {
      const existingNodes = Array.from({ length: 9 }, (_, i) => ({
        name: `Status ${(i + 1).toString().padStart(2, "0")}`,
      }));
      const result = generateUniqueNodeNameFromExisting("Status 09", existingNodes);
      expect(result).toBe("Status 10");
    });

    test("mixed formats in existing nodes", () => {
      const existingNodes = [
        { name: "Code" },
        { name: "Code 1" },
        { name: "Code 01" },
      ];
      const result = generateUniqueNodeNameFromExisting("Code 01", existingNodes);
      expect(result).toBe("Code 02");
    });
  });
});
