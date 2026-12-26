import { use, useEffect, useState } from 'react';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import type { CollectiveOrder, OrderItem } from '../../types';

import Autocomplete from '@mui/material/Autocomplete';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';

import { AlertsContext } from '../utils/AlertsManager';
import { dialogPaper } from './dialogPaper';
import { MAX_ORDER_QUANTITY } from '../../helper/orderForm';

/** Entry of GET /user/members. */
interface Member {
  id: number;
  userName: string;
  role: string;
}

interface ForOtherDialogProps {
  order: CollectiveOrder;
  busy: boolean;
  onCancel: () => void;
  onSave: (item: OrderItem, quantity: number, userId: number) => void;
}

/** Organizer: sets the quantity of an item for a team member (e.g. someone who asked in person). */
export default function ForOtherDialog({ order, busy, onCancel, onSave }: ForOtherDialogProps) {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [itemId, setItemId] = useState<number | ''>(order.items[0]?.id ?? '');
  const [quantity, setQuantity] = useState('1');
  const alerts = use(AlertsContext);

  // Loaded when the dialog mounts (it is only mounted while open).
  useEffect(() => {
    let active = true;
    api.get<Member[]>('/user/members')
      .then(({ data }) => {
        if (active) setMembers([...(data ?? [])].sort((x, y) => x.userName.localeCompare(y.userName, 'de', { sensitivity: 'base' })));
      })
      .catch((error) => {
        if (!active) return;
        setMembers([]);
        // 429 already raises the global rate-limit warning.
        if (getErrorStatus(error) !== 429) alerts.current?.showAlert('error', extractErrorMessage(error));
      });
    return () => { active = false; };
  }, [alerts]);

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
