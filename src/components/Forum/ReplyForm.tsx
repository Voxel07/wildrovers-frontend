import { memo, use, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import LockIcon from '@mui/icons-material/Lock';
import SendIcon from '@mui/icons-material/Send';

import ForumQuill from './LazyForumQuill';
import { AlertsContext } from '../utils/AlertsManager';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import { isEmptyHtml, quoteHtml } from '../../helper/forumQuote';
import useSessionDraft from '../../hooks/useSessionDraft';

export interface ReplyFormHandle {
  /** Adds a quote of a post or answer to the reply and opens the editor there. */
  quote: (author: string | undefined, html: string) => void;
}

interface ReplyFormProps {
  postId: string | undefined;
  /** The post is locked; only moderators see the form then. */
  locked: boolean;
  /** Called with the id of the new answer. */
  onSubmitted: (answerId: number | null) => void;
  ref?: Ref<ReplyFormHandle>;
}

/**
 * The reply editor. It keeps the draft to itself: held by the page, every typed letter would
 * render the post and all of its answers again.
 */
export default memo(function ReplyForm({ postId, locked, onSubmitted, ref }: ReplyFormProps) {
  const alertsManagerRef = use(AlertsContext);
  const [content, setContent, clearDraft] = useSessionDraft(`draft:answer:${postId}`, '');
  // The editor (and the Quill bundle) loads on the first click, not for every reader.
  const [editorOpen, setEditorOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  // Once the reply editor is open, the quoted text is in view.
  const scrollPendingRef = useRef(false);
  useEffect(() => {
    if (!scrollPendingRef.current || !editorOpen) return;
    scrollPendingRef.current = false;
    cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [editorOpen, content]);

  useImperativeHandle(ref, () => ({
    quote: (author, html) => {
      setContent(current => (isEmptyHtml(current) ? '' : current) + quoteHtml(author, html));
      scrollPendingRef.current = true;
      setEditorOpen(true);
    },
  }), [setContent]);

  const handleSubmit = () => {
    if (isEmptyHtml(content)) {
      alertsManagerRef.current?.showAlert('warning', 'Bitte gib eine Antwort ein');
      return;
    }
    setSubmitting(true);
    api.put<number>('/forum/answer', { content }, { params: { post: postId } })
      .then((res) => {
        alertsManagerRef.current?.showAlert('success', 'Antwort erfolgreich hinzugefügt');
        clearDraft();
        setEditorOpen(false);
        onSubmitted(typeof res.data === 'number' ? res.data : null);
      })
      .catch(err => alertsManagerRef.current?.showAlert('error', `${getErrorStatus(err) || 500}: ${extractErrorMessage(err)}`))
      .finally(() => setSubmitting(false));
  };

  return (
    <Card ref={cardRef} sx={{ border: '1px solid rgba(255, 255, 255, 0.08)' }}>
      <CardContent>
        <Typography variant="h6" component="h2" sx={{ fontWeight: 'bold', mb: 2 }}>
          Antwort verfassen
        </Typography>
        {locked && (
          <Alert severity="info" icon={<LockIcon />} sx={{ mb: 2 }}>
            Der Beitrag ist gesperrt. Als Vorstand kannst du trotzdem antworten.
          </Alert>
        )}
        <Box sx={{ mb: 2 }}>
          {editorOpen || content ? (
            <ForumQuill value={content} onChange={setContent} placeholder="Schreibe eine Antwort..." autoGrow />
          ) : (
            <Box
              component="button"
              type="button"
              onClick={() => setEditorOpen(true)}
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
        <Button variant="contained" color="primary" endIcon={<SendIcon />} onClick={handleSubmit} disabled={submitting}>
          {submitting ? "Wird gesendet..." : "Antwort senden"}
        </Button>
      </CardContent>
    </Card>
  );
});
