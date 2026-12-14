import { useState, use } from 'react';

import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import Paper from '@mui/material/Paper';
import Alert from '@mui/material/Alert';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';

import api, { extractErrorMessage } from '../../helper/api';
import { AlertsContext } from '../utils/AlertsManager';
import type { TeamRulesContent, TeamRulesVersion } from '../../types';

interface RulesEditorProps {
  open: boolean;
  /** Text the new version starts from (normally the current version). */
  base: TeamRulesContent;
  onClose: () => void;
  onPublished: (version: TeamRulesVersion) => void;
}

interface GeneralRow { key: number; title: string; text: string }
interface BylawRow { key: number; section: string; text: string }

let nextKey = 0;

/** Paragraphs are edited as one text; a blank line starts a new paragraph. */
const toParagraphs = (text: string) => text.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);

function move<T>(list: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}

/**
 * Writes a new version of the team rules (Vorstand/Admin). Published versions cannot be changed;
 * saving here always adds a version, which then becomes the current one.
 */
export default function RulesEditor({ open, base, onClose, onPublished }: RulesEditorProps) {
  const alertsManagerRef = use(AlertsContext);
  const [label, setLabel] = useState('');
  const [changeNote, setChangeNote] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [general, setGeneral] = useState<GeneralRow[]>(() =>
    base.general.map(r => ({ key: nextKey++, title: r.title, text: r.text })));
  const [bylaws, setBylaws] = useState<BylawRow[]>(() =>
    base.bylaws.map(b => ({ key: nextKey++, section: b.section, text: b.paragraphs.join('\n\n') })));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateGeneral = (key: number, changes: Partial<GeneralRow>) =>
    setGeneral(rows => rows.map(r => (r.key === key ? { ...r, ...changes } : r)));
  const updateBylaw = (key: number, changes: Partial<BylawRow>) =>
    setBylaws(rows => rows.map(r => (r.key === key ? { ...r, ...changes } : r)));

  const handlePublish = () => {
    if (!label.trim()) {
      setError('Bitte gib der Version einen Namen, z. B. „Mitgliederversammlung 2027“.');
      return;
    }
    setSaving(true);
    setError(null);
    api.post<TeamRulesVersion>('/rules/versions', {
      label: label.trim(),
      changeNote: changeNote.trim() || null,
      effectiveFrom: effectiveFrom || null,
      content: {
        general: general.map(r => ({ title: r.title.trim(), text: r.text.trim() })),
        bylaws: bylaws.map(b => ({ section: b.section.trim(), paragraphs: toParagraphs(b.text) })),
      },
    })
      .then(res => {
        alertsManagerRef.current?.showAlert('success', `Version ${res.data.versionNumber} veröffentlicht`);
        onPublished(res.data);
      })
      .catch(err => setError(extractErrorMessage(err)))
      .finally(() => setSaving(false));
  };

  const rowTools = (index: number, length: number, onMove: (delta: number) => void, onRemove: () => void) => (
    <Stack direction="row">
      <Tooltip title="Nach oben">
        <span><IconButton size="small" aria-label="Nach oben" disabled={index === 0} onClick={() => onMove(-1)}><ArrowUpwardIcon fontSize="small" /></IconButton></span>
      </Tooltip>
      <Tooltip title="Nach unten">
        <span><IconButton size="small" aria-label="Nach unten" disabled={index === length - 1} onClick={() => onMove(1)}><ArrowDownwardIcon fontSize="small" /></IconButton></span>
      </Tooltip>
      <Tooltip title="Entfernen">
        <IconButton size="small" aria-label="Entfernen" color="error" onClick={onRemove}><DeleteIcon fontSize="small" /></IconButton>
      </Tooltip>
    </Stack>
  );

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="md" scroll="paper">
      <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>Neue Version des Regelwerks</DialogTitle>
      <DialogContent dividers>
        <Alert severity="info" sx={{ mb: 3 }}>
          Veröffentlichte Versionen bleiben unverändert. Die neue Version wird sofort die aktuelle; alle sehen,
          was sich gegenüber der vorherigen geändert hat.
        </Alert>
        <Stack spacing={2} sx={{ mb: 4 }}>
          <TextField label="Name der Version" required value={label} onChange={e => setLabel(e.target.value)}
            placeholder="z. B. Mitgliederversammlung 2027" slotProps={{ htmlInput: { maxLength: 200 } }} />
          <TextField label="Gültig ab" type="date" value={effectiveFrom} onChange={e => setEffectiveFrom(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }} sx={{ maxWidth: 220 }} />
          <TextField label="Was hat sich geändert? (optional)" multiline minRows={2} value={changeNote}
            onChange={e => setChangeNote(e.target.value)} slotProps={{ htmlInput: { maxLength: 2000 } }} />
        </Stack>

        <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 1 }}>Allgemeine Infos</Typography>
        <Stack spacing={2} sx={{ mb: 2 }}>
          {general.map((row, index) => (
            <Paper key={row.key} variant="outlined" sx={{ p: 2 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                <Stack spacing={1.5} sx={{ flex: 1 }}>
                  <TextField size="small" label="Titel" value={row.title} onChange={e => updateGeneral(row.key, { title: e.target.value })} />
                  <TextField size="small" label="Text" multiline minRows={2} value={row.text} onChange={e => updateGeneral(row.key, { text: e.target.value })} />
                </Stack>
                {rowTools(index, general.length, delta => setGeneral(rows => move(rows, index, delta)),
                  () => setGeneral(rows => rows.filter(r => r.key !== row.key)))}
              </Stack>
            </Paper>
          ))}
        </Stack>
        <Button startIcon={<AddIcon />} size="small" variant="outlined" sx={{ mb: 4 }}
          onClick={() => setGeneral(rows => [...rows, { key: nextKey++, title: '', text: '' }])}>
          Info hinzufügen
        </Button>

        <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 1 }}>Das Regelwerk</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Eine Leerzeile beginnt einen neuen Absatz. Paragraphen behalten beim Umbenennen ihre Nummer (§), damit Änderungen richtig zugeordnet werden.
        </Typography>
        <Stack spacing={2} sx={{ mb: 2 }}>
          {bylaws.map((row, index) => (
            <Paper key={row.key} variant="outlined" sx={{ p: 2 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                <Stack spacing={1.5} sx={{ flex: 1 }}>
                  <TextField size="small" label="Überschrift" placeholder="§19 …" value={row.section}
                    onChange={e => updateBylaw(row.key, { section: e.target.value })} />
                  <TextField size="small" label="Text" multiline minRows={2} value={row.text}
                    onChange={e => updateBylaw(row.key, { text: e.target.value })} />
                </Stack>
                {rowTools(index, bylaws.length, delta => setBylaws(rows => move(rows, index, delta)),
                  () => setBylaws(rows => rows.filter(r => r.key !== row.key)))}
              </Stack>
            </Paper>
          ))}
        </Stack>
        <Button startIcon={<AddIcon />} size="small" variant="outlined"
          onClick={() => setBylaws(rows => [...rows, { key: nextKey++, section: `§${rows.length + 1} `, text: '' }])}>
          Paragraph hinzufügen
        </Button>
        {error && <Alert severity="error" sx={{ mt: 3 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={saving}>Abbrechen</Button>
        <Button onClick={handlePublish} variant="contained" disabled={saving}>
          {saving ? 'Wird veröffentlicht…' : 'Version veröffentlichen'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
