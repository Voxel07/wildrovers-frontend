import { useState } from 'react';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

import type { CollectiveOrder } from '../../types';
import { DateField } from '../utils/DateFields';
import { POLL_LINK_MAX_LENGTH, pollToday, safePollLink } from '../../helper/pollForm';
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
  /** Items ticked when the dialog opens. */
  initialItemIds: number[];
  busy: boolean;
  onCancel: () => void;
  /** Resolves to true when saved. */
  onSave: (change: OrderedChange) => Promise<boolean>;
  /** Shows a validation message. */
  onInvalid: (message: string) => void;
}

/**
 * Organizer: marks items as ordered at the shop, with the day and an optional tracking link for
 * the shipment, or takes the mark back.
 */
export default function OrderOrderedDialog({ order, initialItemIds, busy, onCancel, onSave, onInvalid }: OrderOrderedDialogProps) {
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  const today = pollToday();
  // Prefilled from an item that is already marked, so editing keeps day and link.
  const marked = order.items.find((item) => initialItemIds.includes(item.id) && item.orderedOn);
  const [selected, setSelected] = useState<Set<number>>(() => new Set(initialItemIds));
  const [orderedOn, setOrderedOn] = useState(marked?.orderedOn ?? today);
  const [trackingLink, setTrackingLink] = useState(marked?.trackingLink ?? '');

  // Items someone signed up for, and every item already marked.
  const items = order.items.filter((item) => item.quantity > 0 || item.orderedOn || initialItemIds.includes(item.id));
  const anyMarked = items.some((item) => selected.has(item.id) && item.orderedOn);
  const allSelected = items.length > 0 && items.every((item) => selected.has(item.id));

  const toggle = (id: number) => setSelected((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const save = async () => {
    if (selected.size === 0) return onInvalid('Bitte wähle mindestens einen Artikel.');
    if (!orderedOn) return onInvalid('Bitte gib das Bestelldatum an.');
    if (orderedOn > today) return onInvalid('Das Bestelldatum liegt in der Zukunft.');
    const link = trackingLink.trim();
    if (link.length > POLL_LINK_MAX_LENGTH) return onInvalid(`Der Link darf höchstens ${POLL_LINK_MAX_LENGTH} Zeichen lang sein.`);
    if (link && !safePollLink(link)) return onInvalid('Der Sendungslink muss mit http:// oder https:// beginnen.');
    await onSave({ itemIds: [...selected], ordered: true, orderedOn, trackingLink: link || null });
  };

  const unmark = () => onSave({
    itemIds: items.filter((item) => selected.has(item.id) && item.orderedOn).map((item) => item.id),
    ordered: false,
  });

  return (
    <Dialog open onClose={onCancel} maxWidth="sm" fullWidth fullScreen={fullScreen} slotProps={dialogPaper}>
      <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>Als bestellt markieren</DialogTitle>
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

          <Box>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
              <Typography variant="subtitle2">Artikel</Typography>
              {items.length > 1 && (
                <Button size="small" onClick={() => setSelected(allSelected ? new Set() : new Set(items.map((item) => item.id)))}>
                  {allSelected ? 'Keine' : 'Alle'}
                </Button>
              )}
            </Stack>
            {items.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Noch hat niemand etwas bestellt.</Typography>
            ) : (
              <Stack>
                {items.map((item) => (
                  <FormControlLabel
                    key={item.id}
                    control={<Checkbox size="small" checked={selected.has(item.id)} onChange={() => toggle(item.id)} />}
                    label={
                      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                        {item.quantity > 0 ? `${item.quantity}× ` : ''}{item.name}
                        {item.orderedOn && (
                          <Box component="span" sx={{ color: 'text.secondary' }}> · bestellt am {formatDate(item.orderedOn)}</Box>
                        )}
                      </Typography>
                    }
                  />
                ))}
              </Stack>
            )}
          </Box>
          <Typography variant="caption" color="text.secondary">
            Für bestellte Artikel können Mitglieder ihre Menge nicht mehr ändern.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2.5, gap: 1, flexWrap: 'wrap' }}>
        {anyMarked && (
          <Button color="warning" disabled={busy} onClick={unmark} sx={{ mr: 'auto' }}>
            Markierung entfernen
          </Button>
        )}
        <Button onClick={onCancel} color="inherit">Abbrechen</Button>
        <Button variant="contained" disabled={busy || selected.size === 0} onClick={save}>
          {busy ? 'Wird gespeichert...' : 'Speichern'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
