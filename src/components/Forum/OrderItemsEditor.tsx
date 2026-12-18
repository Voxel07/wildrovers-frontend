import { use } from 'react';
import Box from '@mui/material/Box';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { POLL_LINK_MAX_LENGTH, pollToday } from '../../helper/pollForm';
import { DateField } from '../utils/DateFields';
import { AlertsContext } from '../utils/AlertsManager';
import OrderItemRows from './OrderItemRows';
import {
  MAX_ORDER_ITEMS, ORDER_DESCRIPTION_MAX, ORDER_TITLE_MAX, type OrderForm,
} from '../../helper/orderForm';

interface OrderItemsEditorProps {
  value: OrderForm;
  onChange: (value: OrderForm) => void;
  autoFocus?: boolean;
}

/**
 * Title, description, link, items, deadline and member permissions of a collective order; used
 * by the create and edit dialogs. Controlled: `value` is the form model from helper/orderForm.ts.
 */
export default function OrderItemsEditor({ value, onChange, autoFocus = false }: OrderItemsEditorProps) {
  const alerts = use(AlertsContext);
  const { items } = value;
  const update = (changes: Partial<OrderForm>) => onChange({ ...value, ...changes });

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
        Für Größen oder Farben je einen eigenen Artikel anlegen – mit „Mehrere Größen“ geht das in einem Schritt.
        Der Preis ist optional.
      </Typography>
      <OrderItemRows
        items={items}
        onChange={(next) => update({ items: next })}
        maxItems={MAX_ORDER_ITEMS}
        onSkipped={(count) => alerts.current?.showAlert('info', `${count} schon vorhandene ${count === 1 ? 'Größe' : 'Größen'} übersprungen.`)}
      />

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
            <DateField
              label="Letzter Tag zum Eintragen"
              helperText="Eintragen bis zum Ende des Tages (Europe/Berlin)"
              value={value.closingDate}
              onChange={(closingDate) => update({ closingDate })}
              min={pollToday()}
              required
            />
          )}
          <FormControlLabel
            control={
              <Switch
                checked={value.allowMemberItems}
                onChange={(e) => update({ allowMemberItems: e.target.checked })}
              />
            }
            label={
              <Box>
                <Typography variant="body2">Andere dürfen Artikel hinzufügen</Typography>
                <Typography variant="caption" color="text.secondary">
                  Ab Rang Frischling, solange die Bestellung offen ist
                </Typography>
              </Box>
            }
          />
        </Stack>
      </Box>
    </>
  );
}
