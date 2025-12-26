interface ReplaceImageModalProps {
  hasBoxes: boolean;
  onCancel: () => void;
  onReplaceKeepBoxes: () => void;
  onReplaceRemoveBoxes: () => void;
}

export function ReplaceImageModal({
  hasBoxes,
  onCancel,
  onReplaceKeepBoxes,
  onReplaceRemoveBoxes,
}: ReplaceImageModalProps) {
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal__header">
          <h2>Replace Image?</h2>
        </div>
        <div className="modal__body">
          <p className="replace-modal__warning">
            The current image will be replaced and this action cannot be undone.
          </p>
          {hasBoxes && (
            <p className="replace-modal__info">
              You have existing redaction boxes. Would you like to keep them or start fresh?
            </p>
          )}
        </div>
        <div className="modal__footer modal__footer--stacked">
          <button type="button" className="btn btn--secondary" onClick={onCancel}>
            Cancel
          </button>
          {hasBoxes ? (
            <>
              <button type="button" className="btn btn--danger" onClick={onReplaceRemoveBoxes}>
                Remove Boxes & Replace
              </button>
              <button type="button" className="btn btn--primary" onClick={onReplaceKeepBoxes}>
                Keep Boxes & Replace
              </button>
            </>
          ) : (
            <button type="button" className="btn btn--primary" onClick={onReplaceKeepBoxes}>
              Replace Image
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
