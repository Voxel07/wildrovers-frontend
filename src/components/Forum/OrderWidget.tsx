import { useEffect, useMemo, useState, use } from 'react';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import type { CollectiveOrder, OrderItem } from '../../types';

// Mui
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import Divider from '@mui/material/Divider';
import Link from '@mui/material/Link';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import LinearProgress from '@mui/material/LinearProgress';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import Autocomplete from '@mui/material/Autocomplete';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import HandshakeIcon from '@mui/icons-material/Handshake';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

// Eigene
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../utils/AlertsManager';
import ConfirmDialog from '../utils/ConfirmDialog';
import useDiscardGuard from '../../hooks/useDiscardGuard';
import OrderItemsEditor from './OrderItemsEditor';
import OrderAddItemsDialog from './OrderAddItemsDialog';
import OrderDeliveredDialog, { type DeliveredChange } from './OrderDeliveredDialog';
import OrderOrderedDialog, { type OrderedChange } from './OrderOrderedDialog';
import { safePollLink } from '../../helper/pollForm';
import {
  formatCents, formatPrice, groupOrderItems, handoutStatus, type ItemGroup, MAX_ORDER_ITEMS, MAX_ORDER_QUANTITY, memberSummaries, orderFromServer, orderTotals,
  resetsPayments, seenEntries,
  shoppingListText, toOrderPayload, validateOrder, type PaymentStatus,
} from '../../helper/orderForm';
import { formatDate } from '../../helper/dateFormat';

const PAYMENT: Record<PaymentStatus, { label: string; color: 'success' | 'warning' | 'default' }> = {
  PAID: { label: 'Bezahlt', color: 'success' },
  PARTIAL: { label: 'Teilweise bezahlt', color: 'warning' },
  OPEN: { label: 'Offen', color: 'default' },
};

const dialogPaper = {
  paper: {
    sx: { bgcolor: 'background.paper', backgroundImage: 'none', border: '1px solid rgba(255,255,255,0.08)', borderRadius: { xs: 0, sm: 2 } },
  },
};

/** Entry of GET /user/members. */
interface Member {
  id: number;
  userName: string;
  role: string;
}

const isoDay = (iso: string) => formatDate(iso) || iso;

interface OrderWidgetProps {
  order: CollectiveOrder;
  /** The server's new state after a change. */
  onChange: (order: CollectiveOrder) => void;
  onDeleted: () => void;
}

/**
 * A collective order in a forum post: members put themselves down for items with a quantity;
 * "Zu bestellen" sums up what to order, "Zahlungen" shows who owes what. The organizer edits the
 * order, closes it, enters orders for others, marks payments, marks items as ordered at the shop
 * (with the day and an optional tracking link) and as delivered, and hands them out per member.
 * Members confirm delivered items themselves.
 */
export default function OrderWidget({ order, onChange, onDeleted }: OrderWidgetProps) {
  const { auth } = useAuth();
  const alerts = use(AlertsContext);

  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState(() => orderFromServer(order));
  const [forOtherOpen, setForOtherOpen] = useState(false);
  const [addItemsOpen, setAddItemsOpen] = useState(false);
  /** Items ticked in the "Als bestellt markieren" dialog; null while it is closed. */
  const [orderedDialogIds, setOrderedDialogIds] = useState<number[] | null>(null);
  /** Items ticked in the "Als geliefert markieren" dialog; null while it is closed. */
  const [deliveredDialogIds, setDeliveredDialogIds] = useState<number[] | null>(null);
  /** Taking back a mark that others depend on, until the organizer confirms it. */
  const [takeBack, setTakeBack] = useState<{ title: string; message: string; run: () => void } | null>(null);
  const [requestCloseEdit, confirmCloseEdit] = useDiscardGuard(editOpen, editForm, () => setEditOpen(false));
  const isPhone = useMediaQuery(useTheme().breakpoints.down('sm'));

  const members = useMemo(() => memberSummaries(order), [order]);
  const totals = useMemo(() => orderTotals(order), [order]);
  const groups = useMemo(() => groupOrderItems(order.items), [order.items]);
  const me = members.find((m) => m.userId === auth.userId) ?? null;
  const myHandout = me ? handoutStatus(order, me.userId) : null;
  const allReceived = myHandout !== null && myHandout.received === myHandout.delivered;
  const link = safePollLink(order.link);
  const hasPrices = order.items.some((item) => item.price != null);
  const paidMembers = members.filter((m) => m.status === 'PAID').length;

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

  const setPaid = async (userId: number, paid: boolean) => {
    setBusy(true);
    try {
      const { data } = await api.put<CollectiveOrder>('/forum/order/paid',
        { userId, paid, seen: seenEntries(order, userId) }, { params: { order: order.id } });
      onChange(data);
    } catch (error) {
      showError(error);
      // The order changed since it was loaded: show the new amount to check.
      if (getErrorStatus(error) === 409) await reload();
    } finally {
      setBusy(false);
    }
  };

  const setDelivered = (change: DeliveredChange) =>
    run(() => api.put<CollectiveOrder>('/forum/order/delivered', change, { params: { order: order.id } }),
      change.delivered ? 'Als geliefert markiert' : 'Markierung entfernt');

  const saveOrdered = async (change: OrderedChange) => {
    const saved = await setOrdered(change);
    if (saved) setOrderedDialogIds(null);
    return saved;
  };

  const saveDelivered = async (change: DeliveredChange) => {
    if (await setDelivered(change)) setDeliveredDialogIds(null);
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

  const handleCopyList = async () => {
    try {
      await navigator.clipboard.writeText(shoppingListText(order));
      alerts.current?.showAlert('success', 'Bestellliste kopiert');
    } catch {
      alerts.current?.showAlert('error', 'Kopieren nicht möglich');
    }
  };

  // ── Tab "Artikel": sign up ──

  const itemState = (item: OrderItem) => {
    const mine = item.entries.find((e) => e.userId === auth.userId);
    const myQuantity = mine?.quantity ?? 0;
    const lockedByPayment = Boolean(mine?.paid) && !order.canManage;
    const lockedByOrder = Boolean(item.orderedOn) && !order.canManage;
    const canChange = (order.canJoin || order.canManage) && !lockedByPayment && !lockedByOrder && !busy;
    // Members remove items they added while nobody else ordered them; the organizer uses "Bearbeiten".
    const canRemove = !order.canManage && order.canJoin && item.addedById === auth.userId && !item.orderedOn
      && item.entries.every((e) => e.userId === auth.userId) && order.items.length > 1;
    const lockHint = lockedByOrder
      ? 'Schon bestellt – für Änderungen wende dich an den Organisator'
      : lockedByPayment
        ? 'Schon bezahlt – für Änderungen wende dich an den Organisator'
        : !order.canJoin && !order.canManage ? 'Die Sammelbestellung ist geschlossen' : '';
    return { myQuantity, canChange, canRemove, lockHint };
  };

  /** − quantity + for the viewer's own entry, and × for a member's own item. */
  const renderStepper = (item: OrderItem) => {
    const { myQuantity, canChange, canRemove, lockHint } = itemState(item);
    return (
      <Tooltip title={lockHint}>
        <Stack direction="row" sx={{ alignItems: 'center', flexShrink: 0, justifyContent: 'flex-end' }}>
          {canRemove && (
            <Tooltip title="Von dir hinzugefügt – Artikel entfernen">
              <IconButton
                aria-label={`${item.name} entfernen`}
                size="small"
                disabled={busy}
                onClick={() => removeItem(item)}
                sx={{ mr: 0.5, color: 'text.disabled', '&:hover': { color: 'error.main' } }}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          <IconButton
            aria-label={`${item.name}: eins weniger`}
            size="small"
            disabled={!canChange || myQuantity === 0}
            onClick={() => setQuantity(item, myQuantity - 1)}
          >
            <RemoveIcon fontSize="small" />
          </IconButton>
          <Typography
            aria-label={`Deine Menge ${item.name}`}
            sx={{ minWidth: 28, textAlign: 'center', fontWeight: 'bold', color: myQuantity > 0 ? 'primary.main' : 'text.secondary' }}
          >
            {myQuantity}
          </Typography>
          <IconButton
            aria-label={`${item.name}: eins mehr`}
            size="small"
            color="primary"
            disabled={!canChange || myQuantity >= MAX_ORDER_QUANTITY}
            onClick={() => setQuantity(item, myQuantity + 1)}
          >
            <AddIcon fontSize="small" />
          </IconButton>
        </Stack>
      </Tooltip>
    );
  };

  /** Who ordered how many; the organizer can remove entries. */
  const renderEntries = (item: OrderItem, sx?: object) => (
    item.entries.length > 0 && (
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5, ...sx }}>
        {item.entries.map((entry) => (
          <Chip
            key={entry.id}
            size="small"
            variant={entry.userId === auth.userId ? 'filled' : 'outlined'}
            color={entry.paid ? 'success' : 'default'}
            icon={entry.paid ? <CheckCircleIcon /> : undefined}
            label={`${entry.userName} ×${entry.quantity}`}
            onDelete={order.canManage && !busy ? () => setQuantity(item, 0, entry.userId) : undefined}
          />
        ))}
      </Stack>
    )
  );

  const renderLink = (href: string, label: string, text?: string) => (
    <Link
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25, fontSize: '0.8125rem', whiteSpace: 'nowrap', verticalAlign: 'middle' }}
    >
      <OpenInNewIcon sx={{ fontSize: '1rem' }} />
      {text}
    </Link>
  );

  /** "Bestellt am 01.12.2026", the tracking link and "Geliefert am …"; the organizer clicks a mark to change it. */
  const renderOrdered = (item: Pick<OrderItem, 'id' | 'name' | 'orderedOn' | 'trackingLink' | 'deliveredOn'>, itemIds = [item.id]) => {
    if (!item.orderedOn) return null;
    const tracking = safePollLink(item.trackingLink ?? null);
    return (
      <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.75, verticalAlign: 'middle' }}>
        <Chip
          size="small"
          color="info"
          variant="outlined"
          icon={<LocalShippingIcon />}
          label={`Bestellt am ${isoDay(item.orderedOn)}`}
          onClick={order.canManage && !busy ? () => setOrderedDialogIds(itemIds) : undefined}
          sx={{ height: 22, '& .MuiChip-label': { px: 0.75 } }}
        />
        {tracking && renderLink(tracking, `Sendung von ${item.name} verfolgen`, 'Sendung verfolgen')}
        {item.deliveredOn ? (
          <Chip
            size="small"
            color="success"
            variant="outlined"
            icon={<Inventory2Icon />}
            label={`Geliefert am ${isoDay(item.deliveredOn)}`}
            onClick={order.canManage && !busy ? () => setDeliveredDialogIds(itemIds) : undefined}
            sx={{ height: 22, '& .MuiChip-label': { px: 0.75 } }}
          />
        ) : order.canManage && (
          <Chip
            size="small"
            variant="outlined"
            icon={<Inventory2Icon />}
            label="Als geliefert markieren"
            disabled={busy}
            onClick={() => setDeliveredDialogIds(itemIds)}
            sx={{ height: 22, '& .MuiChip-label': { px: 0.75 } }}
          />
        )}
      </Box>
    );
  };

  /** An item without size variants: name, price and who ordered it. */
  const renderItem = (item: OrderItem) => {
    const { myQuantity } = itemState(item);
    const itemLink = safePollLink(item.link ?? null);
    return (
      <Box key={item.id} sx={{ py: 1.5 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body1" sx={{ fontWeight: myQuantity > 0 ? 'bold' : 'normal', overflowWrap: 'anywhere' }}>
              {item.name}
              {itemLink && <> {renderLink(itemLink, `${item.name} im Shop öffnen`, 'Link')}</>}
            </Typography>
            <Typography variant="caption" color="text.secondary" component="div">
              {item.price != null ? `${formatPrice(item.price)} pro Stück · ` : ''}
              {item.quantity > 0 ? `${item.quantity}× bestellt` : 'Noch nicht bestellt'}
              {item.addedByName ? ` · von ${item.addedByName}` : ''}
            </Typography>
            {item.orderedOn && <Box sx={{ mt: 0.5 }}>{renderOrdered(item)}</Box>}
          </Box>
          {renderStepper(item)}
        </Stack>
        {renderEntries(item, { mt: 0.75 })}
      </Box>
    );
  };

  /**
   * Sizes of one product ("Hose S", "Hose M", …): a header with name, price and link, then one
   * line per size – a compact table on wider screens, a list on phones.
   */
  const renderGroup = (group: ItemGroup<OrderItem>) => {
    if (group.items.length === 1) return renderItem(group.items[0].item);
    const items = group.items.map(({ item }) => item);
    const samePrice = new Set(items.map((item) => item.price)).size === 1;
    const groupLink = items.map((item) => safePollLink(item.link ?? null)).find(Boolean) ?? null;
    const pieces = items.reduce((sum, item) => sum + item.quantity, 0);
    const addedBy = new Set(items.map((item) => item.addedByName ?? ''));
    const ownLink = (item: OrderItem) => {
      const itemLink = safePollLink(item.link ?? null);
      return itemLink && itemLink !== groupLink ? itemLink : null;
    };
    const priceText = (item: OrderItem) => (item.price != null ? formatPrice(item.price) : '–');
    // One mark for all sizes when they were ordered together; otherwise each size shows its own.
    const sameOrdered = new Set(items.map((item) => `${item.orderedOn ?? ''}|${item.trackingLink ?? ''}|${item.deliveredOn ?? ''}`)).size === 1;
    const ownOrdered = (item: OrderItem) => (sameOrdered ? null : renderOrdered(item));
    return (
      <Box key={`group-${items[0].id}`} sx={{ py: 1.5 }}>
        <Stack direction="row" sx={{ alignItems: 'baseline', flexWrap: 'wrap', columnGap: 1.5, rowGap: 0.25 }}>
          <Typography variant="body1" sx={{ fontWeight: 'bold', overflowWrap: 'anywhere' }}>{group.name}</Typography>
          {groupLink && renderLink(groupLink, `${group.name} im Shop öffnen`, 'Zum Artikel')}
        </Stack>
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>
          {samePrice && items[0].price != null ? `${formatPrice(items[0].price)} pro Stück · ` : ''}
          {items.length} Größen · {pieces > 0 ? `${pieces}× bestellt` : 'noch nicht bestellt'}
          {addedBy.size === 1 && items[0].addedByName ? ` · von ${items[0].addedByName}` : ''}
        </Typography>
        {sameOrdered && items[0].orderedOn && (
          <Box sx={{ mb: 0.5 }}>{renderOrdered({ ...items[0], name: group.name }, items.map((item) => item.id))}</Box>
        )}
        {isPhone ? (
          <Stack divider={<Divider flexItem sx={{ borderStyle: 'dashed' }} />}>
            {group.items.map(({ item, variant }) => {
              const { myQuantity } = itemState(item);
              const link = ownLink(item);
              return (
                <Box key={item.id} sx={{ py: 0.75 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                    <Typography variant="body2" component="div" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                      <Box component="span" sx={{ fontWeight: 'bold', color: myQuantity > 0 ? 'primary.main' : 'text.primary' }}>
                        {variant}
                      </Box>
                      <Box component="span" sx={{ color: 'text.secondary' }}>
                        {!samePrice ? ` · ${priceText(item)}` : ''}
                        {item.quantity > 0 ? ` · ${item.quantity}×` : ''}
                      </Box>
                      {link && <> {renderLink(link, `${item.name} im Shop öffnen`)}</>}
                      {item.orderedOn && !sameOrdered && <> {ownOrdered(item)}</>}
                    </Typography>
                    {renderStepper(item)}
                  </Stack>
                  {renderEntries(item, { mt: 0.5 })}
                </Box>
              );
            })}
          </Stack>
        ) : (
          <Table
            size="small"
            aria-label={`Größen von ${group.name}`}
            sx={{ '& .MuiTableCell-root': { py: 0.5, px: 1, borderColor: 'rgba(255,255,255,0.06)' }, '& tr:last-of-type td': { borderBottom: 0 } }}
          >
            <TableHead>
              <TableRow sx={{ '& th': { color: 'text.secondary', fontSize: '0.75rem' } }}>
                <TableCell sx={{ width: 72 }}>Größe</TableCell>
                {!samePrice && <TableCell align="right" sx={{ width: 90 }}>Preis</TableCell>}
                <TableCell align="right" sx={{ width: 72 }}>Bestellt</TableCell>
                <TableCell>Wer</TableCell>
                <TableCell align="right" sx={{ width: 130 }}>Deine Menge</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {group.items.map(({ item, variant }) => {
                const { myQuantity } = itemState(item);
                const link = ownLink(item);
                return (
                  <TableRow key={item.id} hover>
                    <TableCell sx={{ fontWeight: 'bold', color: myQuantity > 0 ? 'primary.main' : 'text.primary', whiteSpace: 'nowrap' }}>
                      {variant}
                      {link && <> {renderLink(link, `${item.name} im Shop öffnen`)}</>}
                      {item.orderedOn && !sameOrdered && <Box sx={{ mt: 0.25 }}>{ownOrdered(item)}</Box>}
                    </TableCell>
                    {!samePrice && <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{priceText(item)}</TableCell>}
                    <TableCell align="right" sx={{ color: item.quantity > 0 ? 'text.primary' : 'text.secondary' }}>
                      {item.quantity > 0 ? `${item.quantity}×` : '–'}
                    </TableCell>
                    <TableCell>{renderEntries(item)}</TableCell>
                    <TableCell align="right">{renderStepper(item)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Box>
    );
  };

  // ── Tab "Zu bestellen": what to order ──

  const ordered = order.items.filter((item) => item.quantity > 0);
  const notYetOrdered = ordered.filter((item) => !item.orderedOn);
  const notYetDelivered = ordered.filter((item) => item.orderedOn && !item.deliveredOn);
  const deliveredCount = ordered.filter((item) => item.deliveredOn).length;
  const renderShoppingList = () => (
    ordered.length === 0 ? (
      <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>Noch hat niemand etwas bestellt.</Typography>
    ) : (
      <>
        <Box sx={{ overflowX: 'auto' }}>
          {/* Narrow cells on phones, so all four columns fit without scrolling sideways */}
          <Table size="small" sx={{ '& .MuiTableCell-root': { px: { xs: 0.75, sm: 2 } } }}>
            <TableHead>
              <TableRow>
                <TableCell>Artikel</TableCell>
                <TableCell align="right">Menge</TableCell>
                {hasPrices && (
                  <TableCell align="right">
                    <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Einzelpreis</Box>
                    <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>Preis</Box>
                  </TableCell>
                )}
                {hasPrices && <TableCell align="right">Summe</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {ordered.map((item) => (
                <TableRow key={item.id}>
                  <TableCell sx={{ overflowWrap: 'break-word', wordBreak: 'break-word', hyphens: 'auto' }} lang="de">
                    <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        {item.name}
                        {item.orderedOn && <Box sx={{ mt: 0.25 }}>{renderOrdered(item)}</Box>}
                      </Box>
                      {order.canManage && !item.orderedOn && (
                        <Tooltip title="Als bestellt markieren">
                          <IconButton
                            size="small"
                            aria-label={`${item.name} als bestellt markieren`}
                            disabled={busy}
                            onClick={() => setOrderedDialogIds([item.id])}
                            sx={{ color: 'text.disabled', '&:hover': { color: 'info.main' } }}
                          >
                            <LocalShippingIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                    </Stack>
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 'bold' }}>{item.quantity}</TableCell>
                  {hasPrices && <TableCell align="right">{item.price != null ? formatPrice(item.price) : '–'}</TableCell>}
                  {hasPrices && (
                    <TableCell align="right">{item.price != null ? formatCents(Math.round(item.price * 100) * item.quantity) : '–'}</TableCell>
                  )}
                </TableRow>
              ))}
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold' }}>Gesamt</TableCell>
                <TableCell align="right" sx={{ fontWeight: 'bold' }}>{totals.pieces}</TableCell>
                {hasPrices && <TableCell />}
                {hasPrices && <TableCell align="right" sx={{ fontWeight: 'bold' }}>{formatCents(totals.total)}</TableCell>}
              </TableRow>
            </TableBody>
          </Table>
        </Box>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mt: 1.5, gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="caption" color="text.secondary">
            {members.length} {members.length === 1 ? 'Person' : 'Personen'}
            {totals.missingPrices ? ' · Artikel ohne Preis sind nicht in der Summe' : ''}
            {ordered.length > 0 ? ` · ${ordered.length - notYetOrdered.length} von ${ordered.length} Artikeln bestellt` : ''}
            {deliveredCount > 0 ? ` · ${deliveredCount} geliefert` : ''}
          </Typography>
          <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
            {order.canManage && (
              <Button
                size="small"
                startIcon={<LocalShippingIcon />}
                disabled={busy}
                onClick={() => setOrderedDialogIds((notYetOrdered.length > 0 ? notYetOrdered : ordered).map((item) => item.id))}
              >
                {notYetOrdered.length > 0 ? 'Als bestellt markieren' : 'Bestellstatus ändern'}
              </Button>
            )}
            {order.canManage && notYetDelivered.length > 0 && (
              <Button
                size="small"
                startIcon={<Inventory2Icon />}
                disabled={busy}
                onClick={() => setDeliveredDialogIds(notYetDelivered.map((item) => item.id))}
              >
                Als geliefert markieren
              </Button>
            )}
            <Button size="small" startIcon={<ContentCopyIcon />} onClick={handleCopyList}>Liste kopieren</Button>
          </Stack>
        </Stack>
      </>
    )
  );

  // ── Tab "Zahlungen": who owes what ──

  const renderPayments = () => (
    members.length === 0 ? (
      <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>Noch hat niemand etwas bestellt.</Typography>
    ) : (
      <>
        <Box sx={{ mb: 2 }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.5, gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="body2">
              {paidMembers} von {members.length} bezahlt
            </Typography>
            {totals.total > 0 && (
              <Typography variant="body2" color="text.secondary">
                {formatCents(totals.paid)} von {formatCents(totals.total)} · offen {formatCents(totals.open)}
              </Typography>
            )}
          </Stack>
          <LinearProgress
            variant="determinate"
            color="success"
            value={totals.total > 0 ? (totals.paid / totals.total) * 100 : (paidMembers / members.length) * 100}
            sx={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.05)' }}
          />
        </Box>
        <Stack divider={<Divider flexItem />}>
          {members.map((member) => {
            const handout = handoutStatus(order, member.userId);
            return (
              <Stack
                key={member.userId}
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{ py: 1, justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                    {member.userName}{member.userId === auth.userId ? ' (du)' : ''}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                    {member.lines.map((line) => `${line.quantity}× ${line.name}`).join(', ')}
                  </Typography>
                </Box>
                <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1, justifyContent: { sm: 'flex-end' } }}>
                  {member.total > 0 && (
                    <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }}>
                      {member.status === 'PARTIAL' ? `${formatCents(member.open)} offen` : formatCents(member.total)}
                    </Typography>
                  )}
                  <Chip size="small" label={PAYMENT[member.status].label} color={PAYMENT[member.status].color}
                    variant={member.status === 'OPEN' ? 'outlined' : 'filled'} />
                  {handout.label && (
                    <Chip size="small" variant="outlined" color={handout.label === 'Erhalten' ? 'success' : 'info'}
                      icon={/ausgegeben/i.test(handout.label) ? <HandshakeIcon /> : <CheckCircleIcon />} label={handout.label} />
                  )}
                  {order.canManage && (
                    member.status === 'PAID' ? (
                      <Button size="small" color="inherit" disabled={busy} onClick={() => setPaid(member.userId, false)}>
                        Zurücksetzen
                      </Button>
                    ) : (
                      <Button size="small" variant="outlined" color="success" disabled={busy} onClick={() => setPaid(member.userId, true)}>
                        Als bezahlt
                      </Button>
                    )
                  )}
                  {order.canManage && handout.waiting > 0 && (
                    <Button size="small" variant="outlined" color="info" disabled={busy} onClick={() => setHandout(member.userId, true)}>
                      Als ausgegeben
                    </Button>
                  )}
                  {order.canManage && handout.waiting === 0 && handout.handedOut > 0 && (
                    <Button size="small" color="inherit" disabled={busy} onClick={() => setHandout(member.userId, false)}>
                      Ausgabe zurücknehmen
                    </Button>
                  )}
                </Stack>
              </Stack>
            );
          })}
        </Stack>
      </>
    )
  );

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

          <Tabs value={tab} onChange={(_, value: number) => setTab(value)} variant="scrollable" allowScrollButtonsMobile
            sx={{ borderBottom: 1, borderColor: 'divider', mb: 1 }}>
            <Tab label="Artikel" />
            <Tab label={`Zu bestellen (${totals.pieces})`} />
            <Tab label={`Zahlungen (${paidMembers}/${members.length})`} />
          </Tabs>

          {tab === 0 && (
            <>
              <Stack divider={<Divider flexItem />}>
                {groups.map(renderGroup)}
              </Stack>
              <Divider sx={{ mb: 1.5 }} />
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography variant="body2" color="text.secondary">
                  {me
                    ? <>Deine Bestellung: {me.pieces} Stück{me.total > 0 ? ` · ${formatCents(me.total)}` : ''} · {PAYMENT[me.status].label}{myHandout?.label ? ` · ${myHandout.label}` : ''}</>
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
          {tab === 1 && renderShoppingList()}
          {tab === 2 && renderPayments()}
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
            const saved = await addItems(items);
            if (saved) setAddItemsOpen(false);
            return saved;
          }}
        />
      )}

      {orderedDialogIds && (
        <OrderOrderedDialog
          order={order}
          initialItemIds={orderedDialogIds}
          busy={busy}
          onCancel={() => setOrderedDialogIds(null)}
          onInvalid={(message) => alerts.current?.showAlert('warning', message)}
          onSave={async (change) => {
            const lost = !change.ordered && order.items.some((item) => change.itemIds.includes(item.id) && item.deliveredOn);
            if (!lost) return saveOrdered(change);
            setTakeBack({
              title: 'Bestellung zurücknehmen?',
              message: 'Ein Teil der Artikel ist schon geliefert. Lieferdatum, Ausgabe und Empfangsbestätigungen dieser Artikel gehen dabei verloren.',
              run: () => { void saveOrdered(change); },
            });
            return false;
          }}
        />
      )}

      {deliveredDialogIds && (
        <OrderDeliveredDialog
          order={order}
          initialItemIds={deliveredDialogIds}
          busy={busy}
          onCancel={() => setDeliveredDialogIds(null)}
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

interface ForOtherDialogProps {
  order: CollectiveOrder;
  busy: boolean;
  onCancel: () => void;
  onSave: (item: OrderItem, quantity: number, userId: number) => void;
}

/** Organizer: sets the quantity of an item for a team member (e.g. someone who asked in person). */
function ForOtherDialog({ order, busy, onCancel, onSave }: ForOtherDialogProps) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [itemId, setItemId] = useState<number | ''>(order.items[0]?.id ?? '');
  const [quantity, setQuantity] = useState('1');

  // Loaded when the dialog mounts (it is only mounted while open).
  useEffect(() => {
    let active = true;
    api.get<Member[]>('/user/members')
      .then(({ data }) => {
        if (active) setMembers([...(data ?? [])].sort((x, y) => x.userName.localeCompare(y.userName, 'de', { sensitivity: 'base' })));
      })
      .catch(() => { if (active) setMembers([]); });
    return () => { active = false; };
  }, []);

  const item = order.items.find((i) => i.id === itemId) ?? null;
  const current = item && member ? item.entries.find((e) => e.userId === member.id)?.quantity ?? 0 : 0;
  const parsed = Number(quantity);
  const valid = member != null && item != null && Number.isInteger(parsed) && parsed >= 0 && parsed <= MAX_ORDER_QUANTITY;

  return (
    <Dialog open onClose={onCancel} maxWidth="xs" fullWidth slotProps={dialogPaper}>
      <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>Für Mitglied eintragen</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Autocomplete<Member>
            options={members ?? []}
            loading={members === null}
            value={member}
            onChange={(_, value) => setMember(value)}
            getOptionLabel={(o) => o.userName}
            isOptionEqualToValue={(o, v) => o.id === v.id}
            renderInput={(params) => <TextField {...params} label="Mitglied" autoFocus />}
          />
          <TextField select label="Artikel" value={itemId} onChange={(e) => setItemId(Number(e.target.value))}>
            {order.items.map((i) => (
              <MenuItem key={i.id} value={i.id}>{i.name}</MenuItem>
            ))}
          </TextField>
          <TextField
            type="number"
            label="Menge"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            helperText={member && item ? `Bisher: ${current}. 0 entfernt den Eintrag.` : '0 entfernt den Eintrag.'}
            slotProps={{ htmlInput: { min: 0, max: MAX_ORDER_QUANTITY, step: 1 } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ p: 2.5 }}>
        <Button onClick={onCancel} color="inherit">Abbrechen</Button>
        <Button variant="contained" disabled={!valid || busy} onClick={() => item && member && onSave(item, parsed, member.id)}>
          Speichern
        </Button>
      </DialogActions>
    </Dialog>
  );
}
