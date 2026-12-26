import { useState } from 'react';

import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

import OrderItemRows from './OrderItemRows';
import { dialogPaper } from './dialogPaper';
import useDiscardGuard from '../../hooks/useDiscardGuard';
import type { CollectiveOrder } from '../../types';
import {
  itemError, itemPayload, makeOrderItem, MAX_ORDER_ITEMS, type OrderItemForm,
} from '../../helper/orderForm';

interface OrderAddItemsDialogProps {
  order: CollectiveOrder;
  busy: boolean;
  onCancel: () => void;
  /** Items to append. */
  onSave: (items: Array<{ name: string; price: number | null; link: string | null }>) => void;
  /** Shows a validation message. */
  onInvalid: (message: string) => void;
}

/** Adds items to an open order: for members when the organizer allows it (and for the organizer). */
export default function OrderAddItemsDialog({ order, busy, onCancel, onSave, onInvalid }: OrderAddItemsDialogProps) {
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  const [items, setItems] = useState<OrderItemForm[]>(() => [makeOrderItem()]);
  const [requestClose, confirmation] = useDiscardGuard(true, items, onCancel);
  const remaining = Math.max(0, MAX_ORDER_ITEMS - order.items.length);
  const filled = items.filter((item) => item.name.trim() !== '');

  const save = () => {
    const existing = new Set(order.items.map((item) => item.name.trim().toLowerCase()));
    if (filled.length === 0) return onInvalid('Bitte gib mindestens einen Artikel ein.');
    if (filled.length > remaining) return onInvalid(`Es können nur noch ${remaining} Artikel hinzugefügt werden.`);
    const seen = new Set<string>();
    for (const item of filled) {
      const name = item.name.trim();
      if (existing.has(name.toLowerCase())) return onInvalid(`„${name}“ gibt es schon in dieser Sammelbestellung.`);
      if (seen.has(name.toLowerCase())) return onInvalid(`„${name}“ steht doppelt in der Liste.`);
      seen.add(name.toLowerCase());
      const error = itemError(item);
      if (error) return onInvalid(error);
    }
    onSave(filled.map(itemPayload));
  };

  return (
    <Dialog open onClose={requestClose} maxWidth="sm" fullWidth fullScreen={fullScreen} slotProps={dialogPaper}>
      <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>Artikel hinzufügen</DialogTitle>
      <DialogContent dividers sx={{ px: { xs: 2, sm: 3 } }}>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
          Die Artikel erscheinen am Ende der Liste. Für Größen je einen eigenen Artikel anlegen – mit
          „Mehrere Größen“ geht das in einem Schritt. Der Preis ist optional.
        </Typography>
        <OrderItemRows
          items={items}
          onChange={setItems}
          maxItems={remaining}
          reorder={false}
          onSkipped={(count) => onInvalid(`${count} doppelte ${count === 1 ? 'Größe' : 'Größen'} übersprungen.`)}
        />
      </DialogContent>
      <DialogActions sx={{ p: 2.5 }}>
        <Button onClick={requestClose} color="inherit">Abbrechen</Button>
        <Button variant="contained" onClick={save} disabled={busy || filled.length === 0}>
          {filled.length > 1 ? `${filled.length} Artikel hinzufügen` : 'Hinzufügen'}
        </Button>
      </DialogActions>
      {confirmation}
    </Dialog>
  );
}
