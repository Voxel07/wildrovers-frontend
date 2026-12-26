import React, { useState, useEffect, useCallback, use } from 'react';
import api, { extractErrorMessage } from '../../helper/api';
import useAuth from '../../context/useAuth';
import { AlertsContext } from '../../components/utils/AlertsManager';
import Typography from '@mui/material/Typography';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import Switch from '@mui/material/Switch';
import NotificationsActiveIcon from '@mui/icons-material/NotificationsActive';
import WebhookIcon from '@mui/icons-material/Webhook';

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

/** Which news reach the user by e-mail or webhook; {@code showSignup} adds the board's sign-up news. */
export default function NotificationSettingsCard({ showSignup }: { showSignup: boolean }) {
  const { auth } = useAuth();
  const alertsManagerRef = use(AlertsContext);
  const [notificationPreferences, setNotificationPreferences] = useState(emptyNotificationPreferences);
  // The switches show and save real settings only once these are loaded.
  const [notificationLoad, setNotificationLoad] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const [notificationSaving, setNotificationSaving] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');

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
    fetchNotificationPreferences();
  }, [auth.userId, fetchNotificationPreferences]);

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

  return (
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
            ...(showSignup ? [['SIGNUP', 'Neue Registrierungen']] : [])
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
  );
}
