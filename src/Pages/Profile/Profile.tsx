import React, { useState, useEffect, useReducer, useCallback, use, type ChangeEvent } from 'react';
import api, { extractErrorMessage, apiUrl } from '../../helper/api';
import { convertTimestamp } from '../../helper/converter';
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../../components/utils/AlertsManager';
import { DateField } from '../../components/utils/DateFields';
import { formatDate } from '../../helper/dateFormat';

const formatIsoToday = () => new Date().toLocaleDateString('sv-SE');
/** yyyy-MM-dd of the registration (epoch ms), the default "Mitglied seit"; '' when unknown. */
const registrationDay = (regDate: number | null | undefined) => (regDate ? new Date(regDate).toLocaleDateString('sv-SE') : '');

// Mui
import Container from '@mui/material/Container';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Avatar from '@mui/material/Avatar';
import Stack from '@mui/material/Stack';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import PersonIcon from '@mui/icons-material/Person';
import EmailIcon from '@mui/icons-material/Email';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import ShieldIcon from '@mui/icons-material/Shield';
import BackButton from '../../components/Navigation/BackButton';
import ProfileActivitySummary from './ProfileActivitySummary';
import ProfileRibbonEditor, { RibbonPreview } from './ProfileRibbonEditor';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import CancelIcon from '@mui/icons-material/Cancel';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import GroupIcon from '@mui/icons-material/Group';
import Switch from '@mui/material/Switch';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import WebhookIcon from '@mui/icons-material/Webhook';

import type { UserWithStats } from '../../types';
import type { ChipProps } from '@mui/material/Chip';

/** GET /user/me?stats=true; members also see whom they mentor. */
interface Profile extends UserWithStats {
  mentorOf?: string[];
  mentorName?: string | null;
}

type NotificationResource = 'EVENT' | 'FORUM' | 'FORUM_REPLY' | 'GALLERY' | 'SIGNUP';
type NotificationChannel = 'email' | 'webhook';

interface NotificationPreferences {
  resources: Record<NotificationResource, Record<NotificationChannel, boolean>>;
  webhook: {
    configured: boolean;
    enabled: boolean;
    urlMasked: string;
    verifiedAt: number | null;
    lastSuccessAt: number | null;
    lastError: string | null;
    failureCount: number;
  };
  /** Only in the answer that created or rotated the webhook. */
  webhookSecret?: string;
}

interface ProfileState {
  profile: Profile | null;
  loading: boolean;
  error: string | null;
}

type ProfileAction =
  | { type: 'FETCH_START' }
  | { type: 'FETCH_SUCCESS'; payload: Profile }
  | { type: 'FETCH_FAILURE'; payload: string }
  | { type: 'UPDATE_PHOTO'; payload: string | null }
  | { type: 'UPDATE_BACKGROUND'; payload: string | null }
  | { type: 'UPDATE_PROFILE_SUCCESS'; payload: Profile };

const roleColors: Record<string, ChipProps['color']> = {
  "Admin": "error",
  "Vorstand": "warning",
  "Mitglied": "primary",
  "Frischling": "secondary",
  "Besucher": "default"
};

const initialProfileState: ProfileState = {
  profile: null,
  loading: true,
  error: null,
};

const emptyNotificationPreferences: NotificationPreferences = {
  resources: {
    EVENT: { email: false, webhook: false },
    FORUM: { email: false, webhook: false },
    FORUM_REPLY: { email: false, webhook: false },
    GALLERY: { email: false, webhook: false },
    SIGNUP: { email: false, webhook: false }
  },
  webhook: { configured: false, enabled: false, urlMasked: '', verifiedAt: null, lastSuccessAt: null, lastError: null, failureCount: 0 }
};

// Fill gaps in a server response with the defaults so a partial or empty payload
// can never leave resources/webhook undefined and crash the switches.
const normalizeNotificationPreferences = (data: Partial<NotificationPreferences> | null | undefined): NotificationPreferences => ({
  ...emptyNotificationPreferences,
  ...data,
  resources: { ...emptyNotificationPreferences.resources, ...(data?.resources || {}) },
  webhook: { ...emptyNotificationPreferences.webhook, ...(data?.webhook || {}) }
});

function profileReducer(state: ProfileState, action: ProfileAction): ProfileState {
  switch (action.type) {
    case 'FETCH_START':
      return {
        ...state,
        loading: true,
        error: null,
      };
    case 'FETCH_SUCCESS':
      return {
        ...state,
        loading: false,
        profile: action.payload,
        error: null,
      };
    case 'FETCH_FAILURE':
      return {
        ...state,
        loading: false,
        error: action.payload,
        profile: null,
      };
    case 'UPDATE_PHOTO':
      return {
        ...state,
        profile: state.profile && { ...state.profile, photoUrl: action.payload }
      };
    case 'UPDATE_BACKGROUND':
      return {
        ...state,
        profile: state.profile && { ...state.profile, backgroundUrl: action.payload }
      };
    case 'UPDATE_PROFILE_SUCCESS':
      return {
        ...state,
        profile: action.payload,
      };
    default:
      return state;
  }
}

export default function Profile() {
  const { auth, reloadSession } = useAuth();
  const alertsManagerRef = use(AlertsContext);
  const [state, dispatch] = useReducer(profileReducer, initialProfileState);
  const { profile, loading, error } = state;

  // Edit Mode state
  const [editMode, setEditMode] = useState(false);
  const [editData, setEditData] = useState({
    phrase: '',
    birthday: '',
    joinedOn: '',
    ribbon: '',
    ribbonColor: '',
    firstName: '',
    lastName: '',
    email: '',
    userName: ''
  });
  const [saving, setSaving] = useState(false);
  // A new e-mail address is only stored after the code sent there has been entered.
  const [emailCode, setEmailCode] = useState('');
  const [confirmingEmail, setConfirmingEmail] = useState(false);
  const [notificationPreferences, setNotificationPreferences] = useState(emptyNotificationPreferences);
  // The switches show and save real settings only once these are loaded.
  const [notificationLoad, setNotificationLoad] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const [notificationSaving, setNotificationSaving] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');

  /** {@code keepEdits}: the form is open, so only the e-mail address (just confirmed or discarded) follows. */
  const fetchProfile = useCallback((silent = false, keepEdits = false) => {
    if (!silent) {
      dispatch({ type: 'FETCH_START' });
    }
    api.get<Profile>('/user/me', { params: { stats: true } })
      .then(response => {
        dispatch({ type: 'FETCH_SUCCESS', payload: response.data });
        setEditData(current => keepEdits ? { ...current, email: response.data.email || '' } : {
          phrase: response.data.phrase || '',
          birthday: response.data.birthday || '',
          // Prefilled with the registration date, which is shown while no join date is set.
          joinedOn: response.data.joinedOn || registrationDay(response.data.regDate),
          ribbon: response.data.ribbon || '',
          ribbonColor: response.data.ribbonColor || '',
          firstName: response.data.firstName || '',
          lastName: response.data.lastName || '',
          email: response.data.email || '',
          userName: response.data.userName || ''
        });
      })
      .catch(err => {
        console.error("Error fetching user profile", err);
        if (!silent) {
          dispatch({ type: 'FETCH_FAILURE', payload: "Fehler beim Laden des Profils. Bitte vergewissere dich, dass du eingeloggt bist." });
        }
      });
  }, []);

  const fetchNotificationPreferences = useCallback(() => {
    setNotificationLoad('loading');
    api.get<NotificationPreferences>('/user/me/notifications')
      .then(res => {
        setNotificationPreferences(normalizeNotificationPreferences(res.data));
        setNotificationLoad('loaded');
      })
      .catch(err => {
        console.error("Error fetching notification preferences", err);
        setNotificationLoad('failed');
      });
  }, []);

  useEffect(() => {
    // Events attended per year come with the profile statistics (eventsAttendedByYear);
    // loading every event with every attendance here cost ~2 MB per profile view.
    fetchProfile();
    fetchNotificationPreferences();
    // Only per account: `auth` also changes with the photo, and loading again would reset the open form.
  }, [auth.userId, fetchProfile, fetchNotificationPreferences]);

  const toggleNotificationChannel = (resource: NotificationResource, channel: NotificationChannel) => {
    setNotificationPreferences(current => ({
      ...current,
      resources: {
        ...current.resources,
        [resource]: { ...current.resources?.[resource], [channel]: !current.resources?.[resource]?.[channel] }
      }
    }));
  };

  const saveNotificationPreferences = () => {
    setNotificationSaving(true);
    api.put<NotificationPreferences>('/user/me/notifications', {
      resources: notificationPreferences.resources,
      webhookUrl: webhookUrl.trim() || null
    }).then(res => {
      setNotificationPreferences(normalizeNotificationPreferences(res.data));
      setWebhookUrl('');
      if (res.data.webhookSecret) setWebhookSecret(res.data.webhookSecret);
      alertsManagerRef.current?.showAlert('success', 'Benachrichtigungseinstellungen gespeichert.');
    }).catch(err => {
      alertsManagerRef.current?.showAlert('error', extractErrorMessage(err));
    }).finally(() => setNotificationSaving(false));
  };

  const testWebhook = () => {
    api.post('/user/me/notifications/webhook/test')
      .then(() => {
        alertsManagerRef.current?.showAlert('success', 'Webhook erfolgreich getestet.');
        return api.get<NotificationPreferences>('/user/me/notifications');
      })
      // Only the webhook state: switches changed but not saved yet stay as they are.
      .then(res => res && setNotificationPreferences(current => ({ ...current, webhook: normalizeNotificationPreferences(res.data).webhook })))
      .catch(err => alertsManagerRef.current?.showAlert('error', extractErrorMessage(err)));
  };

  const rotateWebhookSecret = () => {
    api.post<{ webhookSecret: string }>('/user/me/notifications/webhook/rotate-secret')
      .then(res => {
        setWebhookSecret(res.data.webhookSecret);
        alertsManagerRef.current?.showAlert('success', 'Webhook-Secret erneuert.');
      })
      .catch(err => alertsManagerRef.current?.showAlert('error', extractErrorMessage(err)));
  };

  const removeWebhook = () => {
    api.delete('/user/me/notifications/webhook').then(() => {
      setNotificationPreferences(current => ({
        ...current,
        resources: Object.fromEntries(Object.entries(current.resources).map(([key, value]) => [key, { ...value, webhook: false }])) as NotificationPreferences['resources'],
        webhook: emptyNotificationPreferences.webhook
      }));
      setWebhookSecret('');
      setWebhookUrl('');
      alertsManagerRef.current?.showAlert('success', 'Webhook entfernt.');
    }).catch(err => alertsManagerRef.current?.showAlert('error', extractErrorMessage(err)));
  };

  const acknowledgeNews = () => {
    api.post('/user/me/notifications/acknowledge')
      .then(() => alertsManagerRef.current?.showAlert('success', 'Neuigkeiten als gelesen markiert.'))
      .catch(err => alertsManagerRef.current?.showAlert('error', extractErrorMessage(err)));
  };

  const handleAvatarChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Enforce 2MB size limit in frontend
    if (file.size > 2 * 1024 * 1024) {
      alertsManagerRef.current?.showAlert('error', 'Das Bild darf maximal 2MB groß sein.');
      return;
    }

    if (!file.type.startsWith('image/')) {
      alertsManagerRef.current?.showAlert('error', 'Bitte wähle eine gültige Bilddatei aus.');
      return;
    }

    // Compression and Resize using Canvas in frontend
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 400;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          const ratio = maxDim / Math.max(width, height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, width, height);

        // Convert canvas image to Blob with quality reduction
        canvas.toBlob((blob) => {
          if (!blob) return;

          const uploadFormData = new FormData();
          uploadFormData.append('file', blob, 'avatar.jpg');

          api.post<{ photoUrl: string }>('/user/me/photo', uploadFormData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          })
            .then(res => {
              dispatch({ type: 'UPDATE_PHOTO', payload: res.data.photoUrl });
              reloadSession(); // navbar avatar
              alertsManagerRef.current?.showAlert('success', 'Profilbild erfolgreich aktualisiert.');
            })
            .catch(err => {
              console.error("Error uploading avatar", err);
              alertsManagerRef.current?.showAlert('error', 'Fehler beim Hochladen des Profilbilds.');
            });
        }, 'image/jpeg', 0.85); // Compress to JPEG with 85% quality
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleBackgroundChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alertsManagerRef.current?.showAlert('error', 'Das Hintergrundbild darf maximal 5MB groß sein.');
      return;
    }

    if (!file.type.startsWith('image/')) {
      alertsManagerRef.current?.showAlert('error', 'Bitte wähle eine gültige Bilddatei aus.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1200;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          const ratio = maxDim / Math.max(width, height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob((blob) => {
          if (!blob) return;

          const uploadFormData = new FormData();
          uploadFormData.append('file', blob, 'background.jpg');

          api.post<{ backgroundUrl: string }>('/user/me/background', uploadFormData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          })
            .then(res => {
              dispatch({ type: 'UPDATE_BACKGROUND', payload: res.data.backgroundUrl });
              alertsManagerRef.current?.showAlert('success', 'Hintergrundbild erfolgreich aktualisiert.');
            })
            .catch(err => {
              console.error("Error uploading background", err);
              alertsManagerRef.current?.showAlert('error', 'Fehler beim Hochladen des Hintergrundbilds.');
            });
        }, 'image/jpeg', 0.85);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveBackground = () => {
    api.delete('/user/me/background')
      .then(() => {
        dispatch({ type: 'UPDATE_BACKGROUND', payload: null });
        alertsManagerRef.current?.showAlert('success', 'Hintergrundbild entfernt.');
      })
      .catch(err => {
        console.error("Error removing background", err);
        alertsManagerRef.current?.showAlert('error', 'Fehler beim Entfernen des Hintergrundbilds.');
      });
  };

  const handleRemovePhoto = () => {
    api.delete('/user/me/photo')
      .then(() => {
        dispatch({ type: 'UPDATE_PHOTO', payload: null });
        reloadSession(); // navbar avatar
        alertsManagerRef.current?.showAlert('success', 'Profilbild entfernt.');
      })
      .catch(err => {
        console.error("Error removing photo", err);
        alertsManagerRef.current?.showAlert('error', 'Fehler beim Entfernen des Profilbilds.');
      });
  };

  const handleEditChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setEditData({ ...editData, [e.target.name]: e.target.value });
  };

  const handleSaveProfile = () => {
    setSaving(true);
    const cleanedData = {
      ...editData,
      birthday: editData.birthday || null,
      // The prefilled registration date stays "not set", so the profile keeps following it.
      joinedOn: editData.joinedOn && !(!profile?.joinedOn && editData.joinedOn === registrationDay(profile?.regDate))
        ? editData.joinedOn : null,
      ribbon: editData.ribbon.trim() || null,
      ribbonColor: editData.ribbonColor || null,
      phrase: editData.phrase || null
    };
    api.post<Profile>('/user/me/profile', cleanedData)
      .then(res => {
        dispatch({ type: 'UPDATE_PROFILE_SUCCESS', payload: res.data });
        if (res.data.userName && auth?.user !== res.data.userName) {
          reloadSession();
        }
        setEditMode(false);
        fetchProfile(true);
        if (res.data.pendingEmail && res.data.pendingEmail !== profile?.pendingEmail) {
          setEmailCode('');
          alertsManagerRef.current?.showAlert('info',
            `Profil gespeichert. Wir haben einen Bestätigungscode an ${res.data.pendingEmail} gesendet; die neue Adresse gilt erst nach der Bestätigung.`);
        } else {
          alertsManagerRef.current?.showAlert('success', 'Profil erfolgreich gespeichert.');
        }
      })
      .catch(err => {
        console.error("Error updating profile", err);
        alertsManagerRef.current?.showAlert('error', extractErrorMessage(err) || 'Profilaktualisierung fehlgeschlagen.');
      })
      .finally(() => {
        setSaving(false);
      });
  };

  const handleConfirmEmail = () => {
    setConfirmingEmail(true);
    api.post('/user/me/email/confirm', { code: emailCode.trim() })
      .then(() => {
        setEmailCode('');
        fetchProfile(true, editMode);
        alertsManagerRef.current?.showAlert('success', 'Neue E-Mail-Adresse bestätigt.');
      })
      .catch(err => {
        fetchProfile(true, editMode);
        alertsManagerRef.current?.showAlert('error', extractErrorMessage(err) || 'Bestätigung fehlgeschlagen.');
      })
      .finally(() => setConfirmingEmail(false));
  };

  const handleCancelEmailChange = () => {
    api.delete('/user/me/email/pending')
      .then(() => {
        setEmailCode('');
        fetchProfile(true, editMode);
        alertsManagerRef.current?.showAlert('info', 'Änderung der E-Mail-Adresse verworfen.');
      })
      .catch(err => alertsManagerRef.current?.showAlert('error', extractErrorMessage(err) || 'Fehler beim Verwerfen.'));
  };

  if (loading) {
    return (
      <Container sx={{ display: 'flex', justifyContent: 'center', py: 12 }}>
        <CircularProgress color="primary" />
      </Container>
    );
  }

  if (error || !profile) {
    return (
      <Container maxWidth="sm" sx={{ py: 8, textAlign: 'center' }}>
        <Typography variant="h5" color="error" gutterBottom>
          {error || "Profil konnte nicht geladen werden"}
        </Typography>
        <BackButton sx={{ mt: 3 }} variant="outlined" fallbackPath="/" />
      </Container>
    );
  }

  const initial = profile.userName ? profile.userName[0].toUpperCase() : 'U';
  const avatarUrl = apiUrl(profile.photoUrl);
  const backgroundUrl = apiUrl(profile.backgroundUrl);

  return (
    <Container maxWidth="md" sx={{ mt: 5, mb: 8, px: { xs: 2, md: 3 } }}>
      <BackButton
        sx={{ mb: 4 }}
        variant="text"
        fallbackPath="/"
      />

      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 4 }}>
        <Typography variant="h4" component="h1" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
          Mein Profil
        </Typography>
        {!editMode ? (
          <Button startIcon={<EditIcon />} variant="outlined" onClick={() => setEditMode(true)}>
            Bearbeiten
          </Button>
        ) : (
          <Stack direction="row" spacing={1.5}>
            <Button
              startIcon={<SaveIcon />}
              variant="contained"
              color="primary"
              onClick={handleSaveProfile}
              disabled={saving}
            >
              Speichern
            </Button>
            <Button
              startIcon={<CancelIcon />}
              variant="text"
              color="inherit"
              onClick={() => {
                setEditMode(false);
                setEditData({
                  phrase: profile.phrase || '',
                  birthday: profile.birthday || '',
                  joinedOn: profile.joinedOn || registrationDay(profile.regDate),
                  ribbon: profile.ribbon || '',
                  ribbonColor: profile.ribbonColor || '',
                  firstName: profile.firstName || '',
                  lastName: profile.lastName || '',
                  email: profile.email || '',
                  userName: profile.userName || ''
                });
              }}
              disabled={saving}
            >
              Abbrechen
            </Button>
          </Stack>
        )}
      </Stack>

      <Grid container spacing={4}>
        {/* Profile Card Left */}
        <Grid size={{ xs: 12, md: 4 }}>
          <Stack spacing={4}>
            <Card sx={{
              border: '1px solid rgba(255, 255, 255, 0.08)',
              textAlign: 'center',
              py: 4,
              position: 'relative',
              overflow: 'hidden',
            }}>
              {/* Background image */}
              {backgroundUrl && (
                <Box
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '100%',
                    backgroundImage: `url(${backgroundUrl})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    opacity: 0.15,
                    zIndex: 0,
                  }}
                />
              )}
              <CardContent sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative', zIndex: 1 }}>
                <Avatar
                  src={avatarUrl}
                  sx={{
                    width: 100,
                    height: 100,
                    fontSize: '2.5rem',
                    fontWeight: 'bold',
                    bgcolor: 'primary.main',
                    color: 'primary.contrastText',
                    mb: 2,
                    boxShadow: '0 0 20px rgba(255, 152, 0, 0.25)',
                    border: '2px solid rgba(255, 152, 0, 0.3)'
                  }}
                >
                  {initial}
                </Avatar>
                <Typography variant="h5" sx={{ fontWeight: 'bold', mb: 1 }}>
                  {profile.userName}
                </Typography>
                <Chip
                  label={profile.role}
                  color={roleColors[profile.role ?? ''] || "default"}
                  size="small"
                  sx={{ fontWeight: 'bold', px: 1, mb: 3 }}
                />

                <Stack spacing={1} sx={{ width: '100%', px: 2 }}>
                  <input
                    type="file"
                    accept="image/*"
                    id="avatar-upload"
                    style={{ display: 'none' }}
                    onChange={handleAvatarChange}
                  />
                  <label htmlFor="avatar-upload">
                    <Button component="span" variant="outlined" size="small" fullWidth>
                      Profilbild ändern
                    </Button>
                  </label>

                  {profile.photoUrl && (
                    <Button
                      variant="text"
                      size="small"
                      color="error"
                      fullWidth
                      onClick={handleRemovePhoto}
                    >
                      Profilbild entfernen
                    </Button>
                  )}

                  <input
                    type="file"
                    accept="image/*"
                    id="background-upload"
                    style={{ display: 'none' }}
                    onChange={handleBackgroundChange}
                  />
                  <label htmlFor="background-upload">
                    <Button component="span" variant="outlined" size="small" fullWidth>
                      Hintergrund ändern
                    </Button>
                  </label>

                  {profile.backgroundUrl && (
                    <Button
                      variant="text"
                      size="small"
                      color="error"
                      fullWidth
                      onClick={handleRemoveBackground}
                    >
                      Hintergrund entfernen
                    </Button>
                  )}
                </Stack>
              </CardContent>
            </Card>
            <ProfileActivitySummary profile={profile} />
          </Stack>
        </Grid>

        {/* Profile Details Right */}
        <Grid size={{ xs: 12, md: 8 }}>
          <Card sx={{ border: '1px solid rgba(255, 255, 255, 0.08)', height: '100%' }}>
            {/* Less padding on phones, so filled date fields (value, clear and calendar button) fit */}
            <CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
              <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 3 }}>
                Benutzerinformationen
              </Typography>
              <Stack spacing={3}>
                <Box>
                  <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                    <PersonIcon color="action" />
                    <Box sx={{ width: '100%', minWidth: 0 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Benutzername
                      </Typography>
                      {!editMode ? (
                        <Typography variant="body1" sx={{ fontWeight: 'medium' }}>
                          {profile.userName}
                        </Typography>
                      ) : (
                        <TextField
                          name="userName"
                          label="Benutzername"
                          size="small"
                          fullWidth
                          value={editData.userName}
                          onChange={handleEditChange}
                          sx={{ mt: 1 }}
                        />
                      )}
                    </Box>
                  </Stack>
                </Box>
                <Divider />
                <Box>
                  <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                    <PersonIcon color="action" />
                    <Box sx={{ width: '100%', minWidth: 0 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Vollständiger Name
                      </Typography>
                      {!editMode ? (
                        <Typography variant="body1" sx={{ fontWeight: 'medium' }}>
                          {profile.firstName} {profile.lastName}
                        </Typography>
                      ) : (
                        <Stack direction="row" spacing={2} sx={{ mt: 1 }}>
                          <TextField
                            name="firstName"
                            label="Vorname"
                            size="small"
                            fullWidth
                            value={editData.firstName}
                            onChange={handleEditChange}
                          />
                          <TextField
                            name="lastName"
                            label="Nachname"
                            size="small"
                            fullWidth
                            value={editData.lastName}
                            onChange={handleEditChange}
                          />
                        </Stack>
                      )}
                    </Box>
                  </Stack>
                </Box>
                <Divider />
                <Box>
                  <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                    <EmailIcon color="action" />
                    <Box sx={{ width: '100%', minWidth: 0 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        E-Mail-Adresse
                      </Typography>
                      {!editMode ? (
                        <Typography variant="body1" sx={{ fontWeight: 'medium' }}>
                          {profile.email}
                        </Typography>
                      ) : (
                        <TextField
                          name="email"
                          label="E-Mail"
                          type="email"
                          size="small"
                          fullWidth
                          value={editData.email}
                          onChange={handleEditChange}
                          helperText="Eine neue Adresse wird erst nach Eingabe des Codes übernommen, den wir an sie senden."
                          sx={{ mt: 1 }}
                        />
                      )}
                      {profile.pendingEmail && (
                        <Box sx={{ mt: 1.5, p: 1.5, borderRadius: 1, border: '1px dashed', borderColor: 'warning.main' }}>
                          <Typography variant="body2" sx={{ mb: 1 }}>
                            Neue Adresse <strong>{profile.pendingEmail}</strong> wartet auf Bestätigung.
                            Gib den Code aus der E-Mail an diese Adresse ein (30 Minuten gültig).
                          </Typography>
                          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
                            <TextField
                              label="Bestätigungscode"
                              size="small"
                              value={emailCode}
                              onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'one-time-code' } }}
                            />
                            <Button
                              variant="contained"
                              size="small"
                              onClick={handleConfirmEmail}
                              disabled={confirmingEmail || emailCode.length !== 6}
                            >
                              Bestätigen
                            </Button>
                            <Button variant="text" size="small" color="inherit" onClick={handleCancelEmailChange}>
                              Verwerfen
                            </Button>
                          </Stack>
                        </Box>
                      )}
                    </Box>
                  </Stack>
                </Box>
                <Divider />
                {/* Birthday */}
                <Box>
                  <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                    <CalendarMonthIcon color="action" />
                    <Box sx={{ width: '100%', minWidth: 0 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Geburtsdatum
                      </Typography>
                      {!editMode ? (
                        <Typography variant="body1" sx={{ fontWeight: 'medium' }}>
                          {profile.birthday ? formatDate(profile.birthday) : 'Nicht hinterlegt'}
                        </Typography>
                      ) : (
                        <DateField
                          name="birthday"
                          fullWidth
                          size="small"
                          value={editData.birthday}
                          onChange={value => setEditData(data => ({ ...data, birthday: value }))}
                          max={formatIsoToday()}
                          sx={{ mt: 1 }}
                        />
                      )}
                    </Box>
                  </Stack>
                </Box>
                <Divider />
                <Box>
                  <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                    <CalendarMonthIcon color="action" />
                    <Box sx={{ width: '100%', minWidth: 0 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Mitglied seit
                      </Typography>
                      {!editMode ? (
                        <Typography variant="body1" sx={{ fontWeight: 'medium' }}>
                          {profile.joinedOn ? formatDate(profile.joinedOn) : convertTimestamp(profile.regDate, true)}
                        </Typography>
                      ) : (
                        <DateField
                          name="joinedOn"
                          fullWidth
                          size="small"
                          value={editData.joinedOn}
                          onChange={value => setEditData(data => ({ ...data, joinedOn: value }))}
                          max={formatIsoToday()}
                          helperText={`Vorbelegt mit dem Registrierungsdatum (${convertTimestamp(profile.regDate, true)}); leeren setzt darauf zurück`}
                          sx={{ mt: 1 }}
                        />
                      )}
                    </Box>
                  </Stack>
                </Box>
                <Divider />
                <Box>
                  <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                    <ShieldIcon color="action" />
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Kontostatus
                      </Typography>
                      <Typography variant="body1" sx={{ fontWeight: 'medium', color: (profile.isActive !== undefined ? profile.isActive : profile.active) ? 'success.main' : 'error.main' }}>
                        {(profile.isActive !== undefined ? profile.isActive : profile.active) ? 'Aktiv' : 'Inaktiv'}
                      </Typography>
                    </Box>
                  </Stack>
                </Box>
                <Divider />
                <Box>
                  <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                    <WorkspacePremiumIcon color="action" />
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Mitgliedsbeitrag {new Date().getFullYear()}
                      </Typography>
                      {!profile.hasPaidCurrentYear && profile.feeDueCurrentYear === false ? (
                        <>
                          <Typography variant="body1" sx={{ fontWeight: 'medium', color: 'text.secondary' }}>
                            Nicht fällig
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {profile.role === 'Frischling' || profile.role === 'Besucher' || !profile.memberSince
                              ? 'Frischlinge zahlen keinen Beitrag.'
                              : `Beitragsfrei im Aufnahmejahr, fällig ab ${Number(profile.memberSince.slice(0, 4)) + 1}.`}
                          </Typography>
                        </>
                      ) : (
                        <Typography variant="body1" sx={{ fontWeight: 'medium', color: profile.hasPaidCurrentYear ? 'success.main' : 'error.main' }}>
                          {profile.hasPaidCurrentYear ? 'Bezahlt' : 'Nicht bezahlt'}
                        </Typography>
                      )}
                      {profile.paidYears && profile.paidYears.length > 0 && (
                        <Stack spacing={0.3} sx={{ mt: 0.8 }}>
                          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block', fontSize: '0.72rem' }}>
                            Bezahlte Jahre:
                          </Typography>
                          {profile.paidYears.sort((a, b) => b - a).map(y => (
                            <Chip
                              key={y}
                              label={y}
                              size="small"
                              color="success"
                              variant="outlined"
                              sx={{ fontSize: '0.7rem', height: 20, mr: 0.5, mb: 0.5 }}
                            />
                          ))}
                        </Stack>
                      )}
                    </Box>
                  </Stack>
                </Box>
                <Divider />
                {/* Phrase (Motto) */}
                <Box>
                  <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                    <AutoAwesomeIcon color="action" />
                    <Box sx={{ width: '100%', minWidth: 0 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Motto / Spruch
                      </Typography>
                      {!editMode ? (
                        <Typography variant="body1" sx={{ fontWeight: 'medium', fontStyle: 'italic' }}>
                          {profile.phrase ? `"${profile.phrase}"` : 'Kein Motto gesetzt'}
                        </Typography>
                      ) : (
                        <TextField
                          name="phrase"
                          fullWidth
                          size="small"
                          variant="outlined"
                          value={editData.phrase}
                          slotProps={{ htmlInput: { maxLength: 255 } }}
                          onChange={handleEditChange}
                          sx={{ mt: 1 }}
                        />
                      )}
                    </Box>
                  </Stack>
                </Box>

                {/* Display Ribbon, Mentor and Mentees */}
                {(profile.mentorName || (profile.mentorOf && profile.mentorOf.length > 0) || (profile.visitedOps ?? 0) > 0) && (
                  <>
                    <Divider />
                    <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mt: 2 }}>
                      Airsoft-Zusatzdaten
                    </Typography>

                    {profile.mentorName && (
                      <Box>
                        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                          <PersonIcon color="action" />
                          <Box>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              Dein Mentor
                            </Typography>
                            <Typography variant="body1" sx={{ fontWeight: 'medium' }}>
                              {profile.mentorName}
                            </Typography>
                          </Box>
                        </Stack>
                      </Box>
                    )}

                    {profile.mentorOf && profile.mentorOf.length > 0 && (
                      <Box>
                        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                          <GroupIcon color="action" />
                          <Box>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              Mentoring (Frischlinge)
                            </Typography>
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, mt: 0.5 }}>
                              {profile.mentorOf.map((fName) => (
                                <Chip key={fName} label={fName} size="small" variant="outlined" />
                              ))}
                            </Box>
                          </Box>
                        </Stack>
                      </Box>
                    )}

                    {(profile.visitedOps ?? 0) > 0 && (
                      <Box>
                        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                          <WorkspacePremiumIcon color="action" />
                          <Box>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                              Besuchte Operations (Ops)
                            </Typography>
                            <Typography variant="body1" sx={{ fontWeight: 'medium' }}>
                              {profile.visitedOps} Einsätze
                            </Typography>
                          </Box>
                        </Stack>
                      </Box>
                    )}
                  </>
                )}

                <Divider />

                {/* Banner on the team card */}
                <Box>
                  <Stack direction="row" spacing={2} sx={{ alignItems: editMode ? 'flex-start' : 'center' }}>
                    <BookmarkIcon color="action" sx={editMode ? { mt: 0.5 } : undefined} />
                    <Box sx={{ width: '100%', minWidth: 0 }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Banner auf der Team-Seite
                      </Typography>
                      {!editMode ? (
                        <RibbonPreview
                          text={profile.ribbon || ''}
                          color={profile.ribbonColor ?? null}
                          placeholder={profile.role === 'Admin' ? 'Admin' : undefined}
                        />
                      ) : (
                        <ProfileRibbonEditor
                          text={editData.ribbon}
                          color={editData.ribbonColor}
                          placeholder={profile.role === 'Admin' ? 'Admin' : undefined}
                          onChange={(value) => setEditData(data => ({
                            ...data,
                            ...(value.text !== undefined ? { ribbon: value.text } : {}),
                            ...(value.color !== undefined ? { ribbonColor: value.color } : {}),
                          }))}
                        />
                      )}
                    </Box>
                  </Stack>
                </Box>
              </Stack>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card sx={{ mt: 4, border: '1px solid rgba(255, 255, 255, 0.08)' }}>
        <CardContent sx={{ p: 4 }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 1 }}>
            <NotificationsActiveIcon color="action" />
            <Typography variant="h6" sx={{ fontWeight: 'bold' }}>Benachrichtigungen</Typography>
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            E-Mails zu Events und anderen Neuigkeiten werden morgens ab 06:00 Uhr gesendet. Webhooks werden immer direkt gesendet.
          </Typography>

          {notificationLoad === 'failed' && (
            <Alert severity="error" sx={{ mb: 3 }} action={<Button color="inherit" size="small" onClick={fetchNotificationPreferences}>Erneut laden</Button>}>
              Deine Einstellungen konnten nicht geladen werden. Damit nichts überschrieben wird, kannst du sie gerade nicht ändern.
            </Alert>
          )}

          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(110px, 1fr) auto auto', gap: 1, alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary">Bereich</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>E-Mail</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>Webhook</Typography>
            {([
              ['EVENT', 'Events'],
              ['FORUM', 'Forum (neue Beiträge)'],
              ['FORUM_REPLY', 'Antworten & Erwähnungen'],
              ['GALLERY', 'Galerie'],
              ...(['Admin', 'Vorstand'].includes(profile?.role ?? '') ? [['SIGNUP', 'Neue Registrierungen']] : [])
            ] as Array<[NotificationResource, string]>).map(([resource, label]) => (
              <React.Fragment key={resource}>
                <Typography>{label}</Typography>
                <Switch checked={notificationPreferences.resources?.[resource]?.email || false} disabled={notificationLoad !== 'loaded'} onChange={() => toggleNotificationChannel(resource, 'email')} slotProps={{ input: { 'aria-label': `${label} per E-Mail` } }} />
                <Switch checked={notificationPreferences.resources?.[resource]?.webhook || false} disabled={notificationLoad !== 'loaded'} onChange={() => toggleNotificationChannel(resource, 'webhook')} slotProps={{ input: { 'aria-label': `${label} per Webhook` } }} />
              </React.Fragment>
            ))}
          </Box>

          {Object.values(notificationPreferences.resources || {}).some(value => value.webhook) && (
            <Box sx={{ mt: 3, p: 2.5, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2 }}>
                <WebhookIcon color="action" />
                <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>Persönlicher Webhook</Typography>
              </Stack>
              <TextField
                fullWidth
                size="small"
                label={notificationPreferences.webhook?.configured ? 'Neue URL eingeben, um die vorhandene zu ersetzen' : 'Webhook-URL'}
                placeholder={notificationPreferences.webhook?.urlMasked || 'https://example.org/webhook'}
                value={webhookUrl}
                onChange={event => setWebhookUrl(event.target.value)}
              />
              {webhookSecret && (
                <TextField fullWidth size="small" sx={{ mt: 2 }} label="Webhook-Secret (wird nur einmal angezeigt)" value={webhookSecret} data-o2-privacy="hidden" slotProps={{ input: { readOnly: true } }} />
              )}
              {notificationPreferences.webhook?.configured && (
                <Stack spacing={1} sx={{ mt: 2 }}>
                  <Typography variant="caption" color={notificationPreferences.webhook.verifiedAt ? 'success.main' : 'warning.main'}>
                    {notificationPreferences.webhook.verifiedAt ? 'Webhook verifiziert' : 'Webhook noch nicht erfolgreich getestet'}
                  </Typography>
                  {notificationPreferences.webhook.lastError && <Typography variant="caption" color="error">Letzter Fehler: {notificationPreferences.webhook.lastError}</Typography>}
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                    <Button size="small" variant="outlined" onClick={testWebhook}>Webhook testen</Button>
                    <Button size="small" variant="outlined" onClick={rotateWebhookSecret}>Secret erneuern</Button>
                    <Button size="small" color="error" onClick={removeWebhook}>Webhook entfernen</Button>
                  </Stack>
                </Stack>
              )}
            </Box>
          )}

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 3 }}>
            <Button variant="contained" onClick={saveNotificationPreferences} disabled={notificationSaving || notificationLoad !== 'loaded'}>
              Einstellungen speichern
            </Button>
            <Button variant="text" onClick={acknowledgeNews}>Neuigkeiten als gelesen markieren</Button>
          </Stack>
        </CardContent>
      </Card>
    </Container>
  );
}
