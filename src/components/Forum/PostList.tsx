import { Link as RouterLink, useNavigate } from 'react-router-dom';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Paper from '@mui/material/Paper';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import AddIcon from '@mui/icons-material/Add';
import PushPinIcon from '@mui/icons-material/PushPin';
import LockIcon from '@mui/icons-material/Lock';
import ForumIcon from '@mui/icons-material/Forum';
import VisibilityIcon from '@mui/icons-material/Visibility';

import { authorName, convertTimestamp, formatNumber } from '../../helper/converter';
import ForumChips from './ForumChips';
import type { ForumPost } from '../../types';

interface PostListProps {
  /** The current page, in the server's order: pinned first, then by last activity. */
  posts: ForumPost[];
  topicId: number | string;
  /** Total number of posts in the topic. */
  total: number;
  /** Current page (0-based) and page size. */
  page: number;
  rowsPerPage: number;
  onPageChange: (page: number, rowsPerPage: number) => void;
  /** Shows the "add post" button (false when the reader may not post in this category). */
  canAdd?: boolean;
}

/** The posts of a topic, paged on the server. Each title is a real link (new tab, long press). */
export default function PostList({ posts, topicId, total, page, rowsPerPage, onPageChange, canAdd }: PostListProps) {
  const navigate = useNavigate();

  return (
    <Paper sx={{ width: '100%', overflow: 'hidden', bgcolor: 'background.paper', borderRadius: 2 }}>
      <TableContainer>
        <Table size="small" aria-label="Beiträge">
          <TableBody>
            {posts.map(row => {
              const answers = formatNumber(row.answerCount ?? 0);
              const views = formatNumber(row.views ?? 0);
              return (
                <TableRow
                  hover
                  key={row.id}
                  sx={{
                    // The title link stretches over the whole row, so the row is one big tap target.
                    position: 'relative',
                    opacity: row.viewed ? 0.75 : 1,
                    backgroundColor: row.viewed ? 'rgba(255, 255, 255, 0.01)' : 'inherit',
                    transition: 'opacity 0.2s, background-color 0.2s',
                  }}
                >
                  <TableCell align="center" padding="none" sx={{ width: { xs: 40, sm: 60 } }}>
                    {row.pinned ? (
                      <PushPinIcon titleAccess="Angepinnt" color={row.viewed ? 'disabled' : 'primary'} />
                    ) : (
                      <ForumIcon titleAccess={row.viewed ? undefined : 'Ungelesen'} color={row.viewed ? 'disabled' : 'primary'} />
                    )}
                  </TableCell>
                  <TableCell align="left" sx={{ pl: { xs: 1, sm: 2 } }}>
                    <Link
                      component={RouterLink}
                      to={`/Forum/Post/${row.id}`}
                      underline="hover"
                      sx={{
                        fontWeight: 'bold',
                        color: row.viewed ? 'text.secondary' : 'text.primary',
                        overflowWrap: 'anywhere',
                        '&::after': { content: '""', position: 'absolute', inset: 0 },
                      }}
                    >
                      {row.title}
                    </Link>
                    {row.locked && (
                      <LockIcon titleAccess="Gesperrt: keine neuen Antworten"
                        sx={{ fontSize: '1rem', ml: 0.75, verticalAlign: 'text-bottom', color: 'text.secondary' }} />
                    )}
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                      von {authorName(row.creator)} · {convertTimestamp(row.creationDate, true)}
                    </Typography>
                    {row.lastAnswerAt != null && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        letzte Antwort: {authorName(row.lastAnswerCreator)} · {convertTimestamp(row.lastAnswerAt)}
                      </Typography>
                    )}
                    {/* Phones: the counters as one short line instead of a wide column */}
                    <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', sm: 'none' } }}>
                      {answers} {row.answerCount === 1 ? 'Antwort' : 'Antworten'} · {views} Aufrufe
                    </Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ width: 180, display: { xs: 'none', sm: 'table-cell' } }}>
                    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <ForumChips
                        compact
                        items={[
                          { tooltip: 'Antworten', icon: <ForumIcon />, label: answers },
                          { tooltip: 'Aufrufe', icon: <VisibilityIcon />, label: views },
                        ]}
                      />
                    </Box>
                  </TableCell>
                </TableRow>
              );
            })}
            {total === 0 && (
              <TableRow>
                <TableCell colSpan={3} align="center" sx={{ py: 6, borderBottom: 'none' }}>
                  <Typography color="text.secondary" sx={{ fontStyle: 'italic' }}>
                    Keine Beiträge
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {total > 0 && (
        <TablePagination
          rowsPerPageOptions={[5, 10, 25]}
          component="div"
          count={total}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={(_event, newPage) => onPageChange(newPage, rowsPerPage)}
          onRowsPerPageChange={(event) => onPageChange(0, parseInt(event.target.value, 10))}
          // Wraps on phones instead of pushing the page buttons out of view.
          sx={{
            '& .MuiTablePagination-toolbar': { flexWrap: 'wrap', justifyContent: 'flex-end', pl: { xs: 1, sm: 2 } },
            '& .MuiTablePagination-spacer': { display: { xs: 'none', sm: 'block' } },
          }}
        />
      )}

      {canAdd !== false && (
        <Box sx={{ p: 2, borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'flex-start' }}>
          <Button
              variant="contained"
              color="primary"
              startIcon={<AddIcon />}
              onClick={() => navigate(`/Forum/Topic/${topicId}/neu`)}
            >
              Beitrag hinzufügen
            </Button>
        </Box>
      )}
    </Paper>
  );
}
