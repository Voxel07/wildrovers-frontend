
import { useMemo, useState } from 'react';
import {
  Card, CardContent, Typography, Box, Stack, Divider, Table, TableBody, TableCell, TableRow,
  Dialog, DialogTitle, DialogContent, DialogActions, Button, List, ListItem, ListItemText, ListItemButton,
} from '@mui/material';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import ForumIcon from '@mui/icons-material/Forum';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import type { AttendedEvent, UserWithStats } from '../../types';
import { formatWeekdayDate } from '../../helper/dateFormat';

/** "Fr., 12.12.2026" from an ISO day; the noon time keeps the weekday right in every time zone. */
const formatDay = (isoDay: string) => {
  const date = new Date(`${isoDay}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? isoDay
    : formatWeekdayDate(date);
};

const eventCount = (count: number) => `${count} ${count === 1 ? 'Event' : 'Events'}`;

/** The attended events of one year. */
function AttendedEventsDialog({ year, events, onClose }: {
  year: number | null;
  events: AttendedEvent[];
  onClose: () => void;
}) {
  return (
    <Dialog open={year !== null} onClose={onClose} fullWidth maxWidth="xs" scroll="paper">
      <DialogTitle sx={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <Box component="span" sx={{ display: 'block', fontWeight: 'bold', color: 'primary.main' }}>Besuchte Events {year}</Box>
        <Typography component="span" variant="body2" color="text.secondary">{eventCount(events.length)}</Typography>
      </DialogTitle>
      <DialogContent sx={{ px: 0, py: 0 }}>
        {events.length === 0 ? (
          <Typography color="text.secondary" sx={{ px: 3, py: 3 }}>
            In diesem Jahr keine Events besucht.
          </Typography>
        ) : (
          <List sx={{ py: 1 }}>
            {events.map((event, index) => (
              <ListItem key={event.id} divider={index < events.length - 1} sx={{ px: 3 }}>
                <ListItemText
                  primary={event.title}
                  secondary={formatDay(event.date)}
                  slotProps={{
                    primary: { sx: { fontWeight: 'bold', overflowWrap: 'anywhere' } },
                    secondary: { sx: { fontVariantNumeric: 'tabular-nums' } },
                  }}
                />
              </ListItem>
            ))}
          </List>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        <Button onClick={onClose}>Schließen</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function ProfileActivitySummary({ profile }: { profile: UserWithStats }) {
  // Counted by the backend (GET /user/me?stats=true): { "2025": 4, "2026": 2 }
  const breakdown: Record<number, number> = profile?.eventsAttendedByYear ?? {};
  const years = Object.keys(breakdown).map(Number).sort((a, b) => b - a);
  // The year whose events are shown in the dialog.
  const [openYear, setOpenYear] = useState<number | null>(null);
  // The events themselves, newest first, grouped by year for the dialog.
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
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center', mb: 1 }}>
              <WorkspacePremiumIcon color="action" />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                Besuchte Events
              </Typography>
            </Stack>
            {years.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ pl: 5 }}>
                Noch keine Events besucht
              </Typography>
            ) : (
              // One row per year over the full card width; a row opens that year's events.
              <List disablePadding aria-label="Besuchte Events pro Jahr">
                {years.map((y, index) => (
                  <ListItemButton
                    key={y}
                    divider={index < years.length - 1}
                    onClick={() => setOpenYear(y)}
                    aria-label={`Besuchte Events ${y} anzeigen`}
                    sx={{ px: 1, py: 0.75, borderRadius: 1, gap: 1 }}
                  >
                    <Typography variant="body2" sx={{ fontWeight: 'bold', flex: 1, fontVariantNumeric: 'tabular-nums' }}>
                      {y}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                      {eventCount(breakdown[y])}
                    </Typography>
                    <ChevronRightIcon fontSize="small" sx={{ color: 'text.secondary', flexShrink: 0 }} />
                  </ListItemButton>
                ))}
              </List>
            )}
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
      <AttendedEventsDialog
        year={openYear}
        events={openYear !== null ? eventsByYear[openYear] ?? [] : []}
        onClose={() => setOpenYear(null)}
      />
    </Card>
  );
}
