import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import DeleteIcon from '@mui/icons-material/Delete';

import { POLL_LINK_MAX_LENGTH, pollToday } from '../../helper/pollForm';
import {
  makeOrderItem, MAX_ORDER_ITEMS, moveOrderItem, ORDER_DESCRIPTION_MAX, ORDER_ITEM_NAME_MAX, ORDER_TITLE_MAX,
  type OrderForm, type OrderItemForm,
} from '../../helper/orderForm';

interface OrderItemsEditorProps {
  value: OrderForm;
  onChange: (value: OrderForm) => void;
  autoFocus?: boolean;
}

/**
 * Title, description, link, deadline and items of a collective order; used by the create and
 * edit dialogs. Controlled: `value` is the form model from helper/orderForm.ts.
 */
export default function OrderItemsEditor({ value, onChange, autoFocus = false }: OrderItemsEditorProps) {
  const { items } = value;
  const update = (changes: Partial<OrderForm>) => onChange({ ...value, ...changes });
  const updateItem = (key: number, changes: Partial<OrderItemForm>) =>
    update({ items: items.map((item) => (item.key === key ? { ...item, ...changes } : item)) });

  return (
    <>
      <TextField
        autoFocus={autoFocus}
        margin="dense"
        label="Was wird bestellt?"
        placeholder="z. B. Team-Hoodies 2027"
        fullWidth
        value={value.title}
        onChange={(e) => update({ title: e.target.value })}
        slotProps={{ htmlInput: { maxLength: ORDER_TITLE_MAX } }}
        sx={{ mb: 2 }}
      />
      <TextField
        margin="dense"
        label="Beschreibung (optional)"
        placeholder="z. B. Bezahlung per PayPal an …, Abholung beim nächsten Treffen"
        fullWidth
        multiline
        minRows={2}
        value={value.description}
        onChange={(e) => update({ description: e.target.value })}
        slotProps={{ htmlInput: { maxLength: ORDER_DESCRIPTION_MAX } }}
        sx={{ mb: 2 }}
      />
      <TextField
        margin="dense"
        label="Link zum Shop (optional)"
        placeholder="https://…"
        type="url"
        fullWidth
        size="small"
        value={value.link}
        onChange={(e) => update({ link: e.target.value })}
        slotProps={{ htmlInput: { maxLength: POLL_LINK_MAX_LENGTH } }}
        sx={{ mb: 3 }}
      />

      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 0.5 }}>
        Artikel
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
        Für Größen oder Farben je einen eigenen Artikel anlegen (z. B. „Hoodie M“, „Hoodie L“). Der Preis ist optional.
        Mit den Pfeilen änderst du die Reihenfolge.
      </Typography>
      <Stack spacing={1.5} sx={{ mb: 2 }}>
        {items.map((item, index) => (
          <Stack key={item.key} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <TextField
              placeholder={`Artikel ${index + 1}`}
              fullWidth
              size="small"
              value={item.name}
              onChange={(e) => updateItem(item.key, { name: e.target.value })}
              slotProps={{ htmlInput: { maxLength: ORDER_ITEM_NAME_MAX, 'aria-label': `Artikel ${index + 1}` } }}
            />
            <TextField
              placeholder="Preis"
              size="small"
              value={item.price}
              onChange={(e) => updateItem(item.key, { price: e.target.value })}
              sx={{ width: 130, flexShrink: 0 }}
              slotProps={{
                htmlInput: { inputMode: 'decimal', 'aria-label': `Preis von Artikel ${index + 1}` },
                input: { endAdornment: <InputAdornment position="end">€</InputAdornment> },
              }}
            />
            <Stack direction="row" sx={{ flexShrink: 0 }}>
              <Tooltip title="Nach oben">
                <span>
                  <IconButton
                    aria-label={`Artikel ${index + 1} nach oben`}
                    onClick={() => update({ items: moveOrderItem(items, item.key, -1) })}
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
                    onClick={() => update({ items: moveOrderItem(items, item.key, 1) })}
                    disabled={index === items.length - 1}
                    size="small"
                  >
                    <ArrowDownwardIcon fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </Stack>
            <Tooltip title={item.quantity > 0 ? `Schon ${item.quantity}× bestellt – die Einträge werden beim Speichern gelöscht` : 'Artikel entfernen'}>
              <span>
                <IconButton
                  aria-label="Artikel entfernen"
                  color={item.quantity > 0 ? 'warning' : 'error'}
                  onClick={() => update({ items: items.filter((i) => i.key !== item.key) })}
                  disabled={items.length <= 1}
                  size="small"
                >
                  <DeleteIcon />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        ))}
      </Stack>
      <Button
        startIcon={<AddIcon />}
        variant="outlined"
        size="small"
        onClick={() => update({ items: [...items, makeOrderItem()] })}
        disabled={items.length >= MAX_ORDER_ITEMS}
        sx={{ mb: 3 }}
      >
        Artikel hinzufügen
      </Button>

      <Box>
        <Stack spacing={2}>
          <TextField
            select
            label="Bestellschluss"
            value={value.closingDate === null ? 'manual' : 'date'}
            onChange={(e) => update({ closingDate: e.target.value === 'manual' ? null : '' })}
          >
            <MenuItem value="manual">Manuell durch den Organisator</MenuItem>
            <MenuItem value="date">An einem festen Datum</MenuItem>
          </TextField>
          {value.closingDate !== null && (
            <TextField
              type="date"
              label="Letzter Tag zum Eintragen"
              helperText="Eintragen bis zum Ende des Tages (Europe/Berlin)"
              value={value.closingDate}
              onChange={(e) => update({ closingDate: e.target.value })}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: pollToday() } }}
            />
          )}
        </Stack>
      </Box>
    </>
  );
}
