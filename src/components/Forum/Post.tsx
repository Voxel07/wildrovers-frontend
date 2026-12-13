import { useState, use, useReducer, useEffect } from 'react';
import api, { extractErrorMessage, getErrorStatus, apiUrl } from '../../helper/api';

// Mui
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import Avatar from '@mui/material/Avatar';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import IconButton from '@mui/material/IconButton';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import TextField from '@mui/material/TextField';
import VisibilityIcon from '@mui/icons-material/Visibility';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import ThumbUpIcon from '@mui/icons-material/ThumbUp';
import ThumbDownOutlinedIcon from '@mui/icons-material/ThumbDownOutlined';
import ThumbDownIcon from '@mui/icons-material/ThumbDown';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import CancelIcon from '@mui/icons-material/Cancel';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import BarChartIcon from '@mui/icons-material/BarChart';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';

// Quill
import ForumQuill from './LazyForumQuill';
import ForumContent from './ForumContent';

// Eigene
import { convertTimestamp, formatNumber, isModerator } from '../../helper/converter';
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../utils/AlertsManager';
import type { ForumPost } from '../../types';

type Vote = 'like' | 'dislike';

interface VotingState {
    likes: number;
    dislikes: number;
    voted: Vote | null;
}

type VotingAction =
    | { type: 'VOTE_OPTIMISTIC'; payload: Vote }
    | { type: 'SYNC'; payload: Partial<VotingState> }
    | { type: 'RESTORE'; payload: VotingState };

/** Answer of /forum/post/vote and /forum/post/myVote. */
interface VoteResponse {
    likes?: number;
    dislikes?: number;
    myVote?: 'LIKE' | 'DISLIKE' | null;
}

interface PostProps {
    post?: ForumPost | null;
    onUpdate?: () => void;
    onDelete?: () => void;
    onAddPoll?: () => void;
    onAddOrder?: () => void;
    pollsVisible?: boolean;
    onTogglePolls?: () => void;
}

/** Server vote ("LIKE" / "DISLIKE" / null) as used in the UI ('like' / 'dislike' / null). */
const fromServerVote = (myVote: string | null | undefined): Vote | null => (myVote ? (myVote.toLowerCase() as Vote) : null);

/**
 * Optimistic like/dislike state. Clicking the active reaction again removes it, clicking the
 * other one switches it (same rules as the backend).
 */
function votingReducer(state: VotingState, action: VotingAction): VotingState {
    switch (action.type) {
        case 'VOTE_OPTIMISTIC': {
            const type = action.payload;
            let { likes, dislikes } = state;
            if (state.voted === 'like') likes = Math.max(0, likes - 1);
            if (state.voted === 'dislike') dislikes = Math.max(0, dislikes - 1);
            if (state.voted === type) {
                return { likes, dislikes, voted: null };
            }
            if (type === 'like') likes += 1;
            else dislikes += 1;
            return { likes, dislikes, voted: type };
        }
        case 'SYNC':
            // Server truth: counters and the user's vote after the change.
            return { ...state, ...action.payload };
        case 'RESTORE':
            return action.payload;
        default:
            return state;
    }
}

export default function Post({ post, onUpdate, onDelete, onAddPoll, onAddOrder, pollsVisible, onTogglePolls }: PostProps) {
    const { auth } = useAuth();
    const alertsManagerRef = use(AlertsContext);

    const [isEditing, setIsEditing] = useState(false);
    const [editTitle, setEditTitle] = useState(post?.title ?? '');
    const [editContent, setEditContent] = useState(post?.content ?? '');
    const [saving, setSaving] = useState(false);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

    // Optimistic like/dislike state using useReducer
    const [votingState, dispatchVoting] = useReducer(votingReducer, {
        likes: post?.likes ?? 0,
        dislikes: post?.dislikes ?? 0,
        voted: null,
    });
    const { likes, dislikes, voted } = votingState;

    // The user's own vote, so the active button is shown and can be clicked again to remove it.
    const postId = post?.id;
    useEffect(() => {
        if (!auth.user || postId == null) return;
        let cancelled = false;
        api.get<VoteResponse>('/forum/post/myVote', { params: { post: postId } })
            .then(res => {
                if (!cancelled) dispatchVoting({ type: 'SYNC', payload: { voted: fromServerVote(res.data?.myVote) } });
            })
            .catch(err => console.error('Failed to load own vote', err));
        return () => { cancelled = true; };
    }, [auth.user, postId]);

    if (!post) return null;

    const { id, creator, creationDate, creatorPhotoUrl } = post;
    const isCreatorOrAdmin = auth.user === creator || isModerator(auth.roles);
    const avatarUrl = apiUrl(creatorPhotoUrl);

    const handleVote = (type: Vote) => {
        if (!auth.user) {
            alertsManagerRef.current?.showAlert('warning', 'Bitte einloggen um abzustimmen');
            return;
        }
        // Optimistic update; the same type again removes the vote.
        const previous = votingState;
        dispatchVoting({ type: 'VOTE_OPTIMISTIC', payload: type });

        api.post<VoteResponse>(`/forum/post/vote?post=${id}&type=${type}`)
            .then(res => {
                // Sync with server truth
                if (res.data) {
                    dispatchVoting({
                        type: 'SYNC',
                        payload: {
                            likes: res.data.likes ?? 0,
                            dislikes: res.data.dislikes ?? 0,
                            voted: fromServerVote(res.data.myVote),
                        },
                    });
                }
            })
            .catch(err => {
                console.error('Vote error', err);
                // Revert optimistic on error
                dispatchVoting({ type: 'RESTORE', payload: previous });
            });
    };

    const handleSaveEdit = () => {
        if (!editTitle || editTitle.trim() === '') {
            alertsManagerRef.current?.showAlert('warning', 'Bitte gib einen Titel ein');
            return;
        }
        if (!editContent || editContent.trim() === '' || editContent === '<p><br></p>') {
            alertsManagerRef.current?.showAlert('warning', 'Bitte gib einen Inhalt ein');
            return;
        }
        setSaving(true);
        api.post('/forum/post', { id, title: editTitle, content: editContent })
            .then(() => {
                alertsManagerRef.current?.showAlert('success', 'Beitrag erfolgreich aktualisiert');
                setIsEditing(false);
                if (onUpdate) onUpdate();
            })
            .catch(err => {
                const status = getErrorStatus(err) || 500;
                const msg = extractErrorMessage(err);
                alertsManagerRef.current?.showAlert('error', `${status}: ${msg}`);
            })
            .finally(() => setSaving(false));
    };

    const handleDeletePostActual = () => {
        setSaving(true);
        api.delete('/forum/post', {
            data: { id }
        })
            .then(() => {
                alertsManagerRef.current?.showAlert('success', 'Beitrag erfolgreich gelöscht');
                if (onDelete) onDelete();
            })
            .catch(err => {
                const status = getErrorStatus(err) || 500;
                const msg = extractErrorMessage(err);
                alertsManagerRef.current?.showAlert('error', `${status}: ${msg}`);
            })
            .finally(() => setSaving(false));
    };


    return (
        <Box sx={{ width: '100%', p: { xs: 2, md: 3 } }}>
            <Grid container spacing={2} sx={{ flexDirection: 'column' }}>
                <Grid size={{ xs: 12 }}>
                    <Stack
                        direction="row"
                        spacing={2}
                        sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                            <Avatar
                                alt={creator ? creator[0].toUpperCase() : 'U'}
                                src={avatarUrl}
                                sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 'bold' }}
                            />
                            <Box>
                                <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                                    von {creator}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    erstellt am {convertTimestamp(creationDate)}
                                </Typography>
                            </Box>
                        </Stack>

                        {/* Edit controls (creator / admin only) */}
                        {isCreatorOrAdmin && !saving && (
                            <Stack direction="row" spacing={0.5}>
                                {isEditing ? (
                                    <>
                                        <Tooltip title="Speichern">
                                            <IconButton size="small" color="primary" onClick={handleSaveEdit}>
                                                <SaveIcon fontSize="small" />
                                            </IconButton>
                                        </Tooltip>
                                        <Tooltip title="Abbrechen">
                                            <IconButton size="small" color="error" onClick={() => { setIsEditing(false); setEditContent(post.content); setEditTitle(post.title); }}>
                                                <CancelIcon fontSize="small" />
                                            </IconButton>
                                        </Tooltip>
                                    </>
                                ) : (
                                    <>
                                        <Tooltip title="Beitrag bearbeiten">
                                            <IconButton size="small" color="primary" onClick={() => setIsEditing(true)}>
                                                <EditIcon fontSize="small" />
                                            </IconButton>
                                        </Tooltip>
                                        <Tooltip title="Beitrag löschen">
                                            <IconButton size="small" color="error" onClick={() => setDeleteDialogOpen(true)}>
                                                <DeleteForeverIcon fontSize="small" />
                                            </IconButton>
                                        </Tooltip>
                                    </>
                                )}
                            </Stack>
                        )}
                    </Stack>
                </Grid>

                <Divider />

                {/* Content — edit mode shows Quill, view mode shows read-only */}
                <Grid size={{ xs: 12 }}>
                    {isEditing ? (
                        <Box sx={{ mb: 1 }}>
                            <TextField
                                label="Beitragstitel"
                                variant="outlined"
                                fullWidth
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                slotProps={{ htmlInput: { maxLength: 50 } }}
                                helperText={`${editTitle.length}/50`}
                                sx={{ mb: 2 }}
                            />
                            <style>{`.post-edit-quill .ql-container.ql-snow, .post-edit-quill .ql-toolbar.ql-snow { border-color: rgba(255,255,255,0.12) !important; }`}</style>
                            <Box className="post-edit-quill">
                                <ForumQuill
                                    value={editContent}
                                    onChange={setEditContent}
                                    style={{ height: 300, marginBottom: 50 }}
                                />
                            </Box>
                        </Box>
                    ) : (
                        <Box className="post-body-content" sx={{ mt: 1 }}>
                            <style>{`.post-body-content .ql-container.ql-snow { border: none !important; } .post-body-content .ql-editor { padding: 0; }`}</style>
                            <ForumContent html={post.content} />
                        </Box>
                    )}
                </Grid>
                <Divider sx={{ mt: 1 }} />                {/* Like / Dislike bar + Poll button */}
                <Grid size={{ xs: 12 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <Tooltip title={voted === 'like' ? 'Gefällt mir entfernen' : 'Gefällt mir'}>
                                <IconButton
                                    size="small"
                                    color={voted === 'like' ? 'primary' : 'default'}
                                    onClick={() => handleVote('like')}
                                >
                                    {voted === 'like' ? <ThumbUpIcon /> : <ThumbUpOutlinedIcon />}
                                </IconButton>
                            </Tooltip>
                            <Typography variant="body2" sx={{ minWidth: 20 }}>{formatNumber(likes)}</Typography>

                            <Tooltip title={voted === 'dislike' ? 'Gefällt mir nicht entfernen' : 'Gefällt mir nicht'}>
                                <IconButton
                                    size="small"
                                    color={voted === 'dislike' ? 'error' : 'default'}
                                    onClick={() => handleVote('dislike')}
                                >
                                    {voted === 'dislike' ? <ThumbDownIcon /> : <ThumbDownOutlinedIcon />}
                                </IconButton>
                            </Tooltip>
                            <Typography variant="body2" sx={{ minWidth: 20 }}>{formatNumber(dislikes)}</Typography>
                        </Stack>

                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            {isCreatorOrAdmin && onAddPoll && (
                                <Tooltip title="Umfrage hinzufügen">
                                    <Button
                                        variant="outlined"
                                        color="primary"
                                        size="small"
                                        startIcon={<BarChartIcon />}
                                        onClick={onAddPoll}
                                    >
                                        Umfrage hinzufügen
                                    </Button>
                                </Tooltip>
                            )}
                            {isCreatorOrAdmin && onAddOrder && (
                                <Tooltip describeChild title="Sammelbestellung: Mitglieder tragen ein, was sie wollen, du siehst, was zu bestellen ist und wer bezahlt hat">
                                    <Button
                                        variant="outlined"
                                        color="primary"
                                        size="small"
                                        startIcon={<ShoppingCartIcon />}
                                        onClick={onAddOrder}
                                    >
                                        Sammelbestellung
                                    </Button>
                                </Tooltip>
                            )}
                            {onTogglePolls && (
                                <Tooltip title={pollsVisible ? 'Umfragen und Bestellungen ausblenden' : 'Umfragen und Bestellungen einblenden'}>
                                    <IconButton size="small" onClick={onTogglePolls} color={pollsVisible ? 'primary' : 'default'}>
                                        {pollsVisible ? <VisibilityIcon fontSize="small" /> : <VisibilityOffIcon fontSize="small" />}
                                    </IconButton>
                                </Tooltip>
                            )}
                        </Stack>
                    </Stack>
                </Grid>
            </Grid>

            {/* Custom Delete Confirmation Dialog */}
            <Dialog
                open={deleteDialogOpen}
                onClose={() => setDeleteDialogOpen(false)}
                slotProps={{ paper: {
                    sx: {
                        bgcolor: 'background.paper',
                        backgroundImage: 'none',
                        border: '1px solid rgba(255,255,255,0.08)',
                        borderRadius: 2,
                        minWidth: 320
                    }
                } }}
            >
                <DialogTitle sx={{ fontWeight: 'bold', color: 'error.main' }}>
                    Beitrag löschen
                </DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        Möchtest du diesen Beitrag wirklich unwiderruflich löschen? Alle Antworten, Bilder und zugehörigen Umfragen gehen dabei verloren.
                    </DialogContentText>
                </DialogContent>
                <DialogActions sx={{ p: 2 }}>
                    <Button onClick={() => setDeleteDialogOpen(false)} color="inherit">
                        Abbrechen
                    </Button>
                    <Button
                        onClick={() => {
                            setDeleteDialogOpen(false);
                            handleDeletePostActual();
                        }}
                        variant="contained"
                        color="error"
                        disabled={saving}
                    >
                        Löschen
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
