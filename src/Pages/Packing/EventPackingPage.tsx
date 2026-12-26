import { use, useCallback, useEffect, useState, type FormEvent } from 'react';
import { Alert, Box, Button, CircularProgress, Container, Dialog, DialogActions, DialogContent, DialogTitle, Link as MuiLink, ListSubheader, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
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
import type { AttachedPackingList, EventPackingItem, EventPackingList, InventoryItem, PackingCheck, PackingOffer, PackingListFields, PackingOfferInput, PackingTemplate } from '../../helper/packing';
import { losesPledges, TemplateForm } from './PackingForms';
import { packingMatches } from '../../helper/packing';
import PackingItemTable from './PackingItemTable';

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
  const [category, setCategory] = useState(offer?.category ?? '');

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <Box component="form" onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        onSave({ name, details, category });
      }}>
        <DialogTitle>{offer ? 'Mitbringsel bearbeiten' : 'Mitbringsel eintragen'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <TextField autoFocus required label="Was bringst du mit?" value={name} onChange={event => setName(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 150 } }} />
            <TextField label="Kategorie" value={category} onChange={event => setCategory(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 100 } }} />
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
  const [assemblies, setAssemblies] = useState<PackingTemplate[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [templateId, setTemplateId] = useState<number | ''>('');
  const [listEditor, setListEditor] = useState<AttachedPackingList | null>(null);
  const [listToDetach, setListToDetach] = useState<AttachedPackingList | null>(null);
  const [editor, setEditor] = useState<ContributionEditor | null>(null);
  const [offerEditor, setOfferEditor] = useState<{ offer: PackingOffer | null } | null>(null);
  const [offerToRemove, setOfferToRemove] = useState<PackingOffer | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [expandedItem, setExpandedItem] = useState<number | null>(null);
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
          setTemplates(response.data);
        }));
      }
      // Sets can be attached as a whole and inserted while editing an attached list.
      if (data.canAttach || (data.canManage && data.lists.length > 0)) {
        requests.push(api.get<PackingTemplate[]>('/packing/assemblies', { signal }).then(response => {
          setAssemblies(response.data);
        }));
      }
      if (data.canManage && data.lists.length > 0) {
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

  /** Runs a change with the buttons disabled and reports its failure. */
  async function mutate(change: () => Promise<void>, reloadOnConflict = false) {
    setBusy(true);
    try {
      await change();
    } catch (err) {
      alerts.current?.showAlert('error', extractErrorMessage(err));
      if (reloadOnConflict && getErrorStatus(err) === 409) await load();
    } finally {
      setBusy(false);
    }
  }

  async function attach(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!templateId) return;
    await mutate(async () => {
      const { data } = await api.post<EventPackingList>(url, { templateId });
      setList(data);
      setTemplateId('');
      await load();
    }, true);
  }

  async function saveList(listId: number, fields: PackingListFields) {
    setBusy(true);
    try {
      const { data } = await api.put<EventPackingList>(`${url}/lists/${listId}`, fields);
      setList(data);
      setListEditor(null);
    } catch (err) {
      if (!losesPledges(err)) {
        alerts.current?.showAlert('error', extractErrorMessage(err));
        // The form keeps its input; opened again it starts from the current list.
        if (getErrorStatus(err) === 409) {
          await api.get<EventPackingList>(url).then(({ data }) => setList(data)).catch(() => {});
        }
      }
      throw err;
    } finally {
      setBusy(false);
    }
  }

  async function detachList(attached: AttachedPackingList) {
    setListToDetach(null);
    await mutate(async () => {
      await api.delete(`${url}/lists/${attached.id}`);
      await load();
    });
  }

  async function saveCheck(item: EventPackingItem, check: PackingCheck) {
    await mutate(async () => {
      const { data } = await api.put<EventPackingList>(`${url}/items/${item.id}`, check);
      setList(data);
      setEditor(null);
    }, true);
  }

  async function saveOffer(fields: PackingOfferInput) {
    if (!offerEditor) return;
    await mutate(async () => {
      const { data } = offerEditor.offer
        ? await api.put<EventPackingList>(`${url}/offers/${offerEditor.offer.id}`, fields)
        : await api.post<EventPackingList>(`${url}/offers`, fields);
      setList(data);
      setOfferEditor(null);
    });
  }

  async function removeOffer(offer: PackingOffer) {
    setOfferToRemove(null);
    await mutate(async () => {
      const { data } = await api.delete<EventPackingList>(`${url}/offers/${offer.id}`);
      setList(data);
    });
  }

  const editingItem = editor && list
    && [...list.standardItems, ...list.lists.flatMap(attached => attached.items)].find(item => item.id === editor.itemId);

  // Everything that can still be attached: any template or set, whatever its name, except the
  // automatic standard list and lists already on this event.
  const attachedNames = new Set(list?.lists.map(attached => attached.name.trim().toLocaleLowerCase('de-DE')) ?? []);
  const available = (options: PackingTemplate[], standard: boolean) => options.filter(option => {
    const name = option.name.trim().toLocaleLowerCase('de-DE');
    return !attachedNames.has(name)
      && !(standard && list?.standardName && name === list.standardName.trim().toLocaleLowerCase('de-DE'));
  });
  const attachableTemplates = available(templates, true);
  const attachableSets = available(assemblies, false);

  const offers = list?.offers.filter(offer => packingMatches(query, offer.name, offer.category, offer.member, offer.details)) ?? [];

  return (
    <Container maxWidth="lg" sx={{ py: { xs: 2, md: 4 } }}>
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
        <Stack spacing={2.5} sx={{ mt: 2 }}>
          <TextField fullWidth size="small" label="Packliste durchsuchen" value={query} onChange={event => setQuery(event.target.value)} />
          <Stack component="section" aria-labelledby="standard-packing" spacing={2}>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="h5" component="h2" id="standard-packing">Standard-Packliste</Typography>
              <Button component={Link}
                to={`/inventar?bereich=vorlagen&eventname=${encodeURIComponent(list.eventTitle ?? '')}`} size="small">
                {list.standardName ? 'Vorlagen verwalten' : 'Vorlage anlegen'}
              </Button>
            </Stack>
            {list.standardName ? (
              <PackingItemTable items={list.standardItems} label={'Standard-Packliste'} query={query} disabled={busy || loading}
                expandedItem={expandedItem} onExpand={setExpandedItem}
                onCheck={(item, check) => void saveCheck(item, check)}
                onContribute={(itemId, fromInventory) => setEditor({ itemId, fromInventory })} />
            ) : (
              <Typography color="text.secondary">
                Für diesen Eventnamen gibt es noch keine Vorlage. Eine Vorlage mit dem Namen des Events gilt automatisch;
                andere Listen kannst du unter „Weitere Packlisten“ hinzufügen.
              </Typography>
            )}
          </Stack>

          <Stack component="section" aria-labelledby="attached-packing" spacing={2}>
            <Typography variant="h5" component="h2" id="attached-packing">Weitere Packlisten</Typography>
            {list.lists.length === 0 && (
              <Typography variant="body2" color="text.secondary">
                {list.canAttach
                  ? 'Du kannst jede Vorlage und jedes Materialset an dieses Event hängen – auch wenn der Name nicht zum Event passt.'
                  : 'Für dieses Event wurden keine weiteren Packlisten hinzugefügt. Das können der Event-Ersteller und Moderatoren.'}
              </Typography>
            )}
            {list.lists.map(attached => (
              <Stack key={attached.id} spacing={1}>
                <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center', justifyContent: 'space-between' }}>
                  <Typography variant="h6" component="h3" sx={{ overflowWrap: 'anywhere' }}>
                    {attached.name}
                    {attached.assembly && (
                      <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>Materialset</Typography>
                    )}
                  </Typography>
                  {list.canManage && (
                    <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                      <Button variant="outlined" size="small" startIcon={<EditOutlinedIcon />} disabled={busy || loading}
                        onClick={() => setListEditor(attached)}>
                        Bearbeiten
                      </Button>
                      <Button variant="outlined" size="small" color="error" startIcon={<LinkOffIcon />} disabled={busy || loading}
                        onClick={() => setListToDetach(attached)}>
                        Entfernen
                      </Button>
                    </Stack>
                  )}
                </Stack>
                <PackingItemTable items={attached.items} label={attached.name} query={query} disabled={busy || loading}
                expandedItem={expandedItem} onExpand={setExpandedItem}
                onCheck={(item, check) => void saveCheck(item, check)}
                onContribute={(itemId, fromInventory) => setEditor({ itemId, fromInventory })} />
              </Stack>
            ))}
            {list.canAttach && (attachableTemplates.length > 0 || attachableSets.length > 0) && (
              <Stack component="form" onSubmit={attach} spacing={1} direction={{ xs: 'column', sm: 'row' }}
                sx={{ alignItems: { sm: 'flex-start' } }}>
                <TextField select required size="small" label="Packliste hinzufügen" value={templateId}
                  sx={{ minWidth: 260 }} onChange={event => setTemplateId(Number(event.target.value))}
                  helperText="Wird als Kopie angehängt und kann dann für dieses Event angepasst werden.">
                  {attachableTemplates.length > 0 && <ListSubheader>Vorlagen</ListSubheader>}
                  {attachableTemplates.map(template => <MenuItem key={template.id} value={template.id}>{template.name}</MenuItem>)}
                  {attachableSets.length > 0 && <ListSubheader>Materialsets</ListSubheader>}
                  {attachableSets.map(set => <MenuItem key={set.id} value={set.id}>{set.name}</MenuItem>)}
                </TextField>
                <Button type="submit" variant="contained" startIcon={<AddIcon />} disabled={busy || loading || !templateId}>
                  Hinzufügen
                </Button>
              </Stack>
            )}
            {list.canAttach && attachableTemplates.length === 0 && attachableSets.length === 0 && !loading && (
              <Typography variant="body2" color="text.secondary">
                Alle Vorlagen und Materialsets sind schon an dieses Event angehängt.{' '}
                <MuiLink component={Link} to="/inventar?bereich=vorlagen">Neue Vorlage anlegen</MuiLink>
              </Typography>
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
            {list.offers.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Für dieses Event hat noch niemand etwas eingetragen.</Typography>
            ) : (
              <TableContainer component={Paper} variant="outlined">
                <Table size="small" aria-label="Mitbringsel für dieses Event">
                  <TableHead sx={{ bgcolor: 'action.hover' }}>
                    <TableRow>
                      <TableCell>Mitbringsel</TableCell><TableCell>Kategorie</TableCell><TableCell>Von</TableCell>
                      <TableCell align="right">Aktionen</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {offers.map(offer => (
                      <TableRow key={offer.id} hover>
                        <TableCell component="th" scope="row">
                          {offer.name}
                          {offer.details && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {offer.details}
                          </Typography>}
                        </TableCell>
                        <TableCell>{offer.category || '—'}</TableCell>
                        <TableCell>{offer.mine ? 'Du' : offer.member}</TableCell>
                        <TableCell align="right">
                          {offer.mine && (
                            <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'flex-end' }}>
                              <Button size="small" disabled={busy || loading} onClick={() => setOfferEditor({ offer })}>
                                Bearbeiten
                              </Button>
                              <Button size="small" color="error" disabled={busy || loading} onClick={() => setOfferToRemove(offer)}>
                                Entfernen
                              </Button>
                            </Stack>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                    {offers.length === 0 && <TableRow><TableCell colSpan={4}>Keine passenden Mitbringsel.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

          </Stack>
        </Stack>
      )}

      {listEditor && (
        <TemplateForm
          template={{
            name: listEditor.name,
            category: listEditor.category,
            revision: listEditor.revision,
            items: listEditor.items.map(({ id, name, quantity, shared, inventoryId, category, materialSet }) => ({
              id, name, quantity, shared, inventoryId, category, materialSet,
            })),
          }}
          inventory={inventory}
          assemblies={assemblies}
          busy={busy}
          title="Packliste des Events bearbeiten"
          nameLabel="Name der Packliste"
          notice="Änderungen gelten nur für dieses Event. Entfernte Gegenstände verlieren ihre Zusagen und Haken."
          onClose={() => setListEditor(null)}
          onSave={fields => saveList(listEditor.id, fields)}
        />
      )}
      <ConfirmDialog
        open={Boolean(listToDetach)}
        title={`„${listToDetach?.name ?? ''}“ entfernen?`}
        message="Die Packliste wird von diesem Event entfernt. Alle Zusagen und Haken darauf gehen verloren. Die Vorlage selbst bleibt erhalten."
        confirmLabel="Entfernen"
        onConfirm={() => { if (listToDetach) void detachList(listToDetach); }}
        onCancel={() => setListToDetach(null)}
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
