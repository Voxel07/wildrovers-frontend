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
import useDiscardGuard from '../../hooks/useDiscardGuard';
import { linkValue } from '../../helper/pollForm';
import type { CollectiveOrder } from '../../types';
import {
  linkError, makeOrderItem, MAX_ORDER_ITEMS, ORDER_ITEM_NAME_MAX, parsePrice, type OrderItemForm,
} from '../../helper/orderForm';

const dialogPaper = {
  paper: {
    sx: { bgcolor: 'background.paper', backgroundImage: 'none', border: '1px solid rgba(255,255,255,0.08)', borderRadius: { xs: 0, sm: 2 } },
  },
};

interface OrderAddItemsDialogProps {
  order: CollectiveOrder;
  busy: boolean;
  onCancel: () => void;
  /** Items to append; resolves to true when saved. */
  onSave: (items: Array<{ name: string; price: number | null; link: string | null }>) => Promise<boolean>;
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

  const save = async () => {
    const existing = new Set(order.items.map((item) => item.name.trim().toLowerCase()));
    if (filled.length === 0) return onInvalid('Bitte gib mindestens einen Artikel ein.');
    if (filled.length > remaining) return onInvalid(`Es können nur noch ${remaining} Artikel hinzugefügt werden.`);
    const seen = new Set<string>();
    for (const item of filled) {
      const name = item.name.trim();
      if (name.length > ORDER_ITEM_NAME_MAX) return onInvalid(`Ein Artikelname darf höchstens ${ORDER_ITEM_NAME_MAX} Zeichen lang sein.`);
      if (existing.has(name.toLowerCase())) return onInvalid(`„${name}“ gibt es schon in dieser Sammelbestellung.`);
      if (seen.has(name.toLowerCase())) return onInvalid(`„${name}“ steht doppelt in der Liste.`);
      seen.add(name.toLowerCase());
      if (Number.isNaN(parsePrice(item.price))) return onInvalid(`Ungültiger Preis bei „${name}“ (z. B. 12,50).`);
      const itemLinkError = linkError(item.link, name);
      if (itemLinkError) return onInvalid(itemLinkError);
    }
    await onSave(filled.map((item) => ({
      name: item.name.trim(), price: parsePrice(item.price), link: linkValue(item.link),
    })));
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
