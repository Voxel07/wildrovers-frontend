import { useState } from 'react';

import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import DeleteIcon from '@mui/icons-material/Delete';
import StraightenIcon from '@mui/icons-material/Straighten';
import LinkIcon from '@mui/icons-material/Link';

import OrderSizeGenerator from './OrderSizeGenerator';
import { POLL_LINK_MAX_LENGTH } from '../../helper/pollForm';
import {
  makeOrderItem, mergeGeneratedItems, moveOrderItem, ORDER_ITEM_NAME_MAX, type OrderItemForm,
} from '../../helper/orderForm';

interface OrderItemRowsProps {
  items: OrderItemForm[];
  onChange: (items: OrderItemForm[]) => void;
  /** Most items the list may hold. */
  maxItems: number;
  /** Show the arrows to change the order. */
  reorder?: boolean;
  /** Called when generated names were already in the list. */
  onSkipped?: (count: number) => void;
}

/**
 * Editable item rows (name, price, order, remove) with buttons to add one item or one per size.
 * On phones each row takes two lines, so the name keeps the full width.
 */
export default function OrderItemRows({ items, onChange, maxItems, reorder = true, onSkipped }: OrderItemRowsProps) {
  const [generatorOpen, setGeneratorOpen] = useState(false);
  // Rows whose link field was opened; rows with a link always show it.
  const [linkOpen, setLinkOpen] = useState<ReadonlySet<number>>(() => new Set());
  const updateItem = (key: number, changes: Partial<OrderItemForm>) =>
    onChange(items.map((item) => (item.key === key ? { ...item, ...changes } : item)));
  const filled = items.filter((item) => item.name.trim() !== '').length;

  return (
    <>
      <Stack spacing={{ xs: 2, sm: 1.5 }} sx={{ mb: 2 }}>
        {items.map((item, index) => (
          <Stack
            key={item.key}
            direction="row"
            useFlexGap
            sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1, rowGap: 1 }}
          >
            <TextField
              placeholder={`Artikel ${index + 1}`}
              size="small"
              value={item.name}
              onChange={(e) => updateItem(item.key, { name: e.target.value })}
              sx={{ flex: { xs: '1 1 100%', sm: '1 1 0' }, minWidth: 0 }}
              slotProps={{ htmlInput: { maxLength: ORDER_ITEM_NAME_MAX, 'aria-label': `Artikel ${index + 1}` } }}
            />
            <TextField
              placeholder="Preis"
              size="small"
              value={item.price}
              onChange={(e) => updateItem(item.key, { price: e.target.value })}
              sx={{ flex: { xs: '1 1 0', sm: '0 0 130px' }, minWidth: 0 }}
              slotProps={{
                htmlInput: { inputMode: 'decimal', 'aria-label': `Preis von Artikel ${index + 1}` },
                input: { endAdornment: <InputAdornment position="end">€</InputAdornment> },
              }}
            />
            {reorder && (
              <Stack direction="row" sx={{ flexShrink: 0 }}>
                <Tooltip title="Nach oben">
                  <span>
                    <IconButton
                      aria-label={`Artikel ${index + 1} nach oben`}
                      onClick={() => onChange(moveOrderItem(items, item.key, -1))}
                      disabled={index === 0}
                      size="small"
                    >
                      <ArrowUpwardIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
                <Tooltip title="Nach unten">
                  <span>
                    <IconButton
                      aria-label={`Artikel ${index + 1} nach unten`}
                      onClick={() => onChange(moveOrderItem(items, item.key, 1))}
                      disabled={index === items.length - 1}
                      size="small"
                    >
                      <ArrowDownwardIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </Stack>
            )}
            <Tooltip title={item.link ? 'Link' : 'Link hinzufügen'}>
              <IconButton
                aria-label={`Link zu Artikel ${index + 1}`}
                aria-expanded={Boolean(item.link) || linkOpen.has(item.key)}
                size="small"
                color={item.link ? 'primary' : 'default'}
                onClick={() => setLinkOpen((open) => {
                  const next = new Set(open);
                  if (next.has(item.key)) next.delete(item.key); else next.add(item.key);
                  return next;
                })}
              >
                <LinkIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title={item.quantity > 0 ? `Schon ${item.quantity}× bestellt – die Einträge werden beim Speichern gelöscht` : 'Artikel entfernen'}>
              <span>
                <IconButton
                  aria-label={`Artikel ${index + 1} entfernen`}
                  color={item.quantity > 0 ? 'warning' : 'error'}
                  onClick={() => onChange(items.filter((i) => i.key !== item.key))}
                  disabled={items.length <= 1}
                  size="small"
                >
                  <DeleteIcon />
                </IconButton>
              </span>
            </Tooltip>
            {(Boolean(item.link) || linkOpen.has(item.key)) && (
              <TextField
                placeholder="https://… (optional)"
                type="url"
                size="small"
                value={item.link}
                autoFocus={!item.link}
                onChange={(e) => updateItem(item.key, { link: e.target.value })}
                sx={{ flex: '1 1 100%' }}
                slotProps={{ htmlInput: { maxLength: POLL_LINK_MAX_LENGTH, 'aria-label': `Link von Artikel ${index + 1}` } }}
              />
            )}
          </Stack>
        ))}
      </Stack>

      {generatorOpen && (
        <OrderSizeGenerator
          remaining={Math.max(0, maxItems - filled)}
          onClose={() => setGeneratorOpen(false)}
          onGenerate={(generated) => {
            const { items: merged, skipped } = mergeGeneratedItems(items, generated);
            onChange(merged);
            if (skipped > 0) onSkipped?.(skipped);
          }}
        />
      )}

      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mb: 3, alignItems: 'center' }}>
        <Button
          startIcon={<AddIcon />}
          variant="outlined"
          size="small"
          onClick={() => onChange([...items, makeOrderItem()])}
          disabled={items.length >= maxItems}
        >
          Artikel
        </Button>
        {!generatorOpen && (
          <Button
            startIcon={<StraightenIcon />}
            size="small"
            onClick={() => setGeneratorOpen(true)}
            disabled={filled >= maxItems}
          >
            Mehrere Größen
          </Button>
        )}
        {items.length >= maxItems && (
          <Typography variant="caption" color="text.secondary">Höchstens {maxItems} Artikel</Typography>
        )}
      </Stack>
    </>
  );
}
