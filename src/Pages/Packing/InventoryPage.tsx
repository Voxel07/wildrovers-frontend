import { use, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Card, CardContent, CircularProgress, Container, IconButton,
  Stack, Tab, Tabs, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import api, { extractErrorMessage } from '../../helper/api';
import type { InventoryFields, InventoryItem, PackingTemplate } from '../../helper/packing';
import { AlertsContext } from '../../components/utils/AlertsManager';
import ConfirmDialog from '../../components/utils/ConfirmDialog';
import { InventoryForm, TemplateForm } from './PackingForms';

type Editor = { kind: 'inventory'; item: InventoryItem | null } | { kind: 'templates'; item: PackingTemplate | null };
type Deletion = { kind: Editor['kind']; id: number; name: string };
const currency = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });

export default function InventoryPage() {
  const alerts = use(AlertsContext);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [templates, setTemplates] = useState<PackingTemplate[]>([]);
  const [search, setSearch] = useSearchParams();
  const tab = search.get('bereich') === 'vorlagen' ? 'templates' : 'inventory';
  const [editor, setEditor] = useState<Editor | null>(null);
  const [deletion, setDeletion] = useState<Deletion | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    Promise.all([
      api.get<InventoryItem[]>('/packing/inventory', { signal: request.signal }),
      api.get<PackingTemplate[]>('/packing/templates', { signal: request.signal }),
    ]).then(([inventoryResponse, templateResponse]) => {
      setInventory(inventoryResponse.data);
      setTemplates(templateResponse.data);
    }).catch(err => {
      if (!request.signal.aborted) setError(extractErrorMessage(err));
    }).finally(() => {
      if (!request.signal.aborted) setLoading(false);
    });
    return () => request.abort();
  }, [reload]);

  async function save(fields: InventoryFields | Omit<PackingTemplate, 'id'>) {
    if (!editor) return;
    setBusy(true);
    try {
      const path = `/packing/${editor.kind}`;
      if (editor.item) await api.put(`${path}/${editor.item.id}`, fields);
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
      await api.delete(`/packing/${deletion.kind}/${deletion.id}`);
      setReload(value => value + 1);
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const cardActions = (item: InventoryItem | PackingTemplate) => (
    <Stack direction="row" sx={{ alignSelf: 'flex-start' }}>
      <Tooltip title="Bearbeiten">
        <IconButton aria-label={`${item.name} bearbeiten`} disabled={busy}
          onClick={() => 'items' in item ? setEditor({ kind: 'templates', item }) : setEditor({ kind: 'inventory', item })}>
          <EditOutlinedIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Tooltip title="Löschen">
        <IconButton aria-label={`${item.name} löschen`} color="error" disabled={busy}
          onClick={() => setDeletion({ kind: tab, id: item.id, name: item.name })}>
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Stack>
  );

  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, md: 5 } }}>
      <Typography variant="h4" component="h1" gutterBottom>Inventar &amp; Packlisten</Typography>
      <Tabs value={tab} onChange={(_, value: Editor['kind']) => setSearch(value === 'templates' ? { bereich: 'vorlagen' } : {})} aria-label="Inventar und Packlisten"
        sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tab value="inventory" label="Inventar" />
        <Tab value="templates" label="Packlistenvorlagen" />
      </Tabs>
      {loading ? <CircularProgress aria-label="Laden" /> : error ? (
        <Alert severity="error" action={
          <Button color="inherit" size="small" onClick={() => { setError(''); setLoading(true); setReload(v => v + 1); }}>
            Erneut laden
          </Button>
        }>{error}</Alert>
      ) : (
        <Stack spacing={2}>
          <Button variant="contained" startIcon={<AddIcon />} disabled={busy} sx={{ alignSelf: 'flex-start' }}
            onClick={() => setEditor({ kind: tab, item: null })}>
            {tab === 'inventory' ? 'Gegenstand hinzufügen' : 'Vorlage erstellen'}
          </Button>
          {tab === 'inventory' && inventory.length === 0 && (
            <Typography color="text.secondary">Das Teaminventar ist leer.</Typography>
          )}
          {tab === 'templates' && templates.length === 0 && (
            <Typography color="text.secondary">Es gibt noch keine Packlistenvorlage.</Typography>
          )}
          {tab === 'inventory' ? inventory.map(item => (
            <Card key={item.id} variant="outlined">
              <CardContent>
                <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
                  <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    <Typography variant="h6" component="h2">{item.name}</Typography>
                    <Typography color="text.secondary">{item.quantity} Stück · {item.storageLocation}</Typography>
                    {(item.purchaseLocation || item.purchaseDate || item.purchasePrice != null) && (
                      <Typography variant="body2" color="text.secondary">
                        Kauf · {[
                          item.purchaseDate?.split('-').reverse().join('.'),
                          item.purchaseLocation,
                          item.purchasePrice == null ? null : currency.format(item.purchasePrice),
                        ].filter(Boolean).join(' · ')}
                      </Typography>
                    )}
                  </Box>
                  {cardActions(item)}
                </Stack>
              </CardContent>
            </Card>
          )) : templates.map(template => (
            <Card key={template.id} variant="outlined">
              <CardContent>
                <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
                  <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    <Typography variant="h6" component="h2">{template.name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {template.items.filter(item => item.shared).length} gemeinsam · {template.items.filter(item => !item.shared).length} pro Person
                    </Typography>
                  </Box>
                  {cardActions(template)}
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}
      {editor?.kind === 'inventory' && (
        <InventoryForm item={editor.item} busy={busy} onClose={() => setEditor(null)} onSave={save} />
      )}
      {editor?.kind === 'templates' && (
        <TemplateForm template={editor.item} initialName={search.get('eventname') ?? ''}
          inventory={inventory} busy={busy} onClose={() => setEditor(null)} onSave={save} />
      )}
      <ConfirmDialog
        open={Boolean(deletion)}
        title={deletion?.kind === 'inventory' ? 'Inventargegenstand löschen?' : 'Vorlage löschen?'}
        message={deletion?.kind === 'templates'
          ? `${deletion.name} wird aus allen Events mit diesem Namen entfernt. Zusagen und Haken dieser Vorlage gehen verloren.`
          : deletion?.name}
        onCancel={() => setDeletion(null)}
        onConfirm={remove}
      />
    </Container>
  );
}
