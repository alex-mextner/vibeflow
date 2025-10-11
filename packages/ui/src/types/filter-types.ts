import type { FilterOperatorDefinition, FilterOperatorType } from './filter-operators';

/**
 * Значение одного условия фильтра
 */
export interface FilterCondition {
	/** Уникальный ID условия */
	id: string;
	/** Левое значение (что проверяем) */
	leftValue: unknown;
	/** Оператор сравнения */
	operator: FilterOperatorDefinition;
	/** Правое значение (с чем сравниваем) */
	rightValue?: unknown;
}

/**
 * Комбинатор условий (AND/OR)
 */
export type FilterCombinator = 'and' | 'or';

/**
 * Опции фильтра
 */
export interface FilterOptions {
	/** Учитывать регистр при сравнении строк */
	caseSensitive: boolean;
	/** Строгая типизация (strict) или конвертация типов (loose) */
	typeValidation: 'strict' | 'loose';
}

/**
 * Полное значение фильтра (группа условий)
 */
export interface FilterValue {
	/** Список условий */
	conditions: FilterCondition[];
	/** Как комбинировать условия (AND/OR) */
	combinator: FilterCombinator;
	/** Опции выполнения */
	options: FilterOptions;
}

/**
 * Параметр типа "filter" в описании ноды
 */
export interface FilterParameter {
	/** Название параметра */
	name: string;
	/** Тип всегда filter */
	type: 'filter';
	/** Отображаемое имя */
	displayName: string;
	/** Значение по умолчанию */
	default: Partial<FilterValue>;
	/** Описание */
	description?: string;
	/** Опции фильтра */
	typeOptions?: {
		filter?: {
			/** Учитывать регистр */
			caseSensitive?: boolean | string; // может быть выражение вида '={{!$parameter.options.ignoreCase}}'
			/** Версия фильтра */
			version?: 1 | 2;
			/** Строгая типизация */
			typeValidation?: 'strict' | 'loose';
		};
	};
}

/**
 * Создает пустое условие фильтра
 */
export function createEmptyCondition(operatorId = 'string:equals'): FilterCondition {
	// Получим оператор из схемы (заглушка, будет реализовано позже)
	const operator: FilterOperatorDefinition = {
		id: operatorId,
		type: 'string' as FilterOperatorType,
		operation: 'equals',
		label: 'equals',
	};

	return {
		id: crypto.randomUUID(),
		leftValue: '',
		operator,
		rightValue: '',
	};
}

/**
 * Создает пустое значение фильтра
 */
export function createEmptyFilterValue(): FilterValue {
	return {
		conditions: [createEmptyCondition()],
		combinator: 'and',
		options: {
			caseSensitive: true,
			typeValidation: 'strict',
		},
	};
}
