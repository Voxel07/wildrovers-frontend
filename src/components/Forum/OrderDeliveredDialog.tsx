import { useState } from 'react';

import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

import type { CollectiveOrder } from '../../types';
import { DateField } from '../utils/DateFields';
import OrderItemChecklist from './OrderItemChecklist';
import { pollToday } from '../../helper/pollForm';
import { formatDate } from '../../helper/dateFormat';

const dialogPaper = {
  paper: {
    sx: { bgcolor: 'background.paper', backgroundImage: 'none', border: '1px solid rgba(255,255,255,0.08)', borderRadius: { xs: 0, sm: 2 } },
  },
};

export interface DeliveredChange {
  itemIds: number[];
  delivered: boolean;
  /** yyyy-MM-dd; only when delivered. */
  deliveredOn?: string;
}

interface OrderDeliveredDialogProps {
  order: CollectiveOrder;
  /** Items ticked when the dialog opens. */
  initialItemIds: number[];
  busy: boolean;
  onCancel: () => void;
  onSave: (change: DeliveredChange) => void;
  /** Shows a validation message. */
  onInvalid: (message: string) => void;
}

/** Organizer: marks ordered items as delivered with the day they arrived, or takes the mark back. */
export default function OrderDeliveredDialog({ order, initialItemIds, busy, onCancel, onSave, onInvalid }: OrderDeliveredDialogProps) {
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  const today = pollToday();
  // Ordered items someone signed up for, and every item already marked.
  const items = order.items.filter((item) => item.orderedOn
    && (item.quantity > 0 || item.deliveredOn || initialItemIds.includes(item.id)));
  // Prefilled from an item that is already marked, so editing keeps the day.
  const marked = items.find((item) => initialItemIds.includes(item.id) && item.deliveredOn);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(initialItemIds));
  const [deliveredOn, setDeliveredOn] = useState(marked?.deliveredOn ?? today);

  const chosen = items.filter((item) => selected.has(item.id));
  const markedIds = chosen.filter((item) => item.deliveredOn).map((item) => item.id);

  const save = () => {
    if (chosen.length === 0) return onInvalid('Bitte wähle mindestens einen Artikel.');
    if (!deliveredOn) return onInvalid('Bitte gib das Lieferdatum an.');
    if (deliveredOn > today) return onInvalid('Das Lieferdatum liegt in der Zukunft.');
    const tooEarly = chosen.find((item) => item.orderedOn && deliveredOn < item.orderedOn);
    if (tooEarly) return onInvalid(`„${tooEarly.name}“ wurde erst am ${formatDate(tooEarly.orderedOn)} bestellt.`);
    onSave({ itemIds: chosen.map((item) => item.id), delivered: true, deliveredOn });
  };

  return (
    <Dialog open onClose={onCancel} maxWidth="sm" fullWidth fullScreen={fullScreen} slotProps={dialogPaper}>
      <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>Als geliefert markieren</DialogTitle>
      <DialogContent dividers sx={{ px: { xs: 2, sm: 3 } }}>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          <DateField label="Geliefert am" value={deliveredOn} onChange={setDeliveredOn} max={today} required />
          <OrderItemChecklist
            items={items}
            selected={selected}
            onChange={setSelected}
            emptyText="Noch ist kein Artikel als bestellt markiert."
            note={(item) => (item.deliveredOn
              ? ` · geliefert am ${formatDate(item.deliveredOn)}`
              : ` · bestellt am ${formatDate(item.orderedOn)}`)}
          />
          <Typography variant="caption" color="text.secondary">
            Mitglieder können gelieferte Artikel selbst als erhalten markieren.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2.5, gap: 1, flexWrap: 'wrap' }}>
        {markedIds.length > 0 && (
          <Button color="warning" disabled={busy} onClick={() => onSave({ itemIds: markedIds, delivered: false })} sx={{ mr: 'auto' }}>
            Markierung entfernen
          </Button>
        )}
        <Button onClick={onCancel} color="inherit">Abbrechen</Button>
        <Button variant="contained" disabled={busy || chosen.length === 0} onClick={save}>
          {busy ? 'Wird gespeichert...' : 'Speichern'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
