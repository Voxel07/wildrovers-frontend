import { useState } from 'react';

import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

import type { CollectiveOrder } from '../../types';
import { DateField } from '../utils/DateFields';
import { POLL_LINK_MAX_LENGTH, pollToday, safePollLink } from '../../helper/pollForm';
import { orderShipments } from '../../helper/orderForm';
import { formatDate } from '../../helper/dateFormat';

const dialogPaper = {
  paper: {
    sx: { bgcolor: 'background.paper', backgroundImage: 'none', border: '1px solid rgba(255,255,255,0.08)', borderRadius: { xs: 0, sm: 2 } },
  },
};

export interface OrderedChange {
  itemIds: number[];
  ordered: boolean;
  /** yyyy-MM-dd; only when ordered. */
  orderedOn?: string;
  trackingLink?: string | null;
}

interface OrderOrderedDialogProps {
  order: CollectiveOrder;
  busy: boolean;
  onCancel: () => void;
  /** Resolves to true when saved. */
  onSave: (change: OrderedChange) => Promise<boolean>;
  /** Shows a validation message. */
  onInvalid: (message: string) => void;
}

/**
 * Organizer: marks the whole order as ordered at the shop, with the day and an optional tracking
 * link for the shipment, or takes the mark back.
 */
export default function OrderOrderedDialog({ order, busy, onCancel, onSave, onInvalid }: OrderOrderedDialogProps) {
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  const today = pollToday();
  const marked = order.items.filter((item) => item.orderedOn);
  // Prefilled so editing keeps day and link; the earliest day fits every delivery date.
  const [orderedOn, setOrderedOn] = useState(() => marked.map((item) => item.orderedOn!).sort()[0] ?? today);
  const [trackingLink, setTrackingLink] = useState(() => marked.find((item) => item.trackingLink)?.trackingLink ?? '');
  const firstDelivery = order.items.flatMap((item) => item.deliveredOn ?? []).sort()[0];
  const differs = orderShipments(order).filter((shipment) => shipment.orderedOn).length > 1;

  const save = async () => {
    if (!orderedOn) return onInvalid('Bitte gib das Bestelldatum an.');
    if (orderedOn > today) return onInvalid('Das Bestelldatum liegt in der Zukunft.');
    if (firstDelivery && orderedOn > firstDelivery) return onInvalid(`Das Bestelldatum liegt nach der Lieferung am ${formatDate(firstDelivery)}.`);
    const link = trackingLink.trim();
    if (link.length > POLL_LINK_MAX_LENGTH) return onInvalid(`Der Link darf höchstens ${POLL_LINK_MAX_LENGTH} Zeichen lang sein.`);
    if (link && !safePollLink(link)) return onInvalid('Der Sendungslink muss mit http:// oder https:// beginnen.');
    await onSave({ itemIds: order.items.map((item) => item.id), ordered: true, orderedOn, trackingLink: link || null });
  };

  const unmark = () => onSave({ itemIds: marked.map((item) => item.id), ordered: false });

  return (
    <Dialog open onClose={onCancel} maxWidth="sm" fullWidth fullScreen={fullScreen} slotProps={dialogPaper}>
      <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>{marked.length > 0 ? 'Bestellung beim Shop' : 'Als bestellt markieren'}</DialogTitle>
      <DialogContent dividers sx={{ px: { xs: 2, sm: 3 } }}>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <DateField
              label="Bestellt am"
              value={orderedOn}
              onChange={setOrderedOn}
              max={today}
              required
              sx={{ minWidth: { sm: 180 } }}
            />
            <TextField
              label="Sendungsverfolgung (optional)"
              placeholder="https://…"
              value={trackingLink}
              onChange={(e) => setTrackingLink(e.target.value)}
              fullWidth
              slotProps={{ htmlInput: { maxLength: POLL_LINK_MAX_LENGTH, inputMode: 'url' } }}
            />
          </Stack>

          <Typography variant="caption" color="text.secondary">
            Gilt für die ganze Sammelbestellung. Mitglieder können ihre Mengen danach nicht mehr ändern.
            {differs && ' Bisher haben die Artikel unterschiedliche Angaben; sie werden durch diese ersetzt.'}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2.5, gap: 1, flexWrap: 'wrap' }}>
        {marked.length > 0 && (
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
