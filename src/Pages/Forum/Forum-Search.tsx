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

import api, { extractErrorMessage } from '../../helper/api';
import { convertTimestamp } from '../../helper/converter';
import useAuth from '../../context/useAuth';
import ForumBreadcrumbs from '../../components/Forum/ForumBreadcrumbs';
import ForumSearchField from '../../components/Forum/ForumSearchField';
import type { ForumSearchHit } from '../../types';

const PAGE_SIZE = 20;

/** Search results for /Forum/Suche?q=…, one entry per post. */
export default function ForumSearch() {
  const { ready, auth } = useAuth();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('seite') ?? 1) || 1);
  const [hits, setHits] = useState<ForumSearchHit[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reloaded when the viewer changes: which posts are found depends on the role.
  useEffect(() => {
    if (!ready || query.trim().length < 2) {
      setHits([]);
      setTotal(0);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api.get<ForumSearchHit[]>('/forum/search', { params: { q: query, page: page - 1, size: PAGE_SIZE }, signal: controller.signal })
      .then(res => {
        setHits(res.data ?? []);
        setTotal(Number(res.headers?.['x-total-count'] ?? res.data?.length ?? 0));
        setLoading(false);
      })
      .catch(err => {
        if (err.code === 'ERR_CANCELED') return;
        setError(extractErrorMessage(err));
        setLoading(false);
      });
    return () => controller.abort();
  }, [query, page, ready, auth.userId, auth.roles]);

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

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {query.trim().length > 0 && query.trim().length < 2 && (
        <Alert severity="info">Bitte gib mindestens 2 Zeichen ein.</Alert>
      )}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress /></Box>
      ) : query.trim().length >= 2 && !error && (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {total === 0 ? 'Keine Treffer.' : total === 1 ? '1 Beitrag gefunden' : `${total} Beiträge gefunden`}
          </Typography>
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
                        {hit.snippet?.replace(/\u00a0/g, ' ')}
                      </Typography>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
                        <Typography variant="caption" color="text.secondary">
                          {hit.postMatches
                            ? `von ${hit.creator}, ${convertTimestamp(hit.creationDate)}`
                            : `Antwort von ${hit.answerCreator}, ${convertTimestamp(hit.matchedAt)}`}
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
