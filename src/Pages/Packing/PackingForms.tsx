import { useState, type FormEvent } from 'react';
import {
  Alert, Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, TextField, Typography,
  useMediaQuery, useTheme,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import LinkIcon from '@mui/icons-material/Link';
import { packingMatches, packingPrice, packingTotal } from '../../helper/packing';
import type { InventoryFields, InventoryItem, MaterialSetGroup, PackingListFields, PackingTemplate, PackingTemplateItem } from '../../helper/packing';
import { DateField } from '../../components/utils/DateFields';
import ConfirmDialog from '../../components/utils/ConfirmDialog';
import { extractErrorMessage, getErrorData } from '../../helper/api';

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
              <DateField fullWidth label="Kaufdatum" value={values.purchaseDate}
                onChange={value => update({ purchaseDate: value || null })} />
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

type TemplateRow = PackingTemplateItem & { key: number };

const rowGrid = {
  display: 'grid', gap: 1, alignItems: 'center',
  gridTemplateColumns: {
    xs: '82px minmax(0, 1fr) 60px',
    md: 'minmax(0, 2fr) minmax(0, 1.25fr) 88px 160px 60px',
  },
};

function newTemplateRow(key: number): TemplateRow {
  return {
    key, id: null, name: '', quantity: 1, shared: true, inventoryId: null, category: null,
  };
}

/** The backend asks for a confirmation because removed items have pledges or ticks. */
export const losesPledges = (err: unknown) => getErrorData<{ code?: string }>(err)?.code === 'PLEDGES_LOST';

export function TemplateForm({
  template, inventory, assemblies, busy, onClose, onSave, assembly = false, title, nameLabel, notice, initialName = '',
}: FormActions & {
  template: Omit<PackingTemplate, 'id'> | null;
  inventory: InventoryItem[];
  assemblies?: PackingTemplate[];
  assembly?: boolean;
  /** Rejects with the request error; errors other than lost pledges are shown by the page. */
  onSave: (fields: PackingListFields) => Promise<void>;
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
  // Question of the backend: removed items have pledges, perhaps newer than this form.
  const [pledgesLost, setPledgesLost] = useState<string | null>(null);
  const compact = useMediaQuery(useTheme().breakpoints.down('md'));
  const stock = new Map(inventory.map(item => [item.id, item]));
  const sections: { materialSet?: MaterialSetGroup; items: TemplateRow[] }[] = [];
  const groups = new Map<number, TemplateRow[]>();
  for (const item of rows) {
    const linked = item.inventoryId == null ? undefined : stock.get(item.inventoryId);
    const materialSet = item.materialSet;
    if (!packingMatches(query, item.name, item.category ?? linked?.category, linked?.name, materialSet?.name)) continue;
    const last = sections[sections.length - 1];
    if (materialSet) {
      const group = groups.get(materialSet.id);
      if (group) {
        group.push(item);
      } else {
        const items = [item];
        groups.set(materialSet.id, items);
        sections.push({ materialSet, items });
      }
    } else if (last && !last.materialSet) {
      last.items.push(item);
    } else {
      sections.push({ items: [item] });
    }
  }
  const replaceBlank = rows.length === 1 && !rows[0].materialSet && !rows[0].name && !rows[0].category
    && rows[0].inventoryId == null && rows[0].quantity === 1 && rows[0].shared;
  const canInsert = selectedSet && (replaceBlank ? 0 : rows.length) + selectedSet.items.length <= 100;

  const update = (key: number, changes: Partial<PackingTemplateItem>) =>
    setRows(items => items.map(item => item.key === key ? { ...item, ...changes } : item));

  const save = (discardPledges: boolean) => {
    onSave({ name, category, revision: template?.revision, discardPledges, items: rows.map(({ id, name, quantity, shared, inventoryId, category, materialSet }) => ({
      id, name, quantity, shared, inventoryId, category, materialSet,
    })) }).catch(err => {
      if (losesPledges(err)) setPledgesLost(extractErrorMessage(err));
    });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save(false);
  };

  const insertSet = () => {
    if (!selectedSet || !canInsert) return;
    const usedIds = new Set(rows.map(item => item.materialSet?.id));
    let groupId = 1;
    while (usedIds.has(groupId)) groupId++;
    const materialSet = { id: groupId, name: selectedSet.name };
    const entries = selectedSet.items.map((item, index) => ({ ...item, id: null, key: nextKey + index, materialSet }));
    setRows(previous => [...(replaceBlank ? [] : previous), ...entries]);
    setNextKey(nextKey + entries.length);
    setQuery('');
    setSelectedSet(null);
  };

  const renderItem = (item: TemplateRow) => {
    const linked = item.inventoryId == null ? null : stock.get(item.inventoryId);
    return (
      <Box key={item.key} sx={{ py: compact ? 1.25 : 0.75 }}>
        <Box sx={rowGrid}>
          <TextField required label={compact ? 'Gegenstand' : undefined} value={item.name} size="small"
            onChange={e => update(item.key, { name: e.target.value })}
            sx={{ gridColumn: { xs: '1 / 3', md: 'auto' } }}
            slotProps={{ htmlInput: { maxLength: 150, 'aria-label': 'Gegenstand' } }} />
          <TextField label={compact ? 'Kategorie' : undefined} value={item.category ?? ''} placeholder={linked?.category ?? undefined} size="small"
            onChange={e => update(item.key, { category: e.target.value })}
            sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}
            slotProps={{ htmlInput: { maxLength: 100, 'aria-label': 'Kategorie' } }} />
          <TextField required type="number" label={compact ? 'Menge' : undefined} value={item.quantity} size="small"
            onChange={e => update(item.key, { quantity: Number(e.target.value) })}
            slotProps={{ htmlInput: { ...quantityInput, 'aria-label': 'Menge' } }} />
          <TextField select label={compact ? 'Benötigt' : undefined} value={item.shared ? 'shared' : 'personal'} size="small"
            onChange={e => update(item.key, e.target.value === 'shared'
              ? { shared: true } : { shared: false, inventoryId: null })}
            sx={{ gridColumn: { xs: '2 / -1', md: 'auto' } }}
            slotProps={{ select: { SelectDisplayProps: { 'aria-label': 'Benötigt' } } }}
          >
            <MenuItem value="shared">Für das Team</MenuItem>
            <MenuItem value="personal">Pro Person</MenuItem>
          </TextField>
          <Stack direction="row" sx={{ gridArea: { xs: '1 / 3', md: 'auto' }, justifyContent: 'flex-end' }}>
            {item.shared && (
              <IconButton size="small" aria-label={`Teaminventar für ${item.name || 'Gegenstand'} verknüpfen`}
                aria-expanded={details === item.key} onClick={() => setDetails(details === item.key ? null : item.key)}>
                <LinkIcon fontSize="small" />
              </IconButton>
            )}
            <IconButton size="small" aria-label={`${item.name || 'Gegenstand'} entfernen`}
              onClick={() => setRows(items => items.filter(row => row.key !== item.key))}
              disabled={rows.length === 1}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Stack>
        </Box>
        {item.shared && details === item.key && (
          <Autocomplete fullWidth size="small" options={inventory} value={linked ?? null} sx={{ mt: 1 }}
            onChange={(_event, chosen) => update(item.key, {
              inventoryId: chosen?.id ?? null,
              name: chosen && (!item.name || item.name === linked?.name) ? chosen.name : item.name,
            })}
            getOptionLabel={entry => `${entry.name} · ${entry.storageLocation}`}
            renderInput={params => <TextField {...params} label="Mit Inventar verknüpfen" />} />
        )}
      </Box>
    );
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="lg" slotProps={{
      paper: { sx: {
        m: { xs: 2, sm: 4 },
        width: { xs: 'calc(100% - 32px)', sm: 'calc(100% - 64px)' },
        maxHeight: { xs: 'calc(100% - 32px)', sm: 'calc(100% - 64px)' },
      } },
    }}>
      <Box component="form" onSubmit={submit} sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <DialogTitle>{title ?? (assembly
          ? (template ? 'Materialset bearbeiten' : 'Materialset erstellen')
          : (template ? 'Packlistenvorlage bearbeiten' : 'Packlistenvorlage erstellen'))}</DialogTitle>
        <DialogContent dividers sx={{ px: { xs: 2, sm: 3 }, py: 0 }}>
          <Stack spacing={1.5} sx={{ py: 2 }}>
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
                <Stack direction="row" spacing={1} sx={{ flex: '1 0 52%', minWidth: 0 }}>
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
            {sections.length === 0 && (
              <Typography variant="body2" color="text.secondary">
                {query.trim() ? 'Keine passenden Gegenstände.' : 'Keine Gegenstände in dieser Liste.'}
              </Typography>
            )}
            {sections.length > 0 && (
              <Box>
                <Box sx={{
                  ...rowGrid, display: { xs: 'block', md: 'grid' }, position: 'sticky', top: 0, zIndex: 2,
                  bgcolor: 'background.paper', color: 'text.secondary', py: 1, borderBottom: 1, borderColor: 'divider',
                }}>
                  {(compact ? ['Gegenstände'] : ['Gegenstand', 'Kategorie', 'Menge', 'Benötigt']).map(label => (
                    <Typography key={label} variant="body2" sx={{ fontWeight: 600, px: 1 }}>{label}</Typography>
                  ))}
                </Box>
                {sections.map(({ materialSet, items }) => {
                  if (!materialSet) return <Box key={items[0].key}>{items.map(renderItem)}</Box>;
                  return (
                    <Box key={`set-${materialSet.id}`} sx={{ my: 0.75 }}>
                      <Stack direction="row" spacing={1} sx={{
                        alignItems: 'center', justifyContent: 'space-between',
                        px: 1.5, py: 0.5,
                      }}>
                        <Typography component="h3" variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
                          Materialset · {materialSet.name}
                        </Typography>
                        <Button size="small" startIcon={<DeleteIcon />} sx={{ flexShrink: 0 }}
                          aria-label={`Set ${materialSet.name} entfernen`} disabled={busy}
                          onClick={() => setRows(previous => previous.filter(row => row.materialSet?.id !== materialSet.id))}>
                          Set entfernen
                        </Button>
                      </Stack>
                      <Box sx={({ shape }) => {
                        const radius = typeof shape.borderRadius === 'number' ? `${shape.borderRadius}px` : shape.borderRadius;
                        return {
                          position: 'relative', px: 1,
                          // Each curve ends in a short edge at the full border width.
                          '&::before, &::after': {
                            content: '""', position: 'absolute', insetBlock: 0, pointerEvents: 'none',
                            width: `calc(${radius} + 2px)`, border: 1, borderColor: 'primary.light',
                          },
                          '&::before': { left: 0, borderRight: 0, borderRadius: `${radius} 0 0 ${radius}` },
                          '&::after': { right: 0, borderLeft: 0, borderRadius: `0 ${radius} ${radius} 0` },
                        };
                      }}>
                        {items.map(renderItem)}
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            )}
            <Button startIcon={<AddIcon />} disabled={rows.length >= 100} sx={{ alignSelf: 'flex-start' }}
              onClick={() => { setRows(items => [...items, newTemplateRow(nextKey)]); setNextKey(nextKey + 1); setQuery(''); }}>
              Gegenstand hinzufügen
            </Button>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>Abbrechen</Button>
          <Button type="submit" variant="contained" disabled={busy || !rows.length || rows.some(item => !item.name.trim())}>Speichern</Button>
        </DialogActions>
      </Box>
      <ConfirmDialog
        open={pledgesLost !== null}
        title="Zusagen verwerfen?"
        message={pledgesLost}
        confirmLabel="Trotzdem speichern"
        onConfirm={() => { setPledgesLost(null); save(true); }}
        onCancel={() => setPledgesLost(null)}
      />
    </Dialog>
  );
}
