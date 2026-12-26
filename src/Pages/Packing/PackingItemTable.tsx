import { Fragment } from 'react';
import { Box, Button, Checkbox, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import type { EventPackingItem, PackingCheck } from '../../helper/packing';
import { packingMatches } from '../../helper/packing';

interface PackingItemTableProps {
  items: EventPackingItem[];
  /** Name of the table for screen readers. */
  label: string;
  /** Search text; only matching items are listed. */
  query: string;
  disabled: boolean;
  /** Id of the shared item whose pledges are shown, across all tables of the page. */
  expandedItem: number | null;
  onExpand: (itemId: number | null) => void;
  onCheck: (item: EventPackingItem, check: PackingCheck) => void;
  onContribute: (itemId: number, fromInventory: boolean) => void;
}

/** One packing list of an event: what is needed, and who brings it. */
export default function PackingItemTable({ items, label, query, disabled, expandedItem, onExpand, onCheck, onContribute }: PackingItemTableProps) {
  const visible = items.filter(item => packingMatches(query, item.name, item.category ?? item.inventoryCategory,
    item.storageLocation, ...item.contributions.map(entry => entry.member)));
  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small" aria-label={label}>
        <TableHead sx={{ bgcolor: 'action.hover' }}>
          <TableRow>
            <TableCell>Gegenstand</TableCell>
            <TableCell>Kategorie</TableCell>
            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>Gepackt</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {visible.map(item => {
            const packed = item.contributions.reduce((sum, entry) => sum + entry.packedQuantity, 0);
            const pledged = item.contributions.reduce((sum, entry) => sum + entry.quantity, 0);
            const myOwn = item.contributions.some(entry => entry.mine && !entry.fromInventory);
            const myInventory = item.contributions.some(entry => entry.mine && entry.fromInventory);
            const open = item.shared && expandedItem === item.id;
            return (
              <Fragment key={item.id}>
                <TableRow hover>
                  <TableCell component="th" scope="row">
                    {item.shared ? (
                      <Button size="small" aria-expanded={open} onClick={() => onExpand(open ? null : item.id)}
                        sx={{ p: 0, textAlign: 'left', justifyContent: 'flex-start', textTransform: 'none', lineHeight: 1.4 }}>
                        {item.name}
                      </Button>
                    ) : <Typography variant="body2">{item.name}</Typography>}
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      {item.shared ? 'Team' : 'Pro Person'}
                    </Typography>
                  </TableCell>
                  <TableCell>{item.category ?? item.inventoryCategory ?? '—'}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {item.shared ? (
                      <>
                        {packed} / {item.quantity}
                        {pledged > 0 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          {pledged} zugesagt
                        </Typography>}
                      </>
                    ) : (
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', justifyContent: 'flex-end' }}>
                        <Typography variant="body2">{item.quantity} ×</Typography>
                        <Checkbox size="small" checked={item.checked} disabled={disabled}
                          slotProps={{ input: { 'aria-label': item.name + ' gepackt' } }}
                          onChange={event => {
                            const quantity = event.target.checked ? item.quantity : 0;
                            onCheck(item, { quantity, packedQuantity: quantity, fromInventory: false });
                          }} />
                      </Stack>
                    )}
                  </TableCell>
                </TableRow>
                {open && (
                  <TableRow>
                    <TableCell colSpan={3} sx={{ bgcolor: 'action.hover', py: 1.25 }}>
                      <Stack spacing={0.75} sx={{ overflowWrap: 'anywhere' }}>
                        {item.storageLocation && (
                          <Typography variant="body2" color="text.secondary">
                            {item.storageLocation} · {item.inventoryQuantity} Stück im Teaminventar
                          </Typography>
                        )}
                        {item.contributions.length > 0 && (
                          <Box component="ul" sx={{ my: 0, pl: 2.5 }}>
                            {item.contributions.map(entry => (
                              <Typography component="li" variant="body2" key={entry.member + '-' + entry.fromInventory}>
                                {entry.mine ? 'Du' : entry.member} · {entry.fromInventory ? 'Teaminventar' : 'eigenes Material'} · {entry.packedQuantity}/{entry.quantity} gepackt
                              </Typography>
                            ))}
                          </Box>
                        )}
                        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
                          <Button size="small" variant="outlined" disabled={disabled || (pledged >= item.quantity && !myOwn)}
                            onClick={() => onContribute(item.id, false)}>
                            {myOwn ? 'Eigenen Beitrag bearbeiten' : 'Eigenes Material zusagen'}
                          </Button>
                          {(item.storageLocation || myInventory) && (
                            <Button size="small" variant="outlined" disabled={disabled || (pledged >= item.quantity && !myInventory)}
                              onClick={() => onContribute(item.id, true)}>
                              {myInventory ? 'Inventarbeitrag bearbeiten' : 'Teaminventar zusagen'}
                            </Button>
                          )}
                        </Stack>
                      </Stack>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
          {visible.length === 0 && <TableRow><TableCell colSpan={3}>Keine passenden Gegenstände.</TableCell></TableRow>}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
