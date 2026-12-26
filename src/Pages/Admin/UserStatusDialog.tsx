import { useState, type ReactNode } from 'react';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Button from '@mui/material/Button';
import Switch from '@mui/material/Switch';
import Stack from '@mui/material/Stack';
import SaveIcon from '@mui/icons-material/Save';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Divider from '@mui/material/Divider';
import type { User } from '../../types';
import { changedStatus, statusOf, type UserChanges, type UserStatus } from '../../helper/userStatus';

interface UserStatusDialogProps {
  user: User;
  open: boolean;
  /** An Admin account looked at by a Vorstand: shown, but not editable. */
  locked: boolean;
  savingId: number | null;
  /** Resolves to true once saved. */
  onSave: (changes: UserChanges) => Promise<boolean>;
  onClose: () => void;
  onExited: () => void;
}

/** Aktiv, Gesperrt, Beitrag bezahlt and Kategorie & Thema of one user. */
export default function UserStatusDialog({ user, open, locked, savingId, onSave, onClose, onExited }: UserStatusDialogProps) {
  const [draft, setDraft] = useState<UserStatus>(() => statusOf(user));
  const { role, userName } = user;

  const handleSave = async () => {
    const changes = changedStatus(user, draft);
    if (Object.keys(changes).length === 0 || await onSave(changes)) onClose();
  };

  const update = (fields: Partial<UserStatus>) => setDraft(prev => ({ ...prev, ...fields }));
  const row = (label: string, hint: string | null, control: ReactNode) => (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between', py: 0.5 }}>
      <Box>
        <Typography variant="body2">{label}</Typography>
        {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
      </Box>
      {control}
    </Stack>
  );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      slotProps={{
        paper: { sx: { bgcolor: 'background.paper', backgroundImage: 'none', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 2 } },
        transition: { onExited },
      }}
    >
      <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>Status von {userName}</DialogTitle>
      <DialogContent dividers>
        <Stack divider={<Divider flexItem sx={{ borderColor: 'rgba(255,255,255,0.06)' }} />}>
          {row('Aktiv', 'Inaktive Konten können sich nicht anmelden.', (
            <Switch
              checked={draft.isActive}
              onChange={(e) => update({ isActive: e.target.checked })}
              color="success"
              disabled={locked}
              slotProps={{ input: { 'aria-label': 'Aktiv' } }}
            />
          ))}
          {row('Gesperrt', null, (
            <Switch
              checked={draft.isBlocked}
              onChange={(e) => update({ isBlocked: e.target.checked })}
              color="error"
              disabled={locked}
              slotProps={{ input: { 'aria-label': 'Gesperrt' } }}
            />
          ))}
          {row(`Beitrag ${new Date().getFullYear()} bezahlt`, null, (
            <Switch
              checked={draft.hasPaidCurrentYear}
              onChange={(e) => update({ hasPaidCurrentYear: e.target.checked })}
              color="primary"
              disabled={locked}
              slotProps={{ input: { 'aria-label': 'Beitrag bezahlt' } }}
            />
          ))}
          {row('Kategorie & Thema anlegen', role === 'Besucher' ? 'Nur für Besucher einstellbar.' : 'Ab Frischling immer erlaubt.', (
            <Switch
              checked={role === 'Besucher' ? draft.canCreateCategory : true}
              onChange={(e) => update({ canCreateCategory: e.target.checked })}
              disabled={locked || role !== 'Besucher'}
              color="warning"
              slotProps={{ input: { 'aria-label': 'Darf Kategorie und Thema anlegen' } }}
            />
          ))}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
        <Button onClick={onClose} color="inherit">Abbrechen</Button>
        <Button
          variant="contained"
          startIcon={savingId === user.id ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
          onClick={handleSave}
          disabled={locked || savingId !== null}
        >
          Speichern
        </Button>
      </DialogActions>
    </Dialog>
  );
}
