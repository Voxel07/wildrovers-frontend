import { useState, use, type MouseEvent } from "react";
import { Link as RouterLink } from "react-router-dom";
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';

// Mui
import Grid from '@mui/material/Grid';
import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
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
import { authorName, canManage, convertTimestamp, formatNumber } from '../../helper/converter';
import useAuth from '../../context/useAuth';
import ForumChips from './ForumChips';
import { AlertsContext } from '../../components/utils/AlertsManager';
import ConfirmDialog from '../utils/ConfirmDialog';
import type { ForumTopic } from '../../types';

interface TopicProps {
  topic: ForumTopic;
  editCallback?: (topic: ForumTopic) => void;
  deleteCallback?: (topic: ForumTopic) => void;
}

/** Touch-friendly icon buttons: 44 px on phones, compact on larger screens. */
const actionButtonSx = { width: { xs: 44, sm: 34 }, height: { xs: 44, sm: 34 } };

/** One row of a category's topic list. The topic name is a link that covers the whole row. */
export default function Topic(props: TopicProps) {
  const { auth } = useAuth();
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const { topic, id, postCount, views, creationDate, creator, creatorId, latestPost } = props.topic;
  // Topic lists from the backend always carry the read state; a topic just created has no posts.
  const allPostsViewed = props.topic.allViewed ?? true;
  const alertsManagerRef = use(AlertsContext);

  const handleMenuOpen = (e: MouseEvent<HTMLElement>) => setMenuAnchorEl(e.currentTarget);
  const handleMenuClose = () => setMenuAnchorEl(null);

  // Deleting removes every post and answer in the topic, so it is confirmed first.
  function handleDelete() {
    setMenuAnchorEl(null);
    setConfirmDeleteOpen(true);
  }

  function confirmDelete() {
    setConfirmDeleteOpen(false);
    api.delete('/forum/topic', { data: { id } })
      .then(() => {
        alertsManagerRef.current?.showAlert('success', 'Thema: ' + topic + ' erfolgreich gelöscht');
        props.deleteCallback?.(props.topic);
      })
      .catch(error => {
        console.error(error);
        const status = getErrorStatus(error) || 500;
        alertsManagerRef.current?.showAlert('error', `${status}: ${extractErrorMessage(error)}`);
      });
  }

  function handleEdit() {
    setMenuAnchorEl(null);
    props.editCallback?.(props.topic);
  }

  const canEdit = canManage(auth, creatorId) && !props.topic.isOptimistic;

  // The Teamkasse topic shows the team cash and has no posts.
  const isTreasury = props.topic.specialType === 'TREASURY';
  // The Mitgliedsbeiträge topic: normal posts, one per year with the fee list.
  const isFees = props.topic.specialType === 'FEES';
  const TopicKindIcon = isTreasury ? AccountBalanceWalletIcon : isFees ? WorkspacePremiumIcon : LibraryBooksIcon;
  const iconTitle = isTreasury
    ? (allPostsViewed ? 'Teamkasse' : 'Teamkasse – neue Änderungen')
    : isFees ? 'Mitgliedsbeiträge' : allPostsViewed ? undefined : 'Neue Beiträge';

  const topicChipsDesktop = [
    ...(isTreasury ? [] : [{ tooltip: "Beiträge", icon: <TopicIcon />, label: formatNumber(postCount ?? 0) }]),
    { tooltip: "Aufrufe", icon: <VisibilityIcon />, label: formatNumber(views ?? 0) }
  ];

  const lastActivity = latestPost
    ? (latestPost.lastActivityAt && latestPost.lastActivityAt > latestPost.creationDate ? latestPost.lastActivityAt : latestPost.creationDate)
    : null;

  return (
    <Box sx={{ width: '100%' }}>
      <Grid
        container
        direction="row"
        spacing={2}
        sx={{
          alignItems: 'center',
          px: { xs: 2, sm: 3 },
          py: 1,
          minHeight: 70,
          position: 'relative',
          pr: canEdit ? { xs: 8, sm: 14 } : { xs: 2, sm: 3 },
          '&:hover': {
            backgroundColor: 'rgba(255, 255, 255, 0.02)'
          }
        }}
      >
        <Grid size={{ xs: 12, sm: 6, md: 5, lg: 6 }}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <TopicKindIcon
              titleAccess={iconTitle}
              color={allPostsViewed ? "disabled" : "primary"}
              fontSize="medium"
              sx={{ opacity: allPostsViewed ? 0.5 : 1, flexShrink: 0 }}
            />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Link
                component={RouterLink}
                to={`/Forum/Topic/${id}`}
                variant="subtitle1"
                underline="hover"
                color="text.primary"
                sx={{
                  fontWeight: 'bold',
                  overflowWrap: 'anywhere',
                  // Stretches over the row; the action buttons sit above it (z-index).
                  '&::after': { content: '""', position: 'absolute', inset: 0 },
                }}
              >
                {topic}
              </Link>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                Erstellt am {creationDate != null ? convertTimestamp(creationDate, true) : ''} von {authorName(creator)}
              </Typography>
              {/* Phones: counters and last activity as one short line */}
              <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'block', sm: 'none' } }}>
                {isTreasury
                  ? (allPostsViewed ? 'Bankkonto und PayPal' : 'Neue Änderungen in der Teamkasse')
                  : `${formatNumber(postCount ?? 0)} ${postCount === 1 ? 'Beitrag' : 'Beiträge'}`
                    + (lastActivity ? ` · zuletzt ${convertTimestamp(lastActivity, true)}` : '')}
              </Typography>
            </Box>
          </Stack>
        </Grid>

        <Grid size={{ sm: 3, md: 3, lg: 3 }} sx={{ display: { xs: 'none', sm: 'block' } }}>
          <ForumChips items={topicChipsDesktop} />
        </Grid>

        <Grid size={{ sm: 3, md: 4, lg: 3 }} sx={{ display: { xs: 'none', sm: 'block' }, minWidth: 0 }}>
          {isTreasury ? (
            <Typography
              variant="caption"
              sx={allPostsViewed ? { color: 'text.secondary' } : { color: 'primary.main', fontWeight: 'bold' }}
            >
              {allPostsViewed ? 'Teamkasse (Bankkonto und PayPal)' : 'Neue Änderungen in der Teamkasse'}
            </Typography>
          ) : latestPost && lastActivity ? (
            // Above the row link, so this link to the newest post gets its own click.
            <Box sx={{ position: 'relative', zIndex: 1, p: 1, borderRadius: 1, '&:hover': { backgroundColor: 'rgba(255, 255, 255, 0.05)' } }}>
              <Link
                component={RouterLink}
                to={`/Forum/Post/${latestPost.id}`}
                variant="body2"
                underline="hover"
                noWrap
                title={latestPost.title}
                sx={{ display: 'block', fontWeight: 'bold', color: 'primary.main' }}
              >
                {latestPost.title}
              </Link>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                von {authorName(latestPost.creator)}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                {lastActivity !== latestPost.creationDate ? 'Antwort ' : ''}{convertTimestamp(lastActivity)}
              </Typography>
            </Box>
          ) : (
            <Typography variant="caption" color="text.secondary">
              Keine Beiträge
            </Typography>
          )}
        </Grid>

        {canEdit && (
          <Box sx={{ position: 'absolute', top: 0, bottom: 0, right: { xs: 4, sm: 40 }, display: 'flex', alignItems: 'center', zIndex: 1 }}>
            <Box sx={{ display: { xs: 'none', sm: 'flex' }, gap: 0.5 }}>
              <Tooltip title="Thema editieren">
                <IconButton onClick={handleEdit} color="primary" aria-label="Thema editieren" sx={actionButtonSx}>
                  <EditIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Thema löschen">
                <IconButton onClick={handleDelete} color="error" aria-label="Thema löschen" sx={actionButtonSx}>
                  <DeleteForeverIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
            <Box sx={{ display: { xs: 'flex', sm: 'none' } }}>
              <IconButton aria-label={`Aktionen für Thema ${topic}`} onClick={handleMenuOpen} color="inherit" sx={actionButtonSx}>
                <MoreVertIcon />
              </IconButton>
            </Box>
          </Box>
        )}
      </Grid>

      <Menu
        anchorEl={menuAnchorEl}
        open={Boolean(menuAnchorEl)}
        onClose={handleMenuClose}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
      >
        <MenuItem onClick={handleEdit} sx={{ minHeight: 48 }}>
          <EditIcon fontSize="small" sx={{ mr: 1 }} />
          Thema editieren
        </MenuItem>
        <MenuItem onClick={handleDelete} sx={{ color: 'error.main', minHeight: 48 }}>
          <DeleteForeverIcon fontSize="small" sx={{ mr: 1 }} />
          Thema löschen
        </MenuItem>
      </Menu>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Thema „${topic}“ löschen?`}
        message={isTreasury
          ? 'Das Teamkasse-Thema wird gelöscht.'
          : (postCount ?? 0) > 0
            ? `Das Thema enthält ${formatNumber(postCount ?? 0)} ${postCount === 1 ? 'Beitrag' : 'Beiträge'}. `
              + 'Alle Beiträge, Antworten, Umfragen und Bilder darin werden unwiderruflich gelöscht.'
            : 'Das leere Thema wird unwiderruflich gelöscht.'}
        confirmLabel="Thema löschen"
        onConfirm={confirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      <Divider />
    </Box>
  );
}
