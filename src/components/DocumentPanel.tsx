import { useRef, useState, useCallback, useEffect } from 'react';
import { RedactionBox, Sensitivity, AppMode } from '../types';
import { BoxFormModal } from './BoxFormModal';
import { SnapModal } from './MergeModal';
import { ReplaceImageModal } from './ReplaceImageModal';

interface DrawingBox {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

interface PendingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ImageBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Coords {
  x: number;
  y: number;
}

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

interface ResizeState {
  boxId: string;
  handle: ResizeHandle;
  startBox: { x: number; y: number; width: number; height: number };
  startMouse: Coords;
}

interface SnapCandidate {
  movingBox: RedactionBox;
  targetBox: RedactionBox;
}

interface DocumentPanelProps {
  imageUrl: string | null;
  boxes: RedactionBox[];
  selectedBoxId: string | null;
  mode: AppMode;
  onImageLoad: (file: File) => void;
  onAddBox: (box: Omit<RedactionBox, 'id'>) => void;
  onUpdateBox: (id: string, updates: Partial<Omit<RedactionBox, 'id'>>) => void;
  onRemoveBox: (id: string) => void;
  onSelectBox: (id: string | null) => void;
  onClearBoxes: () => void;
  onCursorChange: (coords: Coords | null) => void;
  onNearestChange: (box: RedactionBox | null, distance: number | null, clickedPoint: Coords | null) => void;
}

const SNAP_THRESHOLD = 0.01; // 1% of image dimension (for pulsing indicator)
const SNAP_TRIGGER = 0.005; // 0.5% triggers the snap modal
const SNAP_DEBOUNCE = 600; // ms delay before showing snap modal on keyboard
const SMALL_STEP = 0.005; // 0.5% for single arrow key press
const DOUBLE_TAP_WINDOW = 300; // ms to detect double-tap
const DOUBLE_TAP_MULTIPLIER = 3; // double-tap = 3x single step (50% more than 2 small steps)

function distanceToBox(px: number, py: number, box: RedactionBox): number {
  const boxRight = box.x + box.width;
  const boxBottom = box.y + box.height;

  if (px >= box.x && px <= boxRight && py >= box.y && py <= boxBottom) {
    return 0;
  }

  const closestX = Math.max(box.x, Math.min(px, boxRight));
  const closestY = Math.max(box.y, Math.min(py, boxBottom));

  const dx = px - closestX;
  const dy = py - closestY;
  return Math.sqrt(dx * dx + dy * dy);
}

function boxesOverlapOrClose(box1: RedactionBox, box2: RedactionBox, threshold: number): boolean {
  const b1Right = box1.x + box1.width;
  const b1Bottom = box1.y + box1.height;
  const b2Right = box2.x + box2.width;
  const b2Bottom = box2.y + box2.height;

  // Expand box1 by threshold and check overlap
  const expanded = {
    x: box1.x - threshold,
    y: box1.y - threshold,
    right: b1Right + threshold,
    bottom: b1Bottom + threshold,
  };

  return !(box2.x > expanded.right || b2Right < expanded.x ||
           box2.y > expanded.bottom || b2Bottom < expanded.y);
}

// Calculate the position to snap movingBox flush against targetBox
function calculateSnapPosition(movingBox: RedactionBox, targetBox: RedactionBox): { x: number; y: number } {
  const movingRight = movingBox.x + movingBox.width;
  const movingBottom = movingBox.y + movingBox.height;
  const targetRight = targetBox.x + targetBox.width;
  const targetBottom = targetBox.y + targetBox.height;

  // Calculate distances from each edge of movingBox to each edge of targetBox
  const distances = [
    { edge: 'right-to-left', dist: Math.abs(movingRight - targetBox.x), newX: targetBox.x - movingBox.width },
    { edge: 'left-to-right', dist: Math.abs(movingBox.x - targetRight), newX: targetRight },
    { edge: 'bottom-to-top', dist: Math.abs(movingBottom - targetBox.y), newY: targetBox.y - movingBox.height },
    { edge: 'top-to-bottom', dist: Math.abs(movingBox.y - targetBottom), newY: targetBottom },
  ];

  // Find the closest horizontal and vertical alignments
  const horizontalSnaps = distances.filter(d => d.newX !== undefined);
  const verticalSnaps = distances.filter(d => d.newY !== undefined);

  const closestH = horizontalSnaps.sort((a, b) => a.dist - b.dist)[0];
  const closestV = verticalSnaps.sort((a, b) => a.dist - b.dist)[0];

  // Snap to the closest edge (horizontal or vertical)
  if (closestH.dist < closestV.dist) {
    return { x: closestH.newX!, y: movingBox.y };
  } else {
    return { x: movingBox.x, y: closestV.newY! };
  }
}

export function DocumentPanel({
  imageUrl,
  boxes,
  selectedBoxId,
  mode,
  onImageLoad,
  onAddBox,
  onUpdateBox,
  onRemoveBox: _onRemoveBox, // Available for future use
  onSelectBox,
  onClearBoxes,
  onCursorChange,
  onNearestChange,
}: DocumentPanelProps) {
  void _onRemoveBox; // Suppress unused warning
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [drawing, setDrawing] = useState<DrawingBox | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [showReplaceModal, setShowReplaceModal] = useState(false);
  const [imageBounds, setImageBounds] = useState<ImageBounds | null>(null);
  const [pendingBox, setPendingBox] = useState<PendingBox | null>(null);
  const [clickedPoint, setClickedPoint] = useState<Coords | null>(null);
  const [toast, setToast] = useState<{ message: string; dismissible?: boolean } | null>(null);
  const [resizing, setResizing] = useState<ResizeState | null>(null);
  const [snapCandidate, setSnapCandidate] = useState<SnapCandidate | null>(null);
  const [snapIndicator, setSnapIndicator] = useState<RedactionBox | null>(null);
  const [movementTipDismissed, setMovementTipDismissed] = useState(() => {
    return localStorage.getItem('movement-tip-dismissed') === 'true';
  });
  const lastKeyPressRef = useRef<{ key: string; time: number } | null>(null);
  const snapDebounceRef = useRef<number | null>(null);
  const pendingSnapRef = useRef<SnapCandidate | null>(null);

  // Clear toast after timeout (5s for dismissible, 3s for regular)
  useEffect(() => {
    if (toast) {
      const timeout = toast.dismissible ? 5000 : 3000;
      const timer = setTimeout(() => setToast(null), timeout);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Show movement tip when a box is selected (if not dismissed)
  useEffect(() => {
    if (selectedBoxId && mode === 'draw' && !movementTipDismissed) {
      setToast({
        message: 'Tip: Use arrow keys to move. Double-tap for bigger jumps.',
        dismissible: true,
      });
    }
  }, [selectedBoxId, mode, movementTipDismissed]);

  // Keyboard handler for moving selected box
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!selectedBoxId || mode !== 'draw') return;

      // Only handle arrow keys
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;

      const selectedBox = boxes.find(b => b.id === selectedBoxId);
      if (!selectedBox) return;

      e.preventDefault();

      // Detect double-tap
      const now = Date.now();
      const lastPress = lastKeyPressRef.current;
      const isDoubleTap = lastPress && lastPress.key === e.key && (now - lastPress.time) < DOUBLE_TAP_WINDOW;
      lastKeyPressRef.current = { key: e.key, time: now };

      const step = isDoubleTap ? SMALL_STEP * DOUBLE_TAP_MULTIPLIER : SMALL_STEP;

      let dx = 0, dy = 0;
      switch (e.key) {
        case 'ArrowUp': dy = -step; break;
        case 'ArrowDown': dy = step; break;
        case 'ArrowLeft': dx = -step; break;
        case 'ArrowRight': dx = step; break;
      }

      // Calculate new position (keep within bounds)
      const newX = Math.max(0, Math.min(1 - selectedBox.width, selectedBox.x + dx));
      const newY = Math.max(0, Math.min(1 - selectedBox.height, selectedBox.y + dy));

      // Check for snap with other boxes
      const movedBox = { ...selectedBox, x: newX, y: newY };
      const nearbyBox = boxes.find(b => b.id !== selectedBoxId && boxesOverlapOrClose(movedBox, b, SNAP_THRESHOLD));

      // Clear any pending snap timer when user keeps moving
      if (snapDebounceRef.current) {
        clearTimeout(snapDebounceRef.current);
        snapDebounceRef.current = null;
      }

      if (nearbyBox) {
        setSnapIndicator(nearbyBox);
        // Trigger snap modal when very close (with debounce for keyboard)
        if (boxesOverlapOrClose(movedBox, nearbyBox, SNAP_TRIGGER)) {
          pendingSnapRef.current = { movingBox: movedBox, targetBox: nearbyBox };
          snapDebounceRef.current = window.setTimeout(() => {
            if (pendingSnapRef.current) {
              setSnapCandidate(pendingSnapRef.current);
              pendingSnapRef.current = null;
            }
          }, SNAP_DEBOUNCE);
          onUpdateBox(selectedBoxId, { x: newX, y: newY });
          return;
        }
      } else {
        setSnapIndicator(null);
        pendingSnapRef.current = null;
      }

      onUpdateBox(selectedBoxId, { x: newX, y: newY });
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedBoxId, boxes, mode, onUpdateBox]);

  const updateImageBounds = useCallback(() => {
    if (!imageRef.current) return;
    const img = imageRef.current;
    const containerRect = img.parentElement?.getBoundingClientRect();
    if (!containerRect) return;

    const imgRect = img.getBoundingClientRect();
    setImageBounds({
      left: imgRect.left - containerRect.left,
      top: imgRect.top - containerRect.top,
      width: imgRect.width,
      height: imgRect.height,
    });
  }, []);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith('image/')) {
      if (imageUrl) {
        // Image already exists, show confirmation modal
        setPendingFile(file);
        setShowReplaceModal(true);
      } else {
        onImageLoad(file);
      }
    }
    // Reset input so same file can be selected again
    e.target.value = '';
  }

  function handleReplaceKeepBoxes(): void {
    if (pendingFile) {
      onImageLoad(pendingFile);
      setPendingFile(null);
    }
    setShowReplaceModal(false);
  }

  function handleReplaceRemoveBoxes(): void {
    if (pendingFile) {
      onClearBoxes();
      onImageLoad(pendingFile);
      setPendingFile(null);
    }
    setShowReplaceModal(false);
  }

  function handleReplaceCancel(): void {
    setPendingFile(null);
    setShowReplaceModal(false);
  }

  function handleBrowseClick(): void {
    fileInputRef.current?.click();
  }

  function handleImageLoad(): void {
    updateImageBounds();
    window.addEventListener('resize', updateImageBounds);
  }

  function getRelativeCoords(e: React.MouseEvent | MouseEvent): Coords | null {
    if (!imageBounds || imageBounds.width === 0 || imageBounds.height === 0) return null;
    const container = containerRef.current;
    if (!container) return null;
    const containerRect = container.getBoundingClientRect();
    const mouseX = e.clientX - containerRect.left;
    const mouseY = e.clientY - containerRect.top;

    const x = (mouseX - imageBounds.left) / imageBounds.width;
    const y = (mouseY - imageBounds.top) / imageBounds.height;

    return { x, y };
  }

  function clampCoords(coords: Coords): Coords {
    return {
      x: Math.max(0, Math.min(1, coords.x)),
      y: Math.max(0, Math.min(1, coords.y)),
    };
  }

  function handleCanvasClick(e: React.MouseEvent): void {
    if (mode !== 'findNearest' || boxes.length === 0) return;
    const coords = getRelativeCoords(e);
    if (!coords) return;
    const clamped = clampCoords(coords);

    let minDist = Infinity;
    let nearestBox: RedactionBox | null = null;

    for (const box of boxes) {
      const dist = distanceToBox(clamped.x, clamped.y, box);
      if (dist < minDist) {
        minDist = dist;
        nearestBox = box;
      }
    }

    if (nearestBox) {
      onSelectBox(nearestBox.id);
      setClickedPoint(clamped);
      onNearestChange(nearestBox, minDist, clamped);
    }
  }

  function handleResizeStart(boxId: string, handle: ResizeHandle, e: React.MouseEvent): void {
    e.stopPropagation();
    const box = boxes.find(b => b.id === boxId);
    if (!box) return;
    const coords = getRelativeCoords(e);
    if (!coords) return;

    setResizing({
      boxId,
      handle,
      startBox: { x: box.x, y: box.y, width: box.width, height: box.height },
      startMouse: coords,
    });
  }

  function handleMouseDown(e: React.MouseEvent): void {
    if (resizing) return;
    if (mode === 'findNearest') {
      handleCanvasClick(e);
      return;
    }
    if (mode !== 'draw' || !imageUrl || !imageBounds) return;

    // Deselect if clicking on canvas background
    const target = e.target as HTMLElement;
    if (target.classList.contains('document-panel__overlay')) {
      onSelectBox(null);
    }

    const coords = getRelativeCoords(e);
    if (!coords || coords.x < 0 || coords.x > 1 || coords.y < 0 || coords.y > 1) return;

    setDrawing({
      startX: coords.x,
      startY: coords.y,
      currentX: coords.x,
      currentY: coords.y,
    });
  }

  function handleMouseMove(e: React.MouseEvent): void {
    // Handle resize
    if (resizing) {
      const coords = getRelativeCoords(e);
      if (!coords) return;

      const dx = coords.x - resizing.startMouse.x;
      const dy = coords.y - resizing.startMouse.y;
      const { startBox, handle } = resizing;

      let newX = startBox.x;
      let newY = startBox.y;
      let newWidth = startBox.width;
      let newHeight = startBox.height;

      // Adjust based on handle
      if (handle.includes('w')) {
        newX = Math.max(0, Math.min(startBox.x + startBox.width - 0.01, startBox.x + dx));
        newWidth = startBox.width - (newX - startBox.x);
      }
      if (handle.includes('e')) {
        newWidth = Math.max(0.01, Math.min(1 - startBox.x, startBox.width + dx));
      }
      if (handle.includes('n')) {
        newY = Math.max(0, Math.min(startBox.y + startBox.height - 0.01, startBox.y + dy));
        newHeight = startBox.height - (newY - startBox.y);
      }
      if (handle.includes('s')) {
        newHeight = Math.max(0.01, Math.min(1 - startBox.y, startBox.height + dy));
      }

      // Check for snap/merge
      const resizedBox = { ...boxes.find(b => b.id === resizing.boxId)!, x: newX, y: newY, width: newWidth, height: newHeight };
      const nearbyBox = boxes.find(b => b.id !== resizing.boxId && boxesOverlapOrClose(resizedBox, b, SNAP_THRESHOLD));

      if (nearbyBox) {
        setSnapIndicator(nearbyBox);
      } else {
        setSnapIndicator(null);
      }

      onUpdateBox(resizing.boxId, { x: newX, y: newY, width: newWidth, height: newHeight });
      return;
    }

    // Track cursor in Find Nearest mode
    if (mode === 'findNearest') {
      const coords = getRelativeCoords(e);
      if (coords && coords.x >= 0 && coords.x <= 1 && coords.y >= 0 && coords.y <= 1) {
        onCursorChange(coords);
      } else {
        onCursorChange(null);
      }
      return;
    }

    if (!drawing) return;
    const coords = getRelativeCoords(e);
    if (!coords) return;
    const clamped = clampCoords(coords);
    setDrawing((prev) => prev ? { ...prev, currentX: clamped.x, currentY: clamped.y } : null);
  }

  function handleMouseUp(): void {
    // Finish resize
    if (resizing) {
      const resizedBox = boxes.find(b => b.id === resizing.boxId);
      if (resizedBox && snapIndicator) {
        const nearbyBox = boxes.find(b => b.id === snapIndicator.id);
        if (nearbyBox && boxesOverlapOrClose(resizedBox, nearbyBox, SNAP_TRIGGER)) {
          setSnapCandidate({ movingBox: resizedBox, targetBox: nearbyBox });
        }
      }
      setResizing(null);
      setSnapIndicator(null);
      return;
    }

    if (!drawing) return;

    const x = Math.min(drawing.startX, drawing.currentX);
    const y = Math.min(drawing.startY, drawing.currentY);
    const width = Math.abs(drawing.currentX - drawing.startX);
    const height = Math.abs(drawing.currentY - drawing.startY);

    setDrawing(null);

    if (width < 0.005 || height < 0.005) return;

    setPendingBox({ x, y, width, height });
  }

  function handleMouseLeave(): void {
    if (mode === 'findNearest') {
      onCursorChange(null);
    }
    if (drawing) {
      setDrawing(null);
    }
  }

  function handleModalSubmit(label: string, sensitivity: Sensitivity): void {
    if (pendingBox) {
      onAddBox({
        ...pendingBox,
        label,
        sensitivity,
      });
      if (imageBounds) {
        const pxWidth = pendingBox.width * imageBounds.width;
        const pxHeight = pendingBox.height * imageBounds.height;
        if (pxWidth < 60 || pxHeight < 24) {
          setToast({ message: 'This box is too small to show its label. Find it in the list on the right.' });
        }
      }
    }
    setPendingBox(null);
  }

  function handleModalCancel(): void {
    setPendingBox(null);
  }

  function handleSnapConfirm(): void {
    if (!snapCandidate) return;
    const { movingBox, targetBox } = snapCandidate;
    const snapPos = calculateSnapPosition(movingBox, targetBox);

    // Update the moving box to snapped position
    onUpdateBox(movingBox.id, { x: snapPos.x, y: snapPos.y });

    setSnapCandidate(null);
    setSnapIndicator(null);
  }

  function handleSnapCancel(): void {
    setSnapCandidate(null);
    setSnapIndicator(null);
  }

  function handleDismissToast(): void {
    setMovementTipDismissed(true);
    localStorage.setItem('movement-tip-dismissed', 'true');
    setToast(null);
  }

  function renderDrawingBox(): React.ReactNode {
    if (!drawing) return null;
    const x = Math.min(drawing.startX, drawing.currentX);
    const y = Math.min(drawing.startY, drawing.currentY);
    const width = Math.abs(drawing.currentX - drawing.startX);
    const height = Math.abs(drawing.currentY - drawing.startY);

    return (
      <div
        className="redaction-box redaction-box--drawing"
        style={{
          left: `${x * 100}%`,
          top: `${y * 100}%`,
          width: `${width * 100}%`,
          height: `${height * 100}%`,
        }}
      />
    );
  }

  function renderPendingBox(): React.ReactNode {
    if (!pendingBox) return null;
    return (
      <div
        className="redaction-box redaction-box--pending"
        style={{
          left: `${pendingBox.x * 100}%`,
          top: `${pendingBox.y * 100}%`,
          width: `${pendingBox.width * 100}%`,
          height: `${pendingBox.height * 100}%`,
        }}
      />
    );
  }

  function renderClickedPoint(): React.ReactNode {
    if (!clickedPoint || mode !== 'findNearest') return null;
    return (
      <div
        className="clicked-point"
        style={{
          left: `${clickedPoint.x * 100}%`,
          top: `${clickedPoint.y * 100}%`,
        }}
      />
    );
  }

  function isBoxSmall(box: RedactionBox): boolean {
    if (!imageBounds) return false;
    const pxWidth = box.width * imageBounds.width;
    const pxHeight = box.height * imageBounds.height;
    return pxWidth < 60 || pxHeight < 24;
  }

  function renderHandles(boxId: string): React.ReactNode {
    if (boxId !== selectedBoxId || mode !== 'draw') return null;
    const handles: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
    return handles.map(handle => (
      <div
        key={handle}
        className={`resize-handle resize-handle--${handle}`}
        onMouseDown={(e) => handleResizeStart(boxId, handle, e)}
      />
    ));
  }

  function renderBoxes(): React.ReactNode {
    return boxes.map((box) => (
      <div
        key={box.id}
        className={`redaction-box redaction-box--${box.sensitivity.toLowerCase()} ${box.id === selectedBoxId ? 'redaction-box--selected' : ''} ${snapIndicator?.id === box.id ? 'redaction-box--snap-target' : ''}`}
        style={{
          left: `${box.x * 100}%`,
          top: `${box.y * 100}%`,
          width: `${box.width * 100}%`,
          height: `${box.height * 100}%`,
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectBox(box.id);
        }}
      >
        {!isBoxSmall(box) && (
          <span className="redaction-box__label">{box.label}</span>
        )}
        {renderHandles(box.id)}
      </div>
    ));
  }

  return (
    <div className="document-panel">
      <div className="document-panel__toolbar">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
        <button className="btn btn--secondary" onClick={handleBrowseClick}>
          Choose Image...
        </button>
        {imageUrl && <span className="document-panel__loaded">Image loaded</span>}
      </div>
      <div
        ref={containerRef}
        className="document-panel__canvas"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
        tabIndex={0}
      >
        {imageUrl ? (
          <>
            <img
              ref={imageRef}
              src={imageUrl}
              alt="Document"
              className="document-panel__image"
              draggable={false}
              onLoad={handleImageLoad}
            />
            {imageBounds && (
              <div
                className="document-panel__overlay"
                style={{
                  left: imageBounds.left,
                  top: imageBounds.top,
                  width: imageBounds.width,
                  height: imageBounds.height,
                }}
              >
                {renderBoxes()}
                {renderDrawingBox()}
                {renderPendingBox()}
                {renderClickedPoint()}
              </div>
            )}
          </>
        ) : (
          <p className="document-panel__placeholder">Upload an image to begin</p>
        )}
        {toast && (
          <div className={`toast ${toast.dismissible ? 'toast--dismissible' : ''}`}>
            {toast.message}
            {toast.dismissible && (
              <button className="toast__dismiss" onClick={handleDismissToast}>
                Don't show again
              </button>
            )}
          </div>
        )}
      </div>
      {pendingBox && (
        <BoxFormModal
          onSubmit={handleModalSubmit}
          onCancel={handleModalCancel}
        />
      )}
      {snapCandidate && (
        <SnapModal
          movingBoxLabel={snapCandidate.movingBox.label}
          targetBoxLabel={snapCandidate.targetBox.label}
          onSnap={handleSnapConfirm}
          onKeepSeparate={handleSnapCancel}
        />
      )}
      {showReplaceModal && (
        <ReplaceImageModal
          hasBoxes={boxes.length > 0}
          onCancel={handleReplaceCancel}
          onReplaceKeepBoxes={handleReplaceKeepBoxes}
          onReplaceRemoveBoxes={handleReplaceRemoveBoxes}
        />
      )}
    </div>
  );
}
