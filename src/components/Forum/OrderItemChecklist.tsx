import type { ReactNode } from 'react';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import type { OrderItem } from '../../types';

interface OrderItemChecklistProps {
  items: OrderItem[];
  selected: Set<number>;
  onChange: (selected: Set<number>) => void;
  /** Shown instead of the list when there are no items. */
  emptyText: string;
  /** Extra text behind an item, e.g. the day it was ordered. */
  note: (item: OrderItem) => ReactNode;
}

/** Items of a collective order to tick, with "Alle" / "Keine" for more than one. */
export default function OrderItemChecklist({ items, selected, onChange, emptyText, note }: OrderItemChecklistProps) {
  const allSelected = items.length > 0 && items.every((item) => selected.has(item.id));
  const toggle = (id: number) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange(next);
  };

  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
        <Typography variant="subtitle2">Artikel</Typography>
        {items.length > 1 && (
          <Button size="small" onClick={() => onChange(allSelected ? new Set() : new Set(items.map((item) => item.id)))}>
            {allSelected ? 'Keine' : 'Alle'}
          </Button>
        )}
      </Stack>
      {items.length === 0 ? (
        <Typography variant="body2" color="text.secondary">{emptyText}</Typography>
      ) : (
        <Stack>
          {items.map((item) => (
            <FormControlLabel
              key={item.id}
              control={<Checkbox size="small" checked={selected.has(item.id)} onChange={() => toggle(item.id)} />}
              label={
                <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                  {item.quantity > 0 ? `${item.quantity}× ` : ''}{item.name}
                  <Box component="span" sx={{ color: 'text.secondary' }}>{note(item)}</Box>
                </Typography>
              }
            />
          ))}
        </Stack>
      )}
    </Box>
  );
}
