import { Link } from 'react-router-dom';
import PackingProgressBorder from './PackingProgressBorder';
import type { AttendanceStatus, WrEvent } from '../../types';
import { Box, Typography, Button, Grid, Card, CardContent, Stack, IconButton, Tooltip, Chip } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import ForumIcon from '@mui/icons-material/Forum';
import LockIcon from '@mui/icons-material/Lock';
import PersonAddAlt1Icon from '@mui/icons-material/PersonAddAlt1';
import LuggageIcon from '@mui/icons-material/Luggage';
import { ATTENDANCE_OPTIONS, daysBetween, eventDateParts, eventHasPassed, PAST_EVENT_HINT } from '../../helper/events';

interface EventTimelineItemProps {
  event: WrEvent;
  /** Date of the event above; undefined for the first one. */
  previousDate?: string;
  isLast: boolean;
  /** The next upcoming event (running and today's included). */
  isNextEvent: boolean;
  isLoggedIn: boolean;
  isTeamMember: boolean;
  /** Edit and delete are offered. */
  canModify: boolean;
  /** The row, for centring the current event on load. */
  itemRef: (row: HTMLDivElement | null) => void;
  onRespond: (status: AttendanceStatus) => void;
  onShowParticipants: () => void;
  onOpenMenu: (anchor: HTMLElement) => void;
}

/** One event on the timeline: date column, line and card with the answers. */
export default function EventTimelineItem({ event, previousDate, isLast, isNextEvent, isLoggedIn, isTeamMember, canModify, itemRef, onRespond, onShowParticipants, onOpenMenu }: EventTimelineItemProps) {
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
  const daysToNext = isNextEvent ? daysBetween(new Date(), event.eventDate) : 0;
  // Negative while an event of several days is running.
  const countdown = daysToNext < 0 ? 'Läuft gerade' : daysToNext === 0 ? 'Heute!' : null;
  const daysSincePrevious = previousDate !== undefined ? daysBetween(previousDate, event.eventDate) : 0;
  const { dateTextOnly, timeTextOnly } = eventDateParts(event.eventDate, event.eventEndDate);

  return (
    <Box>
      {/* Days counter between adjacent events */}
      {previousDate !== undefined && (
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
        ref={itemRef}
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
            top: previousDate === undefined ? '50%' : 0,
            bottom: isLast ? '50%' : 0,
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
                      onClick={(e) => onOpenMenu(e.currentTarget)}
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
                      onClick={canRespond ? () => onRespond(status) : undefined}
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
                    onClick={onShowParticipants}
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
}
