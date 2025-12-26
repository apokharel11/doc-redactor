interface SnapModalProps {
  movingBoxLabel: string;
  targetBoxLabel: string;
  onSnap: () => void;
  onKeepSeparate: () => void;
}

export function SnapModal({ movingBoxLabel, targetBoxLabel, onSnap, onKeepSeparate }: SnapModalProps) {
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal__header">
          <h2>Snap Boxes?</h2>
        </div>
        <div className="modal__body">
          <p className="snap-modal__info">
            These boxes are close enough to snap together:
          </p>
          <ul className="snap-modal__boxes">
            <li><strong>{movingBoxLabel}</strong> (moving)</li>
            <li><strong>{targetBoxLabel}</strong> (target)</li>
          </ul>
          <p className="snap-modal__desc">
            Snapping will align the edges flush against each other.
          </p>
        </div>
        <div className="modal__footer">
          <button type="button" className="btn btn--secondary" onClick={onKeepSeparate}>
            Keep Separate
          </button>
          <button type="button" className="btn btn--primary" onClick={onSnap}>
            Snap Flush
          </button>
        </div>
      </div>
    </div>
  );
}
