import { useState, useRef, useEffect } from 'react';
import { RedactionBox, AppMode, Sensitivity } from '../types';
import { BoxFormModal } from './BoxFormModal';
import { RemoveModal } from './RemoveModal';

interface Coords {
  x: number;
  y: number;
}

interface ControlPanelProps {
  imageUrl: string | null;
  boxes: RedactionBox[];
  selectedBoxId: string | null;
  mode: AppMode;
  cursorCoords: Coords | null;
  clickedPoint: Coords | null;
  nearestBox: RedactionBox | null;
  nearestDistance: number | null;
  redactedPercentage: number;
  onSelectBox: (id: string | null) => void;
  onUpdateBox: (id: string, updates: Partial<Omit<RedactionBox, 'id'>>) => void;
  onRemoveBox: (id: string) => void;
  onSetMode: (mode: AppMode) => void;
  onClearBoxes: () => void;
  onClearAll: () => void;
  onExport: () => string;
  onImport: (json: string) => boolean;
}

export function ControlPanel({
  imageUrl,
  boxes,
  selectedBoxId,
  mode,
  cursorCoords,
  clickedPoint,
  nearestBox,
  nearestDistance,
  redactedPercentage,
  onSelectBox,
  onUpdateBox,
  onRemoveBox,
  onSetMode,
  onClearBoxes,
  onClearAll,
  onExport,
  onImport,
}: ControlPanelProps) {
  const hasImage = imageUrl !== null;
  const [searchQuery, setSearchQuery] = useState('');
  const [editingBox, setEditingBox] = useState<RedactionBox | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const selectedRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredBoxes = boxes.filter((box) =>
    box.label.toLowerCase().includes(searchQuery.toLowerCase())
  );

  useEffect(() => {
    if (selectedBoxId && selectedRef.current) {
      selectedRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [selectedBoxId]);

  function highlightMatch(text: string, query: string): React.ReactNode {
    if (!query.trim()) return text;
    const idx = text.toLowerCase().indexOf(query.toLowerCase());
    if (idx === -1) return text;
    return (
      <>
        {text.slice(0, idx)}
        <mark className="search-highlight">{text.slice(idx, idx + query.length)}</mark>
        {text.slice(idx + query.length)}
      </>
    );
  }

  function handleEditSubmit(label: string, sensitivity: Sensitivity): void {
    if (editingBox) {
      onUpdateBox(editingBox.id, { label, sensitivity });
      setEditingBox(null);
    }
  }

  function handleResetConfirm(option: 'boxes' | 'all'): void {
    if (option === 'boxes') {
      onClearBoxes();
    } else {
      onClearAll();
    }
    setShowResetModal(false);
  }

  function handleExport(): void {
    const json = onExport();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'redaction-boxes.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportClick(): void {
    fileInputRef.current?.click();
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const json = evt.target?.result as string;
      const success = onImport(json);
      if (!success) {
        alert('Invalid JSON format. Please check the file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function formatCoord(n: number): string {
    return (n * 100).toFixed(1);
  }

  function formatDistance(dist: number): string {
    if (dist === 0) return '0 (inside)';
    return (dist * 100).toFixed(2);
  }

  function renderFindNearestPanel(): React.ReactNode {
    return (
      <div className="control-panel__section">
        <h3>Find Nearest</h3>
        <div className="find-nearest-info">
          <div className="find-nearest-info__row">
            <span className="find-nearest-info__label">Cursor:</span>
            <span className="find-nearest-info__value">
              {cursorCoords
                ? `${formatCoord(cursorCoords.x)}%, ${formatCoord(cursorCoords.y)}%`
                : '—, —'}
            </span>
          </div>
          <div className="find-nearest-info__row">
            <span className="find-nearest-info__label">Clicked:</span>
            <span className="find-nearest-info__value">
              {clickedPoint
                ? `${formatCoord(clickedPoint.x)}%, ${formatCoord(clickedPoint.y)}%`
                : '—, —'}
            </span>
          </div>
          <div className="find-nearest-info__row">
            <span className="find-nearest-info__label">Distance:</span>
            <span className="find-nearest-info__value">
              {nearestDistance !== null ? formatDistance(nearestDistance) : '—'}
            </span>
          </div>
          {nearestBox && (
            <div className="find-nearest-info__box">
              <strong>Nearest Box:</strong>
              <div className="find-nearest-info__box-detail">
                <span>{nearestBox.label}</span>
                <span className={`sensitivity sensitivity--${nearestBox.sensitivity.toLowerCase()}`}>
                  {nearestBox.sensitivity}
                </span>
              </div>
            </div>
          )}
          {boxes.length === 0 && (
            <p className="control-panel__empty">No boxes to find. Draw some first.</p>
          )}
        </div>
        <div className="find-nearest-info__stat">
          <span className="find-nearest-info__stat-label">Redacted Area:</span>
          <span className="find-nearest-info__stat-value">{redactedPercentage.toFixed(2)}%</span>
        </div>
      </div>
    );
  }

  function renderDrawModePanel(): React.ReactNode {
    if (!hasImage) {
      return (
        <div className="control-panel__section">
          <p className="control-panel__placeholder">Upload an image to start drawing redaction boxes.</p>
        </div>
      );
    }

    return (
      <>
        <div className="control-panel__section">
          <h3>Boxes ({boxes.length})</h3>
          <input
            type="text"
            className="control-panel__search"
            placeholder="Search by label..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <p className="control-panel__search-info">
              Showing {filteredBoxes.length} of {boxes.length}
            </p>
          )}
          <div className="control-panel__boxes">
            {filteredBoxes.length === 0 ? (
              <p className="control-panel__empty">
                {boxes.length === 0
                  ? 'No boxes yet. Draw on the document.'
                  : 'No boxes match your search.'}
              </p>
            ) : (
              filteredBoxes.map((box) => (
                <div
                  key={box.id}
                  ref={box.id === selectedBoxId ? selectedRef : null}
                  className={`control-panel__box control-panel__box--${box.sensitivity.toLowerCase()} ${box.id === selectedBoxId ? 'selected' : ''}`}
                  onClick={() => onSelectBox(box.id)}
                >
                  <div className="control-panel__box-info">
                    <strong>{highlightMatch(box.label, searchQuery)}</strong>
                    <span className={`sensitivity sensitivity--${box.sensitivity.toLowerCase()}`}>
                      {box.sensitivity}
                    </span>
                  </div>
                  <div className="control-panel__box-actions">
                    <button
                      className="control-panel__edit"
                      title="Edit"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingBox(box);
                      }}
                    >
                      ✎
                    </button>
                    <button
                      className="control-panel__delete"
                      title="Delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveBox(box.id);
                      }}
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="control-panel__section">
          <button className="control-panel__reset" onClick={() => setShowResetModal(true)}>
            Reset...
          </button>
        </div>

        <div className="control-panel__section">
          <h3>Import/Export Labeled Boxes</h3>
          <div className="control-panel__io">
            <button className="btn btn--secondary" onClick={handleExport} disabled={boxes.length === 0}>
              Export (JSON)
            </button>
            <button className="btn btn--secondary" onClick={handleImportClick}>
              Import (JSON)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={handleImportFile}
            />
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="control-panel">
      <div className="control-panel__section">
        <h3>Mode</h3>
        <div className="control-panel__modes">
          <button
            className={mode === 'draw' ? 'active' : ''}
            onClick={() => onSetMode('draw')}
          >
            Draw Box
          </button>
          <button
            className={mode === 'findNearest' ? 'active' : ''}
            onClick={() => onSetMode('findNearest')}
          >
            Find Nearest
          </button>
        </div>
      </div>

      {mode === 'findNearest' ? renderFindNearestPanel() : renderDrawModePanel()}

      {editingBox && (
        <BoxFormModal
          onSubmit={handleEditSubmit}
          onCancel={() => setEditingBox(null)}
          initialLabel={editingBox.label}
          initialSensitivity={editingBox.sensitivity}
          isEdit
        />
      )}

      {showResetModal && (
        <RemoveModal
          onConfirm={handleResetConfirm}
          onCancel={() => setShowResetModal(false)}
        />
      )}
    </div>
  );
}
