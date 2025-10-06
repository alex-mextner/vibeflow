import { test, expect, describe } from "bun:test";
import { slugify, generateUniqueId } from "./id-generator";

describe("slugify", () => {
  test("converts Russian Cyrillic to Latin", () => {
    expect(slugify("Привет мир")).toBe("privet-mir");
    expect(slugify("Тестовый флоу")).toBe("testovyy-flou");
  });

  test("converts Ukrainian Cyrillic to Latin", () => {
    expect(slugify("Україна")).toBe("ukrayina");
    expect(slugify("Київ")).toBe("kiyiv");
  });

  test("handles uppercase Cyrillic", () => {
    expect(slugify("ПРИВЕТ МИР")).toBe("privet-mir");
    expect(slugify("Москва")).toBe("moskva");
  });

  test("removes special characters", () => {
    expect(slugify("Hello! World?")).toBe("hello-world");
    expect(slugify("Test@#$%Flow")).toBe("test-flow");
  });

  test("handles spaces and multiple dashes", () => {
    expect(slugify("Multiple   Spaces")).toBe("multiple-spaces");
    expect(slugify("---Dashes---")).toBe("dashes");
  });

  test("handles mixed Cyrillic and Latin", () => {
    expect(slugify("Test тест")).toBe("test-test");
    expect(slugify("API флоу")).toBe("api-flou");
  });

  test("handles numbers", () => {
    expect(slugify("Flow 123")).toBe("flow-123");
    expect(slugify("Test2024")).toBe("test2024");
  });

  test("handles empty string", () => {
    expect(slugify("")).toBe("");
  });

  test("removes leading and trailing dashes", () => {
    expect(slugify("---test---")).toBe("test");
    expect(slugify("!!!hello!!!")).toBe("hello");
  });

  test("collapses multiple consecutive dashes", () => {
    expect(slugify("test---flow")).toBe("test-flow");
    expect(slugify("a--b--c")).toBe("a-b-c");
  });
});

describe("generateUniqueId", () => {
  test("returns base ID when no collision", () => {
    expect(generateUniqueId("Test Flow", [])).toBe("test-flow");
    expect(generateUniqueId("Привет", [])).toBe("privet");
  });

  test("adds counter when ID exists", () => {
    expect(generateUniqueId("Test Flow", ["test-flow"])).toBe("test-flow-2");
    expect(generateUniqueId("Test Flow", ["test-flow", "test-flow-2"])).toBe("test-flow-3");
  });

  test("finds next available number in sequence", () => {
    const existing = ["test-flow", "test-flow-2", "test-flow-3"];
    expect(generateUniqueId("Test Flow", existing)).toBe("test-flow-4");
  });

  test("handles gaps in numbering", () => {
    const existing = ["test-flow", "test-flow-3"];
    expect(generateUniqueId("Test Flow", existing)).toBe("test-flow-2");
  });

  test("uses 'untitled-flow' for empty name", () => {
    expect(generateUniqueId("", [])).toBe("untitled-flow");
    expect(generateUniqueId("!!!", [])).toBe("untitled-flow");
  });

  test("handles untitled-flow collisions", () => {
    expect(generateUniqueId("", ["untitled-flow"])).toBe("untitled-flow-2");
    expect(generateUniqueId("!!!", ["untitled-flow", "untitled-flow-2"])).toBe("untitled-flow-3");
  });

  test("handles Cyrillic names with collisions", () => {
    expect(generateUniqueId("Тест", ["test"])).toBe("test-2");
    expect(generateUniqueId("Привет мир", ["privet-mir", "privet-mir-2"])).toBe("privet-mir-3");
  });

  test("is case insensitive", () => {
    expect(generateUniqueId("Test Flow", [])).toBe("test-flow");
    expect(generateUniqueId("TEST FLOW", [])).toBe("test-flow");
  });

  test("handles complex Cyrillic text", () => {
    const name = "Сложный тестовый флоу №123";
    expect(generateUniqueId(name, [])).toBe("slozhnyy-testovyy-flou-123");
  });

  test("handles consecutive collisions", () => {
    let existingIds: string[] = [];

    const id1 = generateUniqueId("Test", existingIds);
    expect(id1).toBe("test");
    existingIds.push(id1);

    const id2 = generateUniqueId("Test", existingIds);
    expect(id2).toBe("test-2");
    existingIds.push(id2);

    const id3 = generateUniqueId("Test", existingIds);
    expect(id3).toBe("test-3");
    existingIds.push(id3);

    const id4 = generateUniqueId("Test", existingIds);
    expect(id4).toBe("test-4");
  });

  test("handles large counter values", () => {
    const existing = Array.from({ length: 100 }, (_, i) =>
      i === 0 ? "test" : `test-${i + 1}`
    );
    expect(generateUniqueId("Test", existing)).toBe("test-101");
  });

  test("handles counter gaps correctly", () => {
    // Missing test-4 in sequence
    const existing = ["test", "test-2", "test-3", "test-5", "test-6"];
    expect(generateUniqueId("Test", existing)).toBe("test-4");
  });

  test("handles counter with only gaps", () => {
    const existing = ["test", "test-10", "test-20"];
    expect(generateUniqueId("Test", existing)).toBe("test-2");
  });

  test("handles mixed counter formats", () => {
    // Should ignore test-abc and only consider numeric suffixes
    const existing = ["test", "test-2", "test-abc", "test-3"];
    expect(generateUniqueId("Test", existing)).toBe("test-4");
  });

  test("handles counter overflow simulation", () => {
    // Extreme case: counter 999
    const existing = ["test", ...Array.from({ length: 998 }, (_, i) => `test-${i + 2}`)];
    expect(generateUniqueId("Test", existing)).toBe("test-1000");
  });

  test("finds first available slot in sparse sequence", () => {
    // Large gaps
    const existing = ["test", "test-2", "test-100", "test-1000"];
    expect(generateUniqueId("Test", existing)).toBe("test-3");
  });

  test("handles single digit to double digit transition", () => {
    const existing = Array.from({ length: 9 }, (_, i) =>
      i === 0 ? "test" : `test-${i + 1}`
    );
    expect(generateUniqueId("Test", existing)).toBe("test-10");
  });

  test("handles counter with base name that ends in number", () => {
    // "Flow2" becomes "flow2", collision handling should add "-2"
    expect(generateUniqueId("Flow2", [])).toBe("flow2");
    expect(generateUniqueId("Flow2", ["flow2"])).toBe("flow2-2");
    expect(generateUniqueId("Flow2", ["flow2", "flow2-2"])).toBe("flow2-3");
  });

  test("handles Cyrillic with counter collisions", () => {
    const existing = ["privet", "privet-2", "privet-3"];
    expect(generateUniqueId("Привет", existing)).toBe("privet-4");
  });

  test("stress test: many collisions", () => {
    const existing = Array.from({ length: 1000 }, (_, i) =>
      i === 0 ? "flow" : `flow-${i + 1}`
    );
    expect(generateUniqueId("Flow", existing)).toBe("flow-1001");
  });
});
