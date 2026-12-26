import { useState } from 'react';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import DeleteIcon from '@mui/icons-material/Delete';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import Divider from '@mui/material/Divider';

/** Query parameters of DELETE /user/{id}. */
export interface DeleteOptions {
  deleteAccount: boolean;
  deleteEvents: boolean;
  deletePosts: boolean;
  deleteGallery: boolean;
  hardDelete: boolean;
}

interface DeleteUserDialogProps {
  userName: string;
  open: boolean;
  onConfirm: (options: DeleteOptions) => void;
  onClose: () => void;
  onExited: () => void;
}

/** Asks which data of one user to delete. */
export default function DeleteUserDialog({ userName, open, onConfirm, onClose, onExited }: DeleteUserDialogProps) {
  const [deleteAccount, setDeleteAccount] = useState(true);
  // Content belongs to the club as well: it stays without its author unless ticked.
  const [deleteEvents, setDeleteEvents] = useState(false);
  const [deleteForumPosts, setDeleteForumPosts] = useState(false);
  const [deleteGallery, setDeleteGallery] = useState(false);
  const [hardDelete, setHardDelete] = useState(false);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            bgcolor: 'background.paper',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 2,
            minWidth: { xs: '90%', sm: 450 },
          }
        },
        transition: { onExited },
      }}
    >
      <DialogTitle sx={{ fontWeight: 'bold', color: 'error.main' }}>
        Daten löschen / Benutzer entfernen
      </DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ color: 'text.secondary', mb: 2 }}>
          Wähle aus, welche Daten für den Benutzer{' '}
          <Box component="span" sx={{ fontWeight: 'bold', color: 'text.primary' }}>
            {userName}
          </Box>{' '}
          gelöscht werden sollen:
        </DialogContentText>
        <Divider sx={{ mb: 2, borderColor: 'rgba(255,255,255,0.08)' }} />
        <Stack spacing={2}>
          <FormControlLabel
            control={
              <Checkbox
                checked={deleteAccount}
                onChange={e => setDeleteAccount(e.target.checked)}
                color="error"
                id="delete-account-checkbox"
              />
            }
            label={
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 'bold', color: deleteAccount ? 'error.main' : 'text.primary' }}>
                  Benutzerkonto sperren & Profil anonymisieren
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Sperrt den Account dauerhaft und anonymisiert die Profildaten. Der Benutzer kann sich nicht erneut anmelden.
                </Typography>
              </Box>
            }
          />

          {deleteAccount && (
            <FormControlLabel
              sx={{ ml: 3 }}
              control={
                <Checkbox
                  checked={hardDelete}
                  onChange={e => setHardDelete(e.target.checked)}
                  color="error"
                  id="hard-delete-checkbox"
                />
              }
              label={
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 'bold', color: hardDelete ? 'error.main' : 'text.primary' }}>
                    Unwiderruflich löschen (Hard Delete)
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Entfernt den Account komplett aus der Datenbank. Ermöglicht spätere erneute Registrierung mit gleicher E-Mail.
                  </Typography>
                </Box>
              }
            />
          )}

          <FormControlLabel
            control={
              <Checkbox
                checked={deleteEvents}
                onChange={e => setDeleteEvents(e.target.checked)}
                color="error"
                id="delete-events-checkbox"
              />
            }
            label={
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 'bold', color: deleteEvents ? 'error.main' : 'text.primary' }}>
                  Veranstaltungen & Anmeldungen löschen
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Löscht alle vom Benutzer erstellten Events mit den Anmeldungen aller Teilnehmer und dem zugehörigen Forumsbeitrag. Kommende Events werden abgesagt. Ohne Haken bleiben sie ohne Ersteller erhalten.
                </Typography>
              </Box>
            }
          />

          <FormControlLabel
            control={
              <Checkbox
                checked={deleteForumPosts}
                onChange={e => setDeleteForumPosts(e.target.checked)}
                color="error"
                id="delete-forum-posts-checkbox"
              />
            }
            label={
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 'bold', color: deleteForumPosts ? 'error.main' : 'text.primary' }}>
                  Forumsbeiträge löschen
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Löscht Posts, Antworten und leere Themen. Was andere noch nutzen, bleibt ohne Autor erhalten: Beiträge mit Antworten, Stimmen oder Bestellungen anderer, Beitragslisten und Beiträge zu Events. Ohne Haken bleibt alles ohne Autor erhalten.
                </Typography>
              </Box>
            }
          />

          <FormControlLabel
            control={
              <Checkbox
                checked={deleteGallery}
                onChange={e => setDeleteGallery(e.target.checked)}
                color="error"
                id="delete-gallery-checkbox"
              />
            }
            label={
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 'bold', color: deleteGallery ? 'error.main' : 'text.primary' }}>
                  Galerieeinträge löschen
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Löscht alle vom Benutzer erstellten Galerieeinträge. Ohne Haken bleiben sie erhalten.
                </Typography>
              </Box>
            }
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
        <Button onClick={onClose} variant="outlined" color="inherit">
          Abbrechen
        </Button>
        <Button
          onClick={() => onConfirm({ deleteAccount, deleteEvents, deletePosts: deleteForumPosts, deleteGallery, hardDelete })}
          variant="contained"
          color="error"
          startIcon={<DeleteIcon />}
          disabled={!deleteAccount && !deleteEvents && !deleteForumPosts && !deleteGallery}
          autoFocus
        >
          Ausgewählte Daten löschen
        </Button>
      </DialogActions>
    </Dialog>
  );
}
