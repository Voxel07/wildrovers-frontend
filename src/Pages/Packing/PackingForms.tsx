import { useState, type FormEvent } from 'react';
import {
  Alert, Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import TuneIcon from '@mui/icons-material/Tune';
import { packingMatches, packingPrice, packingTotal } from '../../helper/packing';
import type { InventoryFields, InventoryItem, PackingTemplate, PackingTemplateItem } from '../../helper/packing';

const quantityInput = { min: 1, max: 9999, step: 1 };
const priceInput = { min: 0, max: 9999999999.999999, step: 0.000001 };
const emptyInventory: InventoryFields = {
  name: '', quantity: 1, storageLocation: '', purchaseDate: null, purchaseLocation: null, purchasePrice: null,
  category: null, unitPrice: null,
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
            <TextField label="Kategorie" value={values.category ?? ''}
              onChange={e => update({ category: e.target.value })} slotProps={{ htmlInput: { maxLength: 100 } }} />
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
              <TextField fullWidth type="number" label="Stückpreis (€)" value={values.unitPrice ?? ''}
                onChange={e => update({ unitPrice: e.target.value === '' ? null : Number(e.target.value), purchasePrice: null })}
                slotProps={{ htmlInput: priceInput }} />
            </Stack>
            <Typography variant="body2" color="text.secondary">
              Gesamtwert im Bestand · {packingPrice(packingTotal(values.quantity, values.unitPrice))}
            </Typography>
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
  const row: PackingTemplateItem & { key: number } = {
    key, id: null, name: '', quantity: 1, shared: true, inventoryId: null, category: null, unitPrice: null,
  };
  return row;
}

export function TemplateForm({
  template, inventory, assemblies, busy, onClose, onSave, assembly = false, title, nameLabel, notice, initialName = '',
}: FormActions & {
  template: Omit<PackingTemplate, 'id'> | null;
  inventory: InventoryItem[];
  assemblies?: PackingTemplate[];
  assembly?: boolean;
  onSave: (fields: Omit<PackingTemplate, 'id'>) => void;
  /** Defaults to the template wording; the event packing page edits an attached list with it. */
  title?: string;
  nameLabel?: string;
  notice?: string;
  initialName?: string;
}) {
  const [name, setName] = useState(template?.name ?? initialName);
  const [category, setCategory] = useState(template?.category ?? '');
  const [rows, setRows] = useState(() => template?.items.map((item, key) => ({ ...item, key })) ?? [newTemplateRow(0)]);
  const [nextKey, setNextKey] = useState(rows.length);
  const [query, setQuery] = useState('');
  const [details, setDetails] = useState<number | null>(null);
  const [selectedSet, setSelectedSet] = useState<PackingTemplate | null>(null);
  const stock = new Map(inventory.map(item => [item.id, item]));
  const visible = rows.filter(item => {
    const linked = item.inventoryId == null ? undefined : stock.get(item.inventoryId);
    return packingMatches(query, item.name, item.category ?? linked?.category, linked?.name);
  });
  const replaceBlank = rows.length === 1 && !rows[0].name && !rows[0].category && rows[0].unitPrice == null
    && rows[0].inventoryId == null && rows[0].quantity === 1 && rows[0].shared;
  const canInsert = selectedSet && (replaceBlank ? 0 : rows.length) + selectedSet.items.length <= 100;

  const update = (key: number, changes: Partial<PackingTemplateItem>) =>
    setRows(items => items.map(item => item.key === key ? { ...item, ...changes } : item));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave({ name, category, items: rows.map(({ id, name, quantity, shared, inventoryId, category, unitPrice }) => ({
      id: id ?? null, name, quantity, shared, inventoryId, category, unitPrice,
    })) });
  };

  const insertSet = () => {
    if (!selectedSet || !canInsert) return;
    const entries = selectedSet.items.map((item, index) => ({ ...item, id: null, key: nextKey + index }));
    setRows(previous => [...(replaceBlank ? [] : previous), ...entries]);
    setNextKey(nextKey + entries.length);
    setQuery('');
    setSelectedSet(null);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="lg">
      <Box component="form" onSubmit={submit}>
        <DialogTitle>{title ?? (assembly
          ? (template ? 'Materialset bearbeiten' : 'Materialset erstellen')
          : (template ? 'Packlistenvorlage bearbeiten' : 'Packlistenvorlage erstellen'))}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.5}>
            {notice && <Alert severity="info">{notice}</Alert>}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <TextField autoFocus required fullWidth size="small" label={nameLabel ?? (assembly ? 'Setname' : 'Eventname')}
                value={name} onChange={e => setName(e.target.value)}
                helperText={title || assembly ? undefined : 'Gilt automatisch für Events mit diesem Namen.'}
                slotProps={{ htmlInput: { maxLength: 150 } }} />
              <TextField size="small" fullWidth label="Kategorie der Liste" value={category}
                onChange={e => setCategory(e.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }} />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <TextField size="small" fullWidth label="Gegenstände suchen" value={query} onChange={e => setQuery(e.target.value)} />
              {assemblies && assemblies.length > 0 && (
                <Stack direction="row" spacing={1} sx={{ flex: '1 0 52%' }}>
                  <Autocomplete fullWidth size="small" options={assemblies} value={selectedSet}
                    onChange={(_event, value) => setSelectedSet(value)}
                    getOptionLabel={set => set.category ? `${set.name} · ${set.category}` : set.name}
                    renderInput={params => <TextField {...params} label="Materialset suchen"
                      helperText={selectedSet && !canInsert ? 'Maximal 100 Gegenstände.' : undefined} />} />
                  <Button onClick={insertSet} disabled={busy || !canInsert} sx={{ whiteSpace: 'nowrap', alignSelf: 'flex-start' }}>
                    Set einfügen
                  </Button>
                </Stack>
              )}
            </Stack>
            {visible.length === 0 && <Typography variant="body2" color="text.secondary">Keine passenden Gegenstände.</Typography>}
            <Stack divider={<Box sx={{ borderBottom: 1, borderColor: 'divider' }} />}>
            {visible.map(item => {
              const linked = item.inventoryId == null ? null : stock.get(item.inventoryId);
              return (
              <Box key={item.key} sx={{ py: 0.75 }}>
                <Box sx={{ display: 'grid', gap: 1, alignItems: 'center', gridTemplateColumns: {
                  xs: '78px minmax(0, 1fr) auto', md: 'minmax(0, 2fr) minmax(0, 1.25fr) 86px 134px auto',
                } }}>
                  <TextField required label="Gegenstand" value={item.name} size="small"
                    onChange={e => update(item.key, { name: e.target.value })}
                    sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}
                    slotProps={{ htmlInput: { maxLength: 150 } }} />
                  <TextField label="Kategorie" value={item.category ?? ''} placeholder={linked?.category ?? undefined} size="small"
                    onChange={e => update(item.key, { category: e.target.value })}
                    sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}
                    slotProps={{ htmlInput: { maxLength: 100 } }} />
                  <TextField required type="number" label="Menge" value={item.quantity} size="small"
                    onChange={e => update(item.key, { quantity: Number(e.target.value) })}
                    slotProps={{ htmlInput: quantityInput }} />
                  <TextField select label="Benötigt" value={item.shared ? 'shared' : 'personal'} size="small"
                    onChange={e => update(item.key, e.target.value === 'shared'
                      ? { shared: true } : { shared: false, inventoryId: null })}
                  >
                    <MenuItem value="shared">Für das Team</MenuItem>
                    <MenuItem value="personal">Pro Person</MenuItem>
                  </TextField>
                  <Stack direction="row">
                    <IconButton size="small" aria-label={`Inventar und Preis für ${item.name || 'Gegenstand'}`}
                      aria-expanded={details === item.key} onClick={() => setDetails(details === item.key ? null : item.key)}>
                      <TuneIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" aria-label={`${item.name || 'Gegenstand'} entfernen`}
                    onClick={() => setRows(items => items.filter(row => row.key !== item.key))}
                    disabled={rows.length === 1}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </Box>
                {details === item.key && (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1, alignItems: { sm: 'center' } }}>
                    {item.shared && (
                      <Autocomplete fullWidth size="small" options={inventory} value={linked ?? null}
                        onChange={(_event, chosen) => update(item.key, {
                          inventoryId: chosen?.id ?? null,
                          name: chosen && (!item.name || item.name === linked?.name) ? chosen.name : item.name,
                        })}
                        getOptionLabel={entry => `${entry.name} · ${entry.storageLocation}`}
                        renderInput={params => <TextField {...params} label="Mit Inventar verknüpfen" />} />
                    )}
                    <TextField type="number" size="small" label="Stückpreis (€)" value={item.unitPrice ?? ''}
                      placeholder={linked?.unitPrice?.toString()} slotProps={{ htmlInput: priceInput }} sx={{ minWidth: 132 }}
                      onChange={event => update(item.key, { unitPrice: event.target.value === '' ? null : Number(event.target.value) })} />
                    <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                      Gesamt · {packingPrice(packingTotal(item.quantity, item.unitPrice ?? linked?.unitPrice ?? null))}
                    </Typography>
                  </Stack>
                )}
              </Box>
              );
            })}
            </Stack>
            <Button startIcon={<AddIcon />} disabled={rows.length >= 100} sx={{ alignSelf: 'flex-start' }}
              onClick={() => { setRows(items => [...items, newTemplateRow(nextKey)]); setNextKey(nextKey + 1); setQuery(''); }}>
              Gegenstand hinzufügen
            </Button>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>Abbrechen</Button>
          <Button type="submit" variant="contained" disabled={busy || rows.some(item => !item.name.trim())}>Speichern</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
