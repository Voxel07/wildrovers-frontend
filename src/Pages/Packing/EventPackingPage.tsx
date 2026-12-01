import { use, useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Checkbox, CircularProgress, Container, Dialog, DialogActions,
  DialogContent, DialogTitle, FormControlLabel, LinearProgress, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AddIcon from '@mui/icons-material/Add';
import RefreshIcon from '@mui/icons-material/Refresh';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import LinkOffIcon from '@mui/icons-material/LinkOff';
import { Link, useParams } from 'react-router-dom';
import { AlertsContext } from '../../components/utils/AlertsManager';
import ConfirmDialog from '../../components/utils/ConfirmDialog';
import useAuth from '../../context/useAuth';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import type {
  EventPackingItem, EventPackingList, InventoryItem, PackingCheck, PackingOffer, PackingOfferInput, PackingTemplate,
} from '../../helper/packing';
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

function OfferForm({ offer, busy, onClose, onSave }: {
  offer: PackingOffer | null;
  busy: boolean;
  onClose: () => void;
  onSave: (fields: PackingOfferInput) => void;
}) {
  const [name, setName] = useState(offer?.name ?? '');
  const [details, setDetails] = useState(offer?.details ?? '');

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <Box component="form" onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        onSave({ name, details });
      }}>
        <DialogTitle>{offer ? 'Mitbringsel bearbeiten' : 'Mitbringsel eintragen'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField autoFocus required label="Was bringst du mit?" value={name} onChange={event => setName(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 150 } }} />
            <TextField label="Menge oder Details (optional)" value={details} onChange={event => setDetails(event.target.value)}
              placeholder="z. B. 2 Kisten" slotProps={{ htmlInput: { maxLength: 200 } }} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={busy}>Abbrechen</Button>
          <Button type="submit" variant="contained" disabled={busy || !name.trim()}>Speichern</Button>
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
  const [offerEditor, setOfferEditor] = useState<{ offer: PackingOffer | null } | null>(null);
  const [offerToRemove, setOfferToRemove] = useState<PackingOffer | null>(null);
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
      const requests: Promise<unknown>[] = [];
      if (data.canAttach) {
        requests.push(api.get<PackingTemplate[]>('/packing/templates', { signal }).then(response => {
          setTemplates(response.data.filter(template => template.name !== data.standardName));
        }));
      }
      if (data.canManage && data.name) {
        requests.push(api.get<InventoryItem[]>('/packing/inventory', { signal }).then(response => {
          setInventory(response.data);
        }));
      }
      await Promise.all(requests);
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
      await load();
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

  async function saveOffer(fields: PackingOfferInput) {
    if (!offerEditor) return;
    setBusy(true);
    try {
      const { data } = offerEditor.offer
        ? await api.put<EventPackingList>(`${url}/offers/${offerEditor.offer.id}`, fields)
        : await api.post<EventPackingList>(`${url}/offers`, fields);
      setList(data);
      setOfferEditor(null);
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function removeOffer(offer: PackingOffer) {
    setOfferToRemove(null);
    setBusy(true);
    try {
      const { data } = await api.delete<EventPackingList>(`${url}/offers/${offer.id}`);
      setList(data);
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const editingItem = editor && list && [...list.standardItems, ...list.items].find(item => item.id === editor.itemId);

  function renderItems(items: EventPackingItem[]) {
    const shared = items.filter(item => item.shared);
    const personal = items.filter(item => !item.shared);
    return (
      <>
        {shared.length > 0 && (
          <Stack spacing={2} sx={{ my: 3 }}>
            <Typography variant="h6" component="h3">Gemeinsames Material</Typography>
            {shared.map(item => {
              const packed = item.contributions.reduce((sum, entry) => sum + entry.packedQuantity, 0);
              const pledged = item.contributions.reduce((sum, entry) => sum + entry.quantity, 0);
              const myOwn = item.contributions.some(entry => entry.mine && !entry.fromInventory);
              const myInventory = item.contributions.some(entry => entry.mine && entry.fromInventory);
              return (
                <Card key={item.id} variant="outlined">
                  <CardContent>
                    <Stack spacing={1}>
                      <Typography variant="h6" component="h4" sx={{ overflowWrap: 'anywhere' }}>{item.name}</Typography>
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
            <Typography variant="h6" component="h3">Meine Packliste</Typography>
            {personal.map(item => (
              <FormControlLabel key={item.id} label={`${item.quantity} × ${item.name}`}
                control={<Checkbox checked={item.checked} disabled={busy || loading} onChange={(event) => {
                  const quantity = event.target.checked ? item.quantity : 0;
                  void saveCheck(item, { quantity, packedQuantity: quantity, fromInventory: false });
                }} />} />
            ))}
          </Stack>
        )}
      </>
    );
  }

  return (
    <Container maxWidth="md" sx={{ py: { xs: 3, md: 5 } }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 2 }}>
        <Button component={Link} to="/events" startIcon={<ArrowBackIcon />}>Events</Button>
        <Button onClick={() => void load()} disabled={loading || busy} startIcon={<RefreshIcon />}>Aktualisieren</Button>
      </Stack>
      <Typography variant="h4" component="h1" gutterBottom sx={{ overflowWrap: 'anywhere' }}>
        Packliste{list?.eventTitle ? ` · ${list.eventTitle}` : ''}
      </Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {loading && !list && <CircularProgress aria-label="Laden" />}
      {list && (
        <Stack spacing={4} sx={{ mt: 3 }}>
          <Stack component="section" aria-labelledby="standard-packing" spacing={2}>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="h5" component="h2" id="standard-packing">Standard-Packliste</Typography>
              <Button component={Link}
                to={`/inventar?bereich=vorlagen&eventname=${encodeURIComponent(list.eventTitle ?? '')}`} size="small">
                {list.standardName ? 'Vorlagen verwalten' : 'Vorlage anlegen'}
              </Button>
            </Stack>
            {list.standardName ? renderItems(list.standardItems) : (
              <Typography color="text.secondary">Für diesen Eventnamen gibt es noch keine Vorlage.</Typography>
            )}
          </Stack>

          <Stack component="section" aria-labelledby="event-packing" spacing={2}>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="h5" component="h2" id="event-packing">Mitbringsel für dieses Event</Typography>
              <Button variant="contained" startIcon={<AddIcon />} disabled={busy || loading}
                onClick={() => setOfferEditor({ offer: null })}>
                Mitbringsel eintragen
              </Button>
            </Stack>
            {list.offers.length === 0 && (
              <Typography color="text.secondary">Für dieses Event hat noch niemand etwas eingetragen.</Typography>
            )}
            {list.offers.map(offer => (
              <Card key={offer.id} variant="outlined">
                <CardContent>
                  <Stack spacing={1} direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between' }}>
                    <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                      <Typography variant="h6" component="h3">{offer.name}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {offer.mine ? `Du (${offer.member})` : offer.member}{offer.details && ` · ${offer.details}`}
                      </Typography>
                    </Box>
                    {offer.mine && (
                      <Stack direction="row" spacing={1} sx={{ alignSelf: 'flex-start' }}>
                        <Button size="small" disabled={busy || loading} onClick={() => setOfferEditor({ offer })}>
                          Bearbeiten
                        </Button>
                        <Button size="small" color="error" disabled={busy || loading} onClick={() => setOfferToRemove(offer)}>
                          Entfernen
                        </Button>
                      </Stack>
                    )}
                  </Stack>
                </CardContent>
              </Card>
            ))}

            {list.name && (
              <>
                <Typography variant="h6" component="h3">{list.name}</Typography>
                {list.canManage && (
                  <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                    <Button variant="outlined" size="small" startIcon={<EditOutlinedIcon />} disabled={busy || loading}
                      onClick={() => setListEditorOpen(true)}>
                      Zusatzliste bearbeiten
                    </Button>
                    <Button variant="outlined" size="small" color="error" startIcon={<LinkOffIcon />} disabled={busy || loading}
                      onClick={() => setConfirmDetach(true)}>
                      Zusatzliste entfernen
                    </Button>
                  </Stack>
                )}
                {renderItems(list.items)}
              </>
            )}
            {list.canAttach && templates.length > 0 && (
              <Stack component="form" onSubmit={attach} spacing={1} direction={{ xs: 'column', sm: 'row' }}>
                <TextField select required size="small" label="Zusätzliche Vorlage" value={templateId}
                  sx={{ minWidth: 220 }} onChange={event => setTemplateId(Number(event.target.value))}>
                  {templates.map(template => <MenuItem key={template.id} value={template.id}>{template.name}</MenuItem>)}
                </TextField>
                <Button type="submit" disabled={busy || loading || !templateId} sx={{ alignSelf: 'flex-start' }}>
                  Als Zusatzliste kopieren
                </Button>
              </Stack>
            )}
          </Stack>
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
          notice="Änderungen gelten nur für dieses Event. Entfernte Gegenstände verlieren ihre Zusagen und Haken."
          onClose={() => setListEditorOpen(false)}
          onSave={fields => void saveList(fields)}
        />
      )}
      <ConfirmDialog
        open={confirmDetach}
        title="Zusatzliste entfernen?"
        message="Alle Zusagen und Haken dieser Zusatzliste gehen verloren."
        confirmLabel="Zusatzliste entfernen"
        onConfirm={() => void detachList()}
        onCancel={() => setConfirmDetach(false)}
      />
      {offerEditor && (
        <OfferForm offer={offerEditor.offer} busy={busy} onClose={() => setOfferEditor(null)}
          onSave={fields => void saveOffer(fields)} />
      )}
      <ConfirmDialog
        open={Boolean(offerToRemove)}
        title="Mitbringsel entfernen?"
        message={offerToRemove?.name}
        onConfirm={() => { if (offerToRemove) void removeOffer(offerToRemove); }}
        onCancel={() => setOfferToRemove(null)}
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
