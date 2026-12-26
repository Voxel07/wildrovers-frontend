import { useState, useEffect, useMemo, useRef, use, type ElementType } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertsContext } from '../../components/utils/AlertsManager';
import useAuth from '../../context/useAuth';
import api, { extractErrorMessage } from '../../helper/api';
import { hasRequiredRole, isModerator } from '../../helper/converter';
import EventFormDialog, { type EventFormValues } from '../../components/Events/EventFormDialog';
import type { AttendanceStatus, WrEvent } from '../../types';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import { Alert, Box, CircularProgress, Container, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions, Stack, Menu, MenuItem } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import AddBoxIcon from '@mui/icons-material/AddBox';
import WarningIcon from '@mui/icons-material/Warning';
import LockIcon from '@mui/icons-material/Lock';
import { eventHasPassed } from '../../helper/events';
import YearChips from '../../components/utils/YearChips';
import ParticipantsDialog from '../../components/Events/ParticipantsDialog';
import EventTimelineItem from '../../components/Events/EventTimelineItem';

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
  // The year whose request has settled, successfully or not.
  const [settledYear, setSettledYear] = useState<number | null>(null);
  const [eventsError, setEventsError] = useState<string | null>(null);
  // The dialog gets a new key per opening, so its form starts from initialValues.
  const [modal, setModal] = useState(CLOSED_MODAL);
  const [searchParams] = useSearchParams();

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [eventToDelete, setEventToDelete] = useState<WrEvent | null>(null);
  // ?year=2027 opens that year (links from polls whose event lies in another year).
  const [pickedYear, setPickedYear] = useState(() => {
    const year = Number(searchParams.get('year'));
    return Number.isInteger(year) && year >= 1900 && year <= 9999 ? year : new Date().getFullYear();
  });
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [menuEventId, setMenuEventId] = useState<number | null>(null);
  // The dialog gets a new key per opening, so it starts without the previous event's data.
  const [participants, setParticipants] = useState<{ eventId: number | null; key: number }>({ eventId: null, key: 0 });
  const [eventYears, setEventYears] = useState<number[]>([]);
  const [eventRevision, setEventRevision] = useState(0);
  // Only years with events can be shown; until they are known the picked one is.
  const selectedYear = eventYears.length === 0 || eventYears.includes(pickedYear) ? pickedYear : eventYears[eventYears.length - 1];
  const eventsLoading = settledYear !== selectedYear;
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
    if (ready) fetchEventYears();
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const { signal } = controller;
    api.get<WrEvent[]>('/event', { params: { year: selectedYear }, signal })
      .then(({ data }) => {
        if (signal.aborted) return;
        setEvents(data);
        setEventsError(null);
        setSettledYear(selectedYear);
      })
      .catch(err => {
        if (signal.aborted) return;
        console.error("Error fetching events", err);
        setEventsError(extractErrorMessage(err));
        setSettledYear(selectedYear);
      });
    return () => controller.abort();
  }, [selectedYear, ready, auth.userId, auth.roles, eventRevision]);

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
    setParticipants(current => ({ eventId: event.id, key: current.key + 1 }));
  };

  const sortedEvents = useMemo(
    () => events
      .filter(e => e.eventDate && new Date(e.eventDate).getFullYear() === selectedYear)
      .sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime()),
    [events, selectedYear],
  );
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

        <YearChips years={eventYears} selected={selectedYear} onSelect={setPickedYear} />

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
          {sortedEvents.length > 0 ? (
            <Box sx={{ position: 'relative' }}>
              {sortedEvents.map((event, index) => (
                <EventTimelineItem
                  key={event.id}
                  event={event}
                  previousDate={sortedEvents[index - 1]?.eventDate}
                  isLast={index === sortedEvents.length - 1}
                  isNextEvent={nextEvent?.id === event.id}
                  isLoggedIn={isLoggedIn}
                  isTeamMember={isTeamMember}
                  canModify={isTeamMember && (event.creatorName === currentUsername || canModerate)}
                  itemRef={row => {
                    if (row) itemRefs.current.set(event.id, row);
                    else itemRefs.current.delete(event.id);
                  }}
                  onRespond={status => handleAttendance(event.id, status)}
                  onShowParticipants={() => openParticipantDialog(event)}
                  onOpenMenu={anchor => { setMenuAnchorEl(anchor); setMenuEventId(event.id); }}
                />
              ))}
            </Box>
          ) : eventsLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>
          ) : eventsError ? null : (
            <Typography align="center" color="text.secondary" sx={{ fontStyle: 'italic', py: 4 }}>
              Aktuell sind keine Termine für das Jahr {selectedYear} eingetragen.
            </Typography>
          )}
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

      <ParticipantsDialog
        key={participants.key}
        eventId={participants.eventId}
        open={isTeamMember && participants.eventId !== null}
        canManage={canManageAttendance}
        onChanged={() => setEventRevision(value => value + 1)}
        onClose={() => setParticipants(current => ({ ...current, eventId: null }))}
      />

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
