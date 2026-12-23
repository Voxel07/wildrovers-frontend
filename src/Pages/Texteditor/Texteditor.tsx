import { useState, use } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import useSessionDraft from '../../hooks/useSessionDraft';

// Quill
import ForumQuill from '../../components/Forum/LazyForumQuill';

// MUI
import {
  Box,
  Button,
  TextField,
  Typography,
  Divider,
  Checkbox,
  Container,
  FormControlLabel,
  Stack,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import PollIcon from '@mui/icons-material/Poll';
// Feedback & Auth
import { AlertsContext } from '../../components/utils/AlertsManager';
import BackButton from '../../components/Navigation/BackButton';
import PollOptionsEditor from '../../components/Forum/PollOptionsEditor';
import { createEmptyPoll, filledOptions, toPollPayload, validatePoll } from '../../helper/pollForm';
import { isEmptyHtml } from '../../helper/forumQuote';

/** Longest post title (kept short so titles fit in lists and breadcrumbs). */
const TITLE_MAX_LENGTH = 50;

/**
 * Writes a new post in a topic: /Forum/Topic/:id/neu. The old address /Forum/Texteditor still
 * works when the topic comes along in the navigation state.
 */
export default function TextEditor() {
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams();
  const alertsManagerRef = use(AlertsContext);
  const isPhone = useMediaQuery(useTheme().breakpoints.down('sm'));

  const topicId = params.id ?? (location.state as { topicId?: number | string } | null)?.topicId;

  // Drafts survive an expired session or a login redirect (per topic, this tab only).
  const draftKey = topicId ? `draft:post:${topicId}` : null;
  const [title, setTitle, clearTitleDraft] = useSessionDraft(draftKey && `${draftKey}:title`, '');
  const [content, setContent, clearContentDraft] = useSessionDraft(draftKey && `${draftKey}:content`, '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [hasPoll, setHasPoll] = useState(false);
  const [pollDialogOpen, setPollDialogOpen] = useState(false);
  const [pollForm, setPollForm] = useState(createEmptyPoll);

  const handleSavePollConfig = () => {
    const validationError = validatePoll(pollForm);
    if (validationError) {
      alertsManagerRef.current?.showAlert('warning', validationError);
      return;
    }
    setPollDialogOpen(false);
    setHasPoll(true);
  };

  const handleCancelPollDialog = () => {
    setPollDialogOpen(false);
    // A poll that was never saved is not attached to the post.
    if (validatePoll(pollForm)) setHasPoll(false);
  };

  const handleSavePost = () => {
    if (!title.trim()) {
      alertsManagerRef.current?.showAlert('warning', 'Bitte gib einen Titel ein');
      return;
    }
    if (isEmptyHtml(content)) {
      alertsManagerRef.current?.showAlert('warning', 'Bitte gib einen Inhalt ein');
      return;
    }

    setSaving(true);
    setError(null);

    // Answers with the id of the new post.
    api.put<number>('/forum/post', { title, content }, { params: { topic: topicId } })
      .then(response => {
        const postId = response.data;
        clearTitleDraft();
        clearContentDraft();
        alertsManagerRef.current?.showAlert('success', 'Beitrag erfolgreich erstellt!');
        // The new post opens, so the writer sees it as the others will.
        const target = typeof postId === 'number' ? `/Forum/Post/${postId}` : `/Forum/Topic/${topicId}`;

        if (hasPoll && !validatePoll(pollForm) && typeof postId === 'number') {
          api.post('/forum/poll/create', toPollPayload(pollForm), { params: { post: postId } })
            .then(() => alertsManagerRef.current?.showAlert('success', 'Umfrage erfolgreich hinzugefügt!'))
            .catch(err => {
              console.error('Failed to create poll', err);
              alertsManagerRef.current?.showAlert('warning',
                `Der Beitrag ist gespeichert, die Umfrage nicht: ${extractErrorMessage(err)} Du kannst sie im Beitrag mit „Umfrage hinzufügen“ erneut anlegen.`);
            })
            .finally(() => navigate(target, { replace: true }));
        } else {
          navigate(target, { replace: true });
        }
      })
      .catch(err => {
        console.error(err);
        const status = getErrorStatus(err) || 500;
        const data = extractErrorMessage(err) || 'Fehler beim Speichern des Beitrags';
        setError(`${status}: ${data}`);
        setSaving(false);
      });
  };

  if (!topicId) {
    return (
      <Container maxWidth="sm" sx={{ py: 8, textAlign: 'center' }}>
        <Alert severity="error" sx={{ mb: 3 }}>
          Kein Thema gewählt. Öffne ein Thema und wähle dort „Beitrag hinzufügen“.
        </Alert>
        <BackButton variant="contained" color="primary">
          Zurück zum Forum
        </BackButton>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ px: { xs: 1, md: 3 }, py: 3 }}>
      <BackButton variant="text" sx={{ mb: 2 }} fallbackPath={`/Forum/Topic/${topicId}`} />

      <Typography variant="h4" component="h1" sx={{ fontWeight: 'bold', color: 'primary.main', mb: 3 }}>
        Neuen Beitrag erstellen
      </Typography>

      <Box sx={{
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: 2,
        overflow: 'hidden',
        bgcolor: 'background.paper',
      }}>
        <Box sx={{ px: 3, py: 2, borderBottom: '2px solid rgba(255, 255, 255, 0.08)' }}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 'bold' }}>
            Beitragsdetails
          </Typography>
        </Box>

        <Box sx={{ p: { xs: 2, md: 3 } }}>
          <Stack spacing={3}>
            <TextField
              label="Beitragstitel"
              variant="outlined"
              fullWidth
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              slotProps={{ htmlInput: { maxLength: TITLE_MAX_LENGTH } }}
              helperText={`${title.length}/${TITLE_MAX_LENGTH}`}
            />

            <Box>
              <Typography variant="caption" sx={{ display: 'block', mb: 1, color: 'text.secondary' }}>
                Inhalt (Bilder über das Bild-Symbol, per Drag &amp; Drop oder Einfügen)
              </Typography>
              {/* Grows with the text, so the toolbar can wrap on phones without hiding the writing area. */}
              <ForumQuill
                value={content}
                onChange={setContent}
                placeholder="Schreibe deinen Beitrag hier..."
                autoGrow
                minHeight={isPhone ? 200 : 300}
              />
            </Box>

            <Divider />

            <Stack direction="row" spacing={2} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={hasPoll}
                    onChange={(e) => {
                      if (e.target.checked) setPollDialogOpen(true);
                      else setHasPoll(false);
                    }}
                    color="primary"
                  />
                }
                label="Umfrage zu diesem Beitrag hinzufügen"
              />
              {hasPoll && (
                <Button size="small" startIcon={<PollIcon />} onClick={() => setPollDialogOpen(true)} variant="outlined">
                  Umfrage bearbeiten
                </Button>
              )}
            </Stack>

            {hasPoll && pollForm.question && (
              <Alert severity="info" sx={{ bgcolor: 'rgba(255,152,0,0.08)', border: '1px solid rgba(255,152,0,0.2)' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>Eingerichtete Umfrage: {pollForm.question}</Typography>
                <Typography variant="body2" color="text.secondary">
                  Optionen: {filledOptions(pollForm).map(o => o.optionText).join(', ')}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  Mehrfachauswahl: {pollForm.allowMultiple ? (pollForm.maxVotes.trim() ? `bis zu ${pollForm.maxVotes}` : 'Ja') : 'Nein'} · Anonym: {pollForm.anonymous ? 'Ja' : 'Nein'}
                </Typography>
              </Alert>
            )}

            {error && <Alert severity="error">{error}</Alert>}

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, flexWrap: 'wrap' }}>
              <BackButton
                variant="outlined"
                color="error"
                size="large"
                disabled={saving}
                startIcon={null}
                fallbackPath={`/Forum/Topic/${topicId}`}
              >
                Abbrechen
              </BackButton>
              <Button
                variant="contained"
                color="primary"
                size="large"
                endIcon={<SendIcon />}
                onClick={handleSavePost}
                disabled={saving}
              >
                {saving ? 'Wird gespeichert...' : 'Beitrag speichern'}
              </Button>
            </Box>
          </Stack>
        </Box>
      </Box>

      <Dialog open={pollDialogOpen} onClose={handleCancelPollDialog} maxWidth="sm" fullWidth fullScreen={isPhone}>
        <DialogTitle sx={{ fontWeight: 'bold' }}>Umfrage erstellen</DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 1 }}>
            <PollOptionsEditor value={pollForm} onChange={setPollForm} />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleCancelPollDialog} color="error">
            Abbrechen
          </Button>
          <Button onClick={handleSavePollConfig} variant="contained" color="primary">
            Speichern
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
