import { useState, use } from 'react';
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
import PushPinIcon from '@mui/icons-material/PushPin';
import LockIcon from '@mui/icons-material/Lock';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import DriveFileMoveIcon from '@mui/icons-material/DriveFileMove';
import FormatQuoteIcon from '@mui/icons-material/FormatQuote';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Chip from '@mui/material/Chip';
import Autocomplete from '@mui/material/Autocomplete';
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
import VoteButtons from './VoteButtons';

// Eigene
import { convertTimestamp, isModerator } from '../../helper/converter';
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../utils/AlertsManager';
import type { ForumPost, ForumTopic } from '../../types';

interface PostProps {
    post?: ForumPost | null;
    onUpdate?: () => void;
    onDelete?: () => void;
    /** Quotes the post in the reply editor; no quote button without it. */
    onQuote?: () => void;
    /** Called after a moderator moved the post into another topic. */
    onMoved?: (topicId: number) => void;
    onAddPoll?: () => void;
    onAddOrder?: () => void;
    pollsVisible?: boolean;
    onTogglePolls?: () => void;
}

export default function Post({ post, onUpdate, onDelete, onQuote, onMoved, onAddPoll, onAddOrder, pollsVisible, onTogglePolls }: PostProps) {
    const { auth } = useAuth();
    const alertsManagerRef = use(AlertsContext);

    const [isEditing, setIsEditing] = useState(false);
    const [editTitle, setEditTitle] = useState(post?.title ?? '');
    const [editContent, setEditContent] = useState(post?.content ?? '');
    const [saving, setSaving] = useState(false);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

    // Moderation (Vorstand/Admin): pin, lock, move
    const [modMenuAnchor, setModMenuAnchor] = useState<HTMLElement | null>(null);
    const [moveOpen, setMoveOpen] = useState(false);
    const [moveTopics, setMoveTopics] = useState<ForumTopic[]>([]);
    const [moveTarget, setMoveTarget] = useState<ForumTopic | null>(null);
    const [moderating, setModerating] = useState(false);

    if (!post) return null;

    const { id, creator, creationDate, creatorPhotoUrl } = post;
    const isCreatorOrAdmin = Boolean(auth.user) && (auth.user === creator || isModerator(auth.roles));
    const canModerate = Boolean(auth.user) && isModerator(auth.roles);
    const avatarUrl = apiUrl(creatorPhotoUrl);

    const showError = (err: unknown) => {
        const status = getErrorStatus(err) || 500;
        alertsManagerRef.current?.showAlert('error', `${status}: ${extractErrorMessage(err)}`);
    };

    const handleModeration = (action: 'pin' | 'lock', value: boolean) => {
        setModMenuAnchor(null);
        setModerating(true);
        api.post(`/forum/post/${action}`, null, { params: { post: id, [action === 'pin' ? 'pinned' : 'locked']: value } })
            .then(() => {
                const message = action === 'pin'
                    ? (value ? 'Beitrag angepinnt' : 'Beitrag nicht mehr angepinnt')
                    : (value ? 'Beitrag gesperrt: keine neuen Antworten' : 'Beitrag entsperrt');
                alertsManagerRef.current?.showAlert('success', message);
                onUpdate?.();
            })
            .catch(showError)
            .finally(() => setModerating(false));
    };

    const openMoveDialog = () => {
        setModMenuAnchor(null);
        setMoveTarget(null);
        setMoveOpen(true);
        api.get<ForumTopic[]>('/forum/topic', { params: { size: 200 } })
            .then(res => setMoveTopics((res.data ?? [])
                .filter(t => !t.specialType && t.id !== post.topicId)
                .sort((a, b) => (a.categoryName ?? '').localeCompare(b.categoryName ?? '') || a.topic.localeCompare(b.topic))))
            .catch(showError);
    };

    const handleMove = () => {
        if (!moveTarget) return;
        setModerating(true);
        api.post<{ topicId: number }>('/forum/post/move', null, { params: { post: id, topic: moveTarget.id } })
            .then(() => {
                alertsManagerRef.current?.showAlert('success', `Beitrag nach „${moveTarget.topic}“ verschoben`);
                setMoveOpen(false);
                onMoved?.(moveTarget.id);
            })
            .catch(showError)
            .finally(() => setModerating(false));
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
            {/* nowrap: a wrapping column grid is as wide as its widest child, wider than a phone */}
            <Grid container spacing={2} sx={{ flexDirection: 'column', flexWrap: 'nowrap' }}>
                <Grid size={{ xs: 12 }}>
                    <Stack
                        direction="row"
                        spacing={2}
                        sx={{ alignItems: 'center', justifyContent: 'space-between' }}
                    >
                        {/* Wraps on phones: the pinned/locked chips move below the author */}
                        <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1, minWidth: 0 }}>
                            <Avatar
                                alt={creator ? creator[0].toUpperCase() : 'U'}
                                src={avatarUrl}
                                sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 'bold' }}
                            />
                            <Box sx={{ minWidth: 0 }}>
                                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', overflowWrap: 'anywhere' }}>
                                    von {creator}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    erstellt am {convertTimestamp(creationDate)}
                                </Typography>
                            </Box>
                            {post.pinned && (
                                <Tooltip title="Angepinnt: steht im Thema ganz oben">
                                    <Chip icon={<PushPinIcon />} label="Angepinnt" size="small" color="primary" variant="outlined" />
                                </Tooltip>
                            )}
                            {post.locked && (
                                <Tooltip title="Gesperrt: keine neuen Antworten">
                                    <Chip icon={<LockIcon />} label="Gesperrt" size="small" variant="outlined" />
                                </Tooltip>
                            )}
                        </Stack>

                        {/* Edit controls (creator / admin only) */}
                        {isCreatorOrAdmin && !saving && (
                            <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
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
                                        {canModerate && (
                                            <Tooltip title="Moderation">
                                                <IconButton size="small" aria-label="Moderation" disabled={moderating}
                                                    onClick={(e) => setModMenuAnchor(e.currentTarget)}>
                                                    <MoreVertIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>
                                        )}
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
                    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 1 }}>
                        <VoteButtons target="post" id={id} likes={post.likes} dislikes={post.dislikes} />

                        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', rowGap: 1, ml: 'auto' }}>
                            {onQuote && auth.user && (
                                <Button size="small" startIcon={<FormatQuoteIcon />} onClick={onQuote}>
                                    Zitieren
                                </Button>
                            )}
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

            <Menu
                anchorEl={modMenuAnchor}
                open={Boolean(modMenuAnchor)}
                onClose={() => setModMenuAnchor(null)}
                transformOrigin={{ horizontal: 'right', vertical: 'top' }}
                anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
            >
                <MenuItem onClick={() => handleModeration('pin', !post.pinned)}>
                    <PushPinIcon fontSize="small" sx={{ mr: 1 }} />
                    {post.pinned ? 'Nicht mehr anpinnen' : 'Im Thema anpinnen'}
                </MenuItem>
                <MenuItem onClick={() => handleModeration('lock', !post.locked)}>
                    {post.locked ? <LockOpenIcon fontSize="small" sx={{ mr: 1 }} /> : <LockIcon fontSize="small" sx={{ mr: 1 }} />}
                    {post.locked ? 'Entsperren' : 'Sperren (keine neuen Antworten)'}
                </MenuItem>
                <MenuItem onClick={openMoveDialog}>
                    <DriveFileMoveIcon fontSize="small" sx={{ mr: 1 }} />
                    In anderes Thema verschieben
                </MenuItem>
            </Menu>

            <Dialog open={moveOpen} onClose={() => setMoveOpen(false)} fullWidth maxWidth="sm">
                <DialogTitle sx={{ fontWeight: 'bold' }}>Beitrag verschieben</DialogTitle>
                <DialogContent>
                    <DialogContentText sx={{ mb: 2 }}>
                        Der Beitrag zieht mit allen Antworten, Umfragen und Bestellungen in das gewählte Thema um.
                    </DialogContentText>
                    <Autocomplete
                        options={moveTopics}
                        groupBy={(topic) => topic.categoryName ?? ''}
                        getOptionLabel={(topic) => topic.topic}
                        value={moveTarget}
                        onChange={(_, value) => setMoveTarget(value)}
                        renderInput={(params) => <TextField {...params} label="Ziel-Thema" autoFocus />}
                        noOptionsText="Keine Themen"
                    />
                </DialogContent>
                <DialogActions sx={{ p: 2 }}>
                    <Button onClick={() => setMoveOpen(false)} color="inherit">Abbrechen</Button>
                    <Button onClick={handleMove} variant="contained" disabled={!moveTarget || moderating}>Verschieben</Button>
                </DialogActions>
            </Dialog>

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
