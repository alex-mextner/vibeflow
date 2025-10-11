/**
 * Декларативная схема операторов фильтров для IF node
 *
 * Эта схема используется:
 * 1. На фронтенде - для рендеринга UI (селекты, поля)
 * 2. На беке - для выполнения условий
 *
 * Каждый оператор содержит:
 * - Метаданные (type, operation, label)
 * - Функцию выполнения (executor) в виде строки для передачи на фронт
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
 * Декларативное описание одного оператора
 */
export interface FilterOperatorSchema {
	/** ID оператора (type:operation) */
	id: string;
	/** Тип данных левого значения */
	type: FilterOperatorType;
	/** Название операции */
	operation: string;
	/** Отображаемое название */
	label: string;
	/** Не требует правого значения */
	singleValue?: boolean;
	/** Тип правого значения (если отличается) */
	rightType?: FilterOperatorType;
	/** Описание */
	description?: string;
	/**
	 * Функция выполнения в виде строки
	 * Принимает: (left, right, options) => boolean
	 * options: { caseSensitive, strict }
	 */
	executorCode: string;
}

/**
 * Полная схема всех операторов фильтров
 * Декларативно описывает ВСЕ операции для всех типов
 */
export const FILTER_OPERATORS_SCHEMA: FilterOperatorSchema[] = [
	// ==================== STRING OPERATORS ====================
	{
		id: 'string:exists',
		type: 'string',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Value is defined (not null/undefined/NaN)',
		executorCode: `(left) => left !== undefined && left !== null && !Number.isNaN(left)`,
	},
	{
		id: 'string:notExists',
		type: 'string',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Value is null/undefined/NaN',
		executorCode: `(left) => left === undefined || left === null || Number.isNaN(left)`,
	},
	{
		id: 'string:empty',
		type: 'string',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'String length is 0',
		executorCode: `(left) => String(left ?? '').length === 0`,
	},
	{
		id: 'string:notEmpty',
		type: 'string',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'String length > 0',
		executorCode: `(left) => String(left ?? '').length > 0`,
	},
	{
		id: 'string:equals',
		type: 'string',
		operation: 'equals',
		label: 'equals',
		description: 'Exact string match',
		executorCode: `(left, right, opts) => {
			const l = String(left ?? '');
			const r = String(right ?? '');
			return opts.caseSensitive ? l === r : l.toLowerCase() === r.toLowerCase();
		}`,
	},
	{
		id: 'string:notEquals',
		type: 'string',
		operation: 'notEquals',
		label: 'does not equal',
		description: 'Not equal to string',
		executorCode: `(left, right, opts) => {
			const l = String(left ?? '');
			const r = String(right ?? '');
			return opts.caseSensitive ? l !== r : l.toLowerCase() !== r.toLowerCase();
		}`,
	},
	{
		id: 'string:contains',
		type: 'string',
		operation: 'contains',
		label: 'contains',
		description: 'String includes substring',
		executorCode: `(left, right, opts) => {
			const l = String(left ?? '');
			const r = String(right ?? '');
			return opts.caseSensitive ? l.includes(r) : l.toLowerCase().includes(r.toLowerCase());
		}`,
	},
	{
		id: 'string:notContains',
		type: 'string',
		operation: 'notContains',
		label: 'does not contain',
		description: 'String does not include substring',
		executorCode: `(left, right, opts) => {
			const l = String(left ?? '');
			const r = String(right ?? '');
			return opts.caseSensitive ? !l.includes(r) : !l.toLowerCase().includes(r.toLowerCase());
		}`,
	},
	{
		id: 'string:startsWith',
		type: 'string',
		operation: 'startsWith',
		label: 'starts with',
		description: 'String begins with substring',
		executorCode: `(left, right, opts) => {
			const l = String(left ?? '');
			const r = String(right ?? '');
			return opts.caseSensitive ? l.startsWith(r) : l.toLowerCase().startsWith(r.toLowerCase());
		}`,
	},
	{
		id: 'string:notStartsWith',
		type: 'string',
		operation: 'notStartsWith',
		label: 'does not start with',
		description: 'String does not begin with substring',
		executorCode: `(left, right, opts) => {
			const l = String(left ?? '');
			const r = String(right ?? '');
			return opts.caseSensitive ? !l.startsWith(r) : !l.toLowerCase().startsWith(r.toLowerCase());
		}`,
	},
	{
		id: 'string:endsWith',
		type: 'string',
		operation: 'endsWith',
		label: 'ends with',
		description: 'String ends with substring',
		executorCode: `(left, right, opts) => {
			const l = String(left ?? '');
			const r = String(right ?? '');
			return opts.caseSensitive ? l.endsWith(r) : l.toLowerCase().endsWith(r.toLowerCase());
		}`,
	},
	{
		id: 'string:notEndsWith',
		type: 'string',
		operation: 'notEndsWith',
		label: 'does not end with',
		description: 'String does not end with substring',
		executorCode: `(left, right, opts) => {
			const l = String(left ?? '');
			const r = String(right ?? '');
			return opts.caseSensitive ? !l.endsWith(r) : !l.toLowerCase().endsWith(r.toLowerCase());
		}`,
	},
	{
		id: 'string:regex',
		type: 'string',
		operation: 'regex',
		label: 'matches regex',
		description: 'Tests string against regular expression',
		executorCode: `(left, right) => {
			const pattern = String(right ?? '');
			const regexMatch = pattern.match(/^\\/(.+?)\\/([gimusy]*)$/);
			const regex = regexMatch ? new RegExp(regexMatch[1], regexMatch[2]) : new RegExp(pattern);
			return regex.test(String(left ?? ''));
		}`,
	},
	{
		id: 'string:notRegex',
		type: 'string',
		operation: 'notRegex',
		label: 'does not match regex',
		description: 'Tests string does not match regex',
		executorCode: `(left, right) => {
			const pattern = String(right ?? '');
			const regexMatch = pattern.match(/^\\/(.+?)\\/([gimusy]*)$/);
			const regex = regexMatch ? new RegExp(regexMatch[1], regexMatch[2]) : new RegExp(pattern);
			return !regex.test(String(left ?? ''));
		}`,
	},

	// ==================== NUMBER OPERATORS ====================
	{
		id: 'number:exists',
		type: 'number',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Number is defined',
		executorCode: `(left) => left !== undefined && left !== null && !Number.isNaN(left)`,
	},
	{
		id: 'number:notExists',
		type: 'number',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Number is null/undefined/NaN',
		executorCode: `(left) => left === undefined || left === null || Number.isNaN(left)`,
	},
	{
		id: 'number:empty',
		type: 'number',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'Same as "does not exist" for numbers',
		executorCode: `(left) => left === undefined || left === null || Number.isNaN(left)`,
	},
	{
		id: 'number:notEmpty',
		type: 'number',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'Same as "exists" for numbers',
		executorCode: `(left) => left !== undefined && left !== null && !Number.isNaN(left)`,
	},
	{
		id: 'number:equals',
		type: 'number',
		operation: 'equals',
		label: 'equals',
		description: 'Number exact match',
		executorCode: `(left, right) => Number(left) === Number(right)`,
	},
	{
		id: 'number:notEquals',
		type: 'number',
		operation: 'notEquals',
		label: 'does not equal',
		description: 'Number not equal',
		executorCode: `(left, right) => Number(left) !== Number(right)`,
	},
	{
		id: 'number:gt',
		type: 'number',
		operation: 'gt',
		label: 'greater than',
		description: 'Number is greater than',
		executorCode: `(left, right) => Number(left) > Number(right)`,
	},
	{
		id: 'number:lt',
		type: 'number',
		operation: 'lt',
		label: 'less than',
		description: 'Number is less than',
		executorCode: `(left, right) => Number(left) < Number(right)`,
	},
	{
		id: 'number:gte',
		type: 'number',
		operation: 'gte',
		label: 'greater than or equal',
		description: 'Number is >= value',
		executorCode: `(left, right) => Number(left) >= Number(right)`,
	},
	{
		id: 'number:lte',
		type: 'number',
		operation: 'lte',
		label: 'less than or equal',
		description: 'Number is <= value',
		executorCode: `(left, right) => Number(left) <= Number(right)`,
	},

	// ==================== BOOLEAN OPERATORS ====================
	{
		id: 'boolean:exists',
		type: 'boolean',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Boolean is defined',
		executorCode: `(left) => left !== undefined && left !== null`,
	},
	{
		id: 'boolean:notExists',
		type: 'boolean',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Boolean is null/undefined',
		executorCode: `(left) => left === undefined || left === null`,
	},
	{
		id: 'boolean:empty',
		type: 'boolean',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'Same as "does not exist" for booleans',
		executorCode: `(left) => left === undefined || left === null`,
	},
	{
		id: 'boolean:notEmpty',
		type: 'boolean',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'Same as "exists" for booleans',
		executorCode: `(left) => left !== undefined && left !== null`,
	},
	{
		id: 'boolean:true',
		type: 'boolean',
		operation: 'true',
		label: 'is true',
		singleValue: true,
		description: 'Value is exactly true',
		executorCode: `(left) => left === true`,
	},
	{
		id: 'boolean:false',
		type: 'boolean',
		operation: 'false',
		label: 'is false',
		singleValue: true,
		description: 'Value is exactly false',
		executorCode: `(left) => left === false`,
	},
	{
		id: 'boolean:equals',
		type: 'boolean',
		operation: 'equals',
		label: 'equals',
		description: 'Boolean exact match',
		executorCode: `(left, right) => Boolean(left) === Boolean(right)`,
	},
	{
		id: 'boolean:notEquals',
		type: 'boolean',
		operation: 'notEquals',
		label: 'does not equal',
		description: 'Boolean not equal',
		executorCode: `(left, right) => Boolean(left) !== Boolean(right)`,
	},

	// ==================== ARRAY OPERATORS ====================
	{
		id: 'array:exists',
		type: 'array',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Array is defined',
		executorCode: `(left) => left !== undefined && left !== null`,
	},
	{
		id: 'array:notExists',
		type: 'array',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Array is null/undefined',
		executorCode: `(left) => left === undefined || left === null`,
	},
	{
		id: 'array:empty',
		type: 'array',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'Array length is 0',
		executorCode: `(left) => !Array.isArray(left) || left.length === 0`,
	},
	{
		id: 'array:notEmpty',
		type: 'array',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'Array length > 0',
		executorCode: `(left) => Array.isArray(left) && left.length > 0`,
	},
	{
		id: 'array:contains',
		type: 'array',
		operation: 'contains',
		label: 'contains',
		rightType: 'any',
		description: 'Array includes value',
		executorCode: `(left, right, opts) => {
			if (!Array.isArray(left)) return false;
			if (opts.caseSensitive || typeof right !== 'string') {
				return left.includes(right);
			}
			const rightLower = String(right).toLowerCase();
			return left.some(item =>
				typeof item === 'string' && item.toLowerCase() === rightLower
			);
		}`,
	},
	{
		id: 'array:notContains',
		type: 'array',
		operation: 'notContains',
		label: 'does not contain',
		rightType: 'any',
		description: 'Array does not include value',
		executorCode: `(left, right, opts) => {
			if (!Array.isArray(left)) return true;
			if (opts.caseSensitive || typeof right !== 'string') {
				return !left.includes(right);
			}
			const rightLower = String(right).toLowerCase();
			return !left.some(item =>
				typeof item === 'string' && item.toLowerCase() === rightLower
			);
		}`,
	},
	{
		id: 'array:lengthEquals',
		type: 'array',
		operation: 'lengthEquals',
		label: 'length equals',
		rightType: 'number',
		description: 'Array length exactly equals number',
		executorCode: `(left, right) => Array.isArray(left) && left.length === Number(right)`,
	},
	{
		id: 'array:lengthNotEquals',
		type: 'array',
		operation: 'lengthNotEquals',
		label: 'length does not equal',
		rightType: 'number',
		description: 'Array length not equal to number',
		executorCode: `(left, right) => !Array.isArray(left) || left.length !== Number(right)`,
	},
	{
		id: 'array:lengthGt',
		type: 'array',
		operation: 'lengthGt',
		label: 'length greater than',
		rightType: 'number',
		description: 'Array length > number',
		executorCode: `(left, right) => Array.isArray(left) && left.length > Number(right)`,
	},
	{
		id: 'array:lengthLt',
		type: 'array',
		operation: 'lengthLt',
		label: 'length less than',
		rightType: 'number',
		description: 'Array length < number',
		executorCode: `(left, right) => Array.isArray(left) && left.length < Number(right)`,
	},
	{
		id: 'array:lengthGte',
		type: 'array',
		operation: 'lengthGte',
		label: 'length >=',
		rightType: 'number',
		description: 'Array length >= number',
		executorCode: `(left, right) => Array.isArray(left) && left.length >= Number(right)`,
	},
	{
		id: 'array:lengthLte',
		type: 'array',
		operation: 'lengthLte',
		label: 'length <=',
		rightType: 'number',
		description: 'Array length <= number',
		executorCode: `(left, right) => Array.isArray(left) && left.length <= Number(right)`,
	},

	// ==================== OBJECT OPERATORS ====================
	{
		id: 'object:exists',
		type: 'object',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Object is defined',
		executorCode: `(left) => left !== undefined && left !== null`,
	},
	{
		id: 'object:notExists',
		type: 'object',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Object is null/undefined',
		executorCode: `(left) => left === undefined || left === null`,
	},
	{
		id: 'object:empty',
		type: 'object',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'Object has no keys ({})',
		executorCode: `(left) => !left || typeof left !== 'object' || Object.keys(left).length === 0`,
	},
	{
		id: 'object:notEmpty',
		type: 'object',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'Object has at least one key',
		executorCode: `(left) => !!left && typeof left === 'object' && Object.keys(left).length > 0`,
	},

	// ==================== DATETIME OPERATORS ====================
	{
		id: 'dateTime:exists',
		type: 'dateTime',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Date is defined',
		executorCode: `(left) => left !== undefined && left !== null`,
	},
	{
		id: 'dateTime:notExists',
		type: 'dateTime',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Date is null/undefined',
		executorCode: `(left) => left === undefined || left === null`,
	},
	{
		id: 'dateTime:empty',
		type: 'dateTime',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'Same as "does not exist" for dates',
		executorCode: `(left) => left === undefined || left === null`,
	},
	{
		id: 'dateTime:notEmpty',
		type: 'dateTime',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'Same as "exists" for dates',
		executorCode: `(left) => left !== undefined && left !== null`,
	},
	{
		id: 'dateTime:equals',
		type: 'dateTime',
		operation: 'equals',
		label: 'equals',
		description: 'Exact datetime match',
		executorCode: `(left, right) => {
			const l = left instanceof Date ? left : new Date(left);
			const r = right instanceof Date ? right : new Date(right);
			return l.getTime() === r.getTime();
		}`,
	},
	{
		id: 'dateTime:notEquals',
		type: 'dateTime',
		operation: 'notEquals',
		label: 'does not equal',
		description: 'Datetime not equal',
		executorCode: `(left, right) => {
			const l = left instanceof Date ? left : new Date(left);
			const r = right instanceof Date ? right : new Date(right);
			return l.getTime() !== r.getTime();
		}`,
	},
	{
		id: 'dateTime:after',
		type: 'dateTime',
		operation: 'after',
		label: 'after',
		description: 'Date is after given date',
		executorCode: `(left, right) => {
			const l = left instanceof Date ? left : new Date(left);
			const r = right instanceof Date ? right : new Date(right);
			return l.getTime() > r.getTime();
		}`,
	},
	{
		id: 'dateTime:before',
		type: 'dateTime',
		operation: 'before',
		label: 'before',
		description: 'Date is before given date',
		executorCode: `(left, right) => {
			const l = left instanceof Date ? left : new Date(left);
			const r = right instanceof Date ? right : new Date(right);
			return l.getTime() < r.getTime();
		}`,
	},
	{
		id: 'dateTime:afterOrEquals',
		type: 'dateTime',
		operation: 'afterOrEquals',
		label: 'after or equals',
		description: 'Date >= given date',
		executorCode: `(left, right) => {
			const l = left instanceof Date ? left : new Date(left);
			const r = right instanceof Date ? right : new Date(right);
			return l.getTime() >= r.getTime();
		}`,
	},
	{
		id: 'dateTime:beforeOrEquals',
		type: 'dateTime',
		operation: 'beforeOrEquals',
		label: 'before or equals',
		description: 'Date <= given date',
		executorCode: `(left, right) => {
			const l = left instanceof Date ? left : new Date(left);
			const r = right instanceof Date ? right : new Date(right);
			return l.getTime() <= r.getTime();
		}`,
	},
];

/**
 * Группы операторов по типам данных
 */
export const FILTER_OPERATOR_GROUPS = [
	{
		id: 'string' as FilterOperatorType,
		label: 'Text',
		icon: 'text',
		operators: FILTER_OPERATORS_SCHEMA.filter((op) => op.type === 'string'),
	},
	{
		id: 'number' as FilterOperatorType,
		label: 'Number',
		icon: 'hash',
		operators: FILTER_OPERATORS_SCHEMA.filter((op) => op.type === 'number'),
	},
	{
		id: 'boolean' as FilterOperatorType,
		label: 'Boolean',
		icon: 'toggle-left',
		operators: FILTER_OPERATORS_SCHEMA.filter((op) => op.type === 'boolean'),
	},
	{
		id: 'array' as FilterOperatorType,
		label: 'Array',
		icon: 'list',
		operators: FILTER_OPERATORS_SCHEMA.filter((op) => op.type === 'array'),
	},
	{
		id: 'object' as FilterOperatorType,
		label: 'Object',
		icon: 'braces',
		operators: FILTER_OPERATORS_SCHEMA.filter((op) => op.type === 'object'),
	},
	{
		id: 'dateTime' as FilterOperatorType,
		label: 'Date & Time',
		icon: 'calendar',
		operators: FILTER_OPERATORS_SCHEMA.filter((op) => op.type === 'dateTime'),
	},
];

/**
 * Поиск оператора по ID
 */
export function getOperatorSchema(id: string): FilterOperatorSchema | undefined {
	return FILTER_OPERATORS_SCHEMA.find((op) => op.id === id);
}

/**
 * Получить операторы для конкретного типа
 */
export function getOperatorsByType(type: FilterOperatorType): FilterOperatorSchema[] {
	return FILTER_OPERATORS_SCHEMA.filter((op) => op.type === type);
}
