import type { ReactNode } from 'react';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import EditIcon from '@mui/icons-material/Edit';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';

import type { CollectiveOrder } from '../../types';
import { orderShipments } from '../../helper/orderForm';
import { safePollLink } from '../../helper/pollForm';
import { formatDate } from '../../helper/dateFormat';

interface OrderStatusBarProps {
  order: CollectiveOrder;
  busy: boolean;
  /** Organizer: opens the dialog for the order date and tracking link. */
  onEditOrdered: () => void;
  /** Organizer: opens the dialog for the delivery date. */
  onEditDelivered: () => void;
}

/**
 * Where the order is: ordered at the shop, on its way, delivered. One line for the whole order;
 * items with different dates or links (marked one by one in the past, or added later) get a line
 * each. The organizer moves it on from here.
 */
export default function OrderStatusBar({ order, busy, onEditOrdered, onEditDelivered }: OrderStatusBarProps) {
  const shipments = orderShipments(order);
  const pending = shipments.some((s) => !s.orderedOn);
  const onTheWay = shipments.some((s) => s.orderedOn && !s.deliveredOn);
  // Members of an open order know that it is not ordered yet.
  if (shipments.length === 0 || (!order.canManage && !order.closed && shipments.every((s) => !s.orderedOn))) return null;

  const mark = (icon: ReactNode, text: string, editLabel: string, onEdit: () => void) => (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
      {icon}
      <Typography variant="body2">{text}</Typography>
      {order.canManage && (
        <Tooltip title={editLabel}>
          <span>
            <IconButton size="small" aria-label={editLabel} disabled={busy} onClick={onEdit} sx={{ color: 'text.secondary', p: 0.25 }}>
              <EditIcon sx={{ fontSize: '1rem' }} />
            </IconButton>
          </span>
        </Tooltip>
      )}
    </Stack>
  );

  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      role="group"
      aria-label="Bestellstatus"
      sx={{
        justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' }, gap: 1.5,
        px: 2, py: 1.25, mb: 1.5, borderRadius: 1, bgcolor: 'rgba(255,255,255,0.04)',
      }}
    >
      <Stack sx={{ gap: 1, minWidth: 0 }}>
        {shipments.map((shipment) => {
          const tracking = safePollLink(shipment.trackingLink);
          return (
            <Box key={shipment.items[0].id}>
              {shipments.length > 1 && (
                <Typography variant="caption" color="text.secondary" component="div" sx={{ overflowWrap: 'anywhere' }}>
                  {shipment.items.map((item) => item.name).join(', ')}
                </Typography>
              )}
              <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 3, rowGap: 0.5 }}>
                {shipment.orderedOn
                  ? mark(<LocalShippingIcon color="info" fontSize="small" />, `Bestellt am ${formatDate(shipment.orderedOn)}`,
                    'Bestelldatum und Sendungslink ändern', onEditOrdered)
                  : <Typography variant="body2" color="text.secondary">Noch nicht bestellt</Typography>}
                {shipment.deliveredOn && mark(<Inventory2Icon color="success" fontSize="small" />,
                  `Geliefert am ${formatDate(shipment.deliveredOn)}`, 'Lieferdatum ändern', onEditDelivered)}
                {tracking && (
                  <Link href={tracking} target="_blank" rel="noopener noreferrer" variant="body2"
                    sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                    <OpenInNewIcon sx={{ fontSize: '1rem' }} />
                    Sendung verfolgen
                  </Link>
                )}
              </Stack>
            </Box>
          );
        })}
      </Stack>
      {order.canManage && (pending || onTheWay) && (
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', flexShrink: 0 }}>
          {pending && (
            <Button size="small" variant="outlined" startIcon={<LocalShippingIcon />} disabled={busy} onClick={onEditOrdered}>
              Als bestellt markieren
            </Button>
          )}
          {onTheWay && (
            <Button size="small" variant="outlined" startIcon={<Inventory2Icon />} disabled={busy} onClick={onEditDelivered}>
              Als geliefert markieren
            </Button>
          )}
        </Stack>
      )}
    </Stack>
  );
}
