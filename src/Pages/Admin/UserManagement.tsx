import { useState, useEffect, useCallback, useRef, use, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { extractErrorMessage } from '../../helper/api';
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../../components/utils/AlertsManager';

// MUI
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Switch from '@mui/material/Switch';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import BackButton from '../../components/Navigation/BackButton';
import SaveIcon from '@mui/icons-material/Save';
import RefreshIcon from '@mui/icons-material/Refresh';
import DeleteIcon from '@mui/icons-material/Delete';
import Chip from '@mui/material/Chip';
import Tooltip from '@mui/material/Tooltip';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogActions from '@mui/material/DialogActions';
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import Divider from '@mui/material/Divider';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TablePagination from '@mui/material/TablePagination';
import BlockIcon from '@mui/icons-material/Block';
import HowToRegIcon from '@mui/icons-material/HowToReg';
import TuneIcon from '@mui/icons-material/Tune';
import SearchIcon from '@mui/icons-material/Search';
import ClearIcon from '@mui/icons-material/Clear';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import ForumActivityOverview from '../../components/User/ForumActivityOverview';
import type { User } from '../../types';
import { formatDate, formatDateTime } from '../../helper/dateFormat';

/** "gerade eben", "vor 12 Min.", "vor 3 Std.", "gestern", "vor 5 Tagen", else the date. */
function formatLastSeen(timestamp: number, now: number): string {
  const minutes = Math.floor((now - timestamp) / 60_000);
  if (minutes < 2) return 'gerade eben';
  if (minutes < 60) return `vor ${minutes} Min.`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `vor ${hours} Std.`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'gestern';
  if (days < 30) return `vor ${days} Tagen`;
  return formatDate(timestamp);
}

/** When the account was last active: a login, or an open tab renewing its session. */
function LastSeen({ user, now }: { user: User; now: number }) {
  const timestamp = user.lastSeen ?? user.lastLogin ?? null;
  if (!timestamp) {
    return <Typography variant="body2" color="text.secondary">nie</Typography>;
  }
  const recent = now - timestamp < 15 * 60_000;
  const exact = formatDateTime(timestamp);
  return (
    <Tooltip title={`${exact}${user.lastLogin ? ` · letzter Login ${formatDateTime(user.lastLogin)}` : ''}`}>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', whiteSpace: 'nowrap', cursor: 'help' }}>
        <Box
          component="span"
          aria-hidden
          sx={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, bgcolor: recent ? 'success.main' : 'transparent', border: recent ? 'none' : '1px solid rgba(255,255,255,0.3)' }}
        />
        <Typography variant="body2" color={recent ? 'success.main' : 'text.primary'}>
          {recent ? 'online' : formatLastSeen(timestamp, now)}
        </Typography>
      </Stack>
    </Tooltip>
  );
}

/** A control with its label in front, for the phone cards. */
function LabeledControl({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', minHeight: 40 }}>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
      {children}
    </Stack>
  );
}

interface UserPage {
  items: User[];
  total: number;
  page: number;
  attendedEventTitles: Record<number, string[]>;
}

export default function UserManagement() {
  const { auth } = useAuth();
  const navigate = useNavigate();
  const alertsManagerRef = use(AlertsContext);

  const [users, setUsers] = useState<User[]>([]);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [listRevision, setListRevision] = useState(0);
  // What is typed, and the search sent to the server a moment after typing stops.
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [totalUsers, setTotalUsers] = useState(0);
  const [attendedEventTitles, setAttendedEventTitles] = useState<Record<number, string[]>>({});
  const [showForumActivity, setShowForumActivity] = useState(false);
  const [activityRevision, setActivityRevision] = useState(0);
  const userRequestId = useRef(0);
  // Reference time for "zuletzt online", taken when the list arrives.
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Signup toggle state
  const [signupEnabled, setSignupEnabled] = useState(true);
  const [signupToggleLoading, setSignupToggleLoading] = useState(false);

  // Confirmation dialog state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [deleteAccount, setDeleteAccount] = useState(true);
  const [deleteEvents, setDeleteEvents] = useState(true);
  const [deleteForumPosts, setDeleteForumPosts] = useState(true);
  const [deleteGallery, setDeleteGallery] = useState(true);
  const [hardDelete, setHardDelete] = useState(false);

  const isAuthorized = auth.isAuthenticated && (auth.roles === 'Admin' || auth.roles === 'Vorstand');
  const isVorstand = auth?.roles === 'Vorstand';
  // The table needs about 1150 px; narrower screens get one card per user instead, so the
  // table never scrolls sideways. Up to 1400 px the actions are icon buttons to save width.
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down('lg'));
  const iconActions = useMediaQuery(theme.breakpoints.down(1400));

  const fetchUsers = useCallback(() => {
    const requestId = ++userRequestId.current;
    setLoading(true);
    api.get<UserPage>('/user/page', { params: { page, size: pageSize, year: new Date().getFullYear(), q: search || undefined } })
      .then(({ data }) => {
        if (requestId !== userRequestId.current) return;
        setUsers(data.items);
        setLoadedAt(Date.now());
        setAttendedEventTitles(data.attendedEventTitles);
        setTotalUsers(data.total);
        setPage(data.page);
      })
      .catch(err => {
        if (requestId !== userRequestId.current) return;
        console.error("Error fetching users", err);
        alertsManagerRef.current?.showAlert('error', 'Fehler beim Laden der Benutzerliste.');
      })
      .finally(() => {
        if (requestId === userRequestId.current) setLoading(false);
      });
  }, [alertsManagerRef, page, pageSize, search]);

  useEffect(() => {
    const value = searchInput.trim().slice(0, 100);
    if (value === search) return;
    const timer = window.setTimeout(() => { setSearch(value); setPage(0); }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput, search]);

  useEffect(() => {
    if (!auth.isAuthenticated) {
      navigate('/Login');
      return;
    }
    if (!isAuthorized) {
      navigate('/unauthorized');
      return;
    }
    api.get<{ signupEnabled: boolean }>('/user/signup-status')
      .then(res => setSignupEnabled(res.data.signupEnabled))
      .catch(err => console.error('Failed to fetch signup status', err));
  }, [auth.isAuthenticated, isAuthorized, navigate]);

  useEffect(() => {
    if (isAuthorized) fetchUsers();
    return () => { userRequestId.current++; };
  }, [fetchUsers, isAuthorized, listRevision]);

  const handleRoleChange = (userId: number, newRole: string) => {
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
  };

  /** Saves the user; resolves to true on success. */
  const handleSaveUser = (user: User): Promise<boolean> => {
    setSavingId(user.id);
    const activeVal = user.isActive !== undefined ? user.isActive : user.active;
    const payload = {
      id: user.id,
      userName: user.userName,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      isActive: activeVal,
      active: activeVal,
      isBlocked: !!user.isBlocked,
      hasPaidCurrentYear: user.hasPaidCurrentYear,
      canCreateCategory: !!user.canCreateCategory
    };

    return api.post('/user', payload)
      .then(() => {
        alertsManagerRef.current?.showAlert('success', `Benutzer ${user.userName} erfolgreich aktualisiert.`);
        return true;
      })
      .catch(err => {
        console.error("Error updating user", err);
        const msg = extractErrorMessage(err) || 'Fehler beim Speichern.';
        alertsManagerRef.current?.showAlert('error', `Speichern fehlgeschlagen: ${msg}`);
        setListRevision(value => value + 1);
        return false;
      })
      .finally(() => {
        setSavingId(null);
      });
  };

  /** Status dialog: Aktiv, Gesperrt, Beitrag bezahlt and Kategorie & Thema of one user. */
  const [statusDraft, setStatusDraft] = useState<User | null>(null);

  const handleStatusSave = async () => {
    if (!statusDraft) return;
    const draft = statusDraft;
    setUsers(prev => prev.map(u => u.id === draft.id ? draft : u));
    if (await handleSaveUser(draft)) setStatusDraft(null);
  };

  const handleDeleteClick = (user: User) => {
    setUserToDelete(user);
    setDeleteAccount(true);
    setDeleteEvents(true);
    setDeleteForumPosts(true);
    setDeleteGallery(true);
    setHardDelete(false);
    setConfirmOpen(true);
  };

  const handleDeleteCancel = () => {
    setConfirmOpen(false);
    setUserToDelete(null);
    setDeleteAccount(true);
    setDeleteEvents(true);
    setDeleteForumPosts(true);
    setDeleteGallery(true);
    setHardDelete(false);
  };

  const handleDeleteConfirm = () => {
    if (!userToDelete) return;
    const user = userToDelete;
    setConfirmOpen(false);
    setUserToDelete(null);
    setDeletingId(user.id);

    api.delete(`/user/${user.id}`, {
      params: {
        deleteAccount: !!deleteAccount,
        deleteEvents: !!deleteEvents,
        deletePosts: !!deleteForumPosts,
        deleteGallery: !!deleteGallery,
        hardDelete: !!hardDelete
      }
    })
      .then(() => {
        if (deleteAccount) {
          if (hardDelete) {
            alertsManagerRef.current?.showAlert('success', `Benutzer ${user.userName} wurde unwiderruflich gelöscht.`);
          } else {
            alertsManagerRef.current?.showAlert('success', `Benutzer ${user.userName} wurde gesperrt und ausgewählte Daten gelöscht.`);
          }
        } else {
          alertsManagerRef.current?.showAlert('success', `Ausgewählte Daten von ${user.userName} erfolgreich gelöscht.`);
        }
        setListRevision(value => value + 1);
        setActivityRevision(value => value + 1);
      })
      .catch(err => {
        console.error('Error deleting user data', err);
        const msg = extractErrorMessage(err) || 'Fehler beim Löschen.';
        alertsManagerRef.current?.showAlert('error', `Löschen fehlgeschlagen: ${msg}`);
      })
      .finally(() => {
        setDeletingId(null);
      });
  };

  const handleSignupToggle = () => {
    setSignupToggleLoading(true);
    const newValue = !signupEnabled;
    api.post<{ signupEnabled: boolean }>(`/user/signup-enabled?enabled=${newValue}`)
      .then(res => {
        setSignupEnabled(res.data.signupEnabled);
        alertsManagerRef.current?.showAlert(
          'success',
          res.data.signupEnabled
            ? 'Registrierung wurde wieder aktiviert.'
            : 'Registrierung wurde deaktiviert.'
        );
      })
      .catch(err => {
        console.error('Failed to toggle signup', err);
        alertsManagerRef.current?.showAlert('error', 'Fehler beim Ändern der Registrierungseinstellung.');
      })
      .finally(() => setSignupToggleLoading(false));
  };

  if (!isAuthorized) {
    return null;
  }

  /** The editable controls of one user, shared by the table rows and the phone cards. */
  const controlsFor = (user: User) => {
    const lockedAdmin = isVorstand && user.role === 'Admin';
    const active = user.isActive !== undefined ? user.isActive : (user.active !== undefined ? user.active : true);
    return {
      role: (
        <Tooltip title={user.oidcLinked ? 'Rolle wird über Authentik-Gruppen verwaltet' : ''}>
          <span>
            <Select
              value={user.role || 'Besucher'}
              onChange={(e) => handleRoleChange(user.id, e.target.value)}
              size="small"
              sx={{ minWidth: 140 }}
              inputProps={{ 'aria-label': `Rolle von ${user.userName}` }}
              disabled={user.oidcLinked || lockedAdmin}
              MenuProps={{
                anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
                transformOrigin: { vertical: 'top', horizontal: 'left' },
                sx: { zIndex: 1400 },
              }}
            >
              <MenuItem value="Besucher">Besucher</MenuItem>
              <MenuItem value="Frischling">Frischling</MenuItem>
              <MenuItem value="Mitglied">Mitglied</MenuItem>
              <MenuItem value="Vorstand">Vorstand</MenuItem>
              <MenuItem value="Admin">Admin</MenuItem>
            </Select>
          </span>
        </Tooltip>
      ),
      status: (
        <Tooltip title="Status ändern">
          <Button
            variant="outlined"
            color={user.isBlocked ? 'error' : active ? 'inherit' : 'warning'}
            size="small"
            startIcon={<TuneIcon />}
            onClick={() => setStatusDraft({ ...user, isActive: active, active })}
            aria-label={`Status von ${user.userName} ändern`}
            sx={{ whiteSpace: 'nowrap', borderColor: 'rgba(255,255,255,0.2)', textTransform: 'none' }}
          >
            {[
              user.isBlocked ? 'Gesperrt' : active ? 'Aktiv' : 'Inaktiv',
              user.hasPaidCurrentYear ? 'bezahlt' : 'offen',
            ].join(' · ')}
          </Button>
        </Tooltip>
      ),
      events: (
        <Tooltip title={attendedEventTitles[user.id]?.join(', ') || 'Keine Events in diesem Jahr'}>
          <Chip
            label={attendedEventTitles[user.id]?.length ?? 0}
            size="small"
            variant="outlined"
            color="secondary"
            sx={{ cursor: 'help' }}
          />
        </Tooltip>
      ),
      save: iconActions && !compact ? (
        <Tooltip title="Speichern">
          <span>
            <IconButton
              color="primary"
              size="small"
              aria-label={`${user.userName} speichern`}
              onClick={() => handleSaveUser(user)}
              disabled={savingId !== null || deletingId === user.id || lockedAdmin}
            >
              {savingId === user.id ? <CircularProgress size={18} color="inherit" /> : <SaveIcon fontSize="small" />}
            </IconButton>
          </span>
        </Tooltip>
      ) : (
        <Button
          variant="contained"
          color="primary"
          size="small"
          startIcon={savingId === user.id ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
          onClick={() => handleSaveUser(user)}
          disabled={savingId !== null || deletingId === user.id || lockedAdmin}
        >
          Speichern
        </Button>
      ),
      remove: iconActions && !compact ? (
        <Tooltip title="Löschen">
          <span>
            <IconButton
              color="error"
              size="small"
              aria-label={`${user.userName} löschen`}
              onClick={() => handleDeleteClick(user)}
              disabled={savingId !== null || deletingId !== null || lockedAdmin}
            >
              {deletingId === user.id ? <CircularProgress size={18} color="inherit" /> : <DeleteIcon fontSize="small" />}
            </IconButton>
          </span>
        </Tooltip>
      ) : (
        <Button
          variant="outlined"
          color="error"
          size="small"
          startIcon={deletingId === user.id ? <CircularProgress size={16} color="inherit" /> : <DeleteIcon />}
          onClick={() => handleDeleteClick(user)}
          disabled={savingId !== null || deletingId !== null || lockedAdmin}
        >
          Löschen
        </Button>
      ),
    };
  };

  const pagination = (
    <TablePagination
      component="div"
      count={totalUsers}
      page={Math.min(page, Math.max(0, Math.ceil(totalUsers / pageSize) - 1))}
      rowsPerPage={pageSize}
      rowsPerPageOptions={[10, 25, 50, 100]}
      labelRowsPerPage={compact ? 'Pro Seite' : 'Benutzer pro Seite'}
      labelDisplayedRows={({ from, to, count }) => `${from}–${to} von ${count}`}
      onPageChange={(_, value) => setPage(value)}
      onRowsPerPageChange={event => {
        setPageSize(Number(event.target.value));
        setPage(0);
      }}
      sx={{ '& .MuiTablePagination-toolbar': { flexWrap: 'wrap', px: { xs: 1, sm: 2 } } }}
    />
  );

  const userCards = (
    <Stack divider={<Divider flexItem />}>
      {users.map((user) => {
        const c = controlsFor(user);
        return (
          <Box key={user.id} sx={{ p: 2 }}>
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start', mb: 0.5 }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 'bold', overflowWrap: 'anywhere' }}>
                  {user.userName}{' '}
                  <Typography component="span" variant="caption" color="text.secondary">#{user.id}</Typography>
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                  {[user.firstName, user.lastName].filter(Boolean).join(' ')}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                  {user.email}
                </Typography>
              </Box>
              <Box sx={{ flexShrink: 0, pt: 0.25 }}>
                <LastSeen user={user} now={loadedAt} />
              </Box>
            </Stack>
            <LabeledControl label="Rolle">{c.role}</LabeledControl>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, columnGap: 3 }}>
              <LabeledControl label="Status">{c.status}</LabeledControl>
              <LabeledControl label="Events besucht">{c.events}</LabeledControl>
            </Box>
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', mt: 1 }}>
              {c.remove}
              {c.save}
            </Stack>
          </Box>
        );
      })}
      {users.length === 0 && (
        <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>
          {search ? `Keine Benutzer zu „${search}“ gefunden.` : 'Keine Benutzer gefunden.'}
        </Typography>
      )}
    </Stack>
  );

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 6, px: { xs: 1, md: 3 } }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: { xs: 2, md: 4 }, gap: 1, flexWrap: 'wrap' }}>
        <Stack direction="row" spacing={{ xs: 1, md: 2 }} sx={{ alignItems: 'center', minWidth: 0 }}>
          <BackButton
            variant="text"
            fallbackPath="/"
          />
          <Typography variant="h4" component="h1" sx={{ fontWeight: 'bold', color: 'primary.main', fontSize: { xs: '1.5rem', sm: '2.125rem' } }}>
            Benutzerverwaltung
          </Typography>
        </Stack>
        <Button
          startIcon={<RefreshIcon />}
          variant="outlined"
          onClick={() => { setListRevision(value => value + 1); setActivityRevision(value => value + 1); }}
          disabled={loading}
        >
          Aktualisieren
        </Button>
      </Stack>

      {/* Signup Toggle Card */}
      <Card sx={{ mb: 3, border: '1px solid rgba(255, 255, 255, 0.08)', bgcolor: 'background.paper', borderRadius: 2 }}>
        <CardContent sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, py: 2, '&:last-child': { pb: 2 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            {signupEnabled
              ? <HowToRegIcon sx={{ color: 'success.main', fontSize: 28, flexShrink: 0 }} />
              : <BlockIcon sx={{ color: 'error.main', fontSize: 28, flexShrink: 0 }} />}
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 'bold', lineHeight: 1.3 }}>
                Registrierung neuer Benutzer
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {signupEnabled
                  ? 'Neue Benutzer können sich derzeit registrieren.'
                  : 'Die Registrierung ist derzeit deaktiviert.'}
              </Typography>
            </Box>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Chip
              label={signupEnabled ? 'Aktiv' : 'Deaktiviert'}
              color={signupEnabled ? 'success' : 'error'}
              variant="outlined"
              size="small"
            />
            <Tooltip title={signupEnabled ? 'Registrierung deaktivieren' : 'Registrierung aktivieren'}>
              <span style={{ display: 'flex', alignItems: 'center' }}>
                <Switch
                  checked={signupEnabled}
                  onChange={handleSignupToggle}
                  disabled={signupToggleLoading}
                  color={signupEnabled ? 'success' : 'error'}
                  id="signup-toggle"
                />
              </span>
            </Tooltip>
          </Box>
        </CardContent>
      </Card>

      <Card sx={{ border: '1px solid rgba(255, 255, 255, 0.08)', bgcolor: 'background.paper', borderRadius: 2 }}>
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ p: 2, borderBottom: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <TextField
              size="small"
              placeholder="Nach Benutzername oder Name suchen"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              sx={{ width: { xs: '100%', sm: 360 } }}
              slotProps={{
                htmlInput: { maxLength: 100, 'aria-label': 'Benutzer suchen' },
                input: {
                  startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment>,
                  endAdornment: searchInput ? (
                    <InputAdornment position="end">
                      <IconButton size="small" aria-label="Suche löschen" onClick={() => setSearchInput('')}>
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </InputAdornment>
                  ) : undefined,
                },
              }}
            />
          </Box>
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
              <CircularProgress />
            </Box>
          ) : compact ? (
            <>
              {userCards}
              {pagination}
            </>
          ) : (
            <>
              <TableContainer>
              {/* Narrow cell padding and wrapping text, so all columns fit the card without scrolling */}
              <Table sx={{
                '& .MuiTableCell-root': { px: 1 },
                '& .MuiTableCell-root:first-of-type': { pl: 2 },
                '& .MuiTableCell-root:last-of-type': { pr: 2 },
              }}>
                <TableHead sx={{ borderBottom: '2px solid rgba(255, 255, 255, 0.08)' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 'bold' }}>ID</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>Benutzername</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>Name</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>E-Mail-Adresse</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>Rolle</TableCell>
                    <TableCell sx={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>Zuletzt online</TableCell>
                    <TableCell align="center" sx={{ fontWeight: 'bold' }}>Status</TableCell>
                    <TableCell align="center" sx={{ fontWeight: 'bold' }}>Events besucht</TableCell>
                    <TableCell align="center" sx={{ fontWeight: 'bold' }}>Aktionen</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {users.map((user) => {
                    const c = controlsFor(user);
                    return (
                      <TableRow key={user.id} hover sx={{ '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.01)' } }}>
                        <TableCell>{user.id}</TableCell>
                        <TableCell sx={{ fontWeight: 'bold', overflowWrap: 'anywhere' }}>{user.userName}</TableCell>
                        <TableCell>{user.firstName} {user.lastName}</TableCell>
                        <TableCell sx={{ overflowWrap: 'anywhere', minWidth: 140 }}>{user.email}</TableCell>
                        <TableCell>{c.role}</TableCell>
                        <TableCell>
                          <LastSeen user={user} now={loadedAt} />
                        </TableCell>
                        <TableCell align="center">{c.status}</TableCell>
                        <TableCell align="center">{c.events}</TableCell>
                        <TableCell align="center">
                          <Stack direction="row" spacing={iconActions ? 0.5 : 1} sx={{ justifyContent: 'center', flexWrap: 'nowrap' }}>
                            {c.save}
                            {c.remove}
                          </Stack>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {users.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} align="center" sx={{ py: 6 }}>
                        <Typography color="text.secondary">
                          {search ? `Keine Benutzer zu „${search}“ gefunden.` : 'Keine Benutzer gefunden.'}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              </TableContainer>
              {pagination}
            </>
          )}
        </CardContent>
      </Card>

      {/* Forum Activity Overview */}
      <Button sx={{ mt: 3 }} onClick={() => setShowForumActivity(value => !value)} aria-expanded={showForumActivity}>
        {showForumActivity ? 'Forum-Aktivität ausblenden' : 'Forum-Aktivität anzeigen'}
      </Button>
      {showForumActivity && <ForumActivityOverview key={activityRevision} />}

      {/* Status Dialog */}
      <Dialog
        open={statusDraft !== null}
        onClose={() => setStatusDraft(null)}
        fullWidth
        maxWidth="xs"
        slotProps={{ paper: { sx: { bgcolor: 'background.paper', backgroundImage: 'none', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 2 } } }}
      >
        {statusDraft && (() => {
          const locked = isVorstand && statusDraft.role === 'Admin';
          const update = (fields: Partial<User>) => setStatusDraft(prev => prev && { ...prev, ...fields });
          const row = (label: string, hint: string | null, control: ReactNode) => (
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between', py: 0.5 }}>
              <Box>
                <Typography variant="body2">{label}</Typography>
                {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
              </Box>
              {control}
            </Stack>
          );
          return (
            <>
              <DialogTitle sx={{ fontWeight: 'bold', color: 'primary.main' }}>Status von {statusDraft.userName}</DialogTitle>
              <DialogContent dividers>
                <Stack divider={<Divider flexItem sx={{ borderColor: 'rgba(255,255,255,0.06)' }} />}>
                  {row('Aktiv', 'Inaktive Konten können sich nicht anmelden.', (
                    <Switch
                      checked={!!statusDraft.isActive}
                      onChange={(e) => update({ isActive: e.target.checked, active: e.target.checked })}
                      color="success"
                      disabled={locked}
                      slotProps={{ input: { 'aria-label': 'Aktiv' } }}
                    />
                  ))}
                  {row('Gesperrt', null, (
                    <Switch
                      checked={!!statusDraft.isBlocked}
                      onChange={(e) => update({ isBlocked: e.target.checked })}
                      color="error"
                      disabled={locked}
                      slotProps={{ input: { 'aria-label': 'Gesperrt' } }}
                    />
                  ))}
                  {row(`Beitrag ${new Date().getFullYear()} bezahlt`, null, (
                    <Switch
                      checked={!!statusDraft.hasPaidCurrentYear}
                      onChange={(e) => update({ hasPaidCurrentYear: e.target.checked })}
                      color="primary"
                      disabled={locked}
                      slotProps={{ input: { 'aria-label': 'Beitrag bezahlt' } }}
                    />
                  ))}
                  {row('Kategorie & Thema anlegen', statusDraft.role === 'Besucher' ? 'Nur für Besucher einstellbar.' : 'Ab Frischling immer erlaubt.', (
                    <Switch
                      checked={statusDraft.role === 'Besucher' ? !!statusDraft.canCreateCategory : true}
                      onChange={(e) => update({ canCreateCategory: e.target.checked })}
                      disabled={locked || statusDraft.role !== 'Besucher'}
                      color="warning"
                      slotProps={{ input: { 'aria-label': 'Darf Kategorie und Thema anlegen' } }}
                    />
                  ))}
                </Stack>
              </DialogContent>
              <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
                <Button onClick={() => setStatusDraft(null)} color="inherit">Abbrechen</Button>
                <Button
                  variant="contained"
                  startIcon={savingId === statusDraft.id ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                  onClick={handleStatusSave}
                  disabled={locked || savingId !== null}
                >
                  Speichern
                </Button>
              </DialogActions>
            </>
          );
        })()}
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={confirmOpen}
        onClose={handleDeleteCancel}
        slotProps={{
          paper: {
            sx: {
              bgcolor: 'background.paper',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 2,
              minWidth: { xs: '90%', sm: 450 },
            }
          }
        }}
      >
        <DialogTitle sx={{ fontWeight: 'bold', color: 'error.main' }}>
          Daten löschen / Benutzer entfernen
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: 'text.secondary', mb: 2 }}>
            Wähle aus, welche Daten für den Benutzer{' '}
            <Box component="span" sx={{ fontWeight: 'bold', color: 'text.primary' }}>
              {userToDelete?.userName}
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
                    Löscht alle vom Benutzer erstellten Events sowie seine Event-Teilnahmen.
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
                    Löscht Posts, Antworten und leere Themen. Beiträge mit Antworten anderer Benutzer werden beibehalten (Autor anonymisiert).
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
                    Löscht alle vom Benutzer erstellten Galerieeinträge.
                  </Typography>
                </Box>
              }
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
          <Button onClick={handleDeleteCancel} variant="outlined" color="inherit">
            Abbrechen
          </Button>
          <Button
            onClick={handleDeleteConfirm}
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
    </Container>
  );
}
