
import { useMemo, useState } from 'react';
import {
  Card, CardContent, Typography, Box, Stack, Divider, Table, TableBody, TableCell, TableRow,
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Chip, List, ListItem, ListItemText,
} from '@mui/material';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import ForumIcon from '@mui/icons-material/Forum';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import type { AttendedEvent, UserWithStats } from '../../types';

/** "Fr., 12.12.2026" from an ISO day; the noon time keeps the weekday right in every time zone. */
const formatDay = (isoDay: string) => {
  const date = new Date(`${isoDay}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? isoDay
    : date.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
};

/** The attended events of one year, with chips to switch to the other years. */
function AttendedEventsDialog({ years, year, onYear, events, onClose }: {
  years: number[];
  year: number | null;
  onYear: (year: number) => void;
  events: AttendedEvent[];
  onClose: () => void;
}) {
  return (
    <Dialog open={year !== null} onClose={onClose} fullWidth maxWidth="xs" scroll="paper">
      <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        Besuchte Events {year}
      </DialogTitle>
      <DialogContent sx={{ px: 0, py: 0 }}>
        {years.length > 1 && (
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, px: 3, pt: 2 }}>
            {years.map((y) => (
              <Chip
                key={y}
                label={y}
                size="small"
                clickable
                color={y === year ? 'primary' : 'default'}
                variant={y === year ? 'filled' : 'outlined'}
                onClick={() => onYear(y)}
              />
            ))}
          </Stack>
        )}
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
            <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
              <WorkspacePremiumIcon color="action" />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Besuchte Events
                </Typography>

                {years.length === 0 ? (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, fontSize: '0.78rem' }}>
                    Noch keine Events besucht
                  </Typography>
                ) : (
                  // One row per year, like the forum table below; a row opens the year's events.
                  <Table size="small" aria-label="Besuchte Events pro Jahr" sx={{ mt: 1 }}>
                    <TableBody>
                      {years.map((y) => (
                        <TableRow
                          key={y}
                          hover
                          onClick={() => setOpenYear(y)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenYear(y); } }}
                          tabIndex={0}
                          role="button"
                          aria-label={`Besuchte Events ${y} anzeigen`}
                          sx={{ cursor: 'pointer' }}
                        >
                          <TableCell component="th" scope="row">{y}</TableCell>
                          <TableCell align="right">
                            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', justifyContent: 'flex-end' }}>
                              <span>{breakdown[y]} Event{breakdown[y] === 1 ? '' : 's'}</span>
                              <ChevronRightIcon fontSize="small" sx={{ color: 'text.secondary' }} />
                            </Stack>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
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
      <AttendedEventsDialog
        years={years}
        year={openYear}
        onYear={setOpenYear}
        events={openYear !== null ? eventsByYear[openYear] ?? [] : []}
        onClose={() => setOpenYear(null)}
      />
    </Card>
  );
}
