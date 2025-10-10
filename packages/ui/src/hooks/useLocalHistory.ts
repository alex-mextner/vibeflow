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
    console.log('[LocalHistory] addPatch called:', {
      patch,
      currentIndex,
      maxIndex,
      patchesSize: patches.size,
    });

    // Дедубликация - если последний патч идентичен новому, не добавляем
    if (currentIndex >= 0) {
      const lastPatch = patches.get(currentIndex);
      if (lastPatch && isEqual(patch, lastPatch)) {
        console.log('[LocalHistory] Duplicate patch, skipping');
        return;
      }
    }

    // Если мы не в конце истории, удаляем все что после
    if (currentIndex < maxIndex) {
      console.log('[LocalHistory] Clearing future patches from', currentIndex + 1, 'to', maxIndex);
      for (let i = currentIndex + 1; i <= maxIndex; i++) {
        patches.delete(i);
      }
    }

    // Добавляем новый патч
    const newIndex = currentIndex + 1;
    patches.set(newIndex, patch);
    setCurrentIndex(newIndex);
    setMaxIndex(newIndex);

    console.log('[LocalHistory] Added patch:', patch, 'New index:', newIndex, 'Total patches:', patches.size);
  }, [currentIndex, maxIndex, patches, isEqual]);

  // Undo - возвращает патч и двигает индекс назад
  const undo = useCallback((): LocalPatch | null => {
    console.log('[LocalHistory] undo called:', {
      currentIndex,
      maxIndex,
      canUndo: currentIndex >= 0,
      patchesSize: patches.size,
    });

    if (currentIndex < 0) {
      console.log('[LocalHistory] Nothing to undo');
      return null;
    }

    const patch = patches.get(currentIndex);
    console.log('[LocalHistory] Retrieved patch at', currentIndex, ':', patch);

    if (!patch) {
      console.warn('[LocalHistory] Patch not found at index', currentIndex);
      return null;
    }

    setCurrentIndex(currentIndex - 1);
    console.log('[LocalHistory] Undo patch:', patch, 'New index:', currentIndex - 1);
    return patch;
  }, [currentIndex, maxIndex, patches]);

  // Redo - возвращает следующий патч и двигает индекс вперед
  const redo = useCallback((): LocalPatch | null => {
    console.log('[LocalHistory] redo called:', {
      currentIndex,
      maxIndex,
      canRedo: currentIndex < maxIndex,
      patchesSize: patches.size,
    });

    if (currentIndex >= maxIndex) {
      console.log('[LocalHistory] Nothing to redo');
      return null;
    }

    const newIndex = currentIndex + 1;
    const patch = patches.get(newIndex);
    console.log('[LocalHistory] Retrieved patch at', newIndex, ':', patch);

    if (!patch) {
      console.warn('[LocalHistory] Patch not found at index', newIndex);
      return null;
    }

    setCurrentIndex(newIndex);
    console.log('[LocalHistory] Redo patch:', patch, 'Index:', newIndex);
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
    console.log('[LocalHistory] Cleared');
  }, [patches]);

  return {
    addPatch,
    undo,
    redo,
    canUndo,
    canRedo,
    clear,
  };
};
