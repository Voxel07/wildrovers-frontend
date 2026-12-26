import type { CollectiveOrder, OrderItem } from '../../types';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlineOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import RemoveIcon from '@mui/icons-material/Remove';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

import { safePollLink } from '../../helper/pollForm';
import { formatPrice, groupOrderItems, type ItemGroup, MAX_ORDER_QUANTITY } from '../../helper/orderForm';

interface OrderItemListProps {
  order: CollectiveOrder;
  /** The viewer, whose quantities the steppers change. */
  userId: number | null;
  busy: boolean;
  /** Sets the quantity of an item; without a userId for the viewer. */
  onQuantity: (item: OrderItem, quantity: number, userId?: number) => void;
  onRemove: (item: OrderItem) => void;
}

/** The items of a collective order: members sign up per item or per size. */
export default function OrderItemList({ order, userId, busy, onQuantity, onRemove }: OrderItemListProps) {
  const isPhone = useMediaQuery(useTheme().breakpoints.down('sm'));

  const itemState = (item: OrderItem) => {
    const mine = item.entries.find((e) => e.userId === userId);
    const myQuantity = mine?.quantity ?? 0;
    const lockedByPayment = Boolean(mine?.paid) && !order.canManage;
    const lockedByOrder = Boolean(item.orderedOn) && !order.canManage;
    const canChange = (order.canJoin || order.canManage) && !lockedByPayment && !lockedByOrder && !busy;
    // Members remove items they added while nobody else ordered them; the organizer uses "Bearbeiten".
    const canRemove = !order.canManage && order.canJoin && item.addedById === userId && !item.orderedOn
      && item.entries.every((e) => e.userId === userId) && order.items.length > 1;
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
                onClick={() => onRemove(item)}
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
            onClick={() => onQuantity(item, myQuantity - 1)}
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
            onClick={() => onQuantity(item, myQuantity + 1)}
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
            variant={entry.userId === userId ? 'filled' : 'outlined'}
            color={entry.paid ? 'success' : 'default'}
            icon={entry.paid ? <CheckCircleIcon /> : undefined}
            label={`${entry.userName} ×${entry.quantity}`}
            onDelete={order.canManage && !busy ? () => onQuantity(item, 0, entry.userId) : undefined}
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

  return (
    <Stack divider={<Divider flexItem />}>
      {groupOrderItems(order.items).map(renderGroup)}
    </Stack>
  );
}
