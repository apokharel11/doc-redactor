import { useState, useEffect } from 'react';
import { AppState, RedactionBox, AppMode } from '../types';

const BOXES_KEY = 'redaction-boxes';
const IMAGE_KEY = 'redaction-image';

function loadBoxesFromStorage(): RedactionBox[] {
  try {
    const stored = localStorage.getItem(BOXES_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function loadImageFromStorage(): string | null {
  try {
    return localStorage.getItem(IMAGE_KEY);
  } catch {
    return null;
  }
}

function saveBoxesToStorage(boxes: RedactionBox[]): void {
  localStorage.setItem(BOXES_KEY, JSON.stringify(boxes));
}

function saveImageToStorage(imageData: string | null): void {
  if (imageData) {
    localStorage.setItem(IMAGE_KEY, imageData);
  } else {
    localStorage.removeItem(IMAGE_KEY);
  }
}

export function useAppState() {
  const [state, setState] = useState<AppState>({
    imageUrl: loadImageFromStorage(),
    boxes: loadBoxesFromStorage(),
    selectedBoxId: null,
    mode: 'draw',
  });

  useEffect(() => {
    saveBoxesToStorage(state.boxes);
  }, [state.boxes]);

  useEffect(() => {
    saveImageToStorage(state.imageUrl);
  }, [state.imageUrl]);

  function setImageFromFile(file: File): void {
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      setState((prev) => ({ ...prev, imageUrl: base64 }));
    };
    reader.readAsDataURL(file);
  }

  function clearBoxes(): void {
    setState((prev) => ({ ...prev, boxes: [], selectedBoxId: null }));
  }

  function clearAll(): void {
    setState((prev) => ({ ...prev, imageUrl: null, boxes: [], selectedBoxId: null }));
  }

  function addBox(box: Omit<RedactionBox, 'id'>): void {
    const newBox: RedactionBox = { ...box, id: crypto.randomUUID() };
    setState((prev) => ({ ...prev, boxes: [...prev.boxes, newBox] }));
  }

  function updateBox(id: string, updates: Partial<Omit<RedactionBox, 'id'>>): void {
    setState((prev) => ({
      ...prev,
      boxes: prev.boxes.map((b) => (b.id === id ? { ...b, ...updates } : b)),
    }));
  }

  function removeBox(id: string): void {
    setState((prev) => ({
      ...prev,
      boxes: prev.boxes.filter((b) => b.id !== id),
      selectedBoxId: prev.selectedBoxId === id ? null : prev.selectedBoxId,
    }));
  }

  function selectBox(id: string | null): void {
    setState((prev) => ({ ...prev, selectedBoxId: id }));
  }

  function setMode(mode: AppMode): void {
    setState((prev) => ({ ...prev, mode, selectedBoxId: null }));
  }

  function exportBoxes(): string {
    return JSON.stringify(state.boxes, null, 2);
  }

  function importBoxes(json: string): boolean {
    try {
      const parsed = JSON.parse(json);
      if (!Array.isArray(parsed)) return false;
      // Basic validation
      const valid = parsed.every(
        (b) =>
          typeof b.id === 'string' &&
          typeof b.x === 'number' &&
          typeof b.y === 'number' &&
          typeof b.width === 'number' &&
          typeof b.height === 'number' &&
          typeof b.label === 'string' &&
          ['Low', 'Med', 'High'].includes(b.sensitivity)
      );
      if (!valid) return false;
      setState((prev) => ({ ...prev, boxes: parsed, selectedBoxId: null }));
      return true;
    } catch {
      return false;
    }
  }

  return {
    state,
    setImageFromFile,
    addBox,
    updateBox,
    removeBox,
    selectBox,
    setMode,
    clearBoxes,
    clearAll,
    exportBoxes,
    importBoxes,
  };
}
