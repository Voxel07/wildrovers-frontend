import { use, useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Checkbox, CircularProgress, Container, Dialog, DialogActions,
  DialogContent, DialogTitle, FormControlLabel, LinearProgress, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import RefreshIcon from '@mui/icons-material/Refresh';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import { Link, useParams } from 'react-router-dom';
import { AlertsContext } from '../../components/utils/AlertsManager';
import ConfirmDialog from '../../components/utils/ConfirmDialog';
import useAuth from '../../context/useAuth';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import type { EventPackingItem, EventPackingList, InventoryItem, PackingCheck, PackingTemplate } from '../../helper/packing';
import { TemplateForm } from './PackingForms';

interface ContributionEditor {
  itemId: number;
  fromInventory: boolean;
}

function ContributionForm({ item, fromInventory, busy, onClose, onSave }: {
  item: EventPackingItem;
  fromInventory: boolean;
  busy: boolean;
  onClose: () => void;
  onSave: (check: PackingCheck) => void;
}) {
  const myContribution = item.contributions.find(entry => entry.mine && entry.fromInventory === fromInventory);
  const others = item.contributions.filter(entry => entry !== myContribution).reduce((sum, entry) => sum + entry.quantity, 0);
  const maximum = Math.max(0, item.quantity - others);
  const [quantity, setQuantity] = useState(myContribution?.quantity ?? Math.min(1, maximum));
  const [packed, setPacked] = useState(myContribution?.packedQuantity ?? 0);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSave({ quantity, packedQuantity: packed, fromInventory });
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <Box component="form" onSubmit={submit}>
        <DialogTitle>{item.name}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography color="text.secondary">
              {fromInventory ? 'Aus dem Teaminventar' : 'Eigenes Material'} · {maximum} Stück für diesen Beitrag verfügbar
            </Typography>
            <TextField autoFocus required label="Zugesagte Menge" type="number" value={quantity}
              onChange={event => {
                const next = Number(event.target.value);
                setQuantity(next);
                setPacked(previous => Math.min(previous, next));
              }}
              slotProps={{ htmlInput: { min: 0, max: maximum, step: 1 } }} />
            <TextField required label="Davon schon gepackt" type="number" value={packed}
              onChange={event => setPacked(Number(event.target.value))}
              slotProps={{ htmlInput: { min: 0, max: quantity, step: 1 } }} />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap' }}>
          {myContribution && (
            <Button color="error" disabled={busy} onClick={() => onSave({ quantity: 0, packedQuantity: 0, fromInventory })}>
              Zusage entfernen
            </Button>
          )}
          <Button onClick={onClose} disabled={busy}>Abbrechen</Button>
          <Button type="submit" variant="contained" disabled={busy || (!myContribution && quantity === 0)}>Speichern</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function EventPacking({ eventId }: { eventId: string }) {
  const alerts = use(AlertsContext);
  const [list, setList] = useState<EventPackingList | null>(null);
  const [templates, setTemplates] = useState<PackingTemplate[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [templateId, setTemplateId] = useState<number | ''>('');
  const [listEditorOpen, setListEditorOpen] = useState(false);
  const [confirmDetach, setConfirmDetach] = useState(false);
  const [editor, setEditor] = useState<ContributionEditor | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const url = `/packing/events/${eventId}`;

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get<EventPackingList>(url, { signal });
      setList(data);
      if (data.canAttach) {
        const response = await api.get<PackingTemplate[]>('/packing/templates', { signal });
        setTemplates(response.data);
      }
      if (data.canManage) {
        const response = await api.get<InventoryItem[]>('/packing/inventory', { signal });
        setInventory(response.data);
      }
    } catch (err) {
      if (!signal?.aborted) setError(extractErrorMessage(err));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    const request = new AbortController();
    void load(request.signal);
    return () => request.abort();
  }, [load]);

  async function attach(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!templateId) return;
    setBusy(true);
    try {
      const { data } = await api.post<EventPackingList>(url, { templateId });
      setList(data);
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
      if (getErrorStatus(err) === 409) await load();
    } finally {
      setBusy(false);
    }
  }

  async function saveList(fields: Omit<PackingTemplate, 'id'>) {
    setBusy(true);
    try {
      const { data } = await api.put<EventPackingList>(url, fields);
      setList(data);
      setListEditorOpen(false);
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function detachList() {
    setConfirmDetach(false);
    setBusy(true);
    try {
      await api.delete(url);
      setTemplateId('');
      await load();
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function saveCheck(item: EventPackingItem, check: PackingCheck) {
    setBusy(true);
    try {
      const { data } = await api.put<EventPackingList>(`${url}/items/${item.id}`, check);
      setList(data);
      setEditor(null);
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
      if (getErrorStatus(err) === 409) await load();
    } finally {
      setBusy(false);
    }
  }

  const shared = list?.items.filter(item => item.shared) ?? [];
  const personal = list?.items.filter(item => !item.shared) ?? [];
  const editingItem = editor && shared.find(item => item.id === editor.itemId);

  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, md: 5 } }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 2 }}>
        <Button component={Link} to="/events" startIcon={<ArrowBackIcon />}>Events</Button>
        <Button onClick={() => void load()} disabled={loading || busy} startIcon={<RefreshIcon />}>Aktualisieren</Button>
      </Stack>
      <Typography variant="h4" component="h1" gutterBottom sx={{ overflowWrap: 'anywhere' }}>
        {list?.name ?? 'Event-Packliste'}
      </Typography>
      {list?.eventTitle && <Typography color="text.secondary" sx={{ mb: 3 }}>{list.eventTitle}</Typography>}
      {list?.name && list.canManage && (
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mb: 3 }}>
          <Button variant="outlined" size="small" startIcon={<EditOutlinedIcon />} disabled={busy || loading}
            onClick={() => setListEditorOpen(true)}>
            Packliste bearbeiten
          </Button>
          <Button variant="outlined" size="small" color="error" startIcon={<LinkOffIcon />} disabled={busy || loading}
            onClick={() => setConfirmDetach(true)}>
            Packliste entfernen
          </Button>
        </Stack>
      )}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {loading && !list && <CircularProgress aria-label="Laden" />}
      {list && !list.name && !loading && (list.canAttach ? (
        templates.length > 0 ? (
          <Stack component="form" onSubmit={attach} spacing={2} sx={{ maxWidth: 450 }}>
            <TextField select required label="Packlistenvorlage" value={templateId}
              onChange={event => setTemplateId(Number(event.target.value))}>
              {templates.map(template => <MenuItem key={template.id} value={template.id}>{template.name}</MenuItem>)}
            </TextField>
            <Button type="submit" variant="contained" disabled={busy || !templateId} sx={{ alignSelf: 'flex-start' }}>
              Packliste anhängen
            </Button>
          </Stack>
        ) : (
          <Alert severity="info" action={<Button component={Link} color="inherit" to="/inventar?bereich=vorlagen">Vorlage erstellen</Button>}>
            Es gibt noch keine Packlistenvorlagen.
          </Alert>
        )
      ) : <Typography>Für dieses Event gibt es noch keine Packliste.</Typography>)}

      {shared.length > 0 && (
        <Stack spacing={2} sx={{ my: 3 }}>
          <Typography variant="h5" component="h2">Gemeinsames Material</Typography>
          {shared.map(item => {
            const packed = item.contributions.reduce((sum, entry) => sum + entry.packedQuantity, 0);
            const pledged = item.contributions.reduce((sum, entry) => sum + entry.quantity, 0);
            const myOwn = item.contributions.some(entry => entry.mine && !entry.fromInventory);
            const myInventory = item.contributions.some(entry => entry.mine && entry.fromInventory);
            return (
              <Card key={item.id} variant="outlined">
                <CardContent>
                  <Stack spacing={1}>
                    <Typography variant="h6" component="h3" sx={{ overflowWrap: 'anywhere' }}>{item.name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {packed} von {item.quantity} gepackt · {pledged} zugesagt
                    </Typography>
                    <LinearProgress variant="determinate" value={100 * packed / item.quantity}
                      aria-label={`${item.name} gepackt`} />
                    {item.storageLocation && (
                      <Typography variant="body2" color="text.secondary">
                        Teaminventar · {item.storageLocation} · {item.inventoryQuantity} Stück im Bestand
                      </Typography>
                    )}
                    {item.contributions.length > 0 && (
                      <Box component="ul" sx={{ my: 0, pl: 3 }}>
                        {item.contributions.map(entry => (
                          <Typography component="li" variant="body2" key={`${entry.member}-${entry.fromInventory}`}>
                            {entry.mine ? 'Du' : entry.member} · {entry.fromInventory ? 'Teaminventar' : 'eigenes Material'} · {entry.packedQuantity}/{entry.quantity} gepackt
                          </Typography>
                        ))}
                      </Box>
                    )}
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                      <Button size="small" variant="outlined" disabled={busy || loading || (pledged >= item.quantity && !myOwn)}
                        onClick={() => setEditor({ itemId: item.id, fromInventory: false })}>
                        {myOwn ? 'Eigenen Beitrag bearbeiten' : 'Eigenes Material beitragen'}
                      </Button>
                      {(item.storageLocation || myInventory) && (
                        <Button size="small" variant="outlined"
                          disabled={busy || loading || (pledged >= item.quantity && !myInventory)}
                          onClick={() => setEditor({ itemId: item.id, fromInventory: true })}>
                          {myInventory ? 'Inventarbeitrag bearbeiten' : 'Material aus dem Inventar zusagen'}
                        </Button>
                      )}
                    </Box>
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}
      {personal.length > 0 && (
        <Stack spacing={1} sx={{ my: 3 }}>
          <Typography variant="h5" component="h2">Meine Packliste</Typography>
          {personal.map(item => (
            <FormControlLabel key={item.id} label={`${item.quantity} × ${item.name}`}
              control={<Checkbox checked={item.checked} disabled={busy || loading} onChange={(event) => {
                const quantity = event.target.checked ? item.quantity : 0;
                void saveCheck(item, { quantity, packedQuantity: quantity, fromInventory: false });
              }} />} />
          ))}
        </Stack>
      )}
      {listEditorOpen && list?.name && (
        <TemplateForm
          template={{
            name: list.name,
            items: list.items.map(({ id, name, quantity, shared, inventoryId }) => ({ id, name, quantity, shared, inventoryId })),
          }}
          inventory={inventory}
          busy={busy}
          title="Packliste des Events bearbeiten"
          nameLabel="Name der Packliste"
          notice="Änderungen gelten nur für dieses Event, nicht für die Vorlage. Entfernte Gegenstände verlieren ihre Zusagen und Haken."
          onClose={() => setListEditorOpen(false)}
          onSave={fields => void saveList(fields)}
        />
      )}
      <ConfirmDialog
        open={confirmDetach}
        title="Packliste entfernen?"
        message="Alle Zusagen und Haken dieser Packliste gehen verloren. Danach kann eine andere Vorlage angehängt werden."
        confirmLabel="Packliste entfernen"
        onConfirm={() => void detachList()}
        onCancel={() => setConfirmDetach(false)}
      />
      {editor && editingItem && (
        <ContributionForm item={editingItem} fromInventory={editor.fromInventory} busy={busy}
          onClose={() => setEditor(null)} onSave={check => void saveCheck(editingItem, check)} />
      )}
    </Container>
  );
}

export default function EventPackingPage() {
  const { eventId } = useParams();
  const { auth } = useAuth();
  if (!eventId || !/^\d+$/.test(eventId)) return <Alert severity="error">Event nicht gefunden.</Alert>;
  return <EventPacking key={`${eventId}:${auth.userId}`} eventId={eventId} />;
}
