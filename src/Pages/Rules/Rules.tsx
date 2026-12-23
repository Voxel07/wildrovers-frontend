import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

// Mui
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Grid from '@mui/material/Grid';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Divider from '@mui/material/Divider';
import Paper from '@mui/material/Paper';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Button from '@mui/material/Button';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import CircularProgress from '@mui/material/CircularProgress';
import GavelIcon from '@mui/icons-material/Gavel';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import EditNoteIcon from '@mui/icons-material/EditNote';
import EditIcon from '@mui/icons-material/Edit';
import CloseIcon from '@mui/icons-material/Close';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';

import api, { extractErrorMessage } from '../../helper/api';
import { convertTimestamp, isModerator } from '../../helper/converter';
import { diffRules, isListedChange, type DiffPart, type EntryDiff } from '../../helper/rulesDiff';
import { toOutline } from '../../helper/rulesOutline';
import useAuth from '../../context/useAuth';
import RulesEditor from '../../components/Rules/RulesEditor';
import type { TeamRulesVersion } from '../../types';
import { formatDate } from '../../helper/dateFormat';


/** "Version 3 · Mitgliederversammlung 2027 · gültig ab 01.01.2027" */
function versionLabel(v: TeamRulesVersion): string {
  const from = formatDate(v.effectiveFrom);
  return `Version ${v.versionNumber} · ${v.label}${from ? ` · gültig ab ${from}` : ''}`;
}

/** Text with additions (green) and removals (red, struck through). */
function DiffText({ parts }: { parts: DiffPart[] }) {
  return (
    <>
      {parts.map((part, i) => part.type === 'same' ? (
        <span key={i}>{part.text}</span>
      ) : (
        <Box
          key={i}
          component={part.type === 'added' ? 'ins' : 'del'}
          sx={part.type === 'added'
            ? { bgcolor: 'rgba(102, 187, 106, 0.22)', color: '#a5d6a7', textDecoration: 'none', borderRadius: '2px', px: '2px' }
            : { bgcolor: 'rgba(239, 83, 80, 0.2)', color: '#ef9a9a', textDecoration: 'line-through', borderRadius: '2px', px: '2px' }}
        >
          {part.text}
        </Box>
      ))}
    </>
  );
}

const STATUS_CHIP: Record<EntryDiff['status'], { label: string; color: 'success' | 'error' | 'warning' | 'default' } | null> = {
  added: { label: 'Neu', color: 'success' },
  removed: { label: 'Entfernt', color: 'error' },
  changed: { label: 'Geändert', color: 'warning' },
  unchanged: null,
};

function DiffEntries({ title, entries, onlyChanges }: { title: string; entries: EntryDiff[]; onlyChanges: boolean }) {
  const shown = onlyChanges ? entries.filter(isListedChange) : entries;
  return (
    <Box sx={{ mb: 5 }}>
      <Typography variant="h5" sx={{ fontWeight: 'bold', mb: 2 }}>{title}</Typography>
      {shown.length === 0 ? (
        <Typography color="text.secondary" sx={{ fontStyle: 'italic' }}>Keine Änderungen.</Typography>
      ) : (
        <Stack spacing={2} useFlexGap>
          {shown.map((entry, i) => {
            const chip = STATUS_CHIP[entry.status];
            // Sections that only got a new number are listed by their heading.
            const onlyRenumbered = entry.status === 'unchanged' && entry.oldNumber != null;
            return (
              <Paper key={`${entry.status}-${entry.heading}-${i}`} variant="outlined" sx={{
                p: { xs: 2, md: 3 },
                py: onlyRenumbered && onlyChanges ? { xs: 1.5, md: 2 } : undefined,
                ml: { xs: entry.level * 2, md: entry.level * 4 },
                borderLeft: '4px solid',
                borderLeftColor: entry.status === 'added' ? 'success.main' : entry.status === 'removed' ? 'error.main'
                  : entry.status === 'changed' ? 'warning.main' : onlyRenumbered ? 'info.main' : 'divider',
              }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: onlyRenumbered && onlyChanges ? 0 : 1, flexWrap: 'wrap', rowGap: 0.5 }}>
                  <Typography variant="subtitle1" color="primary.main" sx={{ fontWeight: 'bold' }}>
                    <DiffText parts={entry.headingParts} />
                  </Typography>
                  {chip && <Chip size="small" label={chip.label} color={chip.color} variant="outlined" />}
                  {entry.oldNumber != null && entry.number != null && (
                    <Chip size="small" variant="outlined" color="info" label="Neue Nummer" title={`Vorher ${entry.oldNumber}, jetzt ${entry.number}`} />
                  )}
                </Stack>
                {!(onlyRenumbered && onlyChanges) && (
                  <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                    <DiffText parts={entry.bodyParts} />
                  </Typography>
                )}
              </Paper>
            );
          })}
        </Stack>
      )}
    </Box>
  );
}

function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightText(text: string, highlight: string) {
  if (!highlight || !highlight.trim()) {
    return text;
  }
  const escapedHighlight = escapeRegExp(highlight.trim());
  const parts = text.split(new RegExp(`(${escapedHighlight})`, 'gi'));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === highlight.trim().toLowerCase() ? (
          <Box
            component="span"
            key={i}
            sx={{
              backgroundColor: 'rgba(255, 152, 0, 0.25)',
              color: '#ffb74d',
              fontWeight: 'bold',
              borderRadius: '2px',
              px: 0.5,
            }}
          >
            {part}
          </Box>
        ) : (
          part
        )
      )}
    </>
  );
}

export default function Rules() {
  const { auth } = useAuth();
  const [params, setParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState('');
  const [versions, setVersions] = useState<TeamRulesVersion[]>([]);
  // Loaded versions with their text, by number.
  const [texts, setTexts] = useState<Record<number, TeamRulesVersion>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [onlyChanges, setOnlyChanges] = useState(true);
  // 'new' writes a new version from the shown one; 'edit' corrects the shown version in place.
  const [editor, setEditor] = useState<{ mode: 'new' | 'edit'; text: TeamRulesVersion } | null>(null);
  const [openingEditor, setOpeningEditor] = useState(false);
  const [exporting, setExporting] = useState(false);

  const currentNumber = versions.find(v => v.current)?.versionNumber;
  // By default only the current version is shown. With ?vergleich the changes between two versions
  // are shown: from ?vergleich (default: the one before) to ?version (default: the current one).
  const compareMode = params.has('vergleich');
  const selectedNumber = (compareMode && Number(params.get('version'))) || currentNumber;
  const defaultBase = versions.find(v => selectedNumber != null && v.versionNumber < selectedNumber)?.versionNumber
    ?? [...versions].reverse().find(v => v.versionNumber !== selectedNumber)?.versionNumber;
  const requestedBase = Number(params.get('vergleich'));
  const baseNumber = requestedBase && requestedBase !== selectedNumber ? requestedBase : defaultBase;

  const loadVersions = useCallback(() => {
    setLoading(true);
    setError(null);
    api.get<TeamRulesVersion[]>('/rules/versions')
      .then(res => setVersions(res.data ?? []))
      .catch(err => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { loadVersions(); }, [loadVersions]);

  // Loads the texts that are shown (the selected version and, when comparing, the base).
  useEffect(() => {
    for (const number of [selectedNumber, compareMode ? baseNumber : undefined]) {
      if (number == null || texts[number]) continue;
      api.get<TeamRulesVersion>(`/rules/versions/${number}`)
        .then(res => setTexts(t => ({ ...t, [number]: res.data })))
        .catch(err => setError(extractErrorMessage(err)));
    }
  }, [selectedNumber, baseNumber, compareMode, texts]);

  const selected = selectedNumber != null ? texts[selectedNumber] : undefined;
  const base = baseNumber != null ? texts[baseNumber] : undefined;
  const [olderNumber, newerNumber] = (baseNumber ?? 0) < (selectedNumber ?? 0)
    ? [baseNumber, selectedNumber] : [selectedNumber, baseNumber];
  const diff = useMemo(() => {
    if (!compareMode || !selected?.content || !base?.content) return null;
    return selected.versionNumber > base.versionNumber
      ? diffRules(base.content, selected.content)
      : diffRules(selected.content, base.content);
  }, [compareMode, selected, base]);

  /**
   * Opens the editor for the current version, or corrects the given older one. The text is loaded
   * again first: the page may show it from before someone else's change.
   */
  const openEditor = (mode: 'new' | 'edit', versionNumber?: number) => {
    setOpeningEditor(true);
    setError(null);
    api.get<TeamRulesVersion>(versionNumber == null ? '/rules/current' : `/rules/versions/${versionNumber}`)
      .then(({ data }) => {
        setTexts(t => ({ ...t, [data.versionNumber]: data }));
        setEditor({ mode, text: data });
      })
      .catch(err => setError(extractErrorMessage(err)))
      .finally(() => setOpeningEditor(false));
  };

  const setParam = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace: true });
  };

  const handleExportPdf = () => {
    if (!selected?.content) return;
    setExporting(true);
    setError(null);
    import('../../helper/rulesPdf')
      .then(({ exportRulesPdf }) => exportRulesPdf(selected))
      .catch(() => setError('Das PDF konnte nicht erstellt werden.'))
      .finally(() => setExporting(false));
  };

  const generalRules = selected?.content?.general ?? [];
  // Numbers follow from order and level, so they are computed before searching.
  const bylaws = useMemo(() => toOutline(selected?.content?.bylaws), [selected]);
  const filteredBylaws = bylaws.filter(item => {
    const query = searchQuery.trim().toLowerCase();
    return `${item.number} ${item.title}`.toLowerCase().includes(query)
      || item.paragraphs.join(' ').toLowerCase().includes(query);
  });

  if (loading) {
    return <Container sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Container>;
  }

  return (
    <Container maxWidth="md" sx={{ mt: 5, mb: 8, px: { xs: 1, md: 3 } }}>

      {/* Header Info */}
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", justifyContent: 'space-between', mb: 3, flexWrap: 'wrap', rowGap: 2 }}>
        <Typography variant="h3" component="h1" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
          Regeln & Satzung
        </Typography>
        {!compareMode && selected?.content && (
          <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
            <Button variant="outlined" startIcon={exporting ? <CircularProgress size={18} /> : <PictureAsPdfIcon />}
              disabled={exporting} onClick={handleExportPdf}>
              PDF
            </Button>
            {isModerator(auth.roles) && (<>
            <Button variant="outlined" startIcon={<EditIcon />} disabled={openingEditor} onClick={() => openEditor('edit')}>
              Bearbeiten
            </Button>
            <Button variant="outlined" startIcon={<EditNoteIcon />} disabled={openingEditor} onClick={() => openEditor('new')}>
              Neue Version
            </Button>
            </>)}
          </Stack>
        )}
      </Stack>

      <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
        Hier findest du alle grundlegenden Vereinbarungen, Mitgliedskonditionen und das offizielle Regelwerk der Wild Rovers Württemberg.
      </Typography>

      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}
      {!error && versions.length === 0 && (
        <Alert severity="info" sx={{ mb: 3 }}>Es wurde noch kein Regelwerk veröffentlicht.</Alert>
      )}

      {/* Current version, and the comparison with other versions */}
      {versions.length > 0 && !compareMode && (
        <Paper variant="outlined" sx={{ p: 2, mb: 5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
            <Box>
              {selected && <Typography variant="subtitle2">{versionLabel(selected)}</Typography>}
              {selected && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Veröffentlicht am {convertTimestamp(selected.createdAt)}{selected.createdByName ? ` von ${selected.createdByName}` : ''}
                  {selected.updatedAt ? `, bearbeitet am ${convertTimestamp(selected.updatedAt)}${selected.updatedByName ? ` von ${selected.updatedByName}` : ''}` : ''}
                  {selected.changeNote ? ` — ${selected.changeNote}` : ''}
                </Typography>
              )}
            </Box>
            {versions.length > 1 && (
              <Button variant="outlined" startIcon={<CompareArrowsIcon />} sx={{ flexShrink: 0 }}
                onClick={() => setParam({ vergleich: '' })}>
                Änderungen anzeigen
              </Button>
            )}
          </Stack>
        </Paper>
      )}
      {versions.length > 0 && compareMode && (
        <Paper variant="outlined" sx={{ p: 2, mb: 5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
            <TextField select size="small" label="Version" value={selectedNumber ?? ''} sx={{ minWidth: 220, flex: 1 }}
              onChange={e => setParam({ version: e.target.value === String(currentNumber) ? null : e.target.value })}>
              {versions.map(v => (
                <MenuItem key={v.versionNumber} value={v.versionNumber}>
                  {versionLabel(v)}{v.current ? ' (aktuell)' : ''}
                </MenuItem>
              ))}
            </TextField>
            <TextField select size="small" label="Verglichen mit" value={baseNumber ?? ''} sx={{ minWidth: 220, flex: 1 }}
              onChange={e => setParam({ vergleich: e.target.value })}>
              {versions.filter(v => v.versionNumber !== selectedNumber).map(v => (
                <MenuItem key={v.versionNumber} value={v.versionNumber}>
                  {versionLabel(v)}{v.current ? ' (aktuell)' : ''}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
          <Stack direction="row" spacing={2} sx={{ mt: 1.5, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 1 }}>
            <FormControlLabel control={<Switch checked={onlyChanges} onChange={e => setOnlyChanges(e.target.checked)} />}
              label="Nur Änderungen" />
            <Stack direction="row" spacing={1}>
              {isModerator(auth.roles) && selected?.content && (
                <Button startIcon={<EditIcon />} disabled={openingEditor} onClick={() => openEditor('edit', selected.versionNumber)}>
                  Version {selected.versionNumber} bearbeiten
                </Button>
              )}
              <Button startIcon={<CloseIcon />} onClick={() => setParam({ version: null, vergleich: null })}>
                Zur aktuellen Version
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}

      {compareMode ? (
        baseNumber == null ? (
          <Alert severity="info">Es gibt keine andere Version zum Vergleichen.</Alert>
        ) : !diff ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
        ) : (
          <>
            <Alert severity={diff.changeCount ? 'info' : 'success'} sx={{ mb: 4 }}>
              {diff.changeCount === 0 && diff.renumberCount === 0
                ? 'Die beiden Versionen sind gleich.'
                : `${diff.changeCount} ${diff.changeCount === 1 ? 'Abschnitt' : 'Abschnitte'} geändert`
                  + (diff.renumberCount ? `, ${diff.renumberCount} nur neu nummeriert` : '')
                  + ` von Version ${olderNumber} zu Version ${newerNumber}.`}
              {' '}<Box component="ins" sx={{ bgcolor: 'rgba(102,187,106,0.22)', color: '#a5d6a7', textDecoration: 'none', px: 0.5 }}>Hinzugefügt</Box>
              {' '}<Box component="del" sx={{ bgcolor: 'rgba(239,83,80,0.2)', color: '#ef9a9a', px: 0.5 }}>Entfernt</Box>
            </Alert>
            <DiffEntries title="Allgemeine Infos" entries={diff.general} onlyChanges={onlyChanges} />
            <DiffEntries title="Das Regelwerk" entries={diff.bylaws} onlyChanges={onlyChanges} />
          </>
        )
      ) : selected?.content ? (
        <>
      {/* General Rules (Card Grid) */}
      <Typography variant="h5" sx={{ fontWeight: 'bold', mb: 3 }}>
        Allgemeine Infos
      </Typography>
      <Grid container spacing={3} sx={{ mb: 6 }}>
        {generalRules.map((rule) => (
          <Grid size={{ xs: 12, sm: 6 }} key={rule.title}>
            <Card sx={{ height: '100%', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <CardContent>
                <Typography variant="subtitle1" color="primary.main" sx={{ fontWeight: 'bold', mb: 1 }}>
                  {rule.title}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                  {rule.text}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
      {/* Detailed Bylaws Section */}
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mb: 3 }}>
        <GavelIcon color="primary" />
        <Typography variant="h5" sx={{ fontWeight: 'bold' }}>
          Das Regelwerk
        </Typography>
      </Stack>

      {/* Search Input */}
      <Box sx={{ mb: 4 }}>
        <TextField
          fullWidth
          variant="outlined"
          placeholder="Regelwerk durchsuchen..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon color="action" />
                </InputAdornment>
              ),
              endAdornment: searchQuery && (
                <InputAdornment position="end">
                  <IconButton aria-label="Suche leeren" onClick={() => setSearchQuery('')} edge="end" size="small">
                    <ClearIcon />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
          sx={{
            bgcolor: 'rgba(255, 255, 255, 0.02)',
            borderRadius: 2,
            '& fieldset': {
              borderColor: 'rgba(255, 255, 255, 0.08)',
            },
            '&:hover fieldset': {
              borderColor: 'primary.main',
            },
            '&.Mui-focused fieldset': {
              borderColor: 'primary.main',
            }
          }}
        />
      </Box>

      {/* Unified Bylaws Document */}
      <Paper sx={{
        p: { xs: 3, md: 5 },
        bgcolor: 'rgba(255,255,255,0.01)',
        border: '1px solid rgba(255,255,255,0.05)',
        borderRadius: 3,
        boxShadow: '0 8px 32px rgba(0,0,0,0.2)'
      }}>
        {filteredBylaws.length > 0 ? (
          filteredBylaws.map((item, idx) => {
            const next = filteredBylaws[idx + 1];
            return (
            <Fragment key={item.id ?? `${item.number}-${item.title}`}>
            <Box sx={{
              mb: next && next.level > 0 ? 2.5 : 0,
              ml: { xs: item.level * 2, md: item.level * 3 },
              ...(item.level > 0 && { pl: 2, borderLeft: '2px solid rgba(255,255,255,0.08)' }),
            }}>
              <Typography variant={item.level === 0 ? 'h6' : 'subtitle1'} color={item.level === 0 ? 'primary.main' : 'text.primary'}
                sx={{ fontWeight: 'bold', mb: item.level === 0 ? 1.5 : 1 }}>
                {highlightText(`${item.number} ${item.title}`, searchQuery)}
              </Typography>

              {item.paragraphs.map((paragraph, pIdx) => (
                <Typography key={pIdx} variant="body2" sx={{ mb: pIdx < item.paragraphs.length - 1 ? 1.5 : 0, lineHeight: 1.6, color: 'text.secondary' }}>
                  {highlightText(paragraph, searchQuery)}
                </Typography>
              ))}

            </Box>
            {next?.level === 0 && <Divider sx={{ my: 4, borderColor: 'rgba(255,255,255,0.05)' }} />}
            </Fragment>
            );
          })
        ) : (
          <Box sx={{ py: 6, textAlign: 'center' }}>
            <Typography variant="body1" color="text.secondary" sx={{ fontStyle: 'italic' }}>
              Keine Absätze gefunden, die "{searchQuery}" entsprechen.
            </Typography>
          </Box>
        )}
      </Paper>

        </>
      ) : !error && versions.length > 0 ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : null}

      {editor?.text.content && (
        <RulesEditor
          open
          base={editor.text.content}
          editing={editor.mode === 'edit' ? editor.text : undefined}
          basedOn={editor.text}
          onClose={() => setEditor(null)}
          onPublished={(version) => {
            const edited = editor.mode === 'edit';
            setEditor(null);
            setTexts(t => ({ ...t, [version.versionNumber]: version }));
            // After a new version, show what changed against the version it was based on.
            if (!edited) setParam({ version: null, vergleich: String(editor.text.versionNumber) });
            loadVersions();
          }}
        />
      )}
    </Container>
  );
}
