import { memo, useState, use } from 'react';
import api, { extractErrorMessage, getErrorStatus, apiUrl } from '../../helper/api';

// Mui
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import Avatar from '@mui/material/Avatar';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import CancelIcon from '@mui/icons-material/Cancel';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import FormatQuoteIcon from '@mui/icons-material/FormatQuote';
import LinkIcon from '@mui/icons-material/Link';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';

// Quill
import ForumQuill from './LazyForumQuill';
import ForumContent from './ForumContent';
import ConfirmDialog from '../utils/ConfirmDialog';
import VoteButtons from './VoteButtons';

// Eigene
import { authorName, canManage, convertTimestamp } from '../../helper/converter';
import { isEmptyHtml } from '../../helper/forumQuote';
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../../components/utils/AlertsManager';
import type { ForumAnswer } from '../../types';
import { touchTarget } from './touchTarget';

interface AnswerProps {
  answer: ForumAnswer;
  /** Called after the answer was edited or deleted. */
  onUpdate?: () => void;
  /** Quotes this answer in the reply editor; no quote button without it. */
  onQuote?: (answer: ForumAnswer) => void;
  /** Written after the reader last opened the post. */
  isNew?: boolean;
  /** The answer a link or the "new answers" jump points to. */
  highlighted?: boolean;
}

/** Memoised: a page shows up to 50 of them, and most changes on the page concern none. */
export default memo(function Answer(props: AnswerProps) {
  const { auth } = useAuth();
  const alertsManagerRef = use(AlertsContext);
  const { answer, onUpdate, onQuote, isNew, highlighted } = props;

  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(answer.content);
  const [saving, setSaving] = useState(false);
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const menuOpen = Boolean(menuAnchorEl);

  const isCreatorOrAdmin = canManage(auth, answer.creatorId);

  const handleDelete = () => {
    setMenuAnchorEl(null);
    setConfirmOpen(true);
  };

  const confirmDelete = () => {
    setConfirmOpen(false);
    api.delete('/forum/answer', {
      data: { id: answer.id }
    })
    .then(() => {
      alertsManagerRef.current?.showAlert('success', 'Antwort erfolgreich gelöscht');
      if (onUpdate) onUpdate();
    })
    .catch(error => {
      console.error(error);
      const status = getErrorStatus(error) || 500;
      const msg = extractErrorMessage(error);
      alertsManagerRef.current?.showAlert('error', `${status}: ${msg}`);
    });
  };

  const handleSaveEdit = () => {
    if (isEmptyHtml(editContent)) {
      alertsManagerRef.current?.showAlert('warning', 'Bitte gib einen Inhalt ein');
      return;
    }

    setSaving(true);
    api.post('/forum/answer', {
      id: answer.id,
      content: editContent
    })
    .then(() => {
      alertsManagerRef.current?.showAlert('success', 'Antwort erfolgreich aktualisiert');
      setIsEditing(false);
      if (onUpdate) onUpdate();
    })
    .catch(error => {
      console.error(error);
      const status = getErrorStatus(error) || 500;
      const msg = extractErrorMessage(error);
      alertsManagerRef.current?.showAlert('error', `${status}: ${msg}`);
    })
    .finally(() => {
      setSaving(false);
    });
  };

  const handleCancelEdit = () => {
    setEditContent(answer.content);
    setIsEditing(false);
  };

  /** Copies a link to this answer; opening it jumps to the answer's page. */
  const handleCopyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}#answer-${answer.id}`;
    navigator.clipboard?.writeText(url)
      .then(() => alertsManagerRef.current?.showAlert('success', 'Link zur Antwort kopiert'))
      .catch(() => alertsManagerRef.current?.showAlert('info', url));
  };

  return (
    <Card
      id={`answer-${answer.id}`}
      sx={{
        width: '100%',
        scrollMarginTop: 80,
        border: '1px solid',
        borderColor: highlighted ? 'primary.main' : 'rgba(255, 255, 255, 0.08)',
        transition: 'border-color 0.6s',
      }}
    >
      <CardContent sx={{ p: 2 }}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12 }}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                <Avatar
                  alt={authorName(answer.creator)[0].toUpperCase()}
                  src={apiUrl(answer.creatorPhotoUrl)}
                  sx={{ bgcolor: 'secondary.main', color: 'secondary.contrastText', width: 32, height: 32, fontWeight: 'bold', fontSize: '0.9rem', flexShrink: 0 }}
                />
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                    {authorName(answer.creator)}
                    <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary', ml: 1 }}>
                      <Box component="span" sx={{ display: 'none', '@media (min-width: 450px)': { display: 'inline' } }}>
                        {convertTimestamp(answer.creationDate)}
                      </Box>
                      <Box component="span" sx={{ display: 'inline', '@media (min-width: 450px)': { display: 'none' } }}>
                        {convertTimestamp(answer.creationDate, true)}
                      </Box>
                    </Box>
                    {isNew && <Chip label="Neu" color="primary" size="small" sx={{ ml: 1, height: 20 }} />}
                  </Typography>
                  {answer.editDate && (
                    <Typography variant="caption" color="text.secondary">
                      bearbeitet am {convertTimestamp(answer.editDate)}
                    </Typography>
                  )}
                </Box>
              </Stack>

              {!saving && (
                <>
                  {isEditing ? (
                    <Stack direction="row" spacing={0.5}>
                      <Tooltip title="Speichern">
                        <IconButton size="small" sx={touchTarget} color="primary" onClick={handleSaveEdit}>
                          <SaveIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Abbrechen">
                        <IconButton size="small" sx={touchTarget} color="error" onClick={handleCancelEdit}>
                          <CancelIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  ) : (
                    <>
                      <IconButton aria-label="Weitere Aktionen" size="small" sx={touchTarget} onClick={(e) => setMenuAnchorEl(e.currentTarget)}>
                        <MoreVertIcon fontSize="small" />
                      </IconButton>
                      {menuOpen && <Menu
                        anchorEl={menuAnchorEl}
                        open={menuOpen}
                        onClose={() => setMenuAnchorEl(null)}
                        onClick={() => setMenuAnchorEl(null)}
                        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
                        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
                      >
                        <MenuItem onClick={handleCopyLink}>
                          <LinkIcon fontSize="small" sx={{ mr: 1 }} />
                          Link kopieren
                        </MenuItem>
                        {isCreatorOrAdmin && (
                          <MenuItem onClick={() => {
                            // Starts from the current text, also after a background reload.
                            setEditContent(answer.content);
                            setIsEditing(true);
                          }}>
                            <EditIcon fontSize="small" sx={{ mr: 1 }} />
                            Antwort bearbeiten
                          </MenuItem>
                        )}
                        {isCreatorOrAdmin && (
                          <MenuItem onClick={handleDelete} sx={{ color: 'error.main' }}>
                            <DeleteForeverIcon fontSize="small" sx={{ mr: 1 }} />
                            Antwort löschen
                          </MenuItem>
                        )}
                      </Menu>}
                    </>
                  )}
                </>
              )}
            </Stack>
          </Grid>

          <Divider sx={{ width: '100%', opacity: 0.5 }} />

          <Grid size={{ xs: 12 }}>
            {isEditing ? (
              <Box sx={{ mb: 1 }}>
                <ForumQuill
                  value={editContent}
                  onChange={setEditContent}
                  placeholder="Schreibe deine Antwort..."
                  autoGrow
                />
              </Box>
            ) : (
              <Box sx={{ pl: 0.5 }}>
                <ForumContent html={answer.content} />
              </Box>
            )}
          </Grid>

          {!isEditing && (
            <Grid size={{ xs: 12 }}>
              <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <VoteButtons
                  target="answer"
                  id={answer.id}
                  likes={answer.likes}
                  dislikes={answer.dislikes}
                  myVote={answer.myVote ?? null}
                />
                {onQuote && (
                  <Button size="small" startIcon={<FormatQuoteIcon />} onClick={() => onQuote(answer)}>
                    Zitieren
                  </Button>
                )}
              </Stack>
            </Grid>
          )}
        </Grid>
      </CardContent>
      {confirmOpen && <ConfirmDialog
        open
        title="Antwort löschen?"
        message="Möchtest du diese Antwort wirklich löschen? Das kann nicht rückgängig gemacht werden."
        onConfirm={confirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />}
    </Card>
  );
});
