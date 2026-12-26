import { useState, use } from 'react';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import type { CollectiveOrder, OrderItem } from '../../types';

// Mui
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Link from '@mui/material/Link';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

// Eigene
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../utils/AlertsManager';
import ConfirmDialog from '../utils/ConfirmDialog';
import useDiscardGuard from '../../hooks/useDiscardGuard';
import OrderItemsEditor from './OrderItemsEditor';
import OrderItemList from './OrderItemList';
import OrderShoppingList from './OrderShoppingList';
import ForOtherDialog from './ForOtherDialog';
import { dialogPaper } from './dialogPaper';
import OrderAddItemsDialog from './OrderAddItemsDialog';
import { OrderHandout, OrderPayments } from './OrderMembers';
import OrderStatusBar from './OrderStatusBar';
import OrderDeliveredDialog, { type DeliveredChange } from './OrderDeliveredDialog';
import OrderOrderedDialog, { type OrderedChange } from './OrderOrderedDialog';
import { safePollLink } from '../../helper/pollForm';
import {
  formatCents, handoutStatus, MAX_ORDER_ITEMS, memberSummaries, orderFromServer, orderTotals,
  isHandedOut, PAYMENT_LABEL, resetsPayments, seenEntries, toOrderPayload, validateOrder,
} from '../../helper/orderForm';
import { formatDate } from '../../helper/dateFormat';

const isoDay = (iso: string) => formatDate(iso) || iso;

interface OrderWidgetProps {
  order: CollectiveOrder;
  /** The server's new state after a change. */
  onChange: (order: CollectiveOrder) => void;
  onDeleted: () => void;
}

type OrderTab = 'items' | 'list' | 'payments' | 'handout';

/**
 * A collective order in a forum post: members put themselves down for items with a quantity;
 * "Bestellliste" sums up what to order, "Zahlungen" shows who owes what and "Ausgabe" (once
 * something is delivered) who already got their items. The organizer edits the order, closes it,
 * enters orders for others, marks payments, marks the whole order as ordered at the shop (with
 * the day and an optional tracking link) and as delivered above the tabs, and hands the items out
 * per member. Members confirm delivered items themselves.
 */
export default function OrderWidget({ order, onChange, onDeleted }: OrderWidgetProps) {
  const { auth } = useAuth();
  const alerts = use(AlertsContext);

  const [tab, setTab] = useState<OrderTab>('items');
  const [busy, setBusy] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState(() => orderFromServer(order));
  const [forOtherOpen, setForOtherOpen] = useState(false);
  const [addItemsOpen, setAddItemsOpen] = useState(false);
  const [statusDialog, setStatusDialog] = useState<'ordered' | 'delivered' | null>(null);
  /** Taking back a mark that others depend on, until the organizer confirms it. */
  const [takeBack, setTakeBack] = useState<{ title: string; message: string; run: () => void } | null>(null);
  const [requestCloseEdit, confirmCloseEdit] = useDiscardGuard(editOpen, editForm, () => setEditOpen(false));
  const isPhone = useMediaQuery(useTheme().breakpoints.down('sm'));

  const members = memberSummaries(order);
  const totals = orderTotals(order);
  const me = members.find((m) => m.userId === auth.userId) ?? null;
  const myHandout = me ? handoutStatus(order, me.userId) : null;
  const allReceived = myHandout !== null && myHandout.received === myHandout.delivered;
  const link = safePollLink(order.link);
  const paidMembers = members.filter((m) => m.status === 'PAID').length;
  const anyDelivered = members.some((m) => handoutStatus(order, m.userId).delivered > 0);
  const handedOutMembers = members.filter((m) => isHandedOut(handoutStatus(order, m.userId))).length;
  // The tab goes away when the delivery is taken back.
  const activeTab = tab === 'handout' && !anyDelivered ? 'items' : tab;

  const showError = (error: unknown) => alerts.current?.showAlert('error', extractErrorMessage(error));

  /** Runs a change that answers with the new order. */
  const run = async (request: () => Promise<{ data: CollectiveOrder }>, success?: string) => {
    setBusy(true);
    try {
      const { data } = await request();
      onChange(data);
      if (success) alerts.current?.showAlert('success', success);
      return true;
    } catch (error) {
      showError(error);
      // Closed, ordered or changed by someone else since it was loaded: show the current state.
      if (getErrorStatus(error) === 409 || getErrorStatus(error) === 404) await reload();
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** Loads the current state of this order, e.g. before editing it; null when that fails. */
  const reload = async () => {
    try {
      const { data } = await api.get<CollectiveOrder[]>('/forum/order', { params: { post: order.postId } });
      const current = data.find((o) => o.id === order.id);
      if (!current) {
        alerts.current?.showAlert('error', 'Diese Sammelbestellung gibt es nicht mehr.');
        onDeleted();
        return null;
      }
      onChange(current);
      return current;
    } catch (error) {
      showError(error);
      return null;
    }
  };

  const setQuantity = (item: OrderItem, quantity: number, userId?: number) => {
    // A new quantity makes a paid entry open again and resets who got it.
    const entry = item.entries.find((e) => e.userId === (userId ?? auth.userId));
    const changed = quantity > 0 && entry !== undefined && entry.quantity !== quantity;
    const resets = [
      changed && entry.paid && 'Die Zahlung ist wieder offen.',
      changed && (entry.handedOut || entry.received) && 'Ausgabe und Erhalt sind zurückgesetzt.',
    ].filter(Boolean);
    return run(() => api.put<CollectiveOrder>('/forum/order/entry', { itemId: item.id, quantity, userId }, { params: { order: order.id } }),
      resets.length > 0 ? ['Menge geändert.', ...resets].join(' ') : undefined);
  };

  const addItems = (items: Array<{ name: string; price: number | null; link: string | null }>) =>
    run(() => api.post<CollectiveOrder>('/forum/order/items', { items }, { params: { order: order.id } }),
      items.length === 1 ? 'Artikel hinzugefügt' : `${items.length} Artikel hinzugefügt`);

  const removeItem = (item: OrderItem) =>
    run(() => api.delete<CollectiveOrder>('/forum/order/item', { params: { order: order.id, item: item.id } }),
      `„${item.name}“ entfernt`);

  const setOrdered = (change: OrderedChange) =>
    run(() => api.put<CollectiveOrder>('/forum/order/ordered', change, { params: { order: order.id } }),
      change.ordered ? 'Als bestellt markiert' : 'Markierung entfernt');

  const setPaid = (userId: number, paid: boolean) =>
    run(() => api.put<CollectiveOrder>('/forum/order/paid',
      { userId, paid, seen: seenEntries(order, userId) }, { params: { order: order.id } }));

  const setDelivered = (change: DeliveredChange) =>
    run(() => api.put<CollectiveOrder>('/forum/order/delivered', change, { params: { order: order.id } }),
      change.delivered ? 'Als geliefert markiert' : 'Markierung entfernt');

  const saveOrdered = async (change: OrderedChange) => {
    if (await setOrdered(change)) setStatusDialog(null);
  };

  const saveDelivered = async (change: DeliveredChange) => {
    if (await setDelivered(change)) setStatusDialog(null);
  };

  /** The organizer marks a member's delivered items as handed out, or takes that back. */
  const setHandout = (userId: number, handedOut: boolean) =>
    run(() => api.put<CollectiveOrder>('/forum/order/handout', { userId, handedOut }, { params: { order: order.id } }),
      handedOut ? 'Als ausgegeben markiert' : 'Ausgabe zurückgenommen');

  /** The viewer confirms having received their delivered items, or takes that back. */
  const setReceived = (received: boolean) =>
    run(() => api.put<CollectiveOrder>('/forum/order/received', { received }, { params: { order: order.id } }),
      received ? 'Als erhalten markiert' : 'Erhalt zurückgenommen');

  /** Edits the current state, not the one from when the page was loaded. */
  const handleEdit = async () => {
    setBusy(true);
    const current = await reload();
    setBusy(false);
    if (!current) return;
    setEditForm(orderFromServer(current));
    setEditOpen(true);
  };

  const handleClose = () => run(() => api.post<CollectiveOrder>('/forum/order/close', null, { params: { order: order.id } }),
    'Sammelbestellung geschlossen');
  const handleReopen = () => run(() => api.post<CollectiveOrder>('/forum/order/reopen', null, { params: { order: order.id } }),
    'Sammelbestellung wieder geöffnet');

  const handleDelete = async () => {
    setConfirmDelete(false);
    try {
      await api.delete('/forum/order/delete', { params: { order: order.id } });
      alerts.current?.showAlert('success', 'Sammelbestellung gelöscht');
      onDeleted();
    } catch (error) {
      showError(error);
    }
  };

  const handleSaveEdit = async () => {
    const validationError = validateOrder(editForm, editForm.closingDate !== (order.closingDate ?? null));
    if (validationError) {
      alerts.current?.showAlert('warning', validationError);
      return;
    }
    const saved = await run(
      () => api.post<CollectiveOrder>('/forum/order/update', toOrderPayload(editForm), { params: { order: order.id } }),
      resetsPayments(order, editForm)
        ? 'Sammelbestellung gespeichert. Zahlungen für Artikel mit neuem Preis sind wieder offen.'
        : 'Sammelbestellung gespeichert',
    );
    if (saved) setEditOpen(false);
  };

  return (
    <>
      <Card sx={{ border: '1px solid rgba(255, 152, 0, 0.25)', bgcolor: 'background.paper' }}>
        <CardContent sx={{ p: { xs: 2, sm: 3 }, '&:last-child': { pb: { xs: 2, sm: 3 } } }}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start', justifyContent: 'space-between', mb: 1 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
              <ShoppingCartIcon color="primary" />
              <Typography variant="h6" sx={{ fontWeight: 'bold', overflowWrap: 'anywhere' }}>
                Sammelbestellung: {order.title}
              </Typography>
            </Stack>
            {order.canManage && (
              <IconButton aria-label="Aktionen der Sammelbestellung" size="small" onClick={(e) => setMenuAnchor(e.currentTarget)}>
                <MoreVertIcon fontSize="small" />
              </IconButton>
            )}
          </Stack>

          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center', mb: 1.5 }}>
            {order.creatorName && (
              <Typography variant="caption" color="text.secondary">Organisiert von {order.creatorName}</Typography>
            )}
            {order.closed ? (
              <Chip size="small" icon={<LockIcon />} label="Bestellung geschlossen" variant="outlined" />
            ) : order.closingDate && (
              <Chip size="small" variant="outlined" label={`Eintragen bis ${isoDay(order.closingDate)}`} />
            )}
          </Stack>

          {order.description && (
            <Typography variant="body2" sx={{ whiteSpace: 'pre-line', mb: 1.5, overflowWrap: 'anywhere' }}>
              {order.description}
            </Typography>
          )}
          {link && (
            <Link
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mb: 1.5, maxWidth: '100%', overflowWrap: 'anywhere' }}
            >
              <OpenInNewIcon sx={{ fontSize: '1rem', flexShrink: 0 }} />
              {link}
            </Link>
          )}

          <OrderStatusBar
            order={order}
            busy={busy}
            onEditOrdered={() => setStatusDialog('ordered')}
            onEditDelivered={() => setStatusDialog('delivered')}
          />

          <Tabs value={activeTab} onChange={(_, value: OrderTab) => setTab(value)} variant="scrollable" allowScrollButtonsMobile
            sx={{ borderBottom: 1, borderColor: 'divider', mb: 1 }}>
            <Tab value="items" label="Artikel" />
            <Tab value="list" label={`Bestellliste (${totals.pieces})`} />
            <Tab value="payments" label={`Zahlungen (${paidMembers}/${members.length})`} />
            {anyDelivered && <Tab value="handout" label={`Ausgabe (${handedOutMembers}/${members.length})`} />}
          </Tabs>

          {activeTab === 'items' && (
            <>
              <OrderItemList order={order} userId={auth.userId} busy={busy} onQuantity={setQuantity} onRemove={removeItem} />
              <Divider sx={{ mb: 1.5 }} />
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="body2" color="text.secondary">
                  {me
                    ? <>Deine Bestellung: {me.pieces} Stück{me.total > 0 ? ` · ${formatCents(me.total)}` : ''} · {PAYMENT_LABEL[me.status]}{myHandout?.label ? ` · ${myHandout.label}` : ''}</>
                    : order.canJoin ? 'Trag dich mit + bei den Artikeln ein, die du haben möchtest.' : 'Du hast nichts bestellt.'}
                </Typography>
                <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
                  {myHandout && myHandout.delivered > 0 && (
                    <Button
                      size="small"
                      color={allReceived ? 'inherit' : 'success'}
                      startIcon={<CheckCircleIcon />}
                      disabled={busy}
                      onClick={() => setReceived(!allReceived)}
                    >
                      {allReceived ? 'Erhalt zurücknehmen' : 'Als erhalten markieren'}
                    </Button>
                  )}
                  {order.canAddItems && order.items.length < MAX_ORDER_ITEMS && (
                    <Button size="small" startIcon={<PlaylistAddIcon />} onClick={() => setAddItemsOpen(true)}>
                      Artikel hinzufügen
                    </Button>
                  )}
                  {order.canManage && (
                    <Button size="small" startIcon={<PersonAddIcon />} onClick={() => setForOtherOpen(true)}>
                      Für Mitglied eintragen
                    </Button>
                  )}
                </Stack>
              </Stack>
            </>
          )}
          {activeTab === 'list' && <OrderShoppingList order={order} totals={totals} memberCount={members.length} />}
          {activeTab === 'payments' && (
            <OrderPayments order={order} members={members} userId={auth.userId} busy={busy} totals={totals} onPaid={setPaid} />
          )}
          {activeTab === 'handout' && (
            <OrderHandout order={order} members={members} userId={auth.userId} busy={busy} onHandout={setHandout} />
          )}
        </CardContent>
      </Card>

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
        slotProps={{ paper: { sx: { bgcolor: 'background.paper', backgroundImage: 'none', border: '1px solid rgba(255,255,255,0.08)' } } }}
      >
        <MenuItem disabled={busy} onClick={() => { setMenuAnchor(null); handleEdit(); }}>
          <EditIcon fontSize="small" sx={{ mr: 1 }} /> Bearbeiten
        </MenuItem>
        {order.closed ? (
          <MenuItem disabled={busy} onClick={() => { setMenuAnchor(null); handleReopen(); }}>
            <LockOpenIcon fontSize="small" sx={{ mr: 1 }} /> Wieder öffnen
          </MenuItem>
        ) : (
          <MenuItem disabled={busy} onClick={() => { setMenuAnchor(null); handleClose(); }}>
            <LockIcon fontSize="small" sx={{ mr: 1 }} /> Bestellung schließen
          </MenuItem>
        )}
        <MenuItem onClick={() => { setMenuAnchor(null); setConfirmDelete(true); }} sx={{ color: 'error.main' }}>
          <DeleteIcon fontSize="small" sx={{ mr: 1 }} /> Löschen
        </MenuItem>
      </Menu>

      <ConfirmDialog
        open={confirmDelete}
        title="Sammelbestellung löschen?"
        message="Alle Einträge und Zahlungsvermerke gehen dabei verloren."
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />

      {confirmCloseEdit}
      <Dialog open={editOpen} onClose={requestCloseEdit} maxWidth="sm" fullWidth fullScreen={isPhone} slotProps={dialogPaper}>
        <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>Sammelbestellung bearbeiten</DialogTitle>
        <DialogContent dividers sx={{ px: { xs: 2, sm: 3 } }}>
          <OrderItemsEditor value={editForm} onChange={setEditForm} autoFocus />
        </DialogContent>
        <DialogActions sx={{ p: 2.5 }}>
          <Button onClick={requestCloseEdit} color="inherit">Abbrechen</Button>
          <Button onClick={handleSaveEdit} variant="contained" disabled={busy}>
            {busy ? 'Wird gespeichert...' : 'Speichern'}
          </Button>
        </DialogActions>
      </Dialog>

      {addItemsOpen && (
        <OrderAddItemsDialog
          order={order}
          busy={busy}
          onCancel={() => setAddItemsOpen(false)}
          onInvalid={(message) => alerts.current?.showAlert('warning', message)}
          onSave={async (items) => {
            if (await addItems(items)) setAddItemsOpen(false);
          }}
        />
      )}

      {statusDialog === 'ordered' && (
        <OrderOrderedDialog
          order={order}
          busy={busy}
          onCancel={() => setStatusDialog(null)}
          onInvalid={(message) => alerts.current?.showAlert('warning', message)}
          onSave={(change) => {
            const lost = !change.ordered && order.items.some((item) => change.itemIds.includes(item.id) && item.deliveredOn);
            if (!lost) {
              void saveOrdered(change);
              return;
            }
            setTakeBack({
              title: 'Bestellung zurücknehmen?',
              message: 'Ein Teil der Artikel ist schon geliefert. Lieferdatum, Ausgabe und Empfangsbestätigungen dieser Artikel gehen dabei verloren.',
              run: () => { void saveOrdered(change); },
            });
          }}
        />
      )}

      {statusDialog === 'delivered' && (
        <OrderDeliveredDialog
          order={order}
          busy={busy}
          onCancel={() => setStatusDialog(null)}
          onInvalid={(message) => alerts.current?.showAlert('warning', message)}
          onSave={(change) => {
            const lost = !change.delivered && order.items.some((item) => change.itemIds.includes(item.id)
              && item.entries.some((entry) => entry.handedOut || entry.received));
            if (!lost) {
              void saveDelivered(change);
              return;
            }
            setTakeBack({
              title: 'Lieferung zurücknehmen?',
              message: 'Ausgabe und Empfangsbestätigungen dieser Artikel gehen dabei verloren.',
              run: () => { void saveDelivered(change); },
            });
          }}
        />
      )}

      <ConfirmDialog
        open={takeBack !== null}
        title={takeBack?.title}
        message={takeBack?.message}
        confirmLabel="Zurücknehmen"
        onConfirm={() => { takeBack?.run(); setTakeBack(null); }}
        onCancel={() => setTakeBack(null)}
      />

      {forOtherOpen && (
        <ForOtherDialog
          order={order}
          busy={busy}
          onCancel={() => setForOtherOpen(false)}
          onSave={async (item, quantity, userId) => {
            if (await setQuantity(item, quantity, userId)) setForOtherOpen(false);
          }}
        />
      )}
    </>
  );
}
