import { useState, type FormEvent } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, TextField,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import type { InventoryFields, InventoryItem, PackingTemplate, PackingTemplateItem } from '../../helper/packing';

const quantityInput = { min: 1, max: 9999, step: 1 };
const emptyInventory: InventoryFields = {
  name: '', quantity: 1, storageLocation: '', purchaseDate: null, purchaseLocation: null, purchasePrice: null,
};

interface FormActions {
  busy: boolean;
  onClose: () => void;
}

export function InventoryForm({ item, busy, onClose, onSave }: FormActions & {
  item: InventoryItem | null;
  onSave: (fields: InventoryFields) => void;
}) {
  const [values, setValues] = useState<InventoryFields>(item ?? emptyInventory);
  const update = (changes: Partial<InventoryFields>) => setValues(previous => ({ ...previous, ...changes }));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave(values);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <Box component="form" onSubmit={submit}>
        <DialogTitle>{item ? 'Inventargegenstand bearbeiten' : 'Inventargegenstand hinzufügen'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField autoFocus required label="Bezeichnung" value={values.name}
              onChange={e => update({ name: e.target.value })} slotProps={{ htmlInput: { maxLength: 150 } }} />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField required fullWidth type="number" label="Bestand" value={values.quantity}
                onChange={e => update({ quantity: Number(e.target.value) })}
                slotProps={{ htmlInput: { ...quantityInput, min: 0 } }} />
              <TextField required fullWidth label="Lagerort" value={values.storageLocation}
                onChange={e => update({ storageLocation: e.target.value })} slotProps={{ htmlInput: { maxLength: 200 } }} />
            </Stack>
            <TextField label="Kaufort" value={values.purchaseLocation ?? ''}
              onChange={e => update({ purchaseLocation: e.target.value })} slotProps={{ htmlInput: { maxLength: 200 } }} />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField fullWidth type="date" label="Kaufdatum" value={values.purchaseDate ?? ''}
                onChange={e => update({ purchaseDate: e.target.value || null })}
                slotProps={{ inputLabel: { shrink: true } }} />
              <TextField fullWidth type="number" label="Kaufpreis gesamt (€)" value={values.purchasePrice ?? ''}
                onChange={e => update({ purchasePrice: e.target.value === '' ? null : Number(e.target.value) })}
                slotProps={{ htmlInput: { min: 0, max: 9999999999.99, step: 0.01 } }} />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>Abbrechen</Button>
          <Button type="submit" variant="contained" disabled={busy}>Speichern</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function newTemplateRow(key: number) {
  const row: PackingTemplateItem & { key: number } = { key, id: null, name: '', quantity: 1, shared: true, inventoryId: null };
  return row;
}

export function TemplateForm({ template, inventory, busy, onClose, onSave, title, nameLabel = 'Eventname', notice, initialName = '' }: FormActions & {
  template: Omit<PackingTemplate, 'id'> | null;
  inventory: InventoryItem[];
  onSave: (fields: Omit<PackingTemplate, 'id'>) => void;
  /** Defaults to the template wording; the event packing page edits an attached list with it. */
  title?: string;
  nameLabel?: string;
  notice?: string;
  initialName?: string;
}) {
  const [name, setName] = useState(template?.name ?? initialName);
  const [rows, setRows] = useState(() => template?.items.map((item, key) => ({ ...item, key })) ?? [newTemplateRow(0)]);
  const [nextKey, setNextKey] = useState(rows.length);

  const update = (key: number, changes: Partial<PackingTemplateItem>) =>
    setRows(items => items.map(item => item.key === key ? { ...item, ...changes } : item));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave({ name, items: rows.map(({ id, name, quantity, shared, inventoryId }) => ({ id: id ?? null, name, quantity, shared, inventoryId })) });
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md">
      <Box component="form" onSubmit={submit}>
        <DialogTitle>{title ?? (template ? 'Packlistenvorlage bearbeiten' : 'Packlistenvorlage erstellen')}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            {notice && <Alert severity="info">{notice}</Alert>}
            <TextField autoFocus required label={nameLabel} value={name} onChange={e => setName(e.target.value)}
              helperText={title ? undefined : 'Gilt automatisch für Events mit diesem Namen.'}
              slotProps={{ htmlInput: { maxLength: 150 } }} />
            {rows.map(item => (
              <Stack key={item.key} spacing={1.5} sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 2 }}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
                  <TextField required label="Gegenstand" fullWidth value={item.name} size="small"
                    onChange={e => update(item.key, { name: e.target.value })}
                    slotProps={{ htmlInput: { maxLength: 150 } }} />
                  <TextField required type="number" label="Menge" value={item.quantity} size="small"
                    onChange={e => update(item.key, { quantity: Number(e.target.value) })}
                    slotProps={{ htmlInput: quantityInput }} sx={{ minWidth: 95 }} />
                  <TextField select label="Benötigt" value={item.shared ? 'shared' : 'personal'} size="small"
                    onChange={e => update(item.key, e.target.value === 'shared'
                      ? { shared: true } : { shared: false, inventoryId: null })}
                    sx={{ minWidth: 150 }}
                  >
                    <MenuItem value="shared">Für das Team</MenuItem>
                    <MenuItem value="personal">Pro Person</MenuItem>
                  </TextField>
                  <IconButton aria-label={`${item.name || 'Gegenstand'} entfernen`}
                    onClick={() => setRows(items => items.filter(row => row.key !== item.key))}
                    disabled={rows.length === 1} sx={{ alignSelf: { xs: 'flex-end', sm: 'center' } }}>
                    <DeleteIcon />
                  </IconButton>
                </Stack>
                {item.shared && inventory.length > 0 && (
                  <TextField select label="Mit Inventar verknüpfen" value={item.inventoryId ?? ''} size="small"
                    onChange={e => {
                      const chosen = inventory.find(entry => entry.id === Number(e.target.value));
                      update(item.key, chosen ? { inventoryId: chosen.id, name: item.name || chosen.name } : { inventoryId: null });
                    }}>
                    <MenuItem value="">Ohne Inventarverknüpfung</MenuItem>
                    {inventory.map(entry => <MenuItem key={entry.id} value={entry.id}>{entry.name} · {entry.storageLocation}</MenuItem>)}
                  </TextField>
                )}
              </Stack>
            ))}
            <Button startIcon={<AddIcon />} disabled={rows.length >= 100} sx={{ alignSelf: 'flex-start' }}
              onClick={() => { setRows(items => [...items, newTemplateRow(nextKey)]); setNextKey(nextKey + 1); }}>
              Gegenstand hinzufügen
            </Button>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>Abbrechen</Button>
          <Button type="submit" variant="contained" disabled={busy}>Speichern</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
