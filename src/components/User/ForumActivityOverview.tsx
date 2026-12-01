
import { useEffect, useState } from 'react';
import api from '../../helper/api';
import {
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  Typography, Card, CardContent, Box, TablePagination,
} from '@mui/material';
import ForumIcon from '@mui/icons-material/Forum';
import { convertTimestamp } from '../../helper/converter';
import type { User } from '../../types';

type ForumActivity = Pick<User, 'id' | 'userName' | 'forumPostCount' | 'forumAnswerCount' | 'forumTopicCount' | 'forumCategoryCount' | 'lastForumActivity'>;
const PAGE_SIZE = 25;

export default function ForumActivityOverview() {
  const [users, setUsers] = useState<ForumActivity[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    api.get<ForumActivity[]>('/user/forum-activity', { signal })
      .then(({ data }) => { if (!signal.aborted) setUsers(data); })
      .catch(() => { if (!signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);

  if (failed) return <Typography color="error">Forum-Aktivität konnte nicht geladen werden.</Typography>;
  if (!users) return <Typography color="text.secondary">Forum-Aktivität wird geladen …</Typography>;

  const sorted = [...users].filter(u =>
    (u.forumPostCount || 0) + (u.forumAnswerCount || 0) + (u.forumTopicCount || 0) + (u.forumCategoryCount || 0) > 0
  );

  if (sorted.length === 0) {
    return (
      <Card sx={{ mt: 4, border: '1px solid rgba(255,255,255,0.08)', borderRadius: 2 }}>
        <CardContent sx={{ textAlign: 'center', py: 4 }}>
          <Typography color="text.secondary">Keine Forum-Aktivität vorhanden.</Typography>
        </CardContent>
      </Card>
    );
  }

  sorted.sort((a, b) => {
    const total = (u: ForumActivity) => (u.forumPostCount || 0) + (u.forumAnswerCount || 0) + (u.forumTopicCount || 0) + (u.forumCategoryCount || 0);
    return total(b) - total(a);
  });

  return (
    <Card sx={{ mt: 4, border: '1px solid rgba(255,255,255,0.08)', borderRadius: 2 }}>
      <CardContent sx={{ p: 0 }}>
        <Box sx={{ px: 3, pt: 2.5, pb: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
          <ForumIcon color="primary" fontSize="small" />
          <Typography variant="h6" sx={{ fontWeight: 'bold' }}>Forum-Aktivität</Typography>
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead sx={{ borderBottom: '2px solid rgba(255,255,255,0.08)' }}>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold' }}>Benutzername</TableCell>
                <TableCell align="center" sx={{ fontWeight: 'bold' }}>Posts</TableCell>
                <TableCell align="center" sx={{ fontWeight: 'bold' }}>Antworten</TableCell>
                <TableCell align="center" sx={{ fontWeight: 'bold' }}>Themen</TableCell>
                <TableCell align="center" sx={{ fontWeight: 'bold' }}>Kategorien</TableCell>
                <TableCell align="center" sx={{ fontWeight: 'bold' }}>Gesamt</TableCell>
                <TableCell align="center" sx={{ fontWeight: 'bold' }}>Letzte Aktivität</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(user => {
                const total = (user.forumPostCount || 0) + (user.forumAnswerCount || 0) + (user.forumTopicCount || 0) + (user.forumCategoryCount || 0);
                return (
                  <TableRow key={user.id} hover sx={{ '&:hover': { bgcolor: 'rgba(255,255,255,0.01)' } }}>
                    <TableCell sx={{ fontWeight: 'bold' }}>{user.userName}</TableCell>
                    <TableCell align="center">{user.forumPostCount ?? 0}</TableCell>
                    <TableCell align="center">{user.forumAnswerCount ?? 0}</TableCell>
                    <TableCell align="center">{user.forumTopicCount ?? 0}</TableCell>
                    <TableCell align="center">{user.forumCategoryCount ?? 0}</TableCell>
                    <TableCell align="center" sx={{ fontWeight: 'bold', color: 'primary.main' }}>{total}</TableCell>
                    <TableCell align="center">
                      <Typography variant="body2" color="text.secondary">
                        {user.lastForumActivity ? convertTimestamp(user.lastForumActivity) : '—'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={sorted.length}
          page={page}
          rowsPerPage={PAGE_SIZE}
          rowsPerPageOptions={[]}
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} von ${count}`}
          onPageChange={(_, value) => setPage(value)}
        />
      </CardContent>
    </Card>
  );
}
