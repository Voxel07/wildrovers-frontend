import { useEffect, useState, use, useCallback, useReducer, useRef } from 'react';
import { useParams, useNavigate, useLocation, Link as RouterLink } from 'react-router-dom';
import api, { extractErrorMessage, getErrorData, getErrorStatus } from '../../helper/api';
import useSessionDraft from '../../hooks/useSessionDraft';
import useDiscardGuard from '../../hooks/useDiscardGuard';

// Mui
import Container from '@mui/material/Container';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Paper from '@mui/material/Paper';
import Divider from '@mui/material/Divider';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import SendIcon from '@mui/icons-material/Send';
import RefreshIcon from '@mui/icons-material/Refresh';
import BackButton from '../../components/Navigation/BackButton';
import Stack from '@mui/material/Stack';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';
import ForumIcon from '@mui/icons-material/Forum';
import EventNoteIcon from '@mui/icons-material/EventNote';
import VisibilityIcon from '@mui/icons-material/Visibility';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Pagination from '@mui/material/Pagination';
import Alert from '@mui/material/Alert';
import LockIcon from '@mui/icons-material/Lock';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

// Quill for Reply Editor
import ForumQuill from '../../components/Forum/LazyForumQuill';

// Eigene
import Post from '../../components/Forum/Post';
import Answer from '../../components/Forum/Answer';
import PollWidget from '../../components/Forum/PollWidget';
import OrderSection from '../../components/Forum/OrderSection';
import EventAttendanceCard from '../../components/Forum/EventAttendanceCard';
import FeeWidget from '../../components/Fees/FeeWidget';
import PollOptionsEditor from '../../components/Forum/PollOptionsEditor';
import ConfirmDialog from '../../components/utils/ConfirmDialog';
import WidgetErrorBoundary from '../../components/utils/WidgetErrorBoundary';
import { createEmptyPoll, toPollPayload, validatePoll } from '../../helper/pollForm';
import { isEmptyHtml, quoteHtml } from '../../helper/forumQuote';
import { AlertsContext } from '../../components/utils/AlertsManager';
import useAuth from '../../context/useAuth';
import { authorName, canManage, convertTimestamp, hasRequiredRole, isModerator } from '../../helper/converter';
import ForumBreadcrumbs from '../../components/Forum/ForumBreadcrumbs';
import ForumChips from '../../components/Forum/ForumChips';
import type { AttendanceStatus, EventAttendance, ForumAnswer, ForumPost, WrEvent } from '../../types';

interface FetchState {
  post: ForumPost | null;
  answers: ForumAnswer[];
  answerTotal: number;
  associatedEvents: WrEvent[];
  loading: boolean;
  /** Why the post could not be loaded (network, rate limit, server); null when it loaded or does not exist. */
  error: { message: string; status: number } | null;
}

type FetchAction =
  | { type: 'FETCH_START' }
  | { type: 'FETCH_SUCCESS'; payload: Pick<FetchState, 'post' | 'answers' | 'answerTotal'> }
  | { type: 'FETCH_FAILURE'; payload: { message: string; status: number } }
  | { type: 'EVENTS_LOADED'; payload: WrEvent[] }
  | { type: 'OPTIMISTIC_ATTENDANCE'; payload: { eventId: number; userName: string | null; status: AttendanceStatus } }
  | { type: 'REVERT_EVENT'; payload: WrEvent };

const ANSWERS_PER_PAGE = 50;

const initialFetchState: FetchState = {
  post: null,
  answers: [],
  answerTotal: 0,
  associatedEvents: [],
  loading: true,
  error: null,
};

function fetchReducer(state: FetchState, action: FetchAction): FetchState {
  switch (action.type) {
    case 'FETCH_START':
      return { ...state, loading: true, error: null, post: null, answers: [], associatedEvents: [] };
    case 'FETCH_SUCCESS':
      return { ...state, loading: false, error: null, ...action.payload };
    case 'FETCH_FAILURE':
      return { ...state, loading: false, error: action.payload };
    case 'EVENTS_LOADED':
      return { ...state, associatedEvents: action.payload };
    case 'OPTIMISTIC_ATTENDANCE': {
      const { eventId, userName, status } = action.payload;
      const event = state.associatedEvents.find(item => item.id === eventId);
      if (!event) return state;

      const updatedAttendances: EventAttendance[] = [...(event.attendances || [])];
      const existingIndex = updatedAttendances.findIndex(a => a.userName === userName);
      if (existingIndex > -1) {
        updatedAttendances[existingIndex] = { ...updatedAttendances[existingIndex], status };
      } else {
        updatedAttendances.push({ userName: userName ?? undefined, status });
      }

      return {
        ...state,
        associatedEvents: state.associatedEvents.map(item => item.id === eventId ? {
          ...event,
          attendances: updatedAttendances,
          myAttendanceStatus: status,
          nonRespondents: (event.nonRespondents || []).filter(name => name !== userName),
        } : item)
      };
    }
    case 'REVERT_EVENT':
      return {
        ...state,
        associatedEvents: state.associatedEvents.map(event => event.id === action.payload.id ? action.payload : event)
      };
    default:
      return state;
  }
}

export default function Forum_Post() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { auth, ready } = useAuth();
  const alertsManagerRef = use(AlertsContext);
  const isPhone = useMediaQuery(useTheme().breakpoints.down('sm'));

  const [state, dispatch] = useReducer(fetchReducer, initialFetchState);
  const { post, answers, answerTotal, associatedEvents, loading, error } = state;
  const [answerPage, setAnswerPage] = useState(1);
  const answerPageRef = useRef(1);
  const requestGeneration = useRef(0);
  // A silent load that replaced the first one still has to end the loading state when it fails.
  const postShownRef = useRef(false);
  const answerPageCount = Math.ceil(answerTotal / ANSWERS_PER_PAGE);
  const answersHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const isLoggedIn = auth.isAuthenticated;
  const isTeamMember = isLoggedIn && hasRequiredRole(auth.roles, 'Frischling');

  // When the reader had opened this post before (epoch ms): answers written later are new.
  const [previousViewedAt, setPreviousViewedAt] = useState<number | null>(null);
  // The answer a link (#answer-…) or the jump to the first new answer points to.
  const [highlightAnswerId, setHighlightAnswerId] = useState<number | null>(null);
  // Scrolled into view once its answer page is shown.
  const pendingScrollRef = useRef<number | null>(null);
  const replyEditorRef = useRef<HTMLDivElement | null>(null);

  // Reply State
  const [replyContent, setReplyContent, clearReplyDraft] = useSessionDraft(`draft:answer:${id}`, '');
  // The editor (and the Quill bundle) loads on the first click, not for every reader.
  const [replyEditorOpen, setReplyEditorOpen] = useState(false);
  const [submittingReply, setSubmittingReply] = useState(false);

  // Poll and order state
  const [createPollOpen, setCreatePollOpen] = useState(false);
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [extrasVisible, setExtrasVisible] = useState(true);
  const [pollForm, setPollForm] = useState(createEmptyPoll);
  const [submittingPoll, setSubmittingPoll] = useState(false);
  const [deletePollId, setDeletePollId] = useState<number | null>(null);

  const canEditPost = Boolean(post && canManage(auth, post.creatorId));

  /**
   * Loads the post and one page of answers. The page is kept in a ref so that silent reloads
   * (after replying, voting, RSVP) stay on the page the reader is looking at. The linked event
   * loads on its own: when it fails, the post is still shown.
   */
  const fetchData = useCallback((silent = false, page = answerPageRef.current) => {
    const previousPage = answerPageRef.current;
    answerPageRef.current = page;
    // Only the latest load may update the page (a login change can overtake a running load).
    const generation = ++requestGeneration.current;
    if (!silent) {
      postShownRef.current = false;
      dispatch({ type: 'FETCH_START' });
    }

    Promise.all([
      api.get<ForumPost[]>("/forum/post", { params: { post: id } }),
      api.get<ForumAnswer[]>("/forum/answer", { params: { post: id, page: page - 1, size: ANSWERS_PER_PAGE } }),
    ])
      .then(([postRes, answersRes]) => {
        if (generation !== requestGeneration.current) return;
        const answerList = answersRes.data ?? [];
        const answerTotal = Number(answersRes.headers?.['x-total-count'] ?? answerList.length);
        const lastPage = Math.max(1, Math.ceil(answerTotal / ANSWERS_PER_PAGE));
        // The last answer of this page was deleted: show the page before it.
        if (page > lastPage) {
          fetchDataRef.current(silent, lastPage);
          return;
        }
        setAnswerPage(page);
        postShownRef.current = true;
        dispatch({
          type: 'FETCH_SUCCESS',
          payload: {
            post: postRes.data?.[0] ?? null,
            answers: answerList,
            answerTotal,
          },
        });
      })
      .catch(err => {
        if (generation !== requestGeneration.current) return;
        console.error("Error fetching post/answers", err);
        const status = getErrorStatus(err) || 0;
        if (silent && postShownRef.current) {
          // The post is still on screen; say that the refresh failed instead of replacing it.
          answerPageRef.current = previousPage;
          alertsManagerRef.current?.showAlert('warning', status === 429
            ? 'Zu viele Anfragen — bitte warte einen Moment.'
            : `Aktualisieren fehlgeschlagen: ${extractErrorMessage(err)}`);
          return;
        }
        dispatch({ type: 'FETCH_FAILURE', payload: { message: extractErrorMessage(err), status } });
      });

    api.get<WrEvent[]>(`/event/for-post/${id}`)
      .then(res => { if (generation === requestGeneration.current) dispatch({ type: 'EVENTS_LOADED', payload: res.data ?? [] }); })
      .catch(err => console.error("Error fetching the post's event", err));
  }, [id, alertsManagerRef]);
  const fetchDataRef = useRef(fetchData);
  useEffect(() => { fetchDataRef.current = fetchData; }, [fetchData]);

  // Loaded once the session is known, and again when the viewer changes: whether the
  // post is visible depends on the role.
  useEffect(() => {
    if (!ready) return;
    fetchData(false, 1);
  }, [ready, fetchData, auth.userId, auth.roles]);

  // Re-runs the scroll effect when the target is already on the shown page.
  const [answerScrollTick, setAnswerScrollTick] = useState(0);

  /** Opens the answer page that holds the located answer and scrolls to it. */
  const goToAnswer = useCallback((params: { answer?: number; since?: number }) => {
    api.get<{ answerId: number; index: number } | ''>('/forum/answer/locate', { params: { post: id, ...params } })
      .then(res => {
        // 204: no answer since the last visit.
        if (!res.data) return;
        const page = Math.floor(res.data.index / ANSWERS_PER_PAGE) + 1;
        pendingScrollRef.current = res.data.answerId;
        setHighlightAnswerId(res.data.answerId);
        if (page !== answerPageRef.current) fetchData(true, page);
        else setAnswerScrollTick(t => t + 1);
      })
      .catch(() => { /* No such answer (deleted, or no new ones): stay where we are. */ });
  }, [id, fetchData]);

  // Opening the page counts as a view, also on a reload; silent refetches do not count.
  // For members the same request marks the post as read.
  // The previous read time tells which answers are new; the page jumps to the first of them,
  // unless the address names an answer (handled by the effect below).
  useEffect(() => {
    if (!ready) return;
    setPreviousViewedAt(null);
    if (!isLoggedIn) {
      api.post('/forum/post/view/visitor', null, { params: { post: id } })
        .catch(() => { /* only the view counter; nothing to show */ });
      return;
    }
    const namesAnswer = /^#answer-\d+$/.test(window.location.hash);
    let cancelled = false;
    api.post<{ previousViewedAt: number | null }>('/forum/post/view', null, { params: { post: id } })
      .then(res => {
        if (cancelled) return;
        const since = res.data?.previousViewedAt ?? null;
        setPreviousViewedAt(since);
        if (since != null && !namesAnswer) goToAnswer({ since });
      })
      .catch(err => console.error("Failed to mark post as read", err));
    return () => { cancelled = true; };
  }, [id, ready, isLoggedIn, goToAnswer]);

  // Links to an answer (#answer-…): on opening the post and when the hash changes while it is open.
  useEffect(() => {
    const hash = /^#answer-(\d+)$/.exec(location.hash);
    if (hash && ready) goToAnswer({ answer: Number(hash[1]) });
  }, [location.hash, ready, goToAnswer]);

  // Scrolls to the pending answer once it is rendered; the highlight fades after a while.
  useEffect(() => {
    const target = pendingScrollRef.current;
    if (target == null || loading) return;
    const element = document.getElementById(`answer-${target}`);
    if (!element) return;
    pendingScrollRef.current = null;
    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const timer = window.setTimeout(() => setHighlightAnswerId(null), 4000);
    return () => window.clearTimeout(timer);
  }, [answers, loading, answerScrollTick]);

  // Once the reply editor is open, the quoted text is in view.
  const scrollToReplyRef = useRef(false);
  useEffect(() => {
    if (!scrollToReplyRef.current || !replyEditorOpen) return;
    scrollToReplyRef.current = false;
    replyEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [replyEditorOpen, replyContent]);

  /** Adds a quote of a post or answer to the reply and opens the editor there. */
  const handleQuote = (author: string | undefined, html: string) => {
    setReplyContent(isEmptyHtml(replyContent) ? quoteHtml(author, html) : replyContent + quoteHtml(author, html));
    scrollToReplyRef.current = true;
    setReplyEditorOpen(true);
  };

  const showError = (err: unknown) => {
    const status = getErrorStatus(err) || 500;
    alertsManagerRef.current?.showAlert('error', `${status}: ${extractErrorMessage(err)}`);
  };

  const handleReplySubmit = () => {
    if (isEmptyHtml(replyContent)) {
      alertsManagerRef.current?.showAlert('warning', 'Bitte gib eine Antwort ein');
      return;
    }

    setSubmittingReply(true);
    api.put<number>('/forum/answer', { content: replyContent }, { params: { post: id } })
      .then((res) => {
        alertsManagerRef.current?.showAlert('success', 'Antwort erfolgreich hinzugefügt');
        clearReplyDraft();
        setReplyEditorOpen(false);
        // Reload silently and show the last page, where the new answer is
        if (typeof res.data === 'number') pendingScrollRef.current = res.data;
        fetchData(true, Math.max(1, Math.ceil((answerTotal + 1) / ANSWERS_PER_PAGE)));
      })
      .catch(showError)
      .finally(() => setSubmittingReply(false));
  };

  const handleClosePollDialog = () => {
    setCreatePollOpen(false);
    setPollForm(createEmptyPoll());
  };
  const [requestClosePoll, confirmClosePoll] = useDiscardGuard(createPollOpen, pollForm, handleClosePollDialog);

  const handleCreatePollSubmit = () => {
    const validationError = validatePoll(pollForm);
    if (validationError) {
      alertsManagerRef.current?.showAlert('warning', validationError);
      return;
    }
    setSubmittingPoll(true);
    api.post('/forum/poll/create', toPollPayload(pollForm), { params: { post: id } })
      .then(() => {
        alertsManagerRef.current?.showAlert('success', 'Umfrage erfolgreich hinzugefügt!');
        handleClosePollDialog();
        fetchData(true);
      })
      .catch(showError)
      .finally(() => setSubmittingPoll(false));
  };

  const handleConfirmDeletePoll = () => {
    if (!deletePollId) return;
    const pollId = deletePollId;
    setDeletePollId(null);
    api.delete('/forum/poll/delete', { params: { poll: pollId } })
      .then(() => {
        alertsManagerRef.current?.showAlert('success', 'Umfrage erfolgreich gelöscht');
        fetchData(true);
      })
      .catch(showError);
  };

  const handleAttendance = (associatedEvent: WrEvent, status: AttendanceStatus) => {
    // Shown at once; restored when the server refuses.
    dispatch({ type: 'OPTIMISTIC_ATTENDANCE', payload: { eventId: associatedEvent.id, userName: auth.user, status } });

    api.post(`/event/${associatedEvent.id}/attendance`, { status })
      .then(() => fetchData(true))
      .catch(err => {
        console.error("Error setting attendance", err);
        dispatch({ type: 'REVERT_EVENT', payload: associatedEvent });
        const statusErr = getErrorStatus(err) || 500;
        const rawData = getErrorData(err);
        const msg = rawData && typeof rawData === 'object'
          ? (rawData.message || rawData.details || JSON.stringify(rawData))
          : (rawData || 'Teilnahme konnte nicht aktualisiert werden');
        alertsManagerRef.current?.showAlert('error', `${statusErr}: ${msg}`);
      });
  };

  const handleAnswerPageChange = (page: number) => {
    fetchData(true, page);
    answersHeadingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (loading) {
    return (
      <Container sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress color="primary" />
      </Container>
    );
  }

  if (error) {
    const isRateLimit = error.status === 429;
    return (
      <Container maxWidth="sm" sx={{ py: 8, textAlign: 'center' }}>
        <Alert
          severity={isRateLimit ? 'warning' : 'error'}
          sx={{ mb: 3, textAlign: 'left' }}
          action={
            <Button color="inherit" size="small" startIcon={<RefreshIcon />} onClick={() => fetchData(false)}>
              Erneut versuchen
            </Button>
          }
        >
          {isRateLimit ? 'Zu viele Anfragen — bitte warte einen Moment.' : `Fehler beim Laden des Beitrags: ${error.message}`}
        </Alert>
        <BackButton />
      </Container>
    );
  }

  if (!post) {
    return (
      <Container sx={{ py: 8, textAlign: 'center' }}>
        <Typography variant="h5" color="error">Dieser Post existiert nicht oder Sie haben keine Berechtigung, ihn anzusehen.</Typography>
        <BackButton sx={{ mt: 3 }} />
      </Container>
    );
  }

  // Locked posts take answers from Vorstand/Admin only.
  const canReply = isLoggedIn && (!post.locked || isModerator(auth.roles));

  const postChips = [
    { tooltip: "Ersteller", icon: <PersonOutlineIcon />, label: authorName(post.creator) },
    { tooltip: "Erstellungsdatum", icon: <EventNoteIcon />, label: convertTimestamp(post.creationDate) },
    { tooltip: "Antworten", icon: <ForumIcon />, label: post.answerCount },
    { tooltip: "Aufrufe", icon: <VisibilityIcon />, label: post.views }
  ];

  return (
    <Container maxWidth="lg" sx={{ mt: { xs: 2, md: 4 }, mb: 6, px: { xs: 1, md: 3 } }}>
      <ForumBreadcrumbs
        categoryId={post.categoryId}
        categoryName={post.categoryName}
        topicId={post.topicId}
        topicName={post.topicName}
        postTitle={post.title}
      />

      <Paper sx={{ mb: 4, border: '1px solid rgba(255,255,255,0.08)', overflow: 'hidden' }}>
        <Box sx={{ px: 2, py: 1.5, display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 'bold', color: 'primary.main', overflowWrap: 'anywhere' }}>
            {post.title}
          </Typography>
          {/* The author and date are in the post itself; phones skip the repeat. */}
          <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
            <ForumChips items={postChips} />
          </Box>
        </Box>
        <Divider />
        <Post post={post} onUpdate={() => fetchData(true)} onDelete={() => navigate("/Forum/Topic/" + post.topicId)}
          onQuote={canReply ? () => handleQuote(post.creator, post.content) : undefined}
          onMoved={() => fetchData(true)}
          onAddPoll={() => setCreatePollOpen(true)} onAddOrder={isLoggedIn ? () => setCreateOrderOpen(true) : undefined}
          extrasVisible={extrasVisible} onToggleExtras={() => setExtrasVisible(v => !v)} />
      </Paper>

      {/* Yearly fee list, when this post is the post of a fee year (team members only) */}
      {isTeamMember && (
        <WidgetErrorBoundary name="Mitgliedsbeiträge">
          <FeeWidget key={`${post.id}:${auth.user}`} postId={post.id} />
        </WidgetErrorBoundary>
      )}

      {extrasVisible && post.polls && post.polls.length > 0 && (
        <WidgetErrorBoundary name="Umfragen">
          <Box sx={{ mb: 4 }}>
            <Grid container spacing={3}>
              {post.polls.map(poll => (
                <Grid key={poll.id} size={post.polls!.length === 1 ? { xs: 12 } : { xs: 12, md: 6 }}>
                  <PollWidget
                    pollData={poll}
                    canDelete={canEditPost}
                    onDelete={() => setDeletePollId(poll.id)}
                    canCreateEvent={canEditPost && isTeamMember}
                    isPostCreator={post.creatorId != null && post.creatorId === auth.userId}
                    linkedEventIds={associatedEvents.map(event => event.id)}
                    onEventCreated={() => fetchData(true)}
                  />
                </Grid>
              ))}
            </Grid>
          </Box>
        </WidgetErrorBoundary>
      )}

      {/* Collective orders (signed-in users only: they list names and payments) */}
      {isLoggedIn && (
        <WidgetErrorBoundary name="Sammelbestellungen">
          <OrderSection
            key={`${post.id}:${auth.userId}`}
            postId={post.id}
            visible={extrasVisible}
            createOpen={createOrderOpen}
            onCreateClose={() => setCreateOrderOpen(false)}
          />
        </WidgetErrorBoundary>
      )}

      {associatedEvents.map(associatedEvent => (
        <WidgetErrorBoundary key={associatedEvent.id} name="Event">
          <EventAttendanceCard
            event={associatedEvent}
            userName={auth.user}
            isLoggedIn={isLoggedIn}
            isTeamMember={isTeamMember}
            onRespond={handleAttendance}
          />
        </WidgetErrorBoundary>
      ))}

      {/* Answers section */}
      <Typography
        ref={answersHeadingRef}
        variant="h5"
        component="h2"
        sx={{ fontWeight: 'bold', mb: { xs: 1, md: 2 }, color: 'primary.main', scrollMarginTop: 80 }}
      >
        Antworten ({answerTotal})
      </Typography>

      {/* nowrap: a wrapping column grid is as wide as its widest answer, wider than a phone */}
      <Grid container spacing={3} sx={{ flexDirection: 'column', flexWrap: 'nowrap' }}>
        {answers.length ? (
          <>
            {answers.map(answer => (
              <Grid key={answer.id}>
                <Answer
                  answer={answer}
                  onUpdate={() => fetchData(true)}
                  onQuote={canReply ? (quoted) => handleQuote(quoted.creator, quoted.content) : undefined}
                  isNew={previousViewedAt != null && answer.creationDate > previousViewedAt && answer.creatorId !== auth.userId}
                  highlighted={highlightAnswerId === answer.id}
                />
              </Grid>
            ))}
            {answerPageCount > 1 && (
              <Grid sx={{ display: 'flex', justifyContent: 'center' }}>
                <Pagination
                  count={answerPageCount}
                  page={answerPage}
                  color="primary"
                  siblingCount={isPhone ? 0 : 1}
                  onChange={(_, page) => handleAnswerPageChange(page)}
                />
              </Grid>
            )}
          </>
        ) : (
          <Grid>
            <Card sx={{ p: 4, textAlign: 'center' }}>
              <Typography color="text.secondary">Noch keine Antworten. Schreibe die erste Antwort!</Typography>
            </Card>
          </Grid>
        )}

        {/* Reply Editor Form */}
        {isLoggedIn && !canReply ? (
          <Grid sx={{ mt: 4 }}>
            <Card sx={{ p: 3, textAlign: 'center', border: '1px dashed rgba(255,255,255,0.1)' }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'center' }}>
                <LockIcon color="disabled" />
                <Typography color="text.secondary">
                  Dieser Beitrag ist gesperrt. Es können keine neuen Antworten geschrieben werden.
                </Typography>
              </Stack>
            </Card>
          </Grid>
        ) : isLoggedIn ? (
          <Grid sx={{ mt: 4 }} ref={replyEditorRef}>
            <Card sx={{ border: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <CardContent>
                <Typography variant="h6" component="h2" sx={{ fontWeight: 'bold', mb: 2 }}>
                  Antwort verfassen
                </Typography>
                {post.locked && (
                  <Alert severity="info" icon={<LockIcon />} sx={{ mb: 2 }}>
                    Der Beitrag ist gesperrt. Als Vorstand kannst du trotzdem antworten.
                  </Alert>
                )}
                <Box sx={{ mb: 2 }}>
                  {replyEditorOpen || replyContent ? (
                    <ForumQuill
                      value={replyContent}
                      onChange={setReplyContent}
                      placeholder="Schreibe eine Antwort..."
                      autoGrow
                    />
                  ) : (
                    <Box
                      component="button"
                      type="button"
                      onClick={() => setReplyEditorOpen(true)}
                      sx={{
                        width: '100%',
                        minHeight: { xs: 120, sm: 192 },
                        p: 2,
                        textAlign: 'left',
                        verticalAlign: 'top',
                        display: 'block',
                        cursor: 'text',
                        font: 'inherit',
                        fontStyle: 'italic',
                        color: 'text.secondary',
                        bgcolor: 'transparent',
                        border: '1px solid rgba(255, 255, 255, 0.12)',
                        borderRadius: 1,
                      }}
                    >
                      Schreibe eine Antwort...
                    </Box>
                  )}
                </Box>
                <Button
                  variant="contained"
                  color="primary"
                  endIcon={<SendIcon />}
                  onClick={handleReplySubmit}
                  disabled={submittingReply}
                >
                  {submittingReply ? "Wird gesendet..." : "Antwort senden"}
                </Button>
              </CardContent>
            </Card>
          </Grid>
        ) : (
          <Grid sx={{ mt: 4 }}>
            <Card sx={{ p: 3, textAlign: 'center', border: '1px dashed rgba(255,255,255,0.1)' }}>
              <Typography color="text.secondary" sx={{ mb: 2 }}>
                Bitte logge dich ein, um eine Antwort zu verfassen.
              </Typography>
              <Button component={RouterLink} to="/Login" state={{ from: location }} variant="contained">
                Einloggen
              </Button>
            </Card>
          </Grid>
        )}
      </Grid>

      <ConfirmDialog
        open={deletePollId !== null}
        title="Umfrage löschen?"
        message="Möchtest du diese Umfrage wirklich unwiderruflich löschen? Alle Stimmen gehen dabei verloren."
        confirmLabel="Umfrage löschen"
        onConfirm={handleConfirmDeletePoll}
        onCancel={() => setDeletePollId(null)}
      />

      {confirmClosePoll}
      <Dialog open={createPollOpen} onClose={requestClosePoll} maxWidth="sm" fullWidth fullScreen={isPhone}>
        <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>
          Umfrage hinzufügen
        </DialogTitle>
        <DialogContent dividers>
          <PollOptionsEditor value={pollForm} onChange={setPollForm} autoFocus />
        </DialogContent>
        <DialogActions sx={{ p: 2.5 }}>
          <Button onClick={requestClosePoll} color="inherit">
            Abbrechen
          </Button>
          <Button onClick={handleCreatePollSubmit} variant="contained" color="primary" disabled={submittingPoll}>
            {submittingPoll ? 'Wird erstellt...' : 'Erstellen'}
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
