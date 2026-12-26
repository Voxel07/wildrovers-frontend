import { use } from 'react';
import type { CollectiveOrder } from '../../types';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';

import { AlertsContext } from '../utils/AlertsManager';
import { formatCents, formatPrice, type OrderTotals, shoppingListText } from '../../helper/orderForm';

interface OrderShoppingListProps {
  order: CollectiveOrder;
  totals: OrderTotals;
  /** How many members ordered something. */
  memberCount: number;
}

/** Tab "Bestellliste": what to order at the shop. */
export default function OrderShoppingList({ order, totals, memberCount }: OrderShoppingListProps) {
  const alerts = use(AlertsContext);
  const ordered = order.items.filter((item) => item.quantity > 0);
  const hasPrices = order.items.some((item) => item.price != null);

  const handleCopyList = async () => {
    try {
      await navigator.clipboard.writeText(shoppingListText(order));
      alerts.current?.showAlert('success', 'Bestellliste kopiert');
    } catch {
      alerts.current?.showAlert('error', 'Kopieren nicht möglich');
    }
  };

  return (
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
                    {item.name}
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
            {memberCount} {memberCount === 1 ? 'Person' : 'Personen'}
            {totals.missingPrices ? ' · Artikel ohne Preis sind nicht in der Summe' : ''}
          </Typography>
          <Button size="small" startIcon={<ContentCopyIcon />} onClick={handleCopyList}>Liste kopieren</Button>
        </Stack>
      </>
    )
  );
}
