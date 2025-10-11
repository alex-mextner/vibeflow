/**
 * FilterParameter Component
 *
 * Рендерит UI для редактирования filter conditions на основе декларативной схемы
 * Схема передается из node.description.properties[].typeOptions.filter.operatorsSchema
 */

import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { ExpressionEditor, type ExecutionContextData } from "./ExpressionEditor";

/**
 * Типы для схемы операторов (локальная копия)
 */
type FilterOperatorType = "string" | "number" | "boolean" | "array" | "object" | "dateTime" | "any";

interface FilterOperatorSchema {
	id: string;
	type: FilterOperatorType;
	operation: string;
	label: string;
	singleValue?: boolean;
	rightType?: FilterOperatorType;
	description?: string;
	executorCode: string;
}

/**
 * Структура условия фильтра
 */
interface FilterCondition {
	id: string;
	leftValue: unknown;
	operator: {
		id?: string;
		type: string;
		operation: string;
		singleValue?: boolean;
	};
	rightValue?: unknown;
}

/**
 * Полная структура фильтра
 */
interface FilterValue {
	conditions: FilterCondition[];
	combinator: "and" | "or";
	options: {
		caseSensitive: boolean;
	};
}

interface FilterParameterProps {
	value: FilterValue;
	onChange: (value: FilterValue) => void;
	/** Схема операторов из описания ноды */
	operatorsSchema?: FilterOperatorSchema[];
	isDark?: boolean;
	/** Execution context для expression editor */
	executionContext?: ExecutionContextData;
}

/**
 * Компонент для редактирования одного условия
 */
const ConditionEditor: React.FC<{
	condition: FilterCondition;
	onChange: (condition: FilterCondition) => void;
	onRemove: () => void;
	operatorsSchema: FilterOperatorSchema[];
	isDark: boolean;
	executionContext?: ExecutionContextData;
}> = ({ condition, onChange, onRemove, operatorsSchema, isDark, executionContext }) => {
	const [selectedType, setSelectedType] = useState<string>(condition.operator.type || "string");

	// Группируем операторы по типам
	const operatorGroups = operatorsSchema.reduce(
		(acc, op) => {
			if (!acc[op.type]) acc[op.type] = [];
			acc[op.type].push(op);
			return acc;
		},
		{} as Record<string, FilterOperatorSchema[]>
	);

	// Операторы для выбранного типа
	const availableOperators = operatorGroups[selectedType] || [];

	// Текущий оператор
	const currentOperator =
		operatorsSchema.find((op) => op.id === condition.operator.id) ||
		operatorsSchema.find((op) => op.type === selectedType && op.operation === condition.operator.operation);

	// Нужно ли показывать правое значение
	const showRightValue = !currentOperator?.singleValue;

	return (
		<div
			className={`p-3 rounded-lg border ${
				isDark ? "bg-gray-800/50 border-gray-700" : "bg-gray-50 border-gray-200"
			} space-y-2`}
		>
			<div className="flex items-start gap-2">
				{/* Left Value */}
				<div className="flex-1">
					<label className={`text-xs mb-1 block ${isDark ? "text-gray-300" : "text-gray-600"}`}>
						Value
					</label>
					<ExpressionEditor
						value={String(condition.leftValue ?? "")}
						onChange={(newValue) =>
							onChange({
								...condition,
								leftValue: newValue,
							})
						}
						executionContext={executionContext}
						isDark={isDark}
						placeholder="={{$json.field}}"
					/>
				</div>

				{/* Delete Button */}
				<Button
					variant="ghost"
					size="sm"
					onClick={onRemove}
					className="mt-6 h-9 w-9 p-0 hover:bg-red-500/10 hover:text-red-500"
				>
					<Trash2 className="h-4 w-4" />
				</Button>
			</div>

			<div className="flex items-start gap-2">
				{/* Type Selector */}
				<div className="w-32">
					<label className={`text-xs mb-1 block ${isDark ? "text-gray-300" : "text-gray-600"}`}>Type</label>
					<Select
						value={selectedType}
						onValueChange={(type) => {
							setSelectedType(type);
							// При смене типа - выбираем первый доступный оператор этого типа
							const firstOp = operatorGroups[type]?.[0];
							if (firstOp) {
								onChange({
									...condition,
									operator: {
										id: firstOp.id,
										type: firstOp.type,
										operation: firstOp.operation,
										singleValue: firstOp.singleValue,
									},
								});
							}
						}}
					>
						<SelectTrigger className="text-sm">
							<SelectValue placeholder="Select type..." />
						</SelectTrigger>
						<SelectContent position="popper" sideOffset={4} className="z-[9999]">
							{Object.keys(operatorGroups).map((type) => (
								<SelectItem key={type} value={type} className="text-sm">
									{type}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>

				{/* Operator Selector */}
				<div className="flex-1">
					<label className={`text-xs mb-1 block ${isDark ? "text-gray-300" : "text-gray-600"}`}>
						Operator
					</label>
					<Select
						value={condition.operator.operation}
						onValueChange={(operation) => {
							const operator = availableOperators.find((op) => op.operation === operation);
							if (operator) {
								onChange({
									...condition,
									operator: {
										id: operator.id,
										type: operator.type,
										operation: operator.operation,
										singleValue: operator.singleValue,
									},
								});
							}
						}}
					>
						<SelectTrigger className="text-sm">
							<SelectValue placeholder="Select operator..." />
						</SelectTrigger>
						<SelectContent position="popper" sideOffset={4} className="z-[9999]">
							{availableOperators.map((op) => (
								<SelectItem key={op.id} value={op.operation} className="text-sm">
									{op.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>

				{/* Right Value (если нужно) */}
				{showRightValue && (
					<div className="flex-1">
						<label className={`text-xs mb-1 block ${isDark ? "text-gray-300" : "text-gray-600"}`}>
							Compare to
						</label>
						<ExpressionEditor
							value={String(condition.rightValue ?? "")}
							onChange={(newValue) =>
								onChange({
									...condition,
									rightValue: newValue,
								})
							}
							executionContext={executionContext}
							isDark={isDark}
							placeholder="value"
						/>
					</div>
				)}
			</div>

			{/* Description */}
			{currentOperator?.description && (
				<p className={`text-xs ${isDark ? "text-gray-400" : "text-gray-500"}`}>
					{currentOperator.description}
				</p>
			)}
		</div>
	);
};

/**
 * Основной компонент FilterParameter
 */
export const FilterParameter: React.FC<FilterParameterProps> = ({
	value,
	onChange,
	operatorsSchema = [],
	isDark = false,
	executionContext,
}) => {
	// Если нет схемы - показываем JSON как fallback
	if (!operatorsSchema || operatorsSchema.length === 0) {
		return (
			<div
				className={`text-xs ${isDark ? "text-gray-300 bg-[#1E1E1E]" : "text-gray-500 bg-gray-100"} font-mono p-2 rounded`}
			>
				{JSON.stringify(value, null, 2)}
				<p className={`mt-2 ${isDark ? "text-yellow-400" : "text-yellow-600"}`}>
					Warning: No operators schema provided (length: {operatorsSchema?.length ?? "undefined"})
				</p>
			</div>
		);
	}

	const addCondition = () => {
		// Создаем новое условие с первым доступным оператором
		const firstOperator = operatorsSchema[0];

		const newCondition: FilterCondition = {
			id: crypto.randomUUID(),
			leftValue: "",
			operator: {
				id: firstOperator.id,
				type: firstOperator.type,
				operation: firstOperator.operation,
				singleValue: firstOperator.singleValue,
			},
			rightValue: "",
		};

		onChange({
			...value,
			conditions: [...(value.conditions || []), newCondition],
		});
	};

	const updateCondition = (index: number, condition: FilterCondition) => {
		const newConditions = [...(value.conditions || [])];
		newConditions[index] = condition;
		onChange({
			...value,
			conditions: newConditions,
		});
	};

	const removeCondition = (index: number) => {
		const newConditions = (value.conditions || []).filter((_, i) => i !== index);
		onChange({
			...value,
			conditions: newConditions,
		});
	};

	const conditions = value.conditions || [];
	const combinator = value.combinator || "and";

	return (
		<div className="space-y-3">
			{/* Combinator Selector (если больше 1 условия) */}
			{conditions.length > 1 && (
				<div className="flex items-center gap-2">
					<span className={`text-xs ${isDark ? "text-gray-400" : "text-gray-600"}`}>Match:</span>
					<Select
						value={combinator}
						onValueChange={(comb: "and" | "or") => {
							onChange({
								...value,
								combinator: comb,
							});
						}}
					>
						<SelectTrigger className="w-32 text-sm">
							<SelectValue />
						</SelectTrigger>
						<SelectContent position="popper" sideOffset={4} className="z-[9999]">
							<SelectItem value="and" className="text-sm">
								All (AND)
							</SelectItem>
							<SelectItem value="or" className="text-sm">
								Any (OR)
							</SelectItem>
						</SelectContent>
					</Select>
					<span className={`text-xs ${isDark ? "text-gray-400" : "text-gray-600"}`}>conditions</span>
				</div>
			)}

			{/* Conditions List */}
			<div className="space-y-2">
				{conditions.map((condition, index) => (
					<div key={condition.id}>
						{index > 0 && (
							<div
								className={`text-xs text-center py-1 ${isDark ? "text-gray-500" : "text-gray-400"} uppercase`}
							>
								{combinator}
							</div>
						)}
						<ConditionEditor
							condition={condition}
							onChange={(updated) => updateCondition(index, updated)}
							onRemove={() => removeCondition(index)}
							operatorsSchema={operatorsSchema}
							isDark={isDark}
							executionContext={executionContext}
						/>
					</div>
				))}
			</div>

			{/* Add Condition Button */}
			<Button
				type="button"
				variant="outline"
				size="sm"
				onClick={addCondition}
				className={`w-full ${isDark ? "border-gray-700 hover:bg-gray-800" : "hover:bg-gray-50"}`}
			>
				<Plus className="h-4 w-4 mr-1" />
				Add Condition
			</Button>
		</div>
	);
};
