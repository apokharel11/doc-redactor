import { useState } from 'react';
import { DocumentPanel } from './DocumentPanel';
import { ControlPanel } from './ControlPanel';
import { useAppState } from '../hooks/useAppState';
import { RedactionBox } from '../types';

interface Coords {
  x: number;
  y: number;
}

export function EditorLayout() {
  const {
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
  } = useAppState();

  const [cursorCoords, setCursorCoords] = useState<Coords | null>(null);
  const [clickedPoint, setClickedPoint] = useState<Coords | null>(null);
  const [nearestBox, setNearestBox] = useState<RedactionBox | null>(null);
  const [nearestDistance, setNearestDistance] = useState<number | null>(null);

  function handleCursorChange(coords: Coords | null): void {
    setCursorCoords(coords);
  }

  function handleNearestChange(box: RedactionBox | null, distance: number | null, point: Coords | null): void {
    setNearestBox(box);
    setNearestDistance(distance);
    setClickedPoint(point);
  }

  // Calculate total redacted percentage
  const redactedPercentage = state.boxes.reduce((total: number, box: RedactionBox) => {
    return total + (box.width * box.height * 100);
  }, 0);

  return (
    <div className="editor-layout">
      <div className="editor-layout__pane editor-layout__pane--left">
        <DocumentPanel
          imageUrl={state.imageUrl}
          boxes={state.boxes}
          selectedBoxId={state.selectedBoxId}
          mode={state.mode}
          onImageLoad={setImageFromFile}
          onAddBox={addBox}
          onUpdateBox={updateBox}
          onRemoveBox={removeBox}
          onSelectBox={selectBox}
          onClearBoxes={clearBoxes}
          onCursorChange={handleCursorChange}
          onNearestChange={handleNearestChange}
        />
      </div>
      <div className="editor-layout__pane editor-layout__pane--right">
        <ControlPanel
          imageUrl={state.imageUrl}
          boxes={state.boxes}
          selectedBoxId={state.selectedBoxId}
          mode={state.mode}
          cursorCoords={cursorCoords}
          clickedPoint={clickedPoint}
          nearestBox={nearestBox}
          nearestDistance={nearestDistance}
          redactedPercentage={redactedPercentage}
          onSelectBox={selectBox}
          onUpdateBox={updateBox}
          onRemoveBox={removeBox}
          onSetMode={setMode}
          onClearBoxes={clearBoxes}
          onClearAll={clearAll}
          onExport={exportBoxes}
          onImport={importBoxes}
        />
      </div>
    </div>
  );
}
