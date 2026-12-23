import { useState } from 'react';
import { alpha, useTheme } from '@mui/material/styles';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Collapse from '@mui/material/Collapse';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import EventNoteIcon from '@mui/icons-material/EventNote';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';

import PackingSummary from '../Events/PackingSummary';
import { eventHasPassed, PAST_EVENT_HINT } from '../../helper/events';
import { formatEventRange } from '../../helper/dateFormat';
import type { AttendanceStatus, WrEvent } from '../../types';

type PaletteKey = 'success' | 'error' | 'warning';

const ANSWERS: ReadonlyArray<{ status: AttendanceStatus; label: string; action: string; color: PaletteKey; empty: string }> = [
  { status: 'YES', label: 'Zusagen', action: 'Zusagen', color: 'success', empty: 'Keine Zusagen' },
  { status: 'NO', label: 'Absagen', action: 'Absagen', color: 'error', empty: 'Keine Absagen' },
  { status: 'MAYBE', label: 'Vielleicht', action: 'Vielleicht', color: 'warning', empty: 'Keine Einträge' },
];

interface EventAttendanceCardProps {
  event: WrEvent;
  /** Signed-in user name, to find the reader's own answer. */
  userName: string | null;
  isLoggedIn: boolean;
  /** Team members see names and the packing list; others only counts. */
  isTeamMember: boolean;
  onRespond: (event: WrEvent, status: AttendanceStatus) => void;
}

/**
 * The event linked to a forum post, with its RSVP. The three answers are real buttons
 * (keyboard, screen readers) that say which one is the reader's, in text as well as colour.
 */
export default function EventAttendanceCard({ event, userName, isLoggedIn, isTeamMember, onRespond }: EventAttendanceCardProps) {
  const theme = useTheme();
  const [expanded, setExpanded] = useState(true);
  const attendances = event.attendances ?? [];
  const myStatus = (attendances.find(a => a.userName === userName)?.status as AttendanceStatus | undefined)
    ?? event.myAttendanceStatus ?? undefined;
  // Over: members can no longer answer; Vorstand/Admin change participants on the events page.
  const passed = eventHasPassed(event);
  const canRespond = isLoggedIn && !passed;
  const lockedText = '🔒 Nur für Teammitglieder sichtbar';

  return (
    <Card id={`event-${event.id}`} sx={{ mb: 4, scrollMarginTop: 80, border: '1px solid rgba(255, 255, 255, 0.08)', bgcolor: 'rgba(255, 255, 255, 0.02)', borderRadius: 2 }}>
      <CardContent sx={{ py: expanded ? 3 : 1.5, px: { xs: 2, sm: 3 } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: 'primary.main', minWidth: 0 }}>
            <EventNoteIcon />
            <Typography variant="h6" component="h2" sx={{ fontWeight: 'bold', overflowWrap: 'anywhere' }}>
              Zugehöriges Event: {event.title}
            </Typography>
          </Stack>
          <Tooltip title={expanded ? 'Event einklappen' : 'Event ausklappen'}>
            <IconButton
              onClick={() => setExpanded(v => !v)}
              aria-expanded={expanded}
              aria-label={expanded ? 'Event einklappen' : 'Event ausklappen'}
              sx={{ width: 44, height: 44 }}
            >
              <ExpandMoreIcon sx={{ transition: 'transform 150ms', transform: expanded ? 'rotate(180deg)' : 'none' }} />
            </IconButton>
          </Tooltip>
        </Stack>
        <Collapse in={expanded}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5, mt: 1 }}>
            Ort: <strong>{event.location}</strong> | Datum: <strong>{formatEventRange(event.eventDate, event.eventEndDate)}</strong>
          </Typography>

          {event.reusesForumPost && event.description && (
            <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{event.description}</Typography>
          )}
          {isTeamMember && <PackingSummary event={event} />}

          {canRespond && (
            <Typography variant="body2" sx={{ mt: 2.5, fontWeight: 'bold' }}>
              {myStatus ? 'Deine Antwort (antippen zum Ändern):' : 'Bist du dabei? Tippe auf deine Antwort:'}
            </Typography>
          )}
          {isLoggedIn && passed && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2, fontStyle: 'italic' }}>
              {PAST_EVENT_HINT}
            </Typography>
          )}

          <Grid container spacing={2} sx={{ mt: 1.5 }}>
            {ANSWERS.map(answer => {
              const mine = myStatus === answer.status;
              const main = theme.palette[answer.color].main;
              const names = attendances.filter(a => a.status === answer.status).map(a => a.userName);
              const count = event.attendanceCounts?.[answer.status] ?? names.length;
              const body = (
                <>
                  {/* spans: a button may only hold inline content */}
                  <Typography component="span" variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: `${answer.color}.main`, display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    {mine && <CheckCircleIcon fontSize="small" />}
                    {answer.label} ({count}){mine ? ' · deine Antwort' : ''}
                  </Typography>
                  <Typography component="span" variant="body2" color="text.secondary" sx={{ display: 'block', wordBreak: 'break-word' }}>
                    {isTeamMember ? (names.join(', ') || answer.empty) : lockedText}
                  </Typography>
                </>
              );
              const boxSx = {
                p: 2,
                borderRadius: 2,
                width: '100%',
                height: '100%',
                display: 'block',
                textAlign: 'left',
                border: '2px solid',
                bgcolor: alpha(main, mine ? 0.12 : 0.03),
                borderColor: alpha(main, mine ? 0.5 : 0.12),
              } as const;
              return (
                <Grid key={answer.status} size={{ xs: 12, sm: 3 }}>
                  {canRespond ? (
                    <ButtonBase
                      onClick={() => onRespond(event, answer.status)}
                      aria-pressed={mine}
                      aria-label={`${answer.action}${mine ? ' (deine aktuelle Antwort)' : ''}`}
                      focusRipple
                      sx={{
                        ...boxSx,
                        transition: 'background-color 0.2s, border-color 0.2s',
                        '&:hover, &.Mui-focusVisible': { bgcolor: alpha(main, mine ? 0.18 : 0.08), borderColor: alpha(main, 0.35) },
                      }}
                    >
                      {body}
                    </ButtonBase>
                  ) : (
                    <Box sx={boxSx}>{body}</Box>
                  )}
                </Grid>
              );
            })}

            <Grid size={{ xs: 12, sm: 3 }}>
              <Box sx={{ p: 2, borderRadius: 2, bgcolor: 'rgba(255, 255, 255, 0.02)', border: '2px solid rgba(255, 255, 255, 0.1)', height: '100%' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, color: 'text.primary' }}>
                  Rückmeldung ausstehend ({event.nonRespondents?.length || 0})
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
                  {isTeamMember ? (event.nonRespondents?.join(', ') || 'Keine Ausstehenden') : lockedText}
                </Typography>
              </Box>
            </Grid>
          </Grid>
        </Collapse>
      </CardContent>
    </Card>
  );
}
