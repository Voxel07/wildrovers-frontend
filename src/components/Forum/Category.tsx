import { useState, useEffect, use, useReducer, type MouseEvent } from 'react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';

// MUI
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import Typography from '@mui/material/Typography';
import Link from '@mui/material/Link';
import Grid from '@mui/material/Grid';
import Tooltip from '@mui/material/Tooltip';
import TopicIcon from '@mui/icons-material/Topic';
import Button from '@mui/material/Button';
import AddCircleOutlineOutlinedIcon from '@mui/icons-material/AddCircleOutlineOutlined';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import PersonIcon from '@mui/icons-material/Person';
import EventNoteIcon from '@mui/icons-material/EventNote';
import GroupIcon from '@mui/icons-material/Group';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import EditIcon from '@mui/icons-material/Edit';
import Box from '@mui/material/Box';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';

// Eigene
import Topic from "./Topic";
import AddTopic from './AddTopic';
import ForumFormDialog from './ForumFormDialog';
import { AlertsContext } from '../../components/utils/AlertsManager';
import ConfirmDialog from '../utils/ConfirmDialog';
import { authorName, canManage, convertTimestamp, formatNumber, hasRequiredRole } from '../../helper/converter';
import useAuth from '../../context/useAuth';
import ForumChips, { type ForumChipItem } from './ForumChips';
import type { ForumCategory, ForumTopic } from '../../types';
import { categoryReducer, withTopicCount } from './categoryState';

interface CategoryProps {
  vals: ForumCategory;
  /** Topics already loaded by the parent (forum overview); without them the category loads its own. */
  topics?: ForumTopic[];
  editCallback: (category: ForumCategory) => void;
  deleteCallback: (category: ForumCategory) => void;
  onCategoryUpdate?: (category: ForumCategory) => void;
}

/** Touch-friendly icon buttons: 44 px on phones, compact on larger screens. */
const actionButtonSx = { width: { xs: 44, sm: 34 }, height: { xs: 44, sm: 34 } };

export default function Category(props: CategoryProps) {
  const { auth } = useAuth();
  const alertsManagerRef = use(AlertsContext);
  const location = useLocation();

  const [addOpen, setAddOpen] = useState(false);
  const [state, dispatch] = useReducer(categoryReducer, {
    topics: props.topics ?? [],
    category: props.vals,
    reloadCount: 0,
    topicsError: null,
  });
  const { topics, category, reloadCount, topicsError } = state;

  const [editingTopic, setEditingTopic] = useState<ForumTopic | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [expanded, setExpanded] = useState(true);

  const handleDeleteTopic = (deletedTopic: ForumTopic) => {
    dispatch({ type: 'REMOVE_TOPIC', payload: deletedTopic.id });
    props.onCategoryUpdate?.(withTopicCount(category, -1));
  };

  useEffect(() => {
    dispatch({ type: 'SET_CATEGORY', payload: props.vals });
  }, [props.vals]);

  // Topics come from the parent on the first render; only later reloads (after editing a topic)
  // and categories without preloaded topics ask the server. No state is changed here, so the
  // effect may run twice (React StrictMode) without causing extra requests.
  const hasPreloadedTopics = props.topics !== undefined;
  useEffect(() => {
    if (hasPreloadedTopics && reloadCount === 0) return;
    let cancelled = false;
    api.get<ForumTopic[]>("/forum/topic", { params: { category: props.vals.id, size: 200 } })
      .then(response => { if (!cancelled) dispatch({ type: 'FETCH_SUCCESS', payload: response.data }); })
      .catch(error => {
        if (cancelled) return;
        console.error("Failed to fetch topics", error);
        dispatch({ type: 'FETCH_ERROR', payload: extractErrorMessage(error) });
      });
    return () => { cancelled = true; };
  }, [props.vals.id, reloadCount, hasPreloadedTopics]);

  // Deleting removes every topic, post and answer in the category, so it is confirmed first.
  function handleDelete() {
    setMenuAnchorEl(null);
    setConfirmDeleteOpen(true);
  }

  function confirmDelete() {
    setConfirmDeleteOpen(false);
    api.delete('/forum/category', { data: { id: category.id } })
      .then(() => {
        alertsManagerRef.current?.showAlert('success', 'Kategorie: ' + category.category + ' erfolgreich gelöscht');
        props.deleteCallback(category);
      })
      .catch(error => {
        console.error(error);
        const status = getErrorStatus(error) || 500;
        alertsManagerRef.current?.showAlert('error', `${status}: ${extractErrorMessage(error)}`);
      });
  }

  function handleEdit() {
    setMenuAnchorEl(null);
    props.editCallback(category);
  }

  // Topics are listed alphabetically.
  const sortedTopics = [...topics].sort((a, b) => a.topic.localeCompare(b.topic, 'de'));

  const canEdit = canManage(auth, category.creatorId);
  // On its own page the category name is the page title, not a link to itself.
  const isOwnPage = location.pathname.toLowerCase().startsWith(`/forum/category/${category.id}`);

  const categoryChips: ForumChipItem[] = [
    { tooltip: "Ersteller", icon: <PersonIcon />, label: authorName(category.creator) },
    { tooltip: "Erstellungsdatum", icon: <EventNoteIcon />, label: category.creationDate != null ? convertTimestamp(category.creationDate) : '' },
    { tooltip: "Themen", icon: <TopicIcon />, label: formatNumber(category.topicCount ?? 0) },
    { tooltip: "Sichtbarkeit", icon: <GroupIcon />, label: category.visibility, color: "error" }
  ];

  const canAddTopic = (auth.roles !== 'Besucher' || auth.canCreateCategory)
    && hasRequiredRole(auth.roles, category.visibility)
    && hasRequiredRole(auth.roles, category.postRole || category.visibility);

  return (
    <Accordion
      expanded={expanded}
      // The header holds its own buttons (expand, edit, delete), so it is a plain block, not
      // AccordionSummary: that renders a <button>, and buttons must not be nested.
      slotProps={{ heading: { component: 'div' } }}
      sx={{ border: '1px solid rgba(255, 255, 255, 0.08)' }}
    >
      <Box
        id={`panel-${category.id}-header`}
        sx={{
          pl: 2,
          pr: 1,
          py: 0.5,
          minHeight: 48,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          '&:hover': { backgroundColor: 'rgba(255, 255, 255, 0.02)' },
        }}
      >
        <Grid container spacing={1} sx={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }}>
          <Grid size={{ xs: 12, sm: 4, md: 3 }}>
            <Typography variant="h6" component="h2" sx={{ fontWeight: 'bold', color: 'primary.main', overflowWrap: 'anywhere' }}>
              {isOwnPage ? category.category : (
                <Link component={RouterLink} to={`/Forum/Category/${category.id}`} color="inherit" underline="hover">
                  {category.category}
                </Link>
              )}
            </Typography>
          </Grid>
          <Grid size={{ sm: 8, md: 9 }} sx={{ display: { xs: 'none', sm: 'block' } }}>
            <Box sx={{ mx: 'auto', width: 'fit-content' }}>
              <ForumChips items={categoryChips} />
            </Box>
          </Grid>
        </Grid>

        {canEdit && (
          <>
            <Box sx={{ display: { xs: 'none', sm: 'flex' }, gap: 0.5 }}>
              <Tooltip title="Kategorie editieren">
                <IconButton onClick={handleEdit} color="primary" aria-label="Kategorie editieren" sx={actionButtonSx}>
                  <EditIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Kategorie löschen">
                <IconButton onClick={handleDelete} color="error" aria-label="Kategorie löschen" sx={actionButtonSx}>
                  <DeleteForeverIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
            <IconButton
              aria-label={`Aktionen für Kategorie ${category.category}`}
              onClick={(e: MouseEvent<HTMLElement>) => setMenuAnchorEl(e.currentTarget)}
              color="inherit"
              sx={{ ...actionButtonSx, display: { xs: 'inline-flex', sm: 'none' } }}
            >
              <MoreVertIcon />
            </IconButton>
          </>
        )}
        <IconButton
          onClick={() => setExpanded(v => !v)}
          aria-expanded={expanded}
          aria-controls={`panel-${category.id}-content`}
          aria-label={expanded ? 'Themen ausblenden' : 'Themen einblenden'}
          sx={actionButtonSx}
        >
          <ExpandMoreIcon sx={{ transition: 'transform 150ms', transform: expanded ? 'rotate(180deg)' : 'none' }} />
        </IconButton>
      </Box>
      <Divider />
      <AccordionDetails id={`panel-${category.id}-content`} sx={{ bgcolor: 'rgba(0, 0, 0, 0.1)', p: 0 }}>
        {topicsError ? (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="body2" color="warning.main">
              Themen konnten nicht geladen werden: {topicsError}
            </Typography>
          </Box>
        ) : sortedTopics.length ? (
          sortedTopics.map(topic => (
            <Topic
              key={topic.id}
              topic={topic}
              editCallback={setEditingTopic}
              deleteCallback={handleDeleteTopic}
            />
          ))
        ) : (
          <Box sx={{ p: 3, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">In dieser Kategorie gibt es noch keine Themen</Typography>
          </Box>
        )}
      </AccordionDetails>
      {canAddTopic && (
        <>
          <Divider />
          <Box sx={{ p: 1 }}>
            <Button variant="outlined" size="small" startIcon={<AddCircleOutlineOutlinedIcon />} onClick={() => setAddOpen(true)}>
              Thema hinzufügen
            </Button>
          </Box>
        </>
      )}

      <ForumFormDialog open={addOpen} onClose={() => setAddOpen(false)}>
        <AddTopic
          onOptimisticAdd={(topicName) => {
            const tempTopic: ForumTopic = {
              // Negative: never collides with a server id.
              id: -Date.now(),
              topic: topicName,
              creator: auth.user ?? undefined,
              creatorId: auth.userId,
              creationDate: Date.now(),
              views: 0,
              postCount: 0,
              allViewed: true,
              isOptimistic: true
            };
            dispatch({ type: 'ADD_TOPIC_OPTIMISTIC', payload: tempTopic });
          }}
          onAddTopicSuccess={(realTopic) => {
            dispatch({ type: 'ADD_TOPIC_SUCCESS', payload: realTopic });
            props.onCategoryUpdate?.(withTopicCount(props.vals, 1));
          }}
          onAddTopicFailure={() => dispatch({ type: 'ADD_TOPIC_FAILURE' })}
          callback={() => setAddOpen(false)}
          topics={topics}
          category={{ id: category.id, name: category.category }}
        />
      </ForumFormDialog>

      <ForumFormDialog open={!!editingTopic} onClose={() => setEditingTopic(null)}>
        <AddTopic
          topicToEdit={editingTopic}
          onAddTopic={() => dispatch({ type: 'RELOAD' })}
          callback={() => setEditingTopic(null)}
          topics={topics}
          category={{ id: category.id, name: category.category }}
        />
      </ForumFormDialog>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title={`Kategorie „${category.category}“ löschen?`}
        message={(category.topicCount ?? 0) > 0
          ? `Die Kategorie enthält ${formatNumber(category.topicCount ?? 0)} ${category.topicCount === 1 ? 'Thema' : 'Themen'}. `
            + 'Alle Themen, Beiträge, Antworten, Umfragen und Bilder darin werden unwiderruflich gelöscht.'
          : 'Die leere Kategorie wird unwiderruflich gelöscht.'}
        confirmLabel="Kategorie löschen"
        onConfirm={confirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />

      {/* Phone menu */}
      <Menu
        anchorEl={menuAnchorEl}
        open={Boolean(menuAnchorEl)}
        onClose={() => setMenuAnchorEl(null)}
        transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
      >
        <MenuItem onClick={handleEdit} sx={{ minHeight: 48 }}>
          <EditIcon fontSize="small" sx={{ mr: 1 }} />
          Kategorie editieren
        </MenuItem>
        <MenuItem onClick={handleDelete} sx={{ color: 'error.main', minHeight: 48 }}>
          <DeleteForeverIcon fontSize="small" sx={{ mr: 1 }} />
          Kategorie löschen
        </MenuItem>
      </Menu>
    </Accordion>
  );
}
