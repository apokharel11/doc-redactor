export type Sensitivity = 'Low' | 'Med' | 'High';

export interface RedactionBox {
  id: string;
  x: number;      // normalized 0..1
  y: number;      // normalized 0..1
  width: number;  // normalized 0..1
  height: number; // normalized 0..1
  label: string;
  sensitivity: Sensitivity;
}

export type AppMode = 'draw' | 'findNearest';

export interface AppState {
  imageUrl: string | null;
  boxes: RedactionBox[];
  selectedBoxId: string | null;
  mode: AppMode;
}
