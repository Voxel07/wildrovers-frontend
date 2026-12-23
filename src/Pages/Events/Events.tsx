import { useState, useEffect, useMemo, useRef, use, type ElementType } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertsContext } from '../../components/utils/AlertsManager';
import useAuth from '../../context/useAuth';
import api, { extractErrorMessage } from '../../helper/api';
import { formatDate, formatDateTime, formatTime, toDate } from '../../helper/dateFormat';
import { hasRequiredRole, isModerator } from '../../helper/converter';
import EventFormDialog, { type EventFormValues } from '../../components/Events/EventFormDialog';
import PackingProgressBorder from '../../components/Events/PackingProgressBorder';
import { daysBetween, eventHasPassed, PAST_EVENT_HINT } from '../../helper/events';
import type { AttendanceStatus, User, WrEvent } from '../../types';
import type { SvgIconProps } from '@mui/material/SvgIcon';

// Material UI
import {
  Alert,
  Box,
  CircularProgress,
  Container,
  Typography,
  Button,
  Grid,
  Card,
  CardContent,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Stack,
  IconButton,
  Tooltip,
  Chip,
  Menu,
  MenuItem
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import ForumIcon from '@mui/icons-material/Forum';
import AddBoxIcon from '@mui/icons-material/AddBox';
import WarningIcon from '@mui/icons-material/Warning';
import LockIcon from '@mui/icons-material/Lock';
import PersonAddAlt1Icon from '@mui/icons-material/PersonAddAlt1';
import LuggageIcon from '@mui/icons-material/Luggage';

const ATTENDANCE_OPTIONS = [
  { status: 'YES', label: 'Zusagen', color: 'success' },
  { status: 'NO', label: 'Absagen', color: 'error' },
  { status: 'MAYBE', label: 'Vielleicht', color: 'warning' },
] as const;

interface EventModalState {
  open: boolean;
  eventId: number | null;
  initialValues: Partial<EventFormValues>;
  key: number;
}

const CLOSED_MODAL: EventModalState = { open: false, eventId: null, initialValues: {}, key: 0 };

function PermissionNotice({ icon: Icon, text }: { icon: ElementType<SvgIconProps>; text: string }) {
  return (
    <Stack
      direction="row"
      spacing={1.5}
      sx={{
        alignItems: 'center',
        justifyContent: 'center',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        p: 2,
        borderRadius: 2,
        bgcolor: 'rgba(0,0,0,0.2)',
        color: 'text.secondary',
        fontStyle: 'italic',
        mx: 'auto'
      }}
    >
      <Icon sx={{ fontSize: '1.2rem', color: 'primary.main' }} />
      <Typography variant="body2">{text}</Typography>
    </Stack>
  );
}

export default function Events() {
  const { auth, ready } = useAuth();
  const alertsManagerRef = use(AlertsContext);
  const isLoggedIn = auth.isAuthenticated;
  // Vorstand and Admin may edit or delete what others created, as in the backend.
  const canModerate = isModerator(auth?.roles);
  const currentUsername = auth?.user;
  const isTeamMember = isLoggedIn && hasRequiredRole(auth.roles, 'Frischling');
  const canManageAttendance = isLoggedIn && canModerate;

  const [events, setEvents] = useState<WrEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState<string | null>(null);
  // The dialog gets a new key per opening, so its form starts from initialValues.
  const [modal, setModal] = useState(CLOSED_MODAL);
  const [searchParams] = useSearchParams();

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [eventToDelete, setEventToDelete] = useState<WrEvent | null>(null);
  // ?year=2027 opens that year (links from polls whose event lies in another year).
  const [selectedYear, setSelectedYear] = useState(() => {
    const year = Number(searchParams.get('year'));
    return Number.isInteger(year) && year >= 1900 && year <= 9999 ? year : new Date().getFullYear();
  });
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [menuEventId, setMenuEventId] = useState<number | null>(null);
  const [participantEventId, setParticipantEventId] = useState<number | null>(null);
  const [participantDetails, setParticipantDetails] = useState<WrEvent | null>(null);
  const [participantError, setParticipantError] = useState<string | null>(null);
  const [teamMembers, setTeamMembers] = useState<User[]>([]);
  const [eventYears, setEventYears] = useState<number[]>([]);
  const [eventRevision, setEventRevision] = useState(0);
  // The page area scrolls on its own; on load it centres the current event (see below).
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef(new Map<number, HTMLElement>());
  const centredYear = useRef<number | null>(null);
  // The site footer stays visible below the page, so the window itself does not scroll.
  const [footerHeight, setFooterHeight] = useState(() => document.querySelector('footer')?.offsetHeight ?? 0);
  useEffect(() => {
    const footer = document.querySelector('footer');
    if (!footer) return;
    const observer = new ResizeObserver(() => setFooterHeight(footer.offsetHeight));
    observer.observe(footer);
    return () => observer.disconnect();
  }, []);

  const fetchEventYears = () => {
    api.get<number[]>('/event/years')
      .then(res => setEventYears(res.data))
      .catch(err => console.error("Error fetching event years", err));
  };

  useEffect(() => {
    if (eventYears.length > 0) setSelectedYear(year => eventYears.includes(year) ? year : eventYears[eventYears.length - 1]);
  }, [eventYears]);

  useEffect(() => {
    if (ready) fetchEventYears();
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const { signal } = controller;
    api.get<WrEvent[]>('/event', { params: { year: selectedYear, summary: true }, signal })
      .then(({ data }) => {
        if (signal.aborted) return;
        setEvents(data);
        setEventsError(null);
      })
      .catch(err => {
        if (signal.aborted) return;
        console.error("Error fetching events", err);
        setEventsError(extractErrorMessage(err));
      })
      .finally(() => { if (!signal.aborted) setEventsLoading(false); });
    return () => controller.abort();
  }, [selectedYear, ready, auth.userId, auth.roles, eventRevision]);

  useEffect(() => {
    if (participantEventId === null || !isTeamMember) return;
    const controller = new AbortController();
    const { signal } = controller;

    Promise.all([
      api.get<WrEvent>(`/event/${participantEventId}`, { signal }),
      canManageAttendance ? api.get<User[]>('/user/members', { signal }) : Promise.resolve({ data: [] }),
    ]).then(([event, members]) => {
      if (!signal.aborted) {
        setParticipantDetails(event.data);
        setTeamMembers(members.data);
      }
    }).catch(err => {
      if (!signal.aborted) setParticipantError(extractErrorMessage(err) || 'Teilnahmen konnten nicht geladen werden.');
    });
    return () => controller.abort();
  }, [participantEventId, isTeamMember, canManageAttendance]);

  const handleOpenAdd = () => {
    setModal(m => ({ open: true, eventId: null, initialValues: {}, key: m.key + 1 }));
  };

  const handleOpenEdit = (event: WrEvent) => {
    // LocalDateTime string to the form's format (yyyy-MM-ddTHH:mm)
    setModal(m => ({
      open: true,
      eventId: event.id,
      initialValues: {
        title: event.title,
        description: event.description || '',
        eventDate: event.eventDate ? event.eventDate.substring(0, 16) : '',
        eventEndDate: event.eventEndDate ? event.eventEndDate.substring(0, 16) : '',
        location: event.location ?? ''
      },
      key: m.key + 1
    }));
  };

  const handleCloseModal = () => {
    setModal(m => ({ ...m, open: false }));
  };

  const handleOpenDelete = (event: WrEvent) => {
    setEventToDelete(event);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (!eventToDelete) return;
    api.delete(`/event/${eventToDelete.id}`)
      .then(() => {
        setDeleteDialogOpen(false);
        setEventToDelete(null);
        fetchEventYears();
        setEventRevision(value => value + 1);
      })
      .catch(err => {
        console.error("Error deleting event", err);
        alertsManagerRef.current?.showAlert('error', extractErrorMessage(err) || 'Löschen fehlgeschlagen.');
      });
  };

  const handleCloseDelete = () => {
    setDeleteDialogOpen(false);
    setEventToDelete(null);
  };

  const handleAttendance = (eventId: number, status: AttendanceStatus) => {
    api.post(`/event/${eventId}/attendance`, { status })
      .then(() => {
        setEventRevision(value => value + 1);
      })
      .catch(err => {
        console.error("Error setting attendance", err);
        alertsManagerRef.current?.showAlert('error', extractErrorMessage(err) || 'Teilnahme konnte nicht gespeichert werden.');
      });
  };

  const openParticipantDialog = (event: WrEvent) => {
    setParticipantDetails(null);
    setParticipantError(null);
    setTeamMembers([]);
    setParticipantEventId(event.id);
  };

  const handleAttendanceForUser = (userId: number, status: AttendanceStatus) => {
    if (participantEventId === null) return;
    api.post<WrEvent>(`/event/${participantEventId}/attendance/${userId}`, { status })
      .then(({ data }) => {
        setParticipantDetails(current => current?.id === data.id ? data : current);
        setEventRevision(value => value + 1);
      })
      .catch(err => {
        console.error("Error setting attendance for user", err);
      });
  };

  /** "05.03.2027" and "09:30 – 18:00 Uhr" (or "09:30 Uhr bis 06.03.2027, 18:00 Uhr"). */
  const parseEventDate = (startDateStr: string | null | undefined, endDateStr: string | null | undefined) => {
    const start = toDate(startDateStr);
    if (!start) return { dateTextOnly: startDateStr ?? '', timeTextOnly: '' };
    const dateTextOnly = formatDate(start);
    const end = toDate(endDateStr);
    let timeTextOnly = `${formatTime(start)} Uhr`;
    if (end && start.toDateString() === end.toDateString()) {
      timeTextOnly = `${formatTime(start)} – ${formatTime(end)} Uhr`;
    } else if (end) {
      timeTextOnly = `${formatTime(start)} Uhr bis ${formatDateTime(end)} Uhr`;
    }
    return { dateTextOnly, timeTextOnly };
  };

  const participantEvent = participantDetails?.id === participantEventId ? participantDetails : null;

  const sortedEvents = useMemo(
    () => events
      .filter(e => e.eventDate && new Date(e.eventDate).getFullYear() === selectedYear)
      .sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime()),
    [events, selectedYear],
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // The next upcoming event (running and today's included)
  const nextEvent = sortedEvents.find(e => !eventHasPassed(e)) ?? null;
  // Centred on load: the next event, or the last one of a year that is over.
  const focusEventId = (nextEvent ?? sortedEvents[sortedEvents.length - 1])?.id ?? null;

  // Once per year shown (not after every RSVP): glide the page so the current event sits in its middle.
  useEffect(() => {
    if (focusEventId === null || centredYear.current === selectedYear) return;
    if (!listRef.current || !itemRefs.current.has(focusEventId)) return;
    centredYear.current = selectedYear;
    // Two frames: the cards are laid out and painted before the distance is measured.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const page = listRef.current;
        const item = itemRefs.current.get(focusEventId);
        if (!page || !item) return;
        const pageBox = page.getBoundingClientRect();
        const itemBox = item.getBoundingClientRect();
        const top = page.scrollTop + itemBox.top - pageBox.top - (page.clientHeight - itemBox.height) / 2;
        page.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusEventId, selectedYear]);

  return (
    // Fixed height between the navbar (65px) and the footer: the window does not scroll, this
    // whole area does (header included), so the wheel works anywhere on the page.
    <Box
      ref={listRef}
      sx={{ bgcolor: 'background.default', height: `calc(100dvh - 65px - ${footerHeight}px)`, minHeight: 420, overflowY: 'auto', overscrollBehavior: 'contain' }}
    >
      <Container maxWidth="md" sx={{ py: { xs: 4, md: 8 } }}>
        <Typography variant="h3" color="primary" align="center" sx={{ fontWeight: 'bold', mb: 2 }}>
          Anstehende Events
        </Typography>

        {isTeamMember ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', mb: 6 }}>
            <Button
              variant="contained"
              color="primary"
              startIcon={<AddBoxIcon />}
              onClick={handleOpenAdd}
              sx={{ px: 4, py: 1.2 }}
            >
              Event hinzufügen
            </Button>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', justifyContent: 'center', mb: 6 }}>
            <PermissionNotice
              icon={LockIcon}
              text={!isLoggedIn 
                ? "Bitte einloggen, um Events zu erstellen oder zu bearbeiten." 
                : "Mindestens Rang 'Frischling' benötigt, um Events zu erstellen oder zu bearbeiten."
              }
            />
          </Box>
        )}

        {/* Year Filter Chips */}
        {(() => {
          const uniqueYears = eventYears;
          if (uniqueYears.length <= 1) return null;
          return (
            <Stack direction="row" spacing={1.5} sx={{ justifyContent: 'center', mb: 6, flexWrap: 'wrap', gap: 1 }}>
              {uniqueYears.map(year => (
                <Chip
                  key={year}
                  label={year}
                  clickable
                  color={selectedYear === year ? "primary" : "default"}
                  variant={selectedYear === year ? "filled" : "outlined"}
                  onClick={() => setSelectedYear(year)}
                  sx={{
                    fontSize: '0.95rem',
                    py: 2,
                    px: 1.5,
                    fontWeight: 'bold',
                    transition: 'all 0.2s ease',
                    '&:hover': {
                      borderColor: 'primary.main',
                      bgcolor: selectedYear === year ? 'primary.main' : 'rgba(255, 152, 0, 0.08)'
                    }
                  }}
                />
              ))}
            </Stack>
          );
        })()}

        {eventsError && (
          <Alert
            severity="error"
            sx={{ mb: 4 }}
            action={<Button color="inherit" size="small" onClick={() => { fetchEventYears(); setEventRevision(value => value + 1); }}>Erneut versuchen</Button>}
          >
            Die Events konnten nicht geladen werden: {eventsError}
          </Alert>
        )}

        {/* Timeline representation */}
        <Box>
        {(() => {
          if (sortedEvents.length === 0 && eventsLoading) {
            return <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>;
          }
          if (sortedEvents.length === 0 && eventsError) return null;
          if (sortedEvents.length === 0) {
            return (
              <Typography align="center" color="text.secondary" sx={{ fontStyle: 'italic', py: 4 }}>
                Aktuell sind keine Termine für das Jahr {selectedYear} eingetragen.
              </Typography>
            );
          }

          return (
            <Box sx={{ position: 'relative' }}>
              {sortedEvents.map((event, index) => {
                const isCreator = event.creatorName === currentUsername;
                const canModify = isTeamMember && (isCreator || canModerate);
                                // Over: members can no longer answer; Vorstand/Admin use "Teilnehmer".
                const isPast = eventHasPassed(event);
                const isFuture = !isPast;
                const canRespond = isLoggedIn && !isPast;
                // Packing lists are for the team (the backend allows Frischling and up).
                const packing = event.packingProgress;
                const showPackingBorder = isTeamMember && !isPast && !!packing && packing.sharedRequired > 0;
                const packingHint = packing && packing.sharedRequired > 0
                  ? `Packliste · ${packing.sharedPacked} von ${packing.sharedRequired} gemeinsamen Teilen gepackt`
                  : 'Packliste';
                const isNextEvent = nextEvent && nextEvent.id === event.id;
                const daysToNext = isNextEvent ? daysBetween(today, event.eventDate) : 0;
                // Negative while an event of several days is running.
                const countdown = daysToNext < 0 ? 'Läuft gerade' : daysToNext === 0 ? 'Heute!' : null;
                const daysSincePrevious = index > 0 ? daysBetween(sortedEvents[index - 1].eventDate, event.eventDate) : 0;
                const { dateTextOnly, timeTextOnly } = parseEventDate(event.eventDate, event.eventEndDate);

                return (
                  <Box key={event.id}>
                    {/* Days counter between adjacent events */}
                    {index > 0 && (
                      <Grid container spacing={2} sx={{ position: 'relative', my: 1.5 }}>
                        <Grid size={{ xs: 3.5, sm: 2.5 }} />
                        <Grid size={{ xs: 1, sm: 1 }} sx={{ display: { xs: 'none', sm: 'flex' }, justifyContent: 'center', position: 'relative', height: 40 }}>
                          <Box sx={{
                            width: '2px',
                            bgcolor: 'rgba(255, 152, 0, 0.25)',
                            position: 'absolute',
                            top: 0,
                            bottom: 0,
                            left: '50%',
                            transform: 'translateX(-50%)',
                            zIndex: 1
                          }} />
                          <Chip
                            label={`${daysSincePrevious} T.`}
                            title={`${daysSincePrevious} Tage zwischen den Terminen`}
                            size="small"
                            sx={{
                              zIndex: 2,
                              height: 20,
                              fontSize: '0.65rem',
                              bgcolor: 'background.default',
                              color: 'text.secondary',
                              border: '1px solid rgba(255, 152, 0, 0.3)',
                              px: 0.5,
                              alignSelf: 'center'
                            }}
                          />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 8.5 }} />
                      </Grid>
                    )}

                    {/* Main Event Row (the part centred on load) */}
                    <Grid
                      container
                      spacing={2}
                      sx={{ alignItems: 'stretch' }}
                      ref={(el: HTMLDivElement | null) => {
                        if (el) itemRefs.current.set(event.id, el);
                        else itemRefs.current.delete(event.id);
                      }}
                    >
                      {/* Left Column: Date & Time (desktop only) */}
                      <Grid size={{ xs: 3.5, sm: 2.5 }} sx={{ display: { xs: 'none', sm: 'flex' }, flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center', pr: { xs: 1, sm: 2 } }}>
                        <Typography variant="body1" sx={{ fontWeight: 'bold', color: isFuture ? 'primary.main' : 'text.disabled', textAlign: 'right', fontSize: { xs: '0.85rem', sm: '1rem' } }}>
                          {dateTextOnly}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right', fontSize: { xs: '0.7rem', sm: '0.75rem' }, opacity: isFuture ? 1 : 0.6 }}>
                          {timeTextOnly}
                        </Typography>
                        {isNextEvent && (
                          <Chip
                            label={countdown ?? `In ${daysToNext} T.`}
                            title={countdown ?? `In ${daysToNext} Tagen`}
                            color="primary"
                            size="small"
                            sx={{
                              mt: 0.8,
                              fontWeight: 'bold',
                              fontSize: '0.65rem',
                              height: 18,
                              boxShadow: '0 0 8px rgba(255, 152, 0, 0.4)'
                            }}
                          />
                        )}
                      </Grid>

                      {/* Middle Column: Line Segment and Circle Node */}
                      <Grid size={{ xs: 1, sm: 1 }} sx={{ position: 'relative', display: { xs: 'none', sm: 'flex' }, justifyContent: 'center' }}>
                        <Box sx={{
                          width: '2px',
                          bgcolor: 'rgba(255, 152, 0, 0.25)',
                          position: 'absolute',
                          top: index === 0 ? '50%' : 0,
                          bottom: index === sortedEvents.length - 1 ? '50%' : 0,
                          left: '50%',
                          transform: 'translateX(-50%)',
                          zIndex: 1
                        }} />
                        <Box sx={{
                          width: { xs: 12, sm: 16 },
                          height: { xs: 12, sm: 16 },
                          borderRadius: '50%',
                          bgcolor: isFuture ? 'primary.main' : 'rgba(255,255,255,0.2)',
                          border: '3px solid',
                          borderColor: 'background.default',
                          boxShadow: isFuture ? '0 0 10px rgba(255, 152, 0, 0.5)' : 'none',
                          position: 'absolute',
                          top: '50%',
                          transform: 'translate(-50%, -50%)',
                          left: '50%',
                          zIndex: 2
                        }} />
                      </Grid>

                      {/* Right Column: Card */}
                      <Grid size={{ xs: 12, sm: 8.5 }} sx={{ display: 'flex' }}>
                        {/* The wrapper moves on hover, so the packing outline moves with the card. */}
                        <Box sx={{ position: 'relative', display: 'flex', width: '100%', transition: 'transform 0.3s ease', '&:hover': { transform: 'translateX(4px)' } }}>
                        <Card sx={{
                          border: '1px solid rgba(255, 255, 255, 0.08)',
                          bgcolor: isFuture ? 'rgba(255, 255, 255, 0.02)' : 'rgba(255, 255, 255, 0.005)',
                          transition: 'all 0.3s ease',
                          width: '100%',
                          opacity: isFuture ? 1 : 0.55,
                          filter: isFuture ? 'none' : 'grayscale(0.9)',
                          '&:hover': {
                            borderColor: isFuture ? 'primary.main' : 'rgba(255,255,255,0.15)'
                          }
                        }}>
                          <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
                            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <Box>
                                <Typography variant="h5" sx={{ fontWeight: 'bold', mb: 1.5, color: isFuture ? 'text.primary' : 'text.secondary', fontSize: { xs: '1.15rem', sm: '1.4rem' } }}>
                                  {event.title}
                                </Typography>
                                <Stack direction="row" spacing={2} sx={{ mb: 2, flexWrap: 'wrap', rowGap: 0.5 }}>
                                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }} color="text.secondary">
                                    <LocationOnIcon sx={{ fontSize: '1.1rem' }} />
                                    <Typography variant="subtitle2">
                                      {event.location}
                                    </Typography>
                                  </Stack>
                                </Stack>
                              </Box>
                              <Stack direction="row" spacing={0.5} sx={{ display: { xs: 'flex', sm: 'none' }, alignItems: 'center', flexShrink: 0, ml: 'auto', mr: 1 }}>
                                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }} color="text.secondary">
                                  <CalendarMonthIcon sx={{ fontSize: '1.1rem' }} />
                                  <Typography variant="subtitle2">
                                    {dateTextOnly}
                                  </Typography>
                                  <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                                    {timeTextOnly}
                                  </Typography>
                                  {isNextEvent && (
                                    <Chip
                                      label={countdown ?? `In ${daysToNext} T.`}
                                      color="primary"
                                      size="small"
                                      sx={{ fontWeight: 'bold', fontSize: '0.65rem', height: 18, ml: 1.5 }}
                                    />
                                  )}
                                </Stack>
                              </Stack>
                              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
                                {event.forumPostId && (
                                  <Tooltip title="Im Forum diskutieren">
                                    <IconButton
                                      color="secondary"
                                      size="small"
                                      href={`/Forum/Post/${event.forumPostId}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      <ForumIcon fontSize="medium" />
                                    </IconButton>
                                  </Tooltip>
                                )}
                                {isTeamMember && (
                                  <Tooltip title={packingHint}>
                                    <IconButton
                                      color="secondary"
                                      size="small"
                                      component={Link}
                                      to={`/events/${event.id}/packliste`}
                                      aria-label={packingHint}
                                    >
                                      <LuggageIcon fontSize="medium" />
                                    </IconButton>
                                  </Tooltip>
                                )}
                                {canModify && (
                                  <IconButton aria-label="Weitere Aktionen"
                                    size="small"
                                    onClick={(e) => { setMenuAnchorEl(e.currentTarget); setMenuEventId(event.id); }}
                                  >
                                    <MoreVertIcon fontSize="small" />
                                  </IconButton>
                                )}
                              </Stack>
                            </Stack>

                            <Typography variant="body1" color="text.secondary" sx={{ lineHeight: 1.7, whiteSpace: 'pre-wrap', mb: 2 }}>
                              {event.description}
                            </Typography>

                            {/* Attendance chips – also act as buttons when logged in */}
                            <Box sx={{ mt: 2, display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
                              {ATTENDANCE_OPTIONS.map(({ status, label, color }) => (
                                <Tooltip key={status} title={isLoggedIn && isPast ? PAST_EVENT_HINT : ''}>
                                  <Chip
                                    label={`${label}: ${event.attendanceCounts?.[status] ?? 0}`}
                                    color={color}
                                    size="small"
                                    variant={event.myAttendanceStatus === status ? 'filled' : 'outlined'}
                                    onClick={canRespond ? () => handleAttendance(event.id, status) : undefined}
                                  />
                                </Tooltip>
                              ))}
                              {isLoggedIn && isPast && (
                                <LockIcon titleAccess={PAST_EVENT_HINT} sx={{ fontSize: '1rem', color: 'text.disabled' }} />
                              )}

                              {isTeamMember && (
                                <Button
                                  size="small"
                                  variant="outlined"
                                  startIcon={<PersonAddAlt1Icon />}
                                  onClick={() => openParticipantDialog(event)}
                                  sx={{ ml: 'auto' }}
                                >
                                  Teilnehmer
                                </Button>
                              )}
                            </Box>
                          </CardContent>
                        </Card>
                        {showPackingBorder && packing && (
                          <PackingProgressBorder packed={packing.sharedPacked} required={packing.sharedRequired} />
                        )}
                        </Box>
                      </Grid>
                    </Grid>
                  </Box>
                );
              })}
            </Box>
          );
        })()}
        </Box>

        {/* 3-dot menu for edit/delete */}
        <Menu
          anchorEl={menuAnchorEl}
          open={Boolean(menuAnchorEl)}
          onClose={() => { setMenuAnchorEl(null); setMenuEventId(null); }}
          transformOrigin={{ horizontal: 'right', vertical: 'top' }}
          anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
        >
          <MenuItem onClick={() => {
            const ev = events.find(e => e.id === menuEventId);
            if (ev) handleOpenEdit(ev);
            setMenuAnchorEl(null);
            setMenuEventId(null);
          }}>
            <EditIcon fontSize="small" sx={{ mr: 1 }} />
            Bearbeiten
          </MenuItem>
          <MenuItem onClick={() => {
            const ev = events.find(e => e.id === menuEventId);
            if (ev) handleOpenDelete(ev);
            setMenuAnchorEl(null);
            setMenuEventId(null);
          }} sx={{ color: 'error.main' }}>
            <DeleteIcon fontSize="small" sx={{ mr: 1 }} />
            Löschen
          </MenuItem>
        </Menu>
      </Container>

      {/* Dialog for adding/editing event */}
      <EventFormDialog
        key={modal.key}
        open={modal.open}
        onClose={handleCloseModal}
        onSaved={() => { fetchEventYears(); setEventRevision(value => value + 1); }}
        eventId={modal.eventId ?? undefined}
        initialValues={modal.initialValues}
      />

      {/* Dialog for managing participants (Admins / Vorstand) */}
      <Dialog open={isTeamMember && participantEventId !== null} onClose={() => setParticipantEventId(null)} fullWidth maxWidth="sm">
        <DialogTitle sx={{ fontWeight: 'bold', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'primary.main' }}>
          {canManageAttendance ? 'Teilnehmer verwalten' : 'Teilnehmer'}
        </DialogTitle>
        <DialogContent sx={{ p: 3 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {participantEvent?.title}
          </Typography>
          {participantError ? (
            <Typography color="error">{participantError}</Typography>
          ) : !participantEvent ? (
            <Typography color="text.secondary">Teilnahmen werden geladen …</Typography>
          ) : (
            <Stack spacing={1}>
              {ATTENDANCE_OPTIONS.map(({ status, label }) => (
                <Typography key={status} variant="body2">
                  <strong>{label}:</strong>{' '}
                  {participantEvent.attendances?.filter(entry => entry.status === status).map(entry => entry.userName).join(', ') || 'Niemand'}
                </Typography>
              ))}
              <Typography variant="body2">
                <strong>Keine Antwort:</strong> {participantEvent.nonRespondents?.join(', ') || 'Niemand'}
              </Typography>
            </Stack>
          )}
          {canManageAttendance && participantEvent && teamMembers.length > 0 && (
            <Stack spacing={1}>
              {teamMembers.map(member => {
                const current = participantEvent?.attendances?.find(a => a.userName === member.userName);
                return (
                  <Box
                    key={member.id}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                      flexWrap: 'wrap',
                      p: 1,
                      borderRadius: 1,
                      bgcolor: 'rgba(255,255,255,0.03)'
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body1" sx={{ fontWeight: 'bold' }}>{member.userName}</Typography>
                      <Typography variant="caption" color="text.secondary">{member.role}</Typography>
                    </Box>
                    <Stack direction="row" spacing={0.5}>
                      <Button
                        size="small"
                        variant={current?.status === 'YES' ? 'contained' : 'outlined'}
                        color="success"
                        onClick={() => handleAttendanceForUser(member.id, 'YES')}
                      >
                        Ja
                      </Button>
                      <Button
                        size="small"
                        variant={current?.status === 'NO' ? 'contained' : 'outlined'}
                        color="error"
                        onClick={() => handleAttendanceForUser(member.id, 'NO')}
                      >
                        Nein
                      </Button>
                      <Button
                        size="small"
                        variant={current?.status === 'MAYBE' ? 'contained' : 'outlined'}
                        color="warning"
                        onClick={() => handleAttendanceForUser(member.id, 'MAYBE')}
                      >
                        Vielleicht
                      </Button>
                    </Stack>
                  </Box>
                );
              })}
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 3, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <Button onClick={() => setParticipantEventId(null)} color="inherit">
            Schließen
          </Button>
        </DialogActions>
      </Dialog>

      {/* Custom dialog for deleting event */}
      <Dialog open={deleteDialogOpen} onClose={handleCloseDelete} fullWidth maxWidth="xs">
        <DialogTitle sx={{ fontWeight: 'bold', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'error.main', display: 'flex', alignItems: 'center', gap: 1 }}>
          <WarningIcon color="error" />
          Termin löschen?
        </DialogTitle>
        <DialogContent sx={{ p: 3, mt: 1 }}>
          <Typography variant="body1" sx={{ mb: 2 }}>
            Bist du sicher, dass du das Event <strong>{eventToDelete?.title}</strong> löschen möchtest?
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Der Kalender-Eintrag wird ebenfalls gelöscht.
            {eventToDelete?.forumPostId && !eventToDelete.reusesForumPost
              && ' Auch der Forumsbeitrag zu diesem Event wird mit allen Antworten, Umfragen und Sammelbestellungen gelöscht.'}
            {' '}Das kann nicht rückgängig gemacht werden.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 3, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <Button onClick={handleCloseDelete} color="inherit">
            Abbrechen
          </Button>
          <Button onClick={handleConfirmDelete} variant="contained" color="error">
            Löschen
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
