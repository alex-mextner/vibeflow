/**
 * Declarative Filter Executor
 *
 * Универсальный executor для фильтров, который:
 * 1. Компилирует функции из executorCode строк схемы операторов
 * 2. Работает одинаково на фронтенде и бэкенде
 * 3. Не содержит хардкода - вся логика в FILTER_OPERATORS_SCHEMA
 */

import {
	FILTER_OPERATORS_SCHEMA,
	getOperatorSchema,
	type FilterOperatorSchema,
} from './filter-operators-schema.ts';

/**
 * Условие фильтра
 */
export interface FilterCondition {
	id: string;
	leftValue: unknown;
	operator: {
		id?: string; // Может быть ID из схемы
		type: string;
		operation: string;
		singleValue?: boolean;
		rightType?: string;
	};
	rightValue?: unknown;
}

/**
 * Опции выполнения
 */
export interface FilterExecutionOptions {
	/** Учитывать регистр (для строк) */
	caseSensitive: boolean;
	/** Строгая типизация (пока не используется, но можем добавить) */
	strict?: boolean;
}

/**
 * Полный фильтр
 */
export interface FilterValue {
	conditions: FilterCondition[];
	combinator: 'and' | 'or';
	options: FilterExecutionOptions;
}

/**
 * Кэш скомпилированных функций
 * Чтобы не компилировать каждый раз одну и ту же функцию
 */
const compiledExecutorsCache = new Map<
	string,
	(left: unknown, right: unknown, opts: FilterExecutionOptions) => boolean
>();

/**
 * Компилирует executorCode в реальную функцию
 */
function compileExecutor(
	executorCode: string,
): (left: unknown, right: unknown, opts: FilterExecutionOptions) => boolean {
	// Проверяем кэш
	if (compiledExecutorsCache.has(executorCode)) {
		return compiledExecutorsCache.get(executorCode)!;
	}

	// Компилируем функцию из строки
	// executorCode имеет вид: (left, right, opts) => boolean
	try {
		// Создаем функцию через Function constructor
		// Безопасно, т.к. executorCode контролируется нами (из схемы)
		const func = new Function(
			'left',
			'right',
			'opts',
			`return (${executorCode})(left, right, opts)`,
		) as (left: unknown, right: unknown, opts: FilterExecutionOptions) => boolean;

		compiledExecutorsCache.set(executorCode, func);
		return func;
	} catch (error) {
		console.error('Failed to compile executor:', executorCode, error);
		// Fallback: всегда false
		return () => false;
	}
}

/**
 * Получает executor функцию для оператора
 */
function getExecutorForOperator(
	operator: FilterCondition['operator'],
): ((left: unknown, right: unknown, opts: FilterExecutionOptions) => boolean) | null {
	// Если есть ID - ищем в схеме
	if (operator.id) {
		const schema = getOperatorSchema(operator.id);
		if (schema) {
			return compileExecutor(schema.executorCode);
		}
	}

	// Если нет ID - ищем по type:operation
	const operatorId = `${operator.type}:${operator.operation}`;
	const schema = getOperatorSchema(operatorId);
	if (schema) {
		return compileExecutor(schema.executorCode);
	}

	// Не нашли
	console.warn(`Operator not found in schema: ${operatorId}`);
	return null;
}

/**
 * Выполняет одно условие фильтра
 */
export function executeFilterCondition(
	condition: FilterCondition,
	options: FilterExecutionOptions,
): boolean {
	const executor = getExecutorForOperator(condition.operator);

	if (!executor) {
		console.warn('No executor found for operator:', condition.operator);
		return false;
	}

	try {
		return executor(condition.leftValue, condition.rightValue, options);
	} catch (error) {
		console.error('Filter condition execution failed:', condition, error);
		return false;
	}
}

/**
 * Выполняет полный фильтр (группу условий с комбинатором)
 */
export function executeFilter(filter: FilterValue): boolean {
	const { conditions, combinator, options } = filter;

	// Пустой фильтр = true
	if (!conditions || conditions.length === 0) {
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

	console.warn(`Unknown combinator: ${combinator}`);
	return false;
}

/**
 * Экспортируем схему для использования на фронтенде
 */
export { FILTER_OPERATORS_SCHEMA, FILTER_OPERATOR_GROUPS } from './filter-operators-schema.ts';
