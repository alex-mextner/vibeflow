/**
 * Filter operator types - определяет тип данных для левого и правого значений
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
 * Описание одного оператора фильтра
 */
export interface FilterOperatorDefinition {
	/** Тип левого значения (определяет группу операторов) */
	type: FilterOperatorType;
	/** Название операции (equals, contains, exists и т.д.) */
	operation: string;
	/** ID оператора (формат: type:operation) */
	id: string;
	/** Отображаемое название (может быть i18n ключом) */
	label: string;
	/** Тип правого значения (если отличается от type) */
	rightType?: FilterOperatorType;
	/** Не требует правого значения (для exists, empty и т.д.) */
	singleValue?: boolean;
	/** Описание что делает оператор */
	description?: string;
}

/**
 * Группа операторов по типу данных
 */
export interface FilterOperatorGroup {
	id: FilterOperatorType;
	label: string;
	icon?: string;
	operators: FilterOperatorDefinition[];
}

/**
 * Все доступные операторы фильтров (портировано из n8n)
 */
export const FILTER_OPERATORS: FilterOperatorDefinition[] = [
	// STRING OPERATORS
	{
		id: 'string:exists',
		type: 'string',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Checks if value is defined (not null/undefined/NaN)',
	},
	{
		id: 'string:notExists',
		type: 'string',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Checks if value is null/undefined/NaN',
	},
	{
		id: 'string:empty',
		type: 'string',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'Checks if string length is 0',
	},
	{
		id: 'string:notEmpty',
		type: 'string',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'Checks if string length > 0',
	},
	{
		id: 'string:equals',
		type: 'string',
		operation: 'equals',
		label: 'equals',
		description: 'Exact string match',
	},
	{
		id: 'string:notEquals',
		type: 'string',
		operation: 'notEquals',
		label: 'does not equal',
		description: 'Not equal to string',
	},
	{
		id: 'string:contains',
		type: 'string',
		operation: 'contains',
		label: 'contains',
		description: 'String includes substring',
	},
	{
		id: 'string:notContains',
		type: 'string',
		operation: 'notContains',
		label: 'does not contain',
		description: 'String does not include substring',
	},
	{
		id: 'string:startsWith',
		type: 'string',
		operation: 'startsWith',
		label: 'starts with',
		description: 'String begins with substring',
	},
	{
		id: 'string:notStartsWith',
		type: 'string',
		operation: 'notStartsWith',
		label: 'does not start with',
		description: 'String does not begin with substring',
	},
	{
		id: 'string:endsWith',
		type: 'string',
		operation: 'endsWith',
		label: 'ends with',
		description: 'String ends with substring',
	},
	{
		id: 'string:notEndsWith',
		type: 'string',
		operation: 'notEndsWith',
		label: 'does not end with',
		description: 'String does not end with substring',
	},
	{
		id: 'string:regex',
		type: 'string',
		operation: 'regex',
		label: 'matches regex',
		description: 'Tests string against regular expression',
	},
	{
		id: 'string:notRegex',
		type: 'string',
		operation: 'notRegex',
		label: 'does not match regex',
		description: 'Tests string does not match regex',
	},

	// NUMBER OPERATORS
	{
		id: 'number:exists',
		type: 'number',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Checks if number is defined',
	},
	{
		id: 'number:notExists',
		type: 'number',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Checks if number is null/undefined/NaN',
	},
	{
		id: 'number:empty',
		type: 'number',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'Same as "does not exist" for numbers',
	},
	{
		id: 'number:notEmpty',
		type: 'number',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'Same as "exists" for numbers',
	},
	{
		id: 'number:equals',
		type: 'number',
		operation: 'equals',
		label: 'equals',
		description: 'Number exact match',
	},
	{
		id: 'number:notEquals',
		type: 'number',
		operation: 'notEquals',
		label: 'does not equal',
		description: 'Number not equal',
	},
	{
		id: 'number:gt',
		type: 'number',
		operation: 'gt',
		label: 'greater than',
		description: 'Number is greater than',
	},
	{
		id: 'number:lt',
		type: 'number',
		operation: 'lt',
		label: 'less than',
		description: 'Number is less than',
	},
	{
		id: 'number:gte',
		type: 'number',
		operation: 'gte',
		label: 'greater than or equal',
		description: 'Number is >= value',
	},
	{
		id: 'number:lte',
		type: 'number',
		operation: 'lte',
		label: 'less than or equal',
		description: 'Number is <= value',
	},

	// BOOLEAN OPERATORS
	{
		id: 'boolean:exists',
		type: 'boolean',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Checks if boolean is defined',
	},
	{
		id: 'boolean:notExists',
		type: 'boolean',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Checks if boolean is null/undefined',
	},
	{
		id: 'boolean:empty',
		type: 'boolean',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'Same as "does not exist" for booleans',
	},
	{
		id: 'boolean:notEmpty',
		type: 'boolean',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'Same as "exists" for booleans',
	},
	{
		id: 'boolean:true',
		type: 'boolean',
		operation: 'true',
		label: 'is true',
		singleValue: true,
		description: 'Value is exactly true',
	},
	{
		id: 'boolean:false',
		type: 'boolean',
		operation: 'false',
		label: 'is false',
		singleValue: true,
		description: 'Value is exactly false',
	},
	{
		id: 'boolean:equals',
		type: 'boolean',
		operation: 'equals',
		label: 'equals',
		description: 'Boolean exact match',
	},
	{
		id: 'boolean:notEquals',
		type: 'boolean',
		operation: 'notEquals',
		label: 'does not equal',
		description: 'Boolean not equal',
	},

	// ARRAY OPERATORS
	{
		id: 'array:exists',
		type: 'array',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Checks if array is defined',
	},
	{
		id: 'array:notExists',
		type: 'array',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Checks if array is null/undefined',
	},
	{
		id: 'array:empty',
		type: 'array',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'Array length is 0',
	},
	{
		id: 'array:notEmpty',
		type: 'array',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'Array length > 0',
	},
	{
		id: 'array:contains',
		type: 'array',
		operation: 'contains',
		label: 'contains',
		rightType: 'any',
		description: 'Array includes value',
	},
	{
		id: 'array:notContains',
		type: 'array',
		operation: 'notContains',
		label: 'does not contain',
		rightType: 'any',
		description: 'Array does not include value',
	},
	{
		id: 'array:lengthEquals',
		type: 'array',
		operation: 'lengthEquals',
		label: 'length equals',
		rightType: 'number',
		description: 'Array length exactly equals number',
	},
	{
		id: 'array:lengthNotEquals',
		type: 'array',
		operation: 'lengthNotEquals',
		label: 'length does not equal',
		rightType: 'number',
		description: 'Array length not equal to number',
	},
	{
		id: 'array:lengthGt',
		type: 'array',
		operation: 'lengthGt',
		label: 'length greater than',
		rightType: 'number',
		description: 'Array length > number',
	},
	{
		id: 'array:lengthLt',
		type: 'array',
		operation: 'lengthLt',
		label: 'length less than',
		rightType: 'number',
		description: 'Array length < number',
	},
	{
		id: 'array:lengthGte',
		type: 'array',
		operation: 'lengthGte',
		label: 'length >= ',
		rightType: 'number',
		description: 'Array length >= number',
	},
	{
		id: 'array:lengthLte',
		type: 'array',
		operation: 'lengthLte',
		label: 'length <= ',
		rightType: 'number',
		description: 'Array length <= number',
	},

	// OBJECT OPERATORS
	{
		id: 'object:exists',
		type: 'object',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Checks if object is defined',
	},
	{
		id: 'object:notExists',
		type: 'object',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Checks if object is null/undefined',
	},
	{
		id: 'object:empty',
		type: 'object',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'Object has no keys ({})',
	},
	{
		id: 'object:notEmpty',
		type: 'object',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'Object has at least one key',
	},

	// DATETIME OPERATORS
	{
		id: 'dateTime:exists',
		type: 'dateTime',
		operation: 'exists',
		label: 'exists',
		singleValue: true,
		description: 'Checks if date is defined',
	},
	{
		id: 'dateTime:notExists',
		type: 'dateTime',
		operation: 'notExists',
		label: 'does not exist',
		singleValue: true,
		description: 'Checks if date is null/undefined',
	},
	{
		id: 'dateTime:empty',
		type: 'dateTime',
		operation: 'empty',
		label: 'is empty',
		singleValue: true,
		description: 'Same as "does not exist" for dates',
	},
	{
		id: 'dateTime:notEmpty',
		type: 'dateTime',
		operation: 'notEmpty',
		label: 'is not empty',
		singleValue: true,
		description: 'Same as "exists" for dates',
	},
	{
		id: 'dateTime:equals',
		type: 'dateTime',
		operation: 'equals',
		label: 'equals',
		description: 'Exact datetime match',
	},
	{
		id: 'dateTime:notEquals',
		type: 'dateTime',
		operation: 'notEquals',
		label: 'does not equal',
		description: 'Datetime not equal',
	},
	{
		id: 'dateTime:after',
		type: 'dateTime',
		operation: 'after',
		label: 'after',
		description: 'Date is after given date',
	},
	{
		id: 'dateTime:before',
		type: 'dateTime',
		operation: 'before',
		label: 'before',
		description: 'Date is before given date',
	},
	{
		id: 'dateTime:afterOrEquals',
		type: 'dateTime',
		operation: 'afterOrEquals',
		label: 'after or equals',
		description: 'Date >= given date',
	},
	{
		id: 'dateTime:beforeOrEquals',
		type: 'dateTime',
		operation: 'beforeOrEquals',
		label: 'before or equals',
		description: 'Date <= given date',
	},
];

/**
 * Операторы, сгруппированные по типам данных
 */
export const FILTER_OPERATOR_GROUPS: FilterOperatorGroup[] = [
	{
		id: 'string',
		label: 'Text',
		icon: 'text',
		operators: FILTER_OPERATORS.filter((op) => op.type === 'string'),
	},
	{
		id: 'number',
		label: 'Number',
		icon: 'hash',
		operators: FILTER_OPERATORS.filter((op) => op.type === 'number'),
	},
	{
		id: 'boolean',
		label: 'Boolean',
		icon: 'toggle-left',
		operators: FILTER_OPERATORS.filter((op) => op.type === 'boolean'),
	},
	{
		id: 'array',
		label: 'Array',
		icon: 'list',
		operators: FILTER_OPERATORS.filter((op) => op.type === 'array'),
	},
	{
		id: 'object',
		label: 'Object',
		icon: 'braces',
		operators: FILTER_OPERATORS.filter((op) => op.type === 'object'),
	},
	{
		id: 'dateTime',
		label: 'Date & Time',
		icon: 'calendar',
		operators: FILTER_OPERATORS.filter((op) => op.type === 'dateTime'),
	},
];

/**
 * Поиск оператора по ID
 */
export function getOperatorById(id: string): FilterOperatorDefinition | undefined {
	return FILTER_OPERATORS.find((op) => op.id === id);
}

/**
 * Получить операторы для конкретного типа
 */
export function getOperatorsByType(type: FilterOperatorType): FilterOperatorDefinition[] {
	return FILTER_OPERATORS.filter((op) => op.type === type);
}

/**
 * Нужно ли отображать поле для правого значения
 */
export function shouldShowRightValue(operator: FilterOperatorDefinition): boolean {
	return !operator.singleValue;
}

/**
 * Какой тип должен быть у правого значения
 */
export function getRightValueType(operator: FilterOperatorDefinition): FilterOperatorType {
	return operator.rightType ?? operator.type;
}
