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
  busy: boolean;
  onCancel: () => void;
  onSave: (change: DeliveredChange) => void;
  /** Shows a validation message. */
  onInvalid: (message: string) => void;
}

/** Organizer: marks everything ordered as delivered with the day they arrived, or takes the mark back. */
export default function OrderDeliveredDialog({ order, busy, onCancel, onSave, onInvalid }: OrderDeliveredDialogProps) {
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  const today = pollToday();
  const items = order.items.filter((item) => item.orderedOn);
  const lastOrder = items.map((item) => item.orderedOn!).sort().at(-1);
  const deliveries = items.flatMap((item) => item.deliveredOn ?? []).sort();
  const allDelivered = deliveries.length === items.length;
  // Prefilled so editing keeps the day.
  const [deliveredOn, setDeliveredOn] = useState((allDelivered && deliveries.at(-1)) || today);
  const replaces = deliveries.length > 0 && (!allDelivered || new Set(deliveries).size > 1);

  const save = () => {
    if (!deliveredOn) return onInvalid('Bitte gib das Lieferdatum an.');
    if (deliveredOn > today) return onInvalid('Das Lieferdatum liegt in der Zukunft.');
    if (lastOrder && deliveredOn < lastOrder) return onInvalid(`Bestellt wurde erst am ${formatDate(lastOrder)}.`);
    onSave({ itemIds: items.map((item) => item.id), delivered: true, deliveredOn });
  };
  const unmark = () => onSave({ itemIds: items.filter((item) => item.deliveredOn).map((item) => item.id), delivered: false });

  return (
    <Dialog open onClose={onCancel} maxWidth="sm" fullWidth fullScreen={fullScreen} slotProps={dialogPaper}>
      <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>{allDelivered ? 'Lieferung' : 'Als geliefert markieren'}</DialogTitle>
      <DialogContent dividers sx={{ px: { xs: 2, sm: 3 } }}>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          <DateField label="Geliefert am" value={deliveredOn} onChange={setDeliveredOn} max={today} required />
          <Typography variant="caption" color="text.secondary">
            Gilt für alles, was bestellt ist. Danach kannst du die Artikel im Tab „Ausgabe“ an die Mitglieder ausgeben;
            sie können den Erhalt auch selbst bestätigen.
            {replaces && ' Schon eingetragene Lieferdaten werden durch dieses ersetzt.'}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2.5, gap: 1, flexWrap: 'wrap' }}>
        {deliveries.length > 0 && (
          <Button color="warning" disabled={busy} onClick={unmark} sx={{ mr: 'auto' }}>
            Markierung entfernen
          </Button>
        )}
        <Button onClick={onCancel} color="inherit">Abbrechen</Button>
        <Button variant="contained" disabled={busy} onClick={save}>
          {busy ? 'Wird gespeichert...' : 'Speichern'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
