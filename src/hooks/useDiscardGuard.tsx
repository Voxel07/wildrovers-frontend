import { useEffect, useRef, useState } from 'react';
import ConfirmDialog from '../components/utils/ConfirmDialog';

/**
 * Keeps a click beside a form dialog (or Escape, or "Abbrechen") from discarding what was typed:
 * with changes it asks first. Changes are found by comparing `value` with its state on opening.
 * Use the returned handler for the dialog's onClose and its cancel button, and render the element.
 */
export default function useDiscardGuard(open: boolean, value: unknown, onClose: () => void) {
  const state = JSON.stringify(value);
  const initial = useRef(state);
  const latest = useRef(state);
  const [asking, setAsking] = useState(false);

  useEffect(() => { latest.current = state; }, [state]);
  useEffect(() => { if (open) initial.current = latest.current; }, [open]);

  const requestClose = () => {
    if (state === initial.current) onClose();
    else setAsking(true);
  };
  const confirmation = (
    <ConfirmDialog
      open={open && asking}
      title="Eingaben verwerfen?"
      message="Deine Eingaben sind noch nicht gespeichert und gehen verloren."
      confirmLabel="Verwerfen"
      onConfirm={() => { setAsking(false); onClose(); }}
      onCancel={() => setAsking(false)}
    />
  );
  return [requestClose, confirmation] as const;
}
