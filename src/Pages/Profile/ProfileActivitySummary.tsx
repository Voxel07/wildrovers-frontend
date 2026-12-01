
import { Card, CardContent, Typography, Box, Stack, Divider, Table, TableBody, TableCell, TableRow } from '@mui/material';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import ForumIcon from '@mui/icons-material/Forum';
import type { UserWithStats } from '../../types';

export default function ProfileActivitySummary({ profile }: { profile: UserWithStats }) {
  // Counted by the backend (GET /user/me?stats=true): { "2025": 4, "2026": 2 }
  const getVisitedEventsByYearBreakdown = () => profile?.eventsAttendedByYear ?? {};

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
              <Box>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                  Besuchte Events
                </Typography>

                {(() => {
                  const breakdown = getVisitedEventsByYearBreakdown();
                  const years = Object.keys(breakdown).map(Number).sort((a, b) => b - a);
                  if (years.length === 0) return null;
                  return (
                    <Stack spacing={0.5} sx={{ mt: 1, pl: 0.5 }}>
                      {years.map(y => (
                        <Typography key={y} variant="caption" color="text.secondary" sx={{ display: 'block', fontSize: '0.78rem' }}>
                          {y}: <strong>{breakdown[y]}</strong> Event{breakdown[y] === 1 ? '' : 's'} besucht
                        </Typography>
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
