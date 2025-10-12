import { useState, useCallback } from 'react';

// Типы патчей для локальной истории undo/redo
export type LocalPatch =
  | { type: 'patchNode'; nodeId: string; field: string; oldValue: any; newValue: any }
  | { type: 'patchRoot'; field: string; oldValue: any; newValue: any }
  | { type: 'deleteNodes'; nodes: any[]; connections: any }
  | { type: 'createNodes'; nodeIds: string[]; nodeNames: string[] }
  | { type: 'deleteConnections'; connections: Array<{ sourceName: string; outputType: string; targetName: string; connectionData: any }> }
  | { type: 'createConnections'; connections: Array<{ sourceName: string; outputType: string; targetName: string; connectionData: any }> };

/**
 * Hook для локальной истории undo/redo
 * Использует простой Map для хранения патчей
 */
export const useLocalHistory = () => {
  const [patches] = useState(() => new Map<number, LocalPatch>());
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [maxIndex, setMaxIndex] = useState(-1);

  // Проверка на равенство патчей для дедубликации
  const isEqual = useCallback((a: LocalPatch, b: LocalPatch): boolean => {
    return JSON.stringify(a) === JSON.stringify(b);
  }, []);

  // Добавить патч в историю
  const addPatch = useCallback((patch: LocalPatch) => {
    // Дедубликация - если последний патч идентичен новому, не добавляем
    if (currentIndex >= 0) {
      const lastPatch = patches.get(currentIndex);
      if (lastPatch && isEqual(patch, lastPatch)) {
        return;
      }
    }

    // Если мы не в конце истории, удаляем все что после
    if (currentIndex < maxIndex) {
      for (let i = currentIndex + 1; i <= maxIndex; i++) {
        patches.delete(i);
      }
    }

    // Добавляем новый патч
    const newIndex = currentIndex + 1;
    patches.set(newIndex, patch);
    setCurrentIndex(newIndex);
    setMaxIndex(newIndex);
  }, [currentIndex, maxIndex, patches, isEqual]);

  // Undo - возвращает патч и двигает индекс назад
  const undo = useCallback((): LocalPatch | null => {
    if (currentIndex < 0) {
      return null;
    }

    const patch = patches.get(currentIndex);

    if (!patch) {
      return null;
    }

    setCurrentIndex(currentIndex - 1);
    return patch;
  }, [currentIndex, patches]);

  // Redo - возвращает следующий патч и двигает индекс вперед
  const redo = useCallback((): LocalPatch | null => {
    if (currentIndex >= maxIndex) {
      return null;
    }

    const newIndex = currentIndex + 1;
    const patch = patches.get(newIndex);

    if (!patch) {
      return null;
    }

    setCurrentIndex(newIndex);
    return patch;
  }, [currentIndex, maxIndex, patches]);

  // Может ли выполнить undo
  const canUndo = currentIndex >= 0;

  // Может ли выполнить redo
  const canRedo = currentIndex < maxIndex;

  // Очистить историю
  const clear = useCallback(() => {
    patches.clear();
    setCurrentIndex(-1);
    setMaxIndex(-1);
  }, [patches]);

  // Get all patches in history (for UI display)
  const getAllPatches = useCallback((): Array<{ index: number; patch: LocalPatch; isCurrent: boolean }> => {
    const result: Array<{ index: number; patch: LocalPatch; isCurrent: boolean }> = [];
    for (let i = 0; i <= maxIndex; i++) {
      const patch = patches.get(i);
      if (patch) {
        result.push({
          index: i,
          patch,
          isCurrent: i === currentIndex,
        });
      }
    }
    return result.reverse(); // Most recent first
  }, [patches, currentIndex, maxIndex]);

  return {
    addPatch,
    undo,
    redo,
    canUndo,
    canRedo,
    clear,
    getAllPatches,
    currentIndex,
    maxIndex,
  };
};
