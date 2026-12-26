import { useEffect, useState } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';

import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import CircularProgress from '@mui/material/CircularProgress';
import Pagination from '@mui/material/Pagination';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';

import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import { reportError } from '../../helper/telemetry';
import { authorName, convertTimestamp } from '../../helper/converter';
import useAuth from '../../context/useAuth';
import ForumBreadcrumbs from '../../components/Forum/ForumBreadcrumbs';
import ForumSearchField from '../../components/Forum/ForumSearchField';
import type { ForumSearchHit } from '../../types';

const PAGE_SIZE = 20;

/** The answer of GET /forum/search: a list of hits. Anything else (an error page, a cut-off body) is rejected. */
function parseHits(data: unknown): ForumSearchHit[] | null {
  if (!Array.isArray(data)) return null;
  return data.filter((hit): hit is ForumSearchHit => !!hit && typeof hit === 'object' && typeof (hit as ForumSearchHit).postId === 'number');
}

/** A short message for the reader; server error pages (HTML) are not shown as text. */
function searchErrorMessage(err: unknown): string {
  const status = getErrorStatus(err);
  if (status === 429) return 'Zu viele Suchanfragen. Bitte warte einen Moment.';
  if (status === undefined || status >= 500) return 'Die Suche ist gerade nicht erreichbar.';
  const message = extractErrorMessage(err);
  return message.trimStart().startsWith('<') || message.length > 300 ? 'Die Suche ist fehlgeschlagen.' : message;
}

/** Search results for /Forum/Suche?q=…, one entry per post. */
export default function ForumSearch() {
  const { ready, auth } = useAuth();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('seite') ?? 1) || 1);
  const [hits, setHits] = useState<ForumSearchHit[]>([]);
  const [total, setTotal] = useState(0);
  // The server stops after a fixed number of matches; then older results are missing.
  const [capped, setCapped] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped by "Erneut versuchen" to run the same search again.
  const [attempt, setAttempt] = useState(0);

  // Reloaded when the viewer changes: which posts are found depends on the role.
  useEffect(() => {
    if (!ready || query.trim().length < 2) {
      setHits([]);
      setTotal(0);
      setLoading(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api.get<ForumSearchHit[]>('/forum/search', { params: { q: query, page: page - 1, size: PAGE_SIZE }, signal: controller.signal })
      .then(res => {
        const parsed = parseHits(res.data);
        if (!parsed) {
          // E.g. a proxy error page answered with 200: show an error instead of failing to render.
          reportError(new Error('Unexpected forum search response'), { status: res.status, type: typeof res.data });
          setHits([]);
          setTotal(0);
          setError('Die Suche hat keine gültige Antwort geliefert.');
        } else {
          const counted = Number(res.headers?.['x-total-count']);
          setHits(parsed);
          setTotal(Number.isFinite(counted) && counted >= parsed.length ? counted : parsed.length);
          setCapped(res.headers?.['x-search-capped'] === 'true');
        }
        setLoading(false);
      })
      .catch(err => {
        if (err?.code === 'ERR_CANCELED') return;
        setError(searchErrorMessage(err));
        setLoading(false);
      });
    return () => controller.abort();
  }, [query, page, ready, auth.userId, auth.roles, attempt]);

  const pageCount = Math.ceil(total / PAGE_SIZE);

  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 6, px: { xs: 1, md: 3 } }}>
      <ForumBreadcrumbs postTitle="Suche" />
      <Typography variant="h4" component="h1" sx={{ fontWeight: 'bold', color: 'primary.main', mb: 2 }}>
        Forum durchsuchen
      </Typography>
      <Box sx={{ mb: 3, maxWidth: 560 }}>
        <ForumSearchField initialValue={query} autoFocus={!query} />
      </Box>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={<Button color="inherit" size="small" onClick={() => setAttempt(a => a + 1)}>Erneut versuchen</Button>}
        >
          {error}
        </Alert>
      )}
      {query.trim().length > 0 && query.trim().length < 2 && (
        <Alert severity="info">Bitte gib mindestens 2 Zeichen ein.</Alert>
      )}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : query.trim().length >= 2 && !error && (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {total === 0 ? 'Keine Treffer.' : total === 1 ? '1 Beitrag gefunden' : `${capped ? 'Mehr als ' : ''}${total} Beiträge gefunden`}
          </Typography>
          {capped && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Es gibt mehr Treffer, als angezeigt werden können; ältere fehlen. Füge weitere Suchwörter hinzu, um die Suche einzugrenzen.
            </Alert>
          )}
          <Stack spacing={1.5}>
            {hits.map(hit => {
              const target = hit.postMatches || !hit.answerId
                ? `/Forum/Post/${hit.postId}`
                : `/Forum/Post/${hit.postId}#answer-${hit.answerId}`;
              return (
                <Card key={hit.postId} sx={{ border: '1px solid rgba(255,255,255,0.08)' }}>
                  <CardActionArea component={RouterLink} to={target}>
                    <CardContent>
                      <Typography variant="caption" color="text.secondary">
                        {hit.categoryName} › {hit.topicName}
                      </Typography>
                      <Typography variant="subtitle1" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                        {hit.title}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ my: 0.5, overflowWrap: 'anywhere' }}>
                        {typeof hit.snippet === 'string' ? hit.snippet.replace(/\u00a0/g, ' ') : ''}
                      </Typography>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
                        <Typography variant="caption" color="text.secondary">
                          {hit.postMatches
                            ? `von ${authorName(hit.creator)}, ${convertTimestamp(hit.creationDate)}`
                            : `Antwort von ${authorName(hit.answerCreator)}, ${convertTimestamp(hit.matchedAt)}`}
                        </Typography>
                        {hit.postMatches && hit.matchingAnswers > 0 && (
                          <Chip size="small" variant="outlined"
                            label={hit.matchingAnswers === 1 ? 'auch in 1 Antwort' : `auch in ${hit.matchingAnswers} Antworten`} />
                        )}
                        {!hit.postMatches && hit.matchingAnswers > 1 && (
                          <Chip size="small" variant="outlined" label={`${hit.matchingAnswers} Antworten`} />
                        )}
                      </Stack>
                    </CardContent>
                  </CardActionArea>
                </Card>
              );
            })}
          </Stack>
          {pageCount > 1 && (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
              <Pagination
                count={pageCount}
                page={page}
                color="primary"
                onChange={(_, value) => setParams({ q: query, seite: String(value) })}
              />
            </Box>
          )}
        </>
      )}
    </Container>
  );
}
