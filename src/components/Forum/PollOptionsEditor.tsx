import { useState } from 'react';

import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import DateRangeIcon from '@mui/icons-material/DateRange';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import LinkIcon from '@mui/icons-material/Link';

import PollDateGenerator from './PollDateGenerator';
import { formatDateOptionLabel } from '../../helper/pollDates';
import { filledOptions, makePollOption, POLL_LINK_MAX_LENGTH, pollToday, type PollForm, type PollOptionForm } from '../../helper/pollForm';
import type { GeneratedDateOption } from '../../helper/pollDates';

interface PollOptionsEditorProps {
  value: PollForm;
  onChange: (value: PollForm) => void;
  /** Let the date generator replace all options (off when editing a poll that may have votes). */
  allowReplace?: boolean;
  autoFocus?: boolean;
  canSetDeadline?: boolean;
}

/**
 * Question, options and settings of a poll; used by every poll dialog. Controlled: `value` is
 * the form model from helper/pollForm.ts, every change goes through `onChange`.
 */
export default function PollOptionsEditor({ value, onChange, allowReplace = true, autoFocus = false, canSetDeadline = true }: PollOptionsEditorProps) {
  const [generatorOpen, setGeneratorOpen] = useState(false);
  // Options whose link field was opened; options that already have a link always show it.
  const [linkFieldKeys, setLinkFieldKeys] = useState<number[]>([]);
  const { question, options, allowMultiple, anonymous } = value;

  const update = (changes: Partial<PollForm>) => onChange({ ...value, ...changes });
  const updateOption = (key: number, changes: Partial<PollOptionForm>) =>
    update({ options: options.map((o) => (o.key === key ? { ...o, ...changes } : o)) });

  const handleApplyGenerated = (generated: GeneratedDateOption[], mode: 'replace' | 'append') => {
    const newOptions = generated.map((g) => makePollOption(g));
    // Empty placeholder rows are dropped when appending.
    const kept = mode === 'replace' ? [] : options.filter((o) => o.optionText.trim() !== '' || o.id != null);
    update({ options: [...kept, ...newOptions] });
    setGeneratorOpen(false);
  };

  return (
    <>
      <TextField
        autoFocus={autoFocus}
        margin="dense"
        label="Frage / Thema der Umfrage"
        type="text"
        fullWidth
        variant="outlined"
        value={question}
        onChange={(e) => update({ question: e.target.value })}
        sx={{ mb: 2 }}
      />

      <TextField
        margin="dense"
        label="Link (optional)"
        placeholder="https://…"
        helperText="Weitere Infos zur Umfrage, z. B. Campingplatz oder Packliste"
        type="url"
        fullWidth
        variant="outlined"
        size="small"
        value={value.link}
        onChange={(e) => update({ link: e.target.value })}
        slotProps={{ htmlInput: { maxLength: POLL_LINK_MAX_LENGTH } }}
        sx={{ mb: 3 }}
      />

      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
          Optionen
        </Typography>
        {!generatorOpen && (
          <Button size="small" startIcon={<DateRangeIcon />} onClick={() => setGeneratorOpen(true)}>
            Termine generieren
          </Button>
        )}
      </Stack>

      {generatorOpen && (
        <PollDateGenerator
          existingCount={filledOptions(value).length}
          allowReplace={allowReplace}
          onApply={handleApplyGenerated}
          onCancel={() => setGeneratorOpen(false)}
        />
      )}

      <Stack spacing={1.5} sx={{ mb: 3 }}>
        {options.map((opt, index) => (
          <Box key={opt.key}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <TextField
                placeholder={`Option ${index + 1}`}
                type="text"
                fullWidth
                variant="outlined"
                size="small"
                value={opt.optionText}
                onChange={(e) => updateOption(opt.key, { optionText: e.target.value })}
              />
              <Tooltip title="Link zu dieser Option">
                <IconButton
                  aria-label="Link zu dieser Option hinzufügen"
                  size="small"
                  color={opt.link.trim() || linkFieldKeys.includes(opt.key) ? 'primary' : 'default'}
                  onClick={() => setLinkFieldKeys((keys) => (keys.includes(opt.key) ? keys : [...keys, opt.key]))}
                >
                  <LinkIcon />
                </IconButton>
              </Tooltip>
              <IconButton
                aria-label="Option entfernen"
                color="error"
                onClick={() => update({ options: options.filter((o) => o.key !== opt.key) })}
                disabled={options.length <= 2}
                size="small"
              >
                <DeleteIcon />
              </IconButton>
            </Stack>
            {(opt.link || linkFieldKeys.includes(opt.key)) && (
              <TextField
                placeholder="https://… (Link zu dieser Option, optional)"
                type="url"
                fullWidth
                variant="outlined"
                size="small"
                value={opt.link}
                onChange={(e) => updateOption(opt.key, { link: e.target.value })}
                slotProps={{ htmlInput: { maxLength: POLL_LINK_MAX_LENGTH, 'aria-label': `Link zu Option ${index + 1}` } }}
                sx={{ mt: 0.5, pr: 9 }}
              />
            )}
            {(opt.optionDate || opt.eventId) && (
              <Stack direction="row" spacing={1} sx={{ mt: 0.5, ml: 0.5 }}>
                {opt.optionDate && (
                  <Tooltip title="Termin dieser Option (für die Event-Erstellung). Mit × wird daraus eine reine Textoption.">
                    <Chip
                      icon={<DateRangeIcon />}
                      label={formatDateOptionLabel(opt.optionDate, opt.optionEndDate)}
                      size="small"
                      variant="outlined"
                      onDelete={opt.eventId ? undefined : () => updateOption(opt.key, { optionDate: null, optionEndDate: null })}
                    />
                  </Tooltip>
                )}
                {opt.eventId && (
                  <Chip icon={<EventAvailableIcon />} label="Event erstellt" size="small" color="success" variant="outlined" />
                )}
              </Stack>
            )}
          </Box>
        ))}
      </Stack>

      <Button
        startIcon={<AddIcon />}
        variant="outlined"
        size="small"
        onClick={() => update({ options: [...options, makePollOption()] })}
        sx={{ mb: 3 }}
      >
        Option hinzufügen
      </Button>

      <Stack spacing={2} sx={{ mb: 2 }}>
        <TextField
          select
          label="Abstimmungsende"
          value={value.closingDate === null ? 'manual' : 'date'}
          onChange={e => update({ closingDate: e.target.value === 'manual' ? null : '' })}
          disabled={!canSetDeadline}
        >
          <MenuItem value="manual">Manuell durch den Ersteller</MenuItem>
          <MenuItem value="date">An einem festen Datum</MenuItem>
        </TextField>
        {value.closingDate !== null && (
          <TextField
            type="date"
            label="Letzter Tag der Abstimmung"
            helperText="Abstimmung bis zum Ende des Tages (Europe/Berlin)"
            value={value.closingDate}
            onChange={e => update({ closingDate: e.target.value })}
            disabled={!canSetDeadline}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: pollToday() } }}
          />
        )}
      </Stack>

      <Box>
        <FormControlLabel
          control={
            <Checkbox checked={allowMultiple} onChange={(e) => update({ allowMultiple: e.target.checked })} color="primary" />
          }
          label="Mehrfachauswahl erlauben"
        />
      </Box>
      {allowMultiple && (
        <Box sx={{ ml: 4, mb: 1 }}>
          <TextField
            type="number"
            size="small"
            label="Stimmen pro Person"
            placeholder="Unbegrenzt"
            helperText="Leer lassen für beliebig viele"
            value={value.maxVotes}
            onChange={(e) => update({ maxVotes: e.target.value })}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: 2, max: Math.max(2, filledOptions(value).length), step: 1 } }}
          />
        </Box>
      )}
      <Box>
        <FormControlLabel
          control={
            <Checkbox checked={anonymous} onChange={(e) => update({ anonymous: e.target.checked })} color="primary" />
          }
          label="Anonyme Umfrage (Wähler bleiben unsichtbar)"
        />
      </Box>
    </>
  );
}
