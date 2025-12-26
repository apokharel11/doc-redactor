import { useState } from 'react';
import { Sensitivity } from '../types';

interface BoxFormModalProps {
  onSubmit: (label: string, sensitivity: Sensitivity) => void;
  onCancel: () => void;
  initialLabel?: string;
  initialSensitivity?: Sensitivity;
  isEdit?: boolean;
}

export function BoxFormModal({
  onSubmit,
  onCancel,
  initialLabel = '',
  initialSensitivity,
  isEdit = false,
}: BoxFormModalProps) {
  const [label, setLabel] = useState(initialLabel);
  const [sensitivity, setSensitivity] = useState<Sensitivity | ''>(initialSensitivity ?? '');

  const isValid = label.trim().length > 0 && sensitivity !== '';

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isValid) {
      onSubmit(label.trim().slice(0, 80), sensitivity as Sensitivity);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal__header">
          <h2>{isEdit ? 'Edit Redaction Box' : 'New Redaction Box'}</h2>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal__body">
            <div className="form-group">
              <label htmlFor="box-label">Label *</label>
              <input
                id="box-label"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={80}
                placeholder="Enter label (max 80 chars)"
                autoFocus
              />
            </div>
            <div className="form-group">
              <label htmlFor="box-sensitivity">Sensitivity *</label>
              <select
                id="box-sensitivity"
                value={sensitivity}
                onChange={(e) => setSensitivity(e.target.value as Sensitivity | '')}
              >
                <option value="" disabled>Select sensitivity</option>
                <option value="Low">Low</option>
                <option value="Med">Med</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>
          <div className="modal__footer">
            <button type="button" className="btn btn--secondary" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="btn btn--primary" disabled={!isValid}>
              {isEdit ? 'Save' : 'OK'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
