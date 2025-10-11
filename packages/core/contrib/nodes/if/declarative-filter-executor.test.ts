/**
 * Tests for Declarative Filter Executor
 *
 * Проверяем ВСЕ операторы для ВСЕХ типов данных
 */

import { describe, test, expect } from "bun:test";
import { executeFilterCondition, executeFilter } from "./declarative-filter-executor";
import type { FilterCondition, FilterValue, FilterExecutionOptions } from "./declarative-filter-executor";

// Helper для создания условия
function createCondition(
	type: string,
	operation: string,
	leftValue: unknown,
	rightValue?: unknown
): FilterCondition {
	return {
		id: "test",
		leftValue,
		operator: {
			id: `${type}:${operation}`,
			type,
			operation,
		},
		rightValue,
	};
}

// Default options
const defaultOptions: FilterExecutionOptions = {
	caseSensitive: true,
	strict: false,
};

const caseInsensitiveOptions: FilterExecutionOptions = {
	caseSensitive: false,
	strict: false,
};

describe("String Operators", () => {
	describe("exists/notExists", () => {
		test("exists - value is defined", () => {
			expect(executeFilterCondition(createCondition("string", "exists", "hello"), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("string", "exists", ""), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("string", "exists", 0), defaultOptions)).toBe(true);
		});

		test("exists - value is undefined/null", () => {
			expect(executeFilterCondition(createCondition("string", "exists", undefined), defaultOptions)).toBe(
				false
			);
			expect(executeFilterCondition(createCondition("string", "exists", null), defaultOptions)).toBe(false);
			expect(executeFilterCondition(createCondition("string", "exists", NaN), defaultOptions)).toBe(false);
		});

		test("notExists", () => {
			expect(executeFilterCondition(createCondition("string", "notExists", undefined), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("string", "notExists", "hello"), defaultOptions)).toBe(
				false
			);
		});
	});

	describe("empty/notEmpty", () => {
		test("empty - string length is 0", () => {
			expect(executeFilterCondition(createCondition("string", "empty", ""), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("string", "empty", "hello"), defaultOptions)).toBe(false);
		});

		test("notEmpty - string length > 0", () => {
			expect(executeFilterCondition(createCondition("string", "notEmpty", "hello"), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("string", "notEmpty", ""), defaultOptions)).toBe(false);
		});
	});

	describe("equals/notEquals", () => {
		test("equals - case sensitive", () => {
			expect(
				executeFilterCondition(createCondition("string", "equals", "Hello", "Hello"), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("string", "equals", "Hello", "hello"), defaultOptions)
			).toBe(false);
		});

		test("equals - case insensitive", () => {
			expect(
				executeFilterCondition(
					createCondition("string", "equals", "Hello", "hello"),
					caseInsensitiveOptions
				)
			).toBe(true);
			expect(
				executeFilterCondition(
					createCondition("string", "equals", "HELLO", "hello"),
					caseInsensitiveOptions
				)
			).toBe(true);
		});

		test("notEquals", () => {
			expect(
				executeFilterCondition(createCondition("string", "notEquals", "Hello", "World"), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("string", "notEquals", "Hello", "Hello"), defaultOptions)
			).toBe(false);
		});
	});

	describe("contains/notContains", () => {
		test("contains - case sensitive", () => {
			expect(
				executeFilterCondition(createCondition("string", "contains", "Hello World", "World"), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("string", "contains", "Hello World", "world"), defaultOptions)
			).toBe(false);
		});

		test("contains - case insensitive", () => {
			expect(
				executeFilterCondition(
					createCondition("string", "contains", "Hello World", "world"),
					caseInsensitiveOptions
				)
			).toBe(true);
		});

		test("notContains", () => {
			expect(
				executeFilterCondition(
					createCondition("string", "notContains", "Hello World", "Foo"),
					defaultOptions
				)
			).toBe(true);
			expect(
				executeFilterCondition(
					createCondition("string", "notContains", "Hello World", "World"),
					defaultOptions
				)
			).toBe(false);
		});
	});

	describe("startsWith/endsWith", () => {
		test("startsWith - case sensitive", () => {
			expect(
				executeFilterCondition(
					createCondition("string", "startsWith", "Hello World", "Hello"),
					defaultOptions
				)
			).toBe(true);
			expect(
				executeFilterCondition(
					createCondition("string", "startsWith", "Hello World", "hello"),
					defaultOptions
				)
			).toBe(false);
		});

		test("startsWith - case insensitive", () => {
			expect(
				executeFilterCondition(
					createCondition("string", "startsWith", "Hello World", "hello"),
					caseInsensitiveOptions
				)
			).toBe(true);
		});

		test("notStartsWith", () => {
			expect(
				executeFilterCondition(
					createCondition("string", "notStartsWith", "Hello World", "World"),
					defaultOptions
				)
			).toBe(true);
			expect(
				executeFilterCondition(
					createCondition("string", "notStartsWith", "Hello World", "Hello"),
					defaultOptions
				)
			).toBe(false);
		});

		test("endsWith", () => {
			expect(
				executeFilterCondition(createCondition("string", "endsWith", "Hello World", "World"), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("string", "endsWith", "Hello World", "Hello"), defaultOptions)
			).toBe(false);
		});

		test("notEndsWith", () => {
			expect(
				executeFilterCondition(
					createCondition("string", "notEndsWith", "Hello World", "Hello"),
					defaultOptions
				)
			).toBe(true);
		});
	});

	describe("regex/notRegex", () => {
		test("regex - simple pattern", () => {
			expect(
				executeFilterCondition(createCondition("string", "regex", "hello123", "\\d+"), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("string", "regex", "helloworld", "\\d+"), defaultOptions)
			).toBe(false);
		});

		test("regex - with flags", () => {
			expect(
				executeFilterCondition(createCondition("string", "regex", "Hello", "/hello/i"), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("string", "regex", "Hello", "/hello/"), defaultOptions)
			).toBe(false);
		});

		test("notRegex", () => {
			expect(
				executeFilterCondition(createCondition("string", "notRegex", "helloworld", "\\d+"), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("string", "notRegex", "hello123", "\\d+"), defaultOptions)
			).toBe(false);
		});
	});
});

describe("Number Operators", () => {
	describe("exists/notExists", () => {
		test("exists", () => {
			expect(executeFilterCondition(createCondition("number", "exists", 0), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("number", "exists", 42), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("number", "exists", undefined), defaultOptions)).toBe(
				false
			);
			expect(executeFilterCondition(createCondition("number", "exists", NaN), defaultOptions)).toBe(false);
		});
	});

	describe("empty/notEmpty (алиас для exists)", () => {
		test("empty = !exists", () => {
			expect(executeFilterCondition(createCondition("number", "empty", undefined), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("number", "empty", 42), defaultOptions)).toBe(false);
		});

		test("notEmpty = exists", () => {
			expect(executeFilterCondition(createCondition("number", "notEmpty", 42), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("number", "notEmpty", undefined), defaultOptions)).toBe(
				false
			);
		});
	});

	describe("equals/notEquals", () => {
		test("equals", () => {
			expect(executeFilterCondition(createCondition("number", "equals", 42, 42), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("number", "equals", 42, 43), defaultOptions)).toBe(false);
			expect(executeFilterCondition(createCondition("number", "equals", 0, 0), defaultOptions)).toBe(true);
		});

		test("notEquals", () => {
			expect(executeFilterCondition(createCondition("number", "notEquals", 42, 43), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("number", "notEquals", 42, 42), defaultOptions)).toBe(
				false
			);
		});
	});

	describe("comparisons", () => {
		test("gt - greater than", () => {
			expect(executeFilterCondition(createCondition("number", "gt", 10, 5), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("number", "gt", 5, 10), defaultOptions)).toBe(false);
			expect(executeFilterCondition(createCondition("number", "gt", 5, 5), defaultOptions)).toBe(false);
		});

		test("lt - less than", () => {
			expect(executeFilterCondition(createCondition("number", "lt", 5, 10), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("number", "lt", 10, 5), defaultOptions)).toBe(false);
			expect(executeFilterCondition(createCondition("number", "lt", 5, 5), defaultOptions)).toBe(false);
		});

		test("gte - greater than or equal", () => {
			expect(executeFilterCondition(createCondition("number", "gte", 10, 5), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("number", "gte", 5, 5), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("number", "gte", 5, 10), defaultOptions)).toBe(false);
		});

		test("lte - less than or equal", () => {
			expect(executeFilterCondition(createCondition("number", "lte", 5, 10), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("number", "lte", 5, 5), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("number", "lte", 10, 5), defaultOptions)).toBe(false);
		});
	});
});

describe("Boolean Operators", () => {
	describe("exists/notExists", () => {
		test("exists - true and false are both defined", () => {
			expect(executeFilterCondition(createCondition("boolean", "exists", true), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("boolean", "exists", false), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("boolean", "exists", undefined), defaultOptions)).toBe(
				false
			);
		});
	});

	describe("empty/notEmpty", () => {
		test("empty = !exists для boolean", () => {
			expect(executeFilterCondition(createCondition("boolean", "empty", undefined), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("boolean", "empty", false), defaultOptions)).toBe(false);
			expect(executeFilterCondition(createCondition("boolean", "empty", true), defaultOptions)).toBe(false);
		});
	});

	describe("true/false", () => {
		test("true - value === true", () => {
			expect(executeFilterCondition(createCondition("boolean", "true", true), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("boolean", "true", false), defaultOptions)).toBe(false);
			expect(executeFilterCondition(createCondition("boolean", "true", undefined), defaultOptions)).toBe(
				false
			);
		});

		test("false - value === false", () => {
			expect(executeFilterCondition(createCondition("boolean", "false", false), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("boolean", "false", true), defaultOptions)).toBe(false);
			expect(executeFilterCondition(createCondition("boolean", "false", undefined), defaultOptions)).toBe(
				false
			);
		});
	});

	describe("equals/notEquals", () => {
		test("equals", () => {
			expect(executeFilterCondition(createCondition("boolean", "equals", true, true), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("boolean", "equals", false, false), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("boolean", "equals", true, false), defaultOptions)).toBe(
				false
			);
		});

		test("notEquals", () => {
			expect(
				executeFilterCondition(createCondition("boolean", "notEquals", true, false), defaultOptions)
			).toBe(true);
			expect(executeFilterCondition(createCondition("boolean", "notEquals", true, true), defaultOptions)).toBe(
				false
			);
		});
	});
});

describe("Array Operators", () => {
	describe("exists/notExists", () => {
		test("exists", () => {
			expect(executeFilterCondition(createCondition("array", "exists", []), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("array", "exists", [1, 2, 3]), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("array", "exists", undefined), defaultOptions)).toBe(false);
		});
	});

	describe("empty/notEmpty", () => {
		test("empty - length === 0", () => {
			expect(executeFilterCondition(createCondition("array", "empty", []), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("array", "empty", [1, 2, 3]), defaultOptions)).toBe(false);
			expect(executeFilterCondition(createCondition("array", "empty", "not an array"), defaultOptions)).toBe(
				true
			);
		});

		test("notEmpty - length > 0", () => {
			expect(executeFilterCondition(createCondition("array", "notEmpty", [1, 2, 3]), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("array", "notEmpty", []), defaultOptions)).toBe(false);
		});
	});

	describe("contains/notContains", () => {
		test("contains - case sensitive", () => {
			expect(
				executeFilterCondition(createCondition("array", "contains", [1, 2, 3], 2), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("array", "contains", [1, 2, 3], 5), defaultOptions)
			).toBe(false);
			expect(
				executeFilterCondition(
					createCondition("array", "contains", ["Hello", "World"], "Hello"),
					defaultOptions
				)
			).toBe(true);
			expect(
				executeFilterCondition(
					createCondition("array", "contains", ["Hello", "World"], "hello"),
					defaultOptions
				)
			).toBe(false);
		});

		test("contains - case insensitive", () => {
			expect(
				executeFilterCondition(
					createCondition("array", "contains", ["Hello", "World"], "hello"),
					caseInsensitiveOptions
				)
			).toBe(true);
			expect(
				executeFilterCondition(
					createCondition("array", "contains", ["Hello", "World"], "WORLD"),
					caseInsensitiveOptions
				)
			).toBe(true);
		});

		test("notContains", () => {
			expect(
				executeFilterCondition(createCondition("array", "notContains", [1, 2, 3], 5), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("array", "notContains", [1, 2, 3], 2), defaultOptions)
			).toBe(false);
		});
	});

	describe("length comparisons", () => {
		const arr = [1, 2, 3, 4, 5];

		test("lengthEquals", () => {
			expect(executeFilterCondition(createCondition("array", "lengthEquals", arr, 5), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("array", "lengthEquals", arr, 3), defaultOptions)).toBe(
				false
			);
		});

		test("lengthNotEquals", () => {
			expect(
				executeFilterCondition(createCondition("array", "lengthNotEquals", arr, 3), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("array", "lengthNotEquals", arr, 5), defaultOptions)
			).toBe(false);
		});

		test("lengthGt", () => {
			expect(executeFilterCondition(createCondition("array", "lengthGt", arr, 3), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("array", "lengthGt", arr, 5), defaultOptions)).toBe(false);
			expect(executeFilterCondition(createCondition("array", "lengthGt", arr, 6), defaultOptions)).toBe(false);
		});

		test("lengthLt", () => {
			expect(executeFilterCondition(createCondition("array", "lengthLt", arr, 10), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("array", "lengthLt", arr, 5), defaultOptions)).toBe(false);
			expect(executeFilterCondition(createCondition("array", "lengthLt", arr, 3), defaultOptions)).toBe(false);
		});

		test("lengthGte", () => {
			expect(executeFilterCondition(createCondition("array", "lengthGte", arr, 5), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("array", "lengthGte", arr, 3), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("array", "lengthGte", arr, 6), defaultOptions)).toBe(false);
		});

		test("lengthLte", () => {
			expect(executeFilterCondition(createCondition("array", "lengthLte", arr, 5), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("array", "lengthLte", arr, 10), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("array", "lengthLte", arr, 3), defaultOptions)).toBe(false);
		});
	});
});

describe("Object Operators", () => {
	describe("exists/notExists", () => {
		test("exists", () => {
			expect(executeFilterCondition(createCondition("object", "exists", {}), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("object", "exists", { a: 1 }), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("object", "exists", undefined), defaultOptions)).toBe(
				false
			);
		});
	});

	describe("empty/notEmpty", () => {
		test("empty - no keys", () => {
			expect(executeFilterCondition(createCondition("object", "empty", {}), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("object", "empty", { a: 1 }), defaultOptions)).toBe(false);
			expect(executeFilterCondition(createCondition("object", "empty", null), defaultOptions)).toBe(true);
		});

		test("notEmpty - has keys", () => {
			expect(executeFilterCondition(createCondition("object", "notEmpty", { a: 1 }), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("object", "notEmpty", {}), defaultOptions)).toBe(false);
		});
	});
});

describe("DateTime Operators", () => {
	const date1 = new Date("2025-01-01T00:00:00Z");
	const date2 = new Date("2025-01-02T00:00:00Z");
	const date3 = new Date("2025-01-01T00:00:00Z"); // same as date1

	describe("exists/notExists", () => {
		test("exists", () => {
			expect(executeFilterCondition(createCondition("dateTime", "exists", date1), defaultOptions)).toBe(true);
			expect(executeFilterCondition(createCondition("dateTime", "exists", undefined), defaultOptions)).toBe(
				false
			);
		});
	});

	describe("empty/notEmpty", () => {
		test("empty = !exists", () => {
			expect(executeFilterCondition(createCondition("dateTime", "empty", undefined), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("dateTime", "empty", date1), defaultOptions)).toBe(false);
		});
	});

	describe("equals/notEquals", () => {
		test("equals", () => {
			expect(executeFilterCondition(createCondition("dateTime", "equals", date1, date3), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("dateTime", "equals", date1, date2), defaultOptions)).toBe(
				false
			);
		});

		test("notEquals", () => {
			expect(
				executeFilterCondition(createCondition("dateTime", "notEquals", date1, date2), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("dateTime", "notEquals", date1, date3), defaultOptions)
			).toBe(false);
		});
	});

	describe("comparisons", () => {
		test("after", () => {
			expect(executeFilterCondition(createCondition("dateTime", "after", date2, date1), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("dateTime", "after", date1, date2), defaultOptions)).toBe(
				false
			);
			expect(executeFilterCondition(createCondition("dateTime", "after", date1, date3), defaultOptions)).toBe(
				false
			);
		});

		test("before", () => {
			expect(executeFilterCondition(createCondition("dateTime", "before", date1, date2), defaultOptions)).toBe(
				true
			);
			expect(executeFilterCondition(createCondition("dateTime", "before", date2, date1), defaultOptions)).toBe(
				false
			);
		});

		test("afterOrEquals", () => {
			expect(
				executeFilterCondition(createCondition("dateTime", "afterOrEquals", date2, date1), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("dateTime", "afterOrEquals", date1, date3), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("dateTime", "afterOrEquals", date1, date2), defaultOptions)
			).toBe(false);
		});

		test("beforeOrEquals", () => {
			expect(
				executeFilterCondition(createCondition("dateTime", "beforeOrEquals", date1, date2), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("dateTime", "beforeOrEquals", date1, date3), defaultOptions)
			).toBe(true);
			expect(
				executeFilterCondition(createCondition("dateTime", "beforeOrEquals", date2, date1), defaultOptions)
			).toBe(false);
		});
	});
});

describe("Filter Combinator (AND/OR)", () => {
	test("AND - all conditions must pass", () => {
		const filter: FilterValue = {
			conditions: [
				createCondition("string", "equals", "hello", "hello"),
				createCondition("number", "gt", 10, 5),
				createCondition("boolean", "true", true),
			],
			combinator: "and",
			options: defaultOptions,
		};

		expect(executeFilter(filter)).toBe(true);

		// Fail if one condition fails
		filter.conditions[1] = createCondition("number", "gt", 3, 5);
		expect(executeFilter(filter)).toBe(false);
	});

	test("OR - at least one condition must pass", () => {
		const filter: FilterValue = {
			conditions: [
				createCondition("string", "equals", "hello", "world"), // false
				createCondition("number", "gt", 10, 5), // true
				createCondition("boolean", "false", true), // false
			],
			combinator: "or",
			options: defaultOptions,
		};

		expect(executeFilter(filter)).toBe(true);

		// Fail if all conditions fail
		filter.conditions[1] = createCondition("number", "gt", 3, 5); // false
		expect(executeFilter(filter)).toBe(false);
	});

	test("Empty filter returns true", () => {
		const filter: FilterValue = {
			conditions: [],
			combinator: "and",
			options: defaultOptions,
		};

		expect(executeFilter(filter)).toBe(true);
	});
});

describe("Edge Cases", () => {
	test("Unknown operator returns false", () => {
		const condition: FilterCondition = {
			id: "test",
			leftValue: "hello",
			operator: {
				id: "string:unknown",
				type: "string",
				operation: "unknown",
			},
			rightValue: "world",
		};

		expect(executeFilterCondition(condition, defaultOptions)).toBe(false);
	});

	test("Null/undefined values handled gracefully", () => {
		expect(executeFilterCondition(createCondition("string", "equals", null, null), defaultOptions)).toBe(true);
		expect(
			executeFilterCondition(createCondition("string", "equals", undefined, undefined), defaultOptions)
		).toBe(true);
		expect(executeFilterCondition(createCondition("string", "contains", null, "test"), defaultOptions)).toBe(
			false
		);
	});

	test("Type coercion in loose mode", () => {
		// String операторы конвертируют значения
		expect(executeFilterCondition(createCondition("string", "equals", 123, "123"), defaultOptions)).toBe(true);
		expect(executeFilterCondition(createCondition("string", "contains", 12345, "234"), defaultOptions)).toBe(
			true
		);

		// Number операторы конвертируют значения
		expect(executeFilterCondition(createCondition("number", "equals", "42", 42), defaultOptions)).toBe(true);
	});
});
