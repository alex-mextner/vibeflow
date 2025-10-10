/**
 * ExpressionEditor - Main component with mode switching
 * Switches between static input and expression Monaco editor
 */

import React, { useEffect, useMemo } from 'react';
import { ExpressionInput } from './ExpressionInput';
import { ExpressionMonaco, type CompletionContext } from './ExpressionMonaco';
import { ExpressionPreview, type ExpressionContext } from './ExpressionPreview';
import {
  isExpression,
  stripExpressionPrefix,
  addExpressionPrefix,
  unescapeStaticString,
} from './utils';

export interface ExecutionContextData {
  workflow?: any;
  currentNode?: any;
  prevNodeOutput?: Record<string, any>;
  executedNodes?: string[];
  pinData?: Record<string, any>;
  allNodeOutputs?: Record<string, any>; // All outputs from executed nodes
}

interface ExpressionEditorProps {
  value: string;
  onChange: (value: string) => void;
  executionContext?: ExecutionContextData;
  isDark?: boolean;
  placeholder?: string;
}

export const ExpressionEditor: React.FC<ExpressionEditorProps> = ({
  value,
  onChange,
  executionContext,
  isDark = false,
  placeholder,
}) => {
  const isExpressionMode = isExpression(value);
  const displayValue = isExpressionMode ? stripExpressionPrefix(value) : unescapeStaticString(value);

  // Build completion context
  const getCompletionContext = (): CompletionContext => {
    return {
      executedNodes: executionContext?.executedNodes || [],
      prevNodeOutput: executionContext?.prevNodeOutput,
      workflow: executionContext?.workflow,
      allNodeOutputs: executionContext?.allNodeOutputs,
    };
  };

  // Build expression evaluation context for preview
  const evaluationContext: ExpressionContext = useMemo(() => {
    const now = new Date();
    return {
      $json: executionContext?.prevNodeOutput || {},
      $node: new Proxy({} as any, {
        get: (target, prop: string) => {
          // Try to get from pinData or executionData
          const pinData = executionContext?.pinData?.[prop];
          if (pinData && Array.isArray(pinData) && pinData.length > 0) {
            return pinData[0]; // Return first item
          }
          return { json: {} };
        },
      }),
      $input: {
        all: () => [],
        first: () => undefined,
        last: () => undefined,
      },
      $workflow: executionContext?.workflow || {},
      $now: now,
      $nowTs: now.getTime(),
      $nowIso: now.toISOString(),
      $nowIsoDate: now.toISOString().split('T')[0],
      // Custom utility functions
      $max: (...args: number[]) => Math.max(...args),
      $min: (...args: number[]) => Math.min(...args),
      $if: (condition: any, trueValue: any, falseValue: any) => condition ? trueValue : falseValue,
      $ifEmpty: (value: any, defaultValue: any) => (!value || value === '') ? defaultValue : value,
    };
  }, [executionContext]);

  // Note: Completion provider is registered globally in ExpressionMonaco
  // Context is set per-model in ExpressionMonaco.handleEditorDidMount

  const handleChange = (newValue: string) => {
    if (isExpressionMode) {
      // In expression mode, add back the = prefix
      onChange(addExpressionPrefix(newValue));
    } else {
      onChange(newValue);
    }
  };

  const handleSwitchToExpression = (newValueWithBraces: string) => {
    // Add = prefix and switch to Monaco
    // {{ }} already inserted by ExpressionInput and passed as parameter
    const newValue = addExpressionPrefix(newValueWithBraces);
    onChange(newValue);
  };

  return (
    <div>
      {isExpressionMode ? (
        <ExpressionMonaco
          value={displayValue}
          onChange={handleChange}
          isDark={isDark}
          onCompletionContext={getCompletionContext}
          previewElement={
            <ExpressionPreview
              value={value}
              context={evaluationContext}
              isDark={isDark}
            />
          }
        />
      ) : (
        <ExpressionInput
          value={displayValue}
          onChange={handleChange}
          onSwitchToExpression={handleSwitchToExpression}
          isDark={isDark}
          placeholder={placeholder}
        />
      )}
    </div>
  );
};
