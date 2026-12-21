import { useReducer, useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import type { AxiosResponse } from 'axios';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import useAuth from '../../context/useAuth';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Divider from '@mui/material/Divider';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import RefreshIcon from '@mui/icons-material/Refresh';

import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';
import ForumIcon from '@mui/icons-material/Forum';
import EventNoteIcon from '@mui/icons-material/EventNote';
import BackButton from '../../components/Navigation/BackButton';

// Eigene
import PostList from '../../components/Forum/PostList';
import { convertTimestamp, hasRequiredRole, isModerator } from '../../helper/converter';
import ForumBreadcrumbs from '../../components/Forum/ForumBreadcrumbs';
import ForumChips from '../../components/Forum/ForumChips';
import TreasuryWidget from '../../components/Treasury/TreasuryWidget';
import { FeesTopicIntro } from '../../components/Fees/FeeWidget';
import type { ForumPost, ForumTopic } from '../../types';

interface FetchState {
  posts: ForumPost[];
  postTotal: number;
  topicData: ForumTopic | null;
  loading: boolean;
  error: string | null;
  errorStatus: number | null;
}

type FetchAction =
  | { type: 'FETCH_START' }
  | { type: 'FETCH_SUCCESS'; posts: ForumPost[]; postTotal: number; topicData: ForumTopic | null }
  | { type: 'PAGE_SUCCESS'; posts: ForumPost[]; postTotal: number }
  | { type: 'FETCH_ERROR'; payload: string; status: number };

const initialFetchState: FetchState = { posts: [], postTotal: 0, topicData: null, loading: true, error: null, errorStatus: null };

function fetchReducer(state: FetchState, action: FetchAction): FetchState {
  switch (action.type) {
    case 'FETCH_START': return { ...state, loading: true, error: null, errorStatus: null };
    case 'FETCH_SUCCESS': return { posts: action.posts, postTotal: action.postTotal, topicData: action.topicData, loading: false, error: null, errorStatus: null };
    case 'PAGE_SUCCESS': return { ...state, posts: action.posts, postTotal: action.postTotal };
    case 'FETCH_ERROR': return { ...state, loading: false, error: action.payload, errorStatus: action.status };
    default: return state;
  }
}

const totalOf = (response: AxiosResponse<unknown[]>) => Number(response.headers?.['x-total-count'] ?? (response.data || []).length);

export default function Forum_Topic() {
  const { id } = useParams();
  const { auth, ready } = useAuth();
  const [fetchState, dispatch] = useReducer(fetchReducer, initialFetchState);
  const { posts, postTotal, topicData, loading, error, errorStatus } = fetchState;
  // Posts are paged and ordered on the server: pinned first, then by last activity.
  const [paging, setPaging] = useState({ page: 0, size: 10 });
  // Read by loads that start later (retry, login change), so they keep the chosen page size.
  const pageSizeRef = useRef(paging.size);
  // Only the latest request may show its result: quick page clicks can answer out of order.
  const requestGeneration = useRef(0);
  // Bumped by "Erneut versuchen".
  const [attempt, setAttempt] = useState(0);

  // Loaded once the session is known, and again when the viewer changes: which posts are
  // visible depends on the role.
  useEffect(() => {
    if (!ready) return;
    const generation = ++requestGeneration.current;
    const size = pageSizeRef.current;
    dispatch({ type: 'FETCH_START' });
    setPaging({ page: 0, size });

    Promise.all([
      api.get<ForumPost[]>('/forum/post', { params: { topic: id, page: 0, size } }),
      api.get<ForumTopic[]>('/forum/topic', { params: { topicId: id } }),
    ])
      .then(([postsRes, topicRes]) => {
        if (generation !== requestGeneration.current) return;
        dispatch({
          type: 'FETCH_SUCCESS',
          posts: postsRes.data || [],
          postTotal: totalOf(postsRes),
          topicData: topicRes.data?.[0] || null,
        });
      })
      .catch(error => {
        if (generation !== requestGeneration.current) return;
        console.error(error);
        dispatch({ type: 'FETCH_ERROR', payload: extractErrorMessage(error), status: getErrorStatus(error) || 0 });
      });
  }, [ready, id, auth.userId, auth.roles, attempt]);

  const loadPostPage = (page: number, size: number) => {
    const generation = ++requestGeneration.current;
    pageSizeRef.current = size;
    setPaging({ page, size });
    api.get<ForumPost[]>('/forum/post', { params: { topic: id, page, size } })
      .then(res => {
        if (generation !== requestGeneration.current) return;
        dispatch({ type: 'PAGE_SUCCESS', posts: res.data || [], postTotal: totalOf(res) });
      })
      .catch(error => {
        if (generation !== requestGeneration.current) return;
        console.error(error);
        dispatch({ type: 'FETCH_ERROR', payload: extractErrorMessage(error), status: getErrorStatus(error) || 0 });
      });
  };

  if (loading) {
    return (
      <Container sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress color="primary" />
      </Container>
    );
  }

  if (error) {
    const isRateLimit = errorStatus === 429;
    return (
      <Container maxWidth="sm" sx={{ py: 8, textAlign: 'center' }}>
        <Alert
          severity={isRateLimit ? 'warning' : 'error'}
          sx={{ mb: 3 }}
          action={
            <Button color="inherit" size="small" startIcon={<RefreshIcon />} onClick={() => setAttempt(a => a + 1)}>
              Erneut versuchen
            </Button>
          }
        >
          {isRateLimit
            ? 'Zu viele Anfragen — bitte warte einen Moment.'
            : `Fehler beim Laden des Themas: ${error}`}
        </Alert>
        <BackButton sx={{ mt: 1 }} />
      </Container>
    );
  }

  if (!topicData || !topicData.id) {
    return (
      <Container sx={{ py: 8, textAlign: 'center' }}>
        <Typography variant="h5" color="error">Dieses Thema existiert nicht oder Sie haben keine Berechtigung, es anzusehen.</Typography>
        <BackButton sx={{ mt: 3 }} />
      </Container>
    );
  }

  const { topic, postCount, creationDate, creator } = topicData;
  // The Teamkasse topic shows the team cash and has no posts.
  const isTreasury = topicData.specialType === 'TREASURY';

  const topicChips = [
    { tooltip: "Ersteller", icon: <PersonOutlineIcon />, label: creator || 'Unbekannt' },
    { tooltip: "Erstellungsdatum", icon: <EventNoteIcon />, label: convertTimestamp(creationDate, true) },
    ...(isTreasury ? [] : [{ tooltip: "Beiträge", icon: <ForumIcon />, label: postCount }]),
  ];

  return (
    <Container maxWidth="xl" sx={{ px: { xs: 1, md: 3 }, py: 3, pb: 6 }}>
      <ForumBreadcrumbs
        categoryId={topicData.categoryId}
        categoryName={topicData.categoryName}
        topicId={id}
        topicName={topic}
      />

      <Paper sx={{ mb: 2, border: '1px solid rgba(255,255,255,0.08)', overflow: 'hidden' }}>
        <Box sx={{
          px: 2,
          py: 1.5,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 1.5,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 'bold', color: 'primary.main', overflowWrap: 'anywhere' }}>
            {topic}
          </Typography>
          <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
            <ForumChips items={topicChips} />
          </Box>
        </Box>

        <Divider />

        <Box sx={{ p: isTreasury ? { xs: 1, md: 2 } : 0 }}>
          {isTreasury ? (
            <TreasuryWidget standalone />
          ) : (
            <>
              {topicData.specialType === 'FEES' && auth.isAuthenticated && (
                <FeesTopicIntro canManage={isModerator(auth.roles)} />
              )}
              <PostList
                posts={posts}
                canAdd={auth.isAuthenticated && hasRequiredRole(auth.roles, topicData.postRole || 'Besucher')
                  && (topicData.specialType !== 'FEES' || isModerator(auth.roles))}
                topicId={topicData.id}
                total={postTotal}
                page={paging.page}
                rowsPerPage={paging.size}
                onPageChange={loadPostPage}
              />
            </>
          )}
        </Box>
      </Paper>
    </Container>
  );
}
