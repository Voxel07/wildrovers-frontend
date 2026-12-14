import { useEffect, useState, use, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';

// Mui
import Grid from '@mui/material/Grid';
import Box from '@mui/material/Box';
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import Tooltip from '@mui/material/Tooltip';
import VisibilityIcon from '@mui/icons-material/Visibility';
import TopicIcon from '@mui/icons-material/Topic';
import Divider from '@mui/material/Divider';
import Stack from '@mui/material/Stack';
import Typography from "@mui/material/Typography";
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import EditIcon from '@mui/icons-material/Edit';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';

// Eigene
import { convertTimestamp, isModerator } from '../../helper/converter';
import useAuth from '../../context/useAuth';
import ForumChips from './ForumChips';
import { AlertsContext } from '../../components/utils/AlertsManager';
import type { ForumPost, ForumTopic, StoppableEvent } from '../../types';

/** The latest post as shown in the topic row. */
type PostSummary = Pick<ForumPost, 'id' | 'title' | 'creationDate'> & { creator?: string; lastActivityAt?: number | null };

interface TopicProps {
  topic: ForumTopic;
  editCallback?: (topic: ForumTopic) => void;
  deleteCallback?: (topic: ForumTopic) => void;
}

export default function Topic(props: TopicProps) {
  const { auth } = useAuth();
  const navigate = useNavigate();
  // Topic lists from the backend carry latestPost/allViewed; only fall back to per-topic
  // requests for topics that come without them (e.g. a topic that was just created).
  const hasSummary = props.topic.allViewed !== undefined && props.topic.allViewed !== null;
  const [post, setPost] = useState<PostSummary | null>(props.topic.latestPost ?? null);
  const [allPostsViewed, setAllPostsViewed] = useState<boolean>(hasSummary ? !!props.topic.allViewed : true);
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const { topic, id, postCount, views, creationDate, creator } = props.topic;
  const alertsManagerRef = use(AlertsContext);

  const menuOpen = Boolean(menuAnchorEl);

  const handleMenuOpen = (e: MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    setMenuAnchorEl(e.currentTarget);
  };

  // Menu onClose passes the backdrop click or key event, typed only as {}.
  const handleMenuClose = (e?: StoppableEvent | object) => {
    if (e && 'stopPropagation' in e) e.stopPropagation();
    setMenuAnchorEl(null);
  };

  function redirectToTopic() {
    navigate("/Forum/Topic/" + id);
  }

  function redirectToPost() {
    if (post && post.id) {
      navigate("/Forum/Post/" + post.id);
    }
  }

  function lastEntry() {
    if (!post) return null;
    return (
      <Box
        onClick={redirectToPost}
        sx={{
          cursor: 'pointer',
          textAlign: 'left',
          p: 1,
          borderRadius: 1,
          '&:hover': {
            backgroundColor: 'rgba(255, 255, 255, 0.05)'
          }
        }}
      >
        <Typography variant="body2" noWrap sx={{ fontWeight: 'bold', color: 'primary.main', maxWidth: 150 }}>
          {post.title}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
          von {post.creator || 'System'}
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
          {post.lastActivityAt && post.lastActivityAt > post.creationDate
            ? `Antwort ${convertTimestamp(post.lastActivityAt)}`
            : convertTimestamp(post.creationDate)}
        </Typography>
      </Box>
    );
  }

  useEffect(() => {
    if (hasSummary) {
      setPost(props.topic.latestPost ?? null);
      setAllPostsViewed(!!props.topic.allViewed);
      return;
    }
    if ((postCount ?? 0) > 0) {
      api.get<ForumPost>("/forum/post/latest", { params: { topic: id } })
        .then(response => {
          setPost(response.data);
        })
        .catch(error => {
          console.error("Error fetching latest post", error);
        });
    } else {
      setPost(null);
    }
  }, [id, postCount, hasSummary, props.topic.latestPost, props.topic.allViewed]);

  useEffect(() => {
    if (hasSummary) return;
    if ((postCount ?? 0) > 0) {
      api.get<ForumPost[]>("/forum/post", { params: { topic: id } })
        .then(response => {
          const posts = response.data || [];
          const allViewed = posts.every(p => p.viewed);
          setAllPostsViewed(allViewed);
        })
        .catch(error => {
          console.error("Error fetching posts for topic viewed status", error);
        });
    } else {
      setAllPostsViewed(true);
    }
  }, [id, postCount, hasSummary]);

  function handleDelete(e: StoppableEvent) {
    e.stopPropagation();
    api.delete('/forum/topic', {
      data: { id: id }
    })
      .then(() => {
        alertsManagerRef.current?.showAlert('success', 'Thema: ' + topic + ' erfolgreich gelöscht');
        if (props.deleteCallback) props.deleteCallback(props.topic);
      })
      .catch(error => {
        console.error(error);
        const status = getErrorStatus(error) || 500;
        const msg = extractErrorMessage(error);
        alertsManagerRef.current?.showAlert('error', `${status}: ${msg}`);
      });
  }

  function handleEdit(e: StoppableEvent) {
    e.stopPropagation();
    if (props.editCallback) props.editCallback(props.topic);
  }

  const isCreatorOrAdmin = auth.user === creator || isModerator(auth.roles);

  // The Teamkasse topic shows the team cash and has no posts.
  const isTreasury = props.topic.specialType === 'TREASURY';
  // The Mitgliedsbeiträge topic: normal posts, one per year with the fee list.
  const isFees = props.topic.specialType === 'FEES';
  const TopicKindIcon = isFees ? WorkspacePremiumIcon : LibraryBooksIcon;

  const topicChipsDesktop = [
    ...(isTreasury ? [] : [{ tooltip: "Beiträge", icon: <TopicIcon />, label: postCount }]),
    { tooltip: "Aufrufe", icon: <VisibilityIcon />, label: views }
  ];

  return (
    <Box sx={{ width: '100%' }}>
      <Grid
        container
        direction="row"
        spacing={2}
        sx={{
          alignItems: 'center',
          px: 3,
          py: 1,
          minHeight: 70,
          position: 'relative',
          pr: isCreatorOrAdmin ? { xs: 10, sm: 14 } : 3,
          '&:hover': {
            backgroundColor: 'rgba(255, 255, 255, 0.01)'
          }
        }}
      >
        <Grid size={{ xs: 12, sm: 6, md: 5, lg: 6 }} onClick={redirectToTopic} sx={{ cursor: 'pointer', pl: { xs: 1, sm: 0 } }}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            {isTreasury ? (
              // Unread while bookings changed since the reader last opened the Teamkasse.
              <AccountBalanceWalletIcon
                titleAccess={allPostsViewed ? 'Teamkasse' : 'Teamkasse – neue Änderungen'}
                color={allPostsViewed ? "disabled" : "primary"}
                fontSize="medium"
                sx={{ opacity: allPostsViewed ? 0.5 : 1, flexShrink: 0 }}
              />
            ) : (
              <TopicKindIcon
                titleAccess={isFees ? 'Mitgliedsbeiträge' : undefined}
                color={allPostsViewed ? "disabled" : "primary"}
                fontSize="medium"
                sx={{ opacity: allPostsViewed ? 0.5 : 1, flexShrink: 0 }}
              />
            )}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>
                {topic}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Erstellt am {creationDate != null ? convertTimestamp(creationDate, true) : ''} von {creator}
              </Typography>
            </Box>
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, sm: 3, md: 3, lg: 3 }} sx={{ display: { xs: 'none', sm: 'block' } }}>
          <ForumChips items={topicChipsDesktop} />
        </Grid>

        <Grid size={{ xs: 12, sm: 3, md: 4, lg: 3 }} sx={{ display: { xs: 'none', sm: 'block' } }}>
          {isTreasury ? (
            <Typography
              variant="caption"
              sx={allPostsViewed ? { color: 'text.secondary' } : { color: 'primary.main', fontWeight: 'bold' }}
            >
              {allPostsViewed ? 'Teamkasse (Bankkonto und PayPal)' : 'Neue Änderungen in der Teamkasse'}
            </Typography>
          ) : (postCount ?? 0) > 0 && post ? lastEntry() : (
            <Typography variant="caption" color="text.secondary">
              Keine Beiträge
            </Typography>
          )}
        </Grid>

        {/* Action Controls (Edit/Delete or Burger Menu) */}
        {isCreatorOrAdmin && (
          <Box
            onClick={(e) => e.stopPropagation()}
            sx={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              right: 40,
              display: 'flex',
              alignItems: 'center',
            }}
          >
            {/* Desktop edit/delete buttons */}
            <Box sx={{ display: { xs: 'none', sm: 'flex' } }}>
              <Stack direction="row" spacing={0.5}>
                <Tooltip title="Thema editieren">
                  <IconButton size="small" onClick={handleEdit} color="primary">
                    <EditIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Thema löschen">
                  <IconButton size="small" onClick={handleDelete} color="error">
                    <DeleteForeverIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Box>
            {/* Mobile burger menu */}
            <Box sx={{ display: { xs: 'flex', sm: 'none' } }}>
              <IconButton aria-label="Weitere Aktionen" size="small" onClick={handleMenuOpen} color="inherit">
                <MoreVertIcon fontSize="small" />
              </IconButton>
            </Box>
          </Box>
        )}
      </Grid>

      {/* Mobile burger menu */}
      <Menu
        anchorEl={menuAnchorEl}
        open={menuOpen}
        onClose={handleMenuClose}
        onClick={handleMenuClose}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
      >
        <MenuItem onClick={handleEdit}>
          <EditIcon fontSize="small" sx={{ mr: 1 }} />
          Thema editieren
        </MenuItem>
        <MenuItem onClick={handleDelete} sx={{ color: 'error.main' }}>
          <DeleteForeverIcon fontSize="small" sx={{ mr: 1 }} />
          Thema löschen
        </MenuItem>
      </Menu>

      <Divider />
    </Box>
  );
}
