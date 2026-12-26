import { useState, useEffect, useCallback, use, type ChangeEvent } from 'react';
import api, { extractErrorMessage } from '../../helper/api';
import { convertTimestamp, isModerator } from '../../helper/converter';
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../../components/utils/AlertsManager';
import { DateField } from '../../components/utils/DateFields';
import { formatDate, todayIso } from '../../helper/dateFormat';
import Container from '@mui/material/Container';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import PersonIcon from '@mui/icons-material/Person';
import EmailIcon from '@mui/icons-material/Email';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import BackButton from '../../components/Navigation/BackButton';
import ProfileActivitySummary from './ProfileActivitySummary';
import ProfileRibbonEditor, { RibbonPreview } from './ProfileRibbonEditor';
import BookmarkIcon from '@mui/icons-material/Bookmark';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import CancelIcon from '@mui/icons-material/Cancel';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import type { UserWithStats } from '../../types';
import NotificationSettingsCard from './NotificationSettingsCard';
import ProfilePictureCard from './ProfilePictureCard';
import { registrationDay, toEditData } from '../../helper/profileForm';

export default function Profile() {
  const { auth, reloadSession } = useAuth();
  const alertsManagerRef = use(AlertsContext);
  const [profile, setProfile] = useState<UserWithStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit Mode state
  const [editMode, setEditMode] = useState(false);
  const [editData, setEditData] = useState(() => toEditData({}));
  const [saving, setSaving] = useState(false);
  // A new e-mail address is only stored after the code sent there has been entered.
  const [emailCode, setEmailCode] = useState('');
  const [confirmingEmail, setConfirmingEmail] = useState(false);
  /** {@code keepEdits}: the form is open, so only the e-mail address (just confirmed or discarded) follows. */
  const fetchProfile = useCallback((silent = false, keepEdits = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    api.get<UserWithStats>('/user/me', { params: { stats: true } })
      .then(response => {
        setProfile(response.data);
        setLoading(false);
        setError(null);
        setEditData(current => keepEdits ? { ...current, email: response.data.email || '' } : toEditData(response.data));
      })
      .catch(err => {
        console.error("Error fetching user profile", err);
        if (!silent) {
          setProfile(null);
          setLoading(false);
          setError("Fehler beim Laden des Profils. Bitte vergewissere dich, dass du eingeloggt bist.");
        }
      });
  }, []);

  useEffect(() => {
    // Events attended per year come with the profile statistics (eventsAttendedByYear);
    // loading every event with every attendance here cost ~2 MB per profile view.
    fetchProfile();
    // Only per account: `auth` also changes with the photo, and loading again would reset the open form.
  }, [auth.userId, fetchProfile]);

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
    api.post<UserWithStats>('/user/me/profile', cleanedData)
      .then(res => {
        // The answer has no statistics; keep them until the reload below.
        setProfile(current => current && { ...current, ...res.data });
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
                setEditData(toEditData(profile));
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
            <ProfilePictureCard
              profile={profile}
              onPhotoChange={photoUrl => setProfile(current => current && { ...current, photoUrl })}
              onBackgroundChange={backgroundUrl => setProfile(current => current && { ...current, backgroundUrl })}
            />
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
                          max={todayIso()}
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
                          max={todayIso()}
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
                          {[...profile.paidYears].sort((a, b) => b - a).map(y => (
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

      <NotificationSettingsCard showSignup={isModerator(profile.role)} />
    </Container>
  );
}
