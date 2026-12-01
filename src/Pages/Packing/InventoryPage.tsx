import { use, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, CircularProgress, Container, Dialog, DialogActions, DialogContent, DialogTitle, IconButton,
  Paper, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import api, { extractErrorMessage } from '../../helper/api';
import { packingMatches, packingPrice, packingTotal } from '../../helper/packing';
import type { InventoryFields, InventoryItem, PackingTemplate } from '../../helper/packing';
import { AlertsContext } from '../../components/utils/AlertsManager';
import ConfirmDialog from '../../components/utils/ConfirmDialog';
import { InventoryForm, TemplateForm } from './PackingForms';

type Kind = 'inventory' | 'templates' | 'assemblies';
type CatalogItem = InventoryItem | PackingTemplate;
const tabs: Record<Kind, { param: string; label: string; add: string }> = {
  inventory: { param: 'inventar', label: 'Inventar', add: 'Gegenstand hinzufügen' },
  templates: { param: 'vorlagen', label: 'Packlistenvorlagen', add: 'Vorlage erstellen' },
  assemblies: { param: 'sets', label: 'Materialsets', add: 'Materialset erstellen' },
};

export default function InventoryPage() {
  const alerts = use(AlertsContext);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [templates, setTemplates] = useState<PackingTemplate[]>([]);
  const [assemblies, setAssemblies] = useState<PackingTemplate[]>([]);
  const [search, setSearch] = useSearchParams();
  const kind: Kind = search.get('bereich') === 'vorlagen' ? 'templates'
    : search.get('bereich') === 'sets' ? 'assemblies' : 'inventory';
  const [query, setQuery] = useState('');
  const [editor, setEditor] = useState<{ item: CatalogItem | null } | null>(null);
  const [detail, setDetail] = useState<CatalogItem | null>(null);
  const [detailQuery, setDetailQuery] = useState('');
  const [deletion, setDeletion] = useState<CatalogItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    const config = { signal: request.signal };
    Promise.all([
      api.get<InventoryItem[]>('/packing/inventory', config),
      api.get<PackingTemplate[]>('/packing/templates', config),
      api.get<PackingTemplate[]>('/packing/assemblies', config),
    ]).then(([inventoryResponse, templateResponse, assemblyResponse]) => {
      setInventory(inventoryResponse.data);
      setTemplates(templateResponse.data);
      setAssemblies(assemblyResponse.data);
    }).catch(err => {
      if (!request.signal.aborted) setError(extractErrorMessage(err));
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [reload]);

  useEffect(() => {
    setQuery('');
    setEditor(null);
    setDetail(null);
    setDeletion(null);
  }, [kind]);

  async function save(fields: InventoryFields | Omit<PackingTemplate, 'id'>) {
    if (!editor) return;
    setBusy(true);
    try {
      const path = '/packing/' + kind;
      if (editor.item) await api.put(path + '/' + editor.item.id, fields);
      else await api.post(path, fields);
      setEditor(null);
      setReload(value => value + 1);
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!deletion) return;
    setBusy(true);
    setDeletion(null);
    try {
      await api.delete('/packing/' + kind + '/' + deletion.id);
      setReload(value => value + 1);
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const stock = new Map(inventory.map(item => [item.id, item]));
  const items = { inventory, templates, assemblies }[kind].filter(item => 'items' in item
    ? packingMatches(query, item.name, item.category, ...item.items.flatMap(entry => [
      entry.name, entry.category ?? (entry.inventoryId == null ? null : stock.get(entry.inventoryId)?.category),
    ]))
    : packingMatches(query, item.name, item.category, item.storageLocation));
  const inventoryDetail = detail && !('items' in detail) ? detail : null;
  const listDetail = detail && 'items' in detail ? detail : null;
  const detailItems = listDetail?.items.map(item => {
    const linked = item.inventoryId == null ? null : stock.get(item.inventoryId);
    const unitPrice = item.unitPrice ?? linked?.unitPrice ?? null;
    return {
      ...item, category: item.category ?? linked?.category, location: linked?.storageLocation,
      unitPrice, total: packingTotal(item.quantity, unitPrice),
    };
  }) ?? [];
  const pricedItems = detailItems.filter(item => item.total != null);
  const knownValue = pricedItems.reduce((sum, item) => sum + (item.total ?? 0), 0);
  const detailFiltered = detailItems.filter(item => packingMatches(detailQuery, item.name, item.category, item.location));

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 2, md: 4 } }}>
      <Typography variant="h4" component="h1" gutterBottom>Inventar &amp; Packlisten</Typography>
      <Tabs value={kind} onChange={(_, value: Kind) => setSearch(value === 'inventory' ? {} : { bereich: tabs[value].param })}
        variant="scrollable" scrollButtons="auto" aria-label="Inventar und Packlisten"
        sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
        <Tab value="inventory" label={tabs.inventory.label} disabled={busy} />
        <Tab value="templates" label={tabs.templates.label} disabled={busy} />
        <Tab value="assemblies" label={tabs.assemblies.label} disabled={busy} />
      </Tabs>
      {loading ? <CircularProgress aria-label="Laden" /> : error ? (
        <Alert severity="error" action={
          <Button color="inherit" size="small" onClick={() => { setError(''); setLoading(true); setReload(v => v + 1); }}>
            Erneut laden
          </Button>
        }>{error}</Alert>
      ) : (
        <Stack spacing={1.5}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <TextField fullWidth size="small" value={query} onChange={event => setQuery(event.target.value)}
              label="Nach Name oder Kategorie suchen" />
            <Button variant="contained" startIcon={<AddIcon />} disabled={busy} sx={{ flexShrink: 0 }}
              onClick={() => setEditor({ item: null })}>{tabs[kind].add}</Button>
          </Stack>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small" aria-label={tabs[kind].label}>
              <TableHead sx={{ bgcolor: 'action.hover' }}>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Kategorie</TableCell>
                  {kind === 'inventory' ? <>
                    <TableCell align="right">Bestand</TableCell>
                    <TableCell>Lagerort</TableCell>
                    <TableCell align="right">Stückpreis</TableCell>
                    <TableCell align="right">Gesamt</TableCell>
                  </> : <TableCell align="right">Positionen</TableCell>}
                  <TableCell align="right">Aktionen</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map(item => (
                  <TableRow key={item.id} hover>
                    <TableCell component="th" scope="row">
                      <Button size="small" onClick={() => { setDetail(item); setDetailQuery(''); }}
                        sx={{ p: 0, textAlign: 'left', justifyContent: 'flex-start', textTransform: 'none', lineHeight: 1.4 }}>
                        {item.name}
                      </Button>
                    </TableCell>
                    <TableCell>{item.category || '—'}</TableCell>
                    {'items' in item ? <TableCell align="right">{item.items.length}</TableCell> : <>
                      <TableCell align="right">{item.quantity}</TableCell>
                      <TableCell>{item.storageLocation}</TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{packingPrice(item.unitPrice, true)}</TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{packingPrice(item.totalPrice)}</TableCell>
                    </>}
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Bearbeiten">
                        <IconButton size="small" aria-label={item.name + ' bearbeiten'} disabled={busy}
                          onClick={() => setEditor({ item })}><EditOutlinedIcon fontSize="small" /></IconButton>
                      </Tooltip>
                      <Tooltip title="Löschen">
                        <IconButton size="small" aria-label={item.name + ' löschen'} disabled={busy} color="error"
                          onClick={() => setDeletion(item)}><DeleteIcon fontSize="small" /></IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {items.length === 0 && (
                  <TableRow><TableCell colSpan={kind === 'inventory' ? 7 : 4}>
                    {query.trim() ? 'Keine passenden Einträge.' : 'Noch keine Einträge.'}
                  </TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      )}

      {detail && (
        <Dialog open onClose={() => setDetail(null)} fullWidth maxWidth={listDetail ? 'md' : 'xs'}>
          <DialogTitle>{detail.name}</DialogTitle>
          <DialogContent dividers>
            {inventoryDetail && (
              <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 1,
                m: 0, '& dt': { color: 'text.secondary' }, '& dd': { m: 0, overflowWrap: 'anywhere' } }}>
                <dt>Kategorie</dt><dd>{inventoryDetail.category || '—'}</dd>
                <dt>Bestand</dt><dd>{inventoryDetail.quantity}</dd>
                <dt>Lagerort</dt><dd>{inventoryDetail.storageLocation}</dd>
                <dt>Stückpreis</dt><dd>{packingPrice(inventoryDetail.unitPrice, true)}</dd>
                <dt>Gesamtwert</dt><dd>{packingPrice(inventoryDetail.totalPrice)}</dd>
                {inventoryDetail.purchasePrice != null && inventoryDetail.unitPrice == null && <>
                  <dt>Erfasster Kaufpreis</dt><dd>{packingPrice(inventoryDetail.purchasePrice)}</dd>
                </>}
                <dt>Kaufdatum</dt><dd>{inventoryDetail.purchaseDate?.split('-').reverse().join('.') || '—'}</dd>
                <dt>Kaufort</dt><dd>{inventoryDetail.purchaseLocation || '—'}</dd>
              </Box>
            )}
            {listDetail && (
              <Stack spacing={1.5}>
                {listDetail.category && <Typography variant="body2" color="text.secondary">{listDetail.category}</Typography>}
                <TextField fullWidth size="small" label="Gegenstände suchen" value={detailQuery}
                  onChange={event => setDetailQuery(event.target.value)} />
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small" aria-label={listDetail.name}>
                    <TableHead sx={{ bgcolor: 'action.hover' }}>
                      <TableRow>
                        <TableCell>Gegenstand</TableCell><TableCell>Kategorie</TableCell><TableCell align="right">Menge</TableCell>
                        <TableCell>Benötigt</TableCell><TableCell align="right">Stückpreis</TableCell><TableCell align="right">Gesamt</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {detailFiltered.map(item => (
                        <TableRow key={item.id}>
                          <TableCell component="th" scope="row">{item.name}</TableCell><TableCell>{item.category || '—'}</TableCell>
                          <TableCell align="right">{item.quantity}</TableCell><TableCell>{item.shared ? 'Team' : 'Pro Person'}</TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{packingPrice(item.unitPrice, true)}</TableCell>
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{packingPrice(item.total)}</TableCell>
                        </TableRow>
                      ))}
                      {detailFiltered.length === 0 && (
                        <TableRow><TableCell colSpan={6}>Keine passenden Gegenstände.</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
                <Typography variant="body2" color="text.secondary">
                  {pricedItems.length === detailItems.length ? 'Gesamtwert' : 'Summe bekannter Preise'} · {packingPrice(pricedItems.length ? knownValue : null)}
                </Typography>
              </Stack>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDetail(null)}>Schließen</Button>
          </DialogActions>
        </Dialog>
      )}

      {editor && kind === 'inventory' && (
        <InventoryForm item={editor.item && !('items' in editor.item) ? editor.item : null}
          busy={busy} onClose={() => setEditor(null)} onSave={save} />
      )}
      {editor && kind !== 'inventory' && (
        <TemplateForm template={editor.item && 'items' in editor.item ? editor.item : null}
          initialName={kind === 'templates' ? search.get('eventname') ?? '' : ''}
          inventory={inventory} assembly={kind === 'assemblies'} assemblies={kind === 'templates' ? assemblies : undefined}
          busy={busy} onClose={() => setEditor(null)} onSave={save} />
      )}
      <ConfirmDialog
        open={Boolean(deletion)}
        title={kind === 'inventory' ? 'Inventargegenstand löschen?'
          : kind === 'assemblies' ? 'Materialset löschen?' : 'Vorlage löschen?'}
        message={kind === 'templates' && deletion
          ? deletion.name + ' wird aus allen Events mit diesem Namen entfernt. Zusagen und Haken dieser Vorlage gehen verloren.'
          : deletion?.name}
        onCancel={() => setDeletion(null)}
        onConfirm={remove}
      />
    </Container>
  );
}
