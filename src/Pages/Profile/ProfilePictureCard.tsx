import { use, type ChangeEvent } from 'react';
import api, { apiUrl } from '../../helper/api';
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../../components/utils/AlertsManager';
import { resizeToJpeg } from '../../helper/image';
import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Avatar from '@mui/material/Avatar';
import Stack from '@mui/material/Stack';
import Chip from '@mui/material/Chip';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import type { ChipProps } from '@mui/material/Chip';
import type { User } from '../../types';

const roleColors: Record<string, ChipProps['color']> = {
  "Admin": "error",
  "Vorstand": "warning",
  "Mitglied": "primary",
  "Frischling": "secondary",
  "Besucher": "default"
};

interface ProfilePictureCardProps {
  profile: User;
  onPhotoChange: (photoUrl: string | null) => void;
  onBackgroundChange: (backgroundUrl: string | null) => void;
}

/** Avatar, name and role, with the upload and removal of profile and background picture. */
export default function ProfilePictureCard({ profile, onPhotoChange, onBackgroundChange }: ProfilePictureCardProps) {
  const { reloadSession } = useAuth();
  const alertsManagerRef = use(AlertsContext);

  /** The picked file of an input as an upload of at most maxEdge pixels; null when there is none. */
  const pickedPicture = async (input: HTMLInputElement, maxEdge: number, name: string) => {
    const file = input.files?.[0];
    // So that picking the same file again fires onChange.
    input.value = '';
    if (!file) return null;
    const blob = file.type.startsWith('image/') ? await resizeToJpeg(file, maxEdge, 0.85) : null;
    if (!blob) {
      alertsManagerRef.current?.showAlert('error', 'Bitte wähle eine gültige Bilddatei aus.');
      return null;
    }
    const form = new FormData();
    form.append('file', blob, name);
    return form;
  };

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const form = await pickedPicture(e.target, 400, 'avatar.jpg');
    if (!form) return;
    api.post<{ photoUrl: string }>('/user/me/photo', form, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then(res => {
        onPhotoChange(res.data.photoUrl);
        reloadSession(); // navbar avatar
        alertsManagerRef.current?.showAlert('success', 'Profilbild erfolgreich aktualisiert.');
      })
      .catch(err => {
        console.error("Error uploading avatar", err);
        alertsManagerRef.current?.showAlert('error', 'Fehler beim Hochladen des Profilbilds.');
      });
  };

  const handleBackgroundChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const form = await pickedPicture(e.target, 1200, 'background.jpg');
    if (!form) return;
    api.post<{ backgroundUrl: string }>('/user/me/background', form, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then(res => {
        onBackgroundChange(res.data.backgroundUrl);
        alertsManagerRef.current?.showAlert('success', 'Hintergrundbild erfolgreich aktualisiert.');
      })
      .catch(err => {
        console.error("Error uploading background", err);
        alertsManagerRef.current?.showAlert('error', 'Fehler beim Hochladen des Hintergrundbilds.');
      });
  };

  const handleRemoveBackground = () => {
    api.delete('/user/me/background')
      .then(() => {
        onBackgroundChange(null);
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
        onPhotoChange(null);
        reloadSession(); // navbar avatar
        alertsManagerRef.current?.showAlert('success', 'Profilbild entfernt.');
      })
      .catch(err => {
        console.error("Error removing photo", err);
        alertsManagerRef.current?.showAlert('error', 'Fehler beim Entfernen des Profilbilds.');
      });
  };

  const initial = profile.userName ? profile.userName[0].toUpperCase() : 'U';
  const avatarUrl = apiUrl(profile.photoUrl);
  const backgroundUrl = apiUrl(profile.backgroundUrl);

  return (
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
  );
}
