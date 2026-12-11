
import { useMemo, useState } from 'react';
import { Card, CardContent, Typography, Box, Stack, Divider, Table, TableBody, TableCell, TableRow, ButtonBase, Collapse } from '@mui/material';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import ForumIcon from '@mui/icons-material/Forum';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import type { AttendedEvent, UserWithStats } from '../../types';

const formatDay = (isoDay: string) => {
  const [y, m, d] = isoDay.split('-');
  return d && m && y ? `${d}.${m}.${y}` : isoDay;
};

/** One year of attended events: the count, and the events when opened. */
function AttendedYear({ year, count, events, defaultOpen }: { year: number; count: number; events: AttendedEvent[]; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const hasList = events.length > 0;
  return (
    <Box>
      <ButtonBase
        onClick={() => setOpen((v) => !v)}
        disabled={!hasList}
        aria-expanded={hasList ? open : undefined}
        sx={{ display: 'flex', alignItems: 'center', gap: 0.5, borderRadius: 1, px: 0.5, py: 0.25, textAlign: 'left' }}
      >
        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.78rem' }}>
          {year}: <strong>{count}</strong> Event{count === 1 ? '' : 's'} besucht
        </Typography>
        {hasList && (
          <ExpandMoreIcon
            fontSize="small"
            sx={{ color: 'text.secondary', transition: 'transform 0.2s', transform: open ? 'rotate(180deg)' : 'none' }}
          />
        )}
      </ButtonBase>
      {hasList && (
        <Collapse in={open} unmountOnExit>
          <Stack component="ul" spacing={0.5} sx={{ listStyle: 'none', m: 0, mt: 0.5, mb: 1, pl: 1.5, borderLeft: '2px solid rgba(255,255,255,0.08)' }}>
            {events.map((event) => (
              <Box component="li" key={event.id} sx={{ display: 'flex', gap: 1.5, alignItems: 'baseline' }}>
                <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                  {formatDay(event.date)}
                </Typography>
                <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                  {event.title}
                </Typography>
              </Box>
            ))}
          </Stack>
        </Collapse>
      )}
    </Box>
  );
}

export default function ProfileActivitySummary({ profile }: { profile: UserWithStats }) {
  // Counted by the backend (GET /user/me?stats=true): { "2025": 4, "2026": 2 }
  const getVisitedEventsByYearBreakdown = () => profile?.eventsAttendedByYear ?? {};
  // The events themselves, newest first, grouped by year for the list under each count.
  const eventsByYear = useMemo(() => {
    const grouped: Record<number, AttendedEvent[]> = {};
    for (const event of profile?.attendedEvents ?? []) {
      const year = Number(event.date.slice(0, 4));
      (grouped[year] ??= []).push(event);
    }
    return grouped;
  }, [profile?.attendedEvents]);

  const forumRows = [
    { type: 'Posts', count: profile.forumPostCount ?? 0 },
    { type: 'Antworten', count: profile.forumAnswerCount ?? 0 },
    { type: 'Themen', count: profile.forumTopicCount ?? 0 },
    { type: 'Kategorien', count: profile.forumCategoryCount ?? 0 },
  ];

  return (
    <Card sx={{ border: '1px solid rgba(255, 255, 255, 0.08)' }}>
      <CardContent sx={{ p: 4 }}>
        <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 3 }}>
          Aktivitäten
        </Typography>

        <Stack spacing={3}>
          <Box>
            <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
              <WorkspacePremiumIcon color="action" />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Besuchte Events
                </Typography>

                {(() => {
                  const breakdown = getVisitedEventsByYearBreakdown();
                  const years = Object.keys(breakdown).map(Number).sort((a, b) => b - a);
                  if (years.length === 0) {
                    return (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, fontSize: '0.78rem' }}>
                        Noch keine Events besucht
                      </Typography>
                    );
                  }
                  return (
                    <Stack spacing={0.5} sx={{ mt: 1 }}>
                      {years.map((y, index) => (
                        <AttendedYear
                          key={y}
                          year={y}
                          count={breakdown[y]}
                          events={eventsByYear[y] ?? []}
                          defaultOpen={index === 0}
                        />
                      ))}
                    </Stack>
                  );
                })()}
              </Box>
            </Stack>
          </Box>

          <Divider />

          {/* Forum Activity */}
          <Box>
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center', mb: 2 }}>
              <ForumIcon color="action" />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                Forum-Aktivität
              </Typography>
            </Stack>
            <Table size="small" aria-label="Forum-Aktivität">
              <TableBody>
                {forumRows.map(({ type, count }) => (
                  <TableRow key={type}>
                    <TableCell component="th" scope="row">{type}</TableCell>
                    <TableCell align="right">{count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}
