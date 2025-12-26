import { useState } from 'react';

type RemoveOption = 'boxes' | 'all' | '';

interface RemoveModalProps {
  onConfirm: (option: 'boxes' | 'all') => void;
  onCancel: () => void;
}

export function RemoveModal({ onConfirm, onCancel }: RemoveModalProps) {
  const [selected, setSelected] = useState<RemoveOption>('');

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selected === 'boxes' || selected === 'all') {
      onConfirm(selected);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal__header">
          <h2>Remove Data</h2>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal__body">
            <div className="form-group">
              <label htmlFor="remove-option">What would you like to remove? *</label>
              <select
                id="remove-option"
                value={selected}
                onChange={(e) => setSelected(e.target.value as RemoveOption)}
              >
                <option value="" disabled>Select an option</option>
                <option value="boxes">Remove boxes only</option>
                <option value="all">Remove image and boxes</option>
              </select>
            </div>
          </div>
          <div className="modal__footer">
            <button type="button" className="btn btn--secondary" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="btn btn--danger" disabled={!selected}>
              Remove
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
