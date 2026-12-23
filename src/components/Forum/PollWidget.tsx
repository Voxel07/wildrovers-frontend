import { useState, useEffect, useRef, use } from 'react';
import useDiscardGuard from '../../hooks/useDiscardGuard';
import type { Poll, PollOption, WrEvent } from '../../types';
import { Link as RouterLink } from 'react-router-dom';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';

// Mui
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormControl from '@mui/material/FormControl';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import IconButton from '@mui/material/IconButton';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import BarChartIcon from '@mui/icons-material/BarChart';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import EventIcon from '@mui/icons-material/Event';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import Link from '@mui/material/Link';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';

// Eigene
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../../components/utils/AlertsManager';
import PollOptionsEditor from './PollOptionsEditor';
import EventFormDialog, { type EventFormValues } from '../Events/EventFormDialog';
import ConfirmDialog from '../utils/ConfirmDialog';
import { pollFromServer, pollToday, safePollLink, toPollPayload, validatePoll } from '../../helper/pollForm';
import { formatDateOptionLabel } from '../../helper/pollDates';
import { formatDate } from '../../helper/dateFormat';

/** Event title limit of the backend (Event.title, @Size max 200). */
const EVENT_TITLE_MAX = 200;

/** Entry of GET /forum/poll/voters. */
interface OptionVoters {
  optionId: number;
  voterNames: string[];
}

interface PollWidgetProps {
  pollData: Poll;
  canDelete?: boolean;
  onDelete: () => void;
  /** Creator of the post or moderator, and team member (events need Frischling or higher). */
  canCreateEvent?: boolean;
  isPostCreator: boolean;
  onEventCreated: () => void;
  linkedEventIds: number[];
}

/** Prefilled event form for a poll option: dates from the option, 10:00 to 18:00. */
function eventValuesForOption(poll: Poll, option: PollOption): Partial<EventFormValues> {
  const startDay = option.optionDate;
  const endDay = option.optionEndDate || option.optionDate;
  return {
    title: (poll.question || '').slice(0, EVENT_TITLE_MAX),
    eventDate: startDay ? `${startDay}T10:00` : '',
    eventEndDate: endDay ? `${endDay}T18:00` : '',
    description: `Termin aus der Umfrage: ${poll.question} (${option.optionText})`,
  };
}

export default function PollWidget(props: PollWidgetProps) {
  const { pollData, canDelete, onDelete, canCreateEvent, isPostCreator, onEventCreated, linkedEventIds } = props;
  const { auth } = useAuth();
  const alertsManagerRef = use(AlertsContext);

  const [hasVoted, setHasVoted] = useState(false);
  const [selectedOptions, setSelectedOptions] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [poll, setPoll] = useState<Poll>(pollData);
  const [voting, setVoting] = useState(false);
  const [showVoters, setShowVoters] = useState(false);
  const [voterData, setVoterData] = useState<OptionVoters[] | null>(null);
  // Ticks the user changed but has not sent yet; a reload of the post must not undo them.
  const editingVote = useRef(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [closing, setClosing] = useState(false);
  const [today, setToday] = useState(pollToday);
  const closed = Boolean(poll.closed || (poll.closingDate && poll.closingDate < today));
  const maxVotes = poll.allowMultiple && poll.maxVotes ? poll.maxVotes : null;
  const limitReached = maxVotes != null && selectedOptions.length >= maxVotes;
  const pollLink = safePollLink(poll.link);
  const isPollCreator = auth.isAuthenticated && (poll.creatorId == null ? isPostCreator : poll.creatorId === auth.userId);

  useEffect(() => setPoll(pollData), [pollData]);

  useEffect(() => {
    if (!poll.closingDate || closed) return;
    const timer = window.setInterval(() => setToday(pollToday()), 15_000);
    return () => window.clearInterval(timer);
  }, [poll.closingDate, closed]);

  const handleClosePoll = async () => {
    setConfirmClose(false);
    setClosing(true);
    try {
      const { data } = await api.post<Poll>('/forum/poll/close', null, { params: { poll: poll.id } });
      setPoll(data);
    } catch (error) {
      alertsManagerRef.current?.showAlert('error', extractErrorMessage(error));
    } finally {
      setClosing(false);
    }
  };

  // Edit poll state
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState(() => pollFromServer(pollData));
  // Event from a poll option; the dialog gets a new key per opening.
  const [eventDialog, setEventDialog] = useState<{ open: boolean; option: PollOption | null; key: number }>({ open: false, option: null, key: 0 });
  const [submittingEdit, setSubmittingEdit] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const menuOpen = Boolean(menuAnchor);

  const handleOpenEdit = () => {
    setEditForm(pollFromServer(poll));
    setEditOpen(true);
  };

  const [requestCloseEdit, confirmCloseEdit] = useDiscardGuard(editOpen, editForm, () => setEditOpen(false));

  const handleEditSubmit = () => {
    const validationError = validatePoll(editForm);
    if (validationError) {
      alertsManagerRef.current?.showAlert('warning', validationError);
      return;
    }

    setSubmittingEdit(true);
    // Options with an id are renamed (votes kept), options without one are created.
    const payload = toPollPayload(editForm);

    api.post<Poll>(`/forum/poll/update?poll=${poll.id}`, payload)
      .then(response => {
        alertsManagerRef.current?.showAlert('success', 'Umfrage aktualisiert!');
        setEditOpen(false);
        if (response.data && response.data.id) {
          setPoll(response.data);
        }
      })
      .catch(error => {
        console.error("Failed to update poll", error);
        const status = getErrorStatus(error) || 500;
        const msg = extractErrorMessage(error);
        alertsManagerRef.current?.showAlert('error', `${status}: ${msg}`);
      })
      .finally(() => {
        setSubmittingEdit(false);
      });
  };

  // Check if current user has already voted and load their votes
  useEffect(() => {
    let cancelled = false;
    if (auth.user) {
      api.get<number[]>('/forum/poll/myVotes', { params: { poll: poll.id } })
        .then(response => {
          if (cancelled) return;
          if (editingVote.current && !closed) {
            // Only drop ticks of options that no longer exist.
            setSelectedOptions(ticks => ticks.filter(id => poll.options.some(option => option.id === id)));
            return;
          }
          const votes = response.data || [];
          setSelectedOptions(votes);
          setHasVoted(votes.length > 0);
        })
        .catch(err => {
          console.error("Failed to check if user has voted", err);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      setLoading(false);
    }
    return () => { cancelled = true; };
  }, [poll, closed, auth.user]);

  // Loaded again whenever the poll changes, so names never belong to an older state.
  useEffect(() => {
    if (!showVoters) return;
    let cancelled = false;
    api.get<OptionVoters[]>('/forum/poll/voters', { params: { poll: poll.id } })
      .then(({ data }) => { if (!cancelled) setVoterData(data || []); })
      .catch(err => {
        if (cancelled) return;
        console.error("Failed to fetch voters", err);
        setShowVoters(false);
        alertsManagerRef.current?.showAlert('error', 'Fehler beim Laden der Wähler');
      });
    return () => { cancelled = true; };
  }, [poll, showVoters, alertsManagerRef]);

  const handleCheckboxChange = (optionId: number) => {
    editingVote.current = true;
    setSelectedOptions(prev =>
      prev.includes(optionId) ? prev.filter(id => id !== optionId) : [...prev, optionId]
    );
  };

  const handleVoteSubmit = () => {
    if (selectedOptions.length === 0) {
      alertsManagerRef.current?.showAlert('warning', 'Bitte wähle mindestens eine Option aus.');
      return;
    }
    if (maxVotes != null && selectedOptions.length > maxVotes) {
      alertsManagerRef.current?.showAlert('warning', `Du kannst höchstens ${maxVotes} Optionen wählen.`);
      return;
    }

    setVoting(true);
    const searchParams = new URLSearchParams();
    searchParams.append('poll', String(poll.id));
    selectedOptions.forEach(optId => searchParams.append('option', String(optId)));

    api.post<Poll>(`/forum/poll/vote?${searchParams.toString()}`)
      .then(response => {
        alertsManagerRef.current?.showAlert('success', 'Stimme erfolgreich abgegeben!');
        editingVote.current = false;
        setHasVoted(true);
        if (response.data && response.data.id) {
          setPoll(response.data);
        }
      })
      .catch(error => {
        console.error("Voting failed", error);
        const status = getErrorStatus(error) || 500;
        const data = extractErrorMessage(error);
        if (status === 409) setPoll(previous => ({ ...previous, closed: true }));
        alertsManagerRef.current?.showAlert('error', `${status}: ${data}`);
      })
      .finally(() => {
        setVoting(false);
      });
  };

  const handleOpenEventDialog = (option: PollOption) => {
    setEventDialog(d => ({ open: true, option, key: d.key + 1 }));
  };

  const handleEventCreated = (event: WrEvent) => {
    const optionId = eventDialog.option?.id;
    alertsManagerRef.current?.showAlert('success', 'Event erstellt und in den Kalender eingetragen!');
    setPoll(p => ({
      ...p,
      options: p.options.map(o => (o.id === optionId ? { ...o, eventId: event?.id ?? o.eventId } : o)),
    }));
    onEventCreated();
  };

  /** Date, event link and "create event" action shown next to an option. */
  const renderOptionExtras = (option: PollOption) => {
    const dateLabel = option.optionDate ? formatDateOptionLabel(option.optionDate, option.optionEndDate) : null;
    const showDate = dateLabel && dateLabel !== option.optionText;
    const eventYear = option.optionDate ? option.optionDate.substring(0, 4) : null;
    const optionLink = safePollLink(option.link);
    if (!showDate && !option.eventId && !canCreateEvent && !optionLink) return null;
    return (
      // At most half the row, so long date ranges wrap on phones instead of being cut off.
      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0, maxWidth: '50%' }}>
        {optionLink && (
          <Tooltip title={optionLink}>
            <IconButton
              component="a"
              href={optionLink}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Link zu „${option.optionText}“ öffnen`}
              size="small"
              color="primary"
              onClick={(e) => e.stopPropagation()}
            >
              <OpenInNewIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {showDate && (
          <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right', minWidth: 0 }}>{dateLabel}</Typography>
        )}
        {option.eventId ? (
          <Chip
            component={RouterLink}
            to={linkedEventIds.includes(option.eventId) ? `#event-${option.eventId}` : eventYear ? `/events?year=${eventYear}` : '/events'}
            onClick={() => document.getElementById(`event-${option.eventId}`)?.scrollIntoView()}
            clickable
            icon={<EventAvailableIcon />}
            label="Event"
            size="small"
            color="success"
            variant="outlined"
          />
        ) : canCreateEvent && (
          <Tooltip title="Event aus dieser Option erstellen">
            <IconButton
              aria-label="Event aus dieser Option erstellen"
              size="small"
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleOpenEventDialog(option); }}
            >
              <EventIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
    );
  };

  if (loading) {
    return null;
  }

  // Calculate total votes
  const totalVotes = poll.options.reduce((sum, opt) => sum + (opt.votes || 0), 0);

  return (
    <>
    <Card sx={{ border: '1px solid rgba(255, 152, 0, 0.25)', bgcolor: 'background.paper' }}>
      <CardContent sx={{ p: 3 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <BarChartIcon color="primary" />
            <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
              Umfrage: {poll.question}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {(canDelete || (isPollCreator && !closed)) && (
              <IconButton aria-label="Umfrage-Aktionen"
                size="small"
                onClick={(e) => setMenuAnchor(e.currentTarget)}
              >
                <MoreVertIcon fontSize="small" />
              </IconButton>
            )}
          </Stack>
        </Stack>

        {pollLink && (
          <Link
            href={pollLink}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mb: 2, maxWidth: '100%', overflowWrap: 'anywhere' }}
          >
            <OpenInNewIcon sx={{ fontSize: '1rem', flexShrink: 0 }} />
            {pollLink}
          </Link>
        )}
        {(closed || poll.closingDate) && (
          <Chip
            size="small"
            variant="outlined"
            label={closed ? 'Umfrage beendet' : `Abstimmung bis ${formatDate(poll.closingDate)}`}
            sx={{ mb: 2 }}
          />
        )}
        {!closed && !hasVoted && auth.user ? (
          <FormControl component="fieldset" sx={{ width: '100%' }}>
            {poll.allowMultiple ? (
              <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                {maxVotes != null && (
                  <Typography variant="caption" color="text.secondary" sx={{ mb: 1 }}>
                    Wähle bis zu {maxVotes} Optionen ({selectedOptions.length}/{maxVotes})
                  </Typography>
                )}
                {poll.options.map((option) => (
                  <Stack key={option.id} direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          color="primary"
                          checked={selectedOptions.includes(option.id)}
                          disabled={limitReached && !selectedOptions.includes(option.id)}
                          onChange={() => handleCheckboxChange(option.id)}
                        />
                      }
                      label={option.optionText}
                      sx={{ mb: 1 }}
                    />
                    {renderOptionExtras(option)}
                  </Stack>
                ))}
              </Box>
            ) : (
              <RadioGroup
                value={selectedOptions[0] || ''}
                onChange={(e) => { editingVote.current = true; setSelectedOptions([Number(e.target.value)]); }}
              >
                {poll.options.map((option) => (
                  <Stack key={option.id} direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                    <FormControlLabel
                      value={option.id}
                      control={<Radio color="primary" />}
                      label={option.optionText}
                      sx={{ mb: 1 }}
                    />
                    {renderOptionExtras(option)}
                  </Stack>
                ))}
              </RadioGroup>
            )}
            <Button
              variant="contained"
              color="primary"
              onClick={handleVoteSubmit}
              disabled={voting}
              sx={{ mt: 2, width: 'fit-content' }}
            >
              {voting ? 'Wird übermittelt...' : 'Abstimmen'}
            </Button>
          </FormControl>
        ) : (
          <Box sx={{ width: '100%' }}>
            {poll.options.map((option) => {
              const optVotes = option.votes || 0;
              const percentage = totalVotes > 0 ? Math.round((optVotes / totalVotes) * 100) : 0;
              const isUserChoice = selectedOptions.includes(option.id);
              const voterEntry = voterData?.find(v => v.optionId === option.id);
              const names = voterEntry?.voterNames || [];

              return (
                <Box key={option.id} sx={{ mb: 2 }}>
                  {/* Wraps on phones: the vote count moves below the option text */}
                  <Stack direction="row" spacing={2} useFlexGap sx={{ justifyContent: 'space-between', mb: 0.5, flexWrap: 'wrap', rowGap: 0.5 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: isUserChoice ? 'bold' : 'normal' }}>
                        {option.optionText}
                      </Typography>
                      {isUserChoice && <CheckCircleIcon color="success" sx={{ fontSize: '1rem' }} />}
                    </Stack>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0, ml: 'auto', maxWidth: '100%' }}>
                      {renderOptionExtras(option)}
                      <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>
                        {optVotes} {optVotes === 1 ? 'Stimme' : 'Stimmen'} ({percentage}%)
                      </Typography>
                    </Stack>
                  </Stack>
                  <LinearProgress
                    variant="determinate"
                    value={percentage}
                    sx={{
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: 'rgba(255,255,255,0.05)',
                      '& .MuiLinearProgress-bar': {
                        borderRadius: 4,
                        backgroundColor: isUserChoice ? 'success.main' : 'primary.main',
                      }
                    }}
                  />
                  {/* Voter names directly under each option */}
                  {showVoters && voterData && (
                    <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                      {names.length > 0 ? names.join(', ') : 'Keine Stimmen'}
                    </Typography>
                  )}
                </Box>
              );
            })}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
              Stimmen insgesamt: {totalVotes} {!closed && !auth.user && ' (Bitte einloggen, um abzustimmen)'}
            </Typography>

            {poll.anonymous && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, fontStyle: 'italic' }}>
                Anonyme Umfrage — Stimmen sind nicht sichtbar
              </Typography>
            )}
          </Box>
        )}

        {/* Action buttons at bottom */}
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', mt: 2 }}>
          <Box>
            {!closed && hasVoted && auth.user && (
              <Button
                variant="outlined"
                color="secondary"
                size="small"
                onClick={() => { editingVote.current = true; setHasVoted(false); }}
              >
                Stimme ändern
              </Button>
            )}
          </Box>
          <Box>
            {!poll.anonymous && totalVotes > 0 && (
              <Button
                variant="text"
                size="small"
                onClick={() => { setVoterData(null); setShowVoters(!showVoters); }}
              >
                {showVoters ? 'Stimmen ausblenden' : 'Stimmen anzeigen'}
              </Button>
            )}
          </Box>
        </Stack>
      </CardContent>
    </Card>

    {/* Burger menu for edit/delete */}
    <Menu
      anchorEl={menuAnchor}
      open={menuOpen}
      onClose={() => setMenuAnchor(null)}
      slotProps={{ paper: { sx: { bgcolor: 'background.paper', backgroundImage: 'none', border: '1px solid rgba(255,255,255,0.08)' } } }}
    >
      {(isPollCreator || canDelete) && !closed && (
        <MenuItem onClick={() => { setMenuAnchor(null); handleOpenEdit(); }}>
          <EditIcon fontSize="small" sx={{ mr: 1 }} /> Bearbeiten
        </MenuItem>
      )}
      {isPollCreator && !closed && (
        <MenuItem disabled={closing} onClick={() => { setMenuAnchor(null); setConfirmClose(true); }}>
          <CheckCircleIcon fontSize="small" sx={{ mr: 1 }} /> Umfrage beenden
        </MenuItem>
      )}
      {canDelete && (
        <MenuItem onClick={() => { setMenuAnchor(null); onDelete(); }} sx={{ color: 'error.main' }}>
          <DeleteIcon fontSize="small" sx={{ mr: 1 }} /> Löschen
        </MenuItem>
      )}
    </Menu>
    <ConfirmDialog
      open={confirmClose}
      title="Umfrage beenden?"
      message="Danach können keine Stimmen mehr abgegeben oder geändert werden."
      confirmLabel="Umfrage beenden"
      onConfirm={handleClosePoll}
      onCancel={() => setConfirmClose(false)}
    />

    {confirmCloseEdit}
    {/* Edit Poll Dialog */}
    <Dialog
      open={editOpen}
      onClose={requestCloseEdit}
      maxWidth="sm"
      fullWidth
      slotProps={{ paper: {
        sx: {
          bgcolor: 'background.paper',
          backgroundImage: 'none',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 2
        }
      } }}
    >
      <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>
        Umfrage bearbeiten
      </DialogTitle>
      <DialogContent dividers sx={{ borderBottom: '1px solid rgba(255,255,255,0.08)', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        <PollOptionsEditor value={editForm} onChange={setEditForm} allowReplace={false} canSetDeadline={isPollCreator} autoFocus />
      </DialogContent>
      <DialogActions sx={{ p: 2.5 }}>
        <Button onClick={requestCloseEdit} color="inherit">
          Abbrechen
        </Button>
        <Button
          onClick={handleEditSubmit}
          variant="contained"
          color="primary"
          disabled={submittingEdit}
        >
          {submittingEdit ? 'Wird gespeichert...' : 'Speichern'}
        </Button>
      </DialogActions>
    </Dialog>

    {/* Event from a poll option */}
    {eventDialog.option && (
      <EventFormDialog
        key={eventDialog.key}
        open={eventDialog.open}
        onClose={() => setEventDialog(d => ({ ...d, open: false }))}
        onSaved={handleEventCreated}
        initialValues={eventValuesForOption(poll, eventDialog.option)}
        pollOptionId={eventDialog.option.id}
        title="Event aus Umfrage-Option erstellen"
      />
    )}
    </>
  );
}
