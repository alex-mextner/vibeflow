/**
 * Filter Executor - выполнение условий фильтрации (портировано из n8n)
 *
 * Поддерживает:
 * - String операторы (equals, contains, regex, etc)
 * - Number операторы (equals, gt, lt, gte, lte)
 * - Boolean операторы (true, false, equals)
 * - Array операторы (contains, length comparisons)
 * - Object операторы (empty, notEmpty)
 * - DateTime операторы (after, before, equals)
 */

import { parseISO, isValid, isBefore, isAfter, isEqual } from 'date-fns';

/**
 * Типы операторов фильтров
 */
export type FilterOperatorType =
	| 'string'
	| 'number'
	| 'boolean'
	| 'array'
	| 'object'
	| 'dateTime'
	| 'any';

/**
 * Оператор фильтра
 */
export interface FilterOperator {
	type: FilterOperatorType;
	operation: string;
	rightType?: FilterOperatorType;
	singleValue?: boolean;
}

/**
 * Условие фильтра
 */
export interface FilterCondition {
	id: string;
	leftValue: unknown;
	operator: FilterOperator;
	rightValue?: unknown;
}

/**
 * Опции выполнения фильтра
 */
export interface FilterOptions {
	/** Учитывать регистр при сравнении строк */
	caseSensitive: boolean;
	/** Строгая типизация или конвертация типов */
	typeValidation: 'strict' | 'loose';
}

/**
 * Полное значение фильтра
 */
export interface FilterValue {
	conditions: FilterCondition[];
	combinator: 'and' | 'or';
	options: FilterOptions;
}

/**
 * Ошибка выполнения фильтра
 */
export class FilterError extends Error {
	constructor(
		message: string,
		public readonly description?: string,
	) {
		super(message);
		this.name = 'FilterError';
	}
}

/**
 * Результат валидации типа
 */
interface ValidationResult {
	valid: boolean;
	newValue: unknown;
	error?: string;
}

/**
 * Проверяет существует ли значение (не null/undefined/NaN)
 */
function valueExists(value: unknown): boolean {
	return value !== undefined && value !== null && !Number.isNaN(value);
}

/**
 * Парсит и валидирует одно значение согласно ожидаемому типу
 */
function validateAndParseValue(
	value: unknown,
	type: FilterOperatorType,
	strict = false,
): ValidationResult {
	// 'any' принимает всё
	if (type === 'any' || value === null || value === undefined) {
		return { valid: true, newValue: value };
	}

	// Number: проверка NaN
	if (type === 'number') {
		if (Number.isNaN(value)) {
			return { valid: true, newValue: value };
		}

		if (typeof value === 'number') {
			return { valid: true, newValue: value };
		}

		// Конвертация строки в число (loose mode)
		if (!strict && typeof value === 'string') {
			const parsed = Number(value);
			if (!Number.isNaN(parsed)) {
				return { valid: true, newValue: parsed };
			}
		}

		return {
			valid: false,
			newValue: value,
			error: `Expected number, got ${typeof value}`,
		};
	}

	// Boolean
	if (type === 'boolean') {
		if (typeof value === 'boolean') {
			return { valid: true, newValue: value };
		}

		// Loose mode: конвертируем в boolean
		if (!strict) {
			return { valid: true, newValue: Boolean(value) };
		}

		return {
			valid: false,
			newValue: value,
			error: `Expected boolean, got ${typeof value}`,
		};
	}

	// String
	if (type === 'string') {
		if (typeof value === 'string') {
			return { valid: true, newValue: value };
		}

		// Loose mode: toString()
		if (!strict) {
			return { valid: true, newValue: String(value) };
		}

		return {
			valid: false,
			newValue: value,
			error: `Expected string, got ${typeof value}`,
		};
	}

	// Array
	if (type === 'array') {
		if (Array.isArray(value)) {
			return { valid: true, newValue: value };
		}

		return {
			valid: false,
			newValue: value,
			error: `Expected array, got ${typeof value}`,
		};
	}

	// Object
	if (type === 'object') {
		if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
			return { valid: true, newValue: value };
		}

		return {
			valid: false,
			newValue: value,
			error: `Expected object, got ${typeof value}`,
		};
	}

	// DateTime
	if (type === 'dateTime') {
		// Уже Date объект
		if (value instanceof Date && isValid(value)) {
			return { valid: true, newValue: value };
		}

		// Попытка парсинга строки
		if (typeof value === 'string') {
			const parsed = parseISO(value);
			if (isValid(parsed)) {
				return { valid: true, newValue: parsed };
			}
		}

		// Попытка парсинга числа (timestamp)
		if (typeof value === 'number') {
			const parsed = new Date(value);
			if (isValid(parsed)) {
				return { valid: true, newValue: parsed };
			}
		}

		return {
			valid: false,
			newValue: value,
			error: `Expected valid date, got ${typeof value}`,
		};
	}

	// Fallback
	return { valid: true, newValue: value };
}

/**
 * Парсит regex паттерн вида /pattern/flags или просто pattern
 */
function parseRegexPattern(pattern: string): RegExp {
	const regexMatch = (pattern || '').match(/^\/(.+?)\/([gimusy]*)$/);

	if (!regexMatch) {
		return new RegExp(pattern || '');
	}

	return new RegExp(regexMatch[1], regexMatch[2]);
}

/**
 * Проверяет содержит ли массив значение (с поддержкой case-insensitive)
 */
function arrayContainsValue(array: unknown[], value: unknown, ignoreCase: boolean): boolean {
	if (ignoreCase && typeof value === 'string') {
		return array.some((item) => {
			if (typeof item !== 'string') return false;
			return item.toLowerCase() === value.toLowerCase();
		});
	}

	return array.includes(value);
}

/**
 * Выполняет одно условие фильтра
 */
export function executeFilterCondition(
	condition: FilterCondition,
	options: FilterOptions,
): boolean {
	const ignoreCase = !options.caseSensitive;
	const strict = options.typeValidation === 'strict';
	const { operator } = condition;
	const rightType = operator.rightType ?? operator.type;

	// Валидация и парсинг значений
	const leftValidation = validateAndParseValue(condition.leftValue, operator.type, strict);
	const rightValidation = validateAndParseValue(condition.rightValue, rightType, strict);

	// Если strict mode и значения невалидны - ошибка
	if (strict) {
		if (!leftValidation.valid) {
			throw new FilterError(
				`Left value validation failed: ${leftValidation.error}`,
				`Expected ${operator.type}, got ${typeof condition.leftValue}`,
			);
		}

		if (!operator.singleValue && !rightValidation.valid) {
			throw new FilterError(
				`Right value validation failed: ${rightValidation.error}`,
				`Expected ${rightType}, got ${typeof condition.rightValue}`,
			);
		}
	}

	let leftValue = leftValidation.newValue;
	let rightValue = rightValidation.newValue;

	// Проверка существования (для exists/notExists)
	const exists = valueExists(leftValue);

	if (operator.operation === 'exists') {
		return exists;
	}

	if (operator.operation === 'notExists') {
		return !exists;
	}

	// Выполнение по типу оператора
	switch (operator.type) {
		case 'string': {
			// Case insensitive для строк
			if (ignoreCase) {
				if (typeof leftValue === 'string') {
					leftValue = leftValue.toLowerCase();
				}

				if (
					typeof rightValue === 'string' &&
					operator.operation !== 'regex' &&
					operator.operation !== 'notRegex'
				) {
					rightValue = rightValue.toLowerCase();
				}
			}

			const left = (leftValue ?? '') as string;
			const right = (rightValue ?? '') as string;

			switch (operator.operation) {
				case 'empty':
					return left.length === 0;
				case 'notEmpty':
					return left.length !== 0;
				case 'equals':
					return left === right;
				case 'notEquals':
					return left !== right;
				case 'contains':
					return left.includes(right);
				case 'notContains':
					return !left.includes(right);
				case 'startsWith':
					return left.startsWith(right);
				case 'notStartsWith':
					return !left.startsWith(right);
				case 'endsWith':
					return left.endsWith(right);
				case 'notEndsWith':
					return !left.endsWith(right);
				case 'regex':
					return parseRegexPattern(right).test(left);
				case 'notRegex':
					return !parseRegexPattern(right).test(left);
				default:
					throw new FilterError(`Unknown string operation: ${operator.operation}`);
			}
		}

		case 'number': {
			const left = leftValue as number;
			const right = rightValue as number;

			switch (operator.operation) {
				case 'empty':
					return !exists;
				case 'notEmpty':
					return exists;
				case 'equals':
					return left === right;
				case 'notEquals':
					return left !== right;
				case 'gt':
					return left > right;
				case 'lt':
					return left < right;
				case 'gte':
					return left >= right;
				case 'lte':
					return left <= right;
				default:
					throw new FilterError(`Unknown number operation: ${operator.operation}`);
			}
		}

		case 'boolean': {
			const left = leftValue as boolean;
			const right = rightValue as boolean;

			switch (operator.operation) {
				case 'empty':
					return !exists;
				case 'notEmpty':
					return exists;
				case 'true':
					return left === true;
				case 'false':
					return left === false;
				case 'equals':
					return left === right;
				case 'notEquals':
					return left !== right;
				default:
					throw new FilterError(`Unknown boolean operation: ${operator.operation}`);
			}
		}

		case 'array': {
			const left = (leftValue ?? []) as unknown[];
			const rightNumber = rightValue as number;

			switch (operator.operation) {
				case 'empty':
					return left.length === 0;
				case 'notEmpty':
					return left.length !== 0;
				case 'contains':
					return arrayContainsValue(left, rightValue, ignoreCase);
				case 'notContains':
					return !arrayContainsValue(left, rightValue, ignoreCase);
				case 'lengthEquals':
					return left.length === rightNumber;
				case 'lengthNotEquals':
					return left.length !== rightNumber;
				case 'lengthGt':
					return left.length > rightNumber;
				case 'lengthLt':
					return left.length < rightNumber;
				case 'lengthGte':
					return left.length >= rightNumber;
				case 'lengthLte':
					return left.length <= rightNumber;
				default:
					throw new FilterError(`Unknown array operation: ${operator.operation}`);
			}
		}

		case 'object': {
			switch (operator.operation) {
				case 'empty':
					return !leftValue || Object.keys(leftValue as object).length === 0;
				case 'notEmpty':
					return !!leftValue && Object.keys(leftValue as object).length !== 0;
				default:
					throw new FilterError(`Unknown object operation: ${operator.operation}`);
			}
		}

		case 'dateTime': {
			const left = leftValue as Date;
			const right = rightValue as Date;

			switch (operator.operation) {
				case 'empty':
					return !exists;
				case 'notEmpty':
					return exists;
				case 'equals':
					return left && right ? isEqual(left, right) : false;
				case 'notEquals':
					return left && right ? !isEqual(left, right) : false;
				case 'after':
					return left && right ? isAfter(left, right) : false;
				case 'before':
					return left && right ? isBefore(left, right) : false;
				case 'afterOrEquals':
					return left && right ? (isAfter(left, right) || isEqual(left, right)) : false;
				case 'beforeOrEquals':
					return left && right ? (isBefore(left, right) || isEqual(left, right)) : false;
				default:
					throw new FilterError(`Unknown dateTime operation: ${operator.operation}`);
			}
		}

		default:
			throw new FilterError(`Unknown operator type: ${operator.type}`);
	}
}

/**
 * Выполняет полный фильтр (группу условий с комбинатором)
 */
export function executeFilter(filter: FilterValue): boolean {
	const { conditions, combinator, options } = filter;

	// Пустой фильтр = true
	if (conditions.length === 0) {
		return true;
	}

	// Выполняем каждое условие
	const results = conditions.map((condition) => executeFilterCondition(condition, options));

	// Комбинируем результаты
	if (combinator === 'and') {
		return results.every((r) => r);
	}

	if (combinator === 'or') {
		return results.some((r) => r);
	}

	throw new FilterError(`Unknown combinator: ${combinator}`);
}
