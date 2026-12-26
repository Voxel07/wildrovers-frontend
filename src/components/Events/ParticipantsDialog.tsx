import { useState, useEffect, use } from 'react';
import { AlertsContext } from '../utils/AlertsManager';
import api, { extractErrorMessage } from '../../helper/api';
import type { AttendanceStatus, User, WrEvent } from '../../types';
import { Box, Typography, Button, Dialog, DialogTitle, DialogContent, DialogActions, Stack } from '@mui/material';
import { ATTENDANCE_OPTIONS } from '../../helper/events';

interface ParticipantsDialogProps {
  /** null once closed; what was loaded stays visible while the dialog fades out. */
  eventId: number | null;
  open: boolean;
  /** Vorstand/Admin answer for the members here. */
  canManage: boolean;
  onChanged: () => void;
  onClose: () => void;
}

/** Who has answered an event and who has not. */
export default function ParticipantsDialog({ eventId, open, canManage, onChanged, onClose }: ParticipantsDialogProps) {
  const alertsManagerRef = use(AlertsContext);
  const [participantEvent, setParticipantDetails] = useState<WrEvent | null>(null);
  const [participantError, setParticipantError] = useState<string | null>(null);
  const [teamMembers, setTeamMembers] = useState<User[]>([]);

  useEffect(() => {
    if (eventId === null || !open) return;
    const controller = new AbortController();
    const { signal } = controller;

    Promise.all([
      api.get<WrEvent>(`/event/${eventId}`, { signal }),
      canManage ? api.get<User[]>('/user/members', { signal }) : Promise.resolve({ data: [] }),
    ]).then(([event, members]) => {
      if (!signal.aborted) {
        setParticipantDetails(event.data);
        setTeamMembers(members.data);
      }
    }).catch(err => {
      if (!signal.aborted) setParticipantError(extractErrorMessage(err) || 'Teilnahmen konnten nicht geladen werden.');
    });
    return () => controller.abort();
  }, [eventId, open, canManage]);

  const handleAttendanceForUser = (userId: number, status: AttendanceStatus) => {
    if (eventId === null) return;
    api.post<WrEvent>(`/event/${eventId}/attendance/${userId}`, { status })
      .then(({ data }) => {
        setParticipantDetails(current => current?.id === data.id ? data : current);
        onChanged();
      })
      .catch(err => {
        console.error("Error setting attendance for user", err);
        alertsManagerRef.current?.showAlert('error', extractErrorMessage(err) || 'Teilnahme konnte nicht gespeichert werden.');
      });
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 'bold', borderBottom: '1px solid rgba(255,255,255,0.08)', color: 'primary.main' }}>
        {canManage ? 'Teilnehmer verwalten' : 'Teilnehmer'}
      </DialogTitle>
      <DialogContent sx={{ p: 3 }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {participantEvent?.title}
        </Typography>
        {participantError ? (
          <Typography color="error">{participantError}</Typography>
        ) : !participantEvent ? (
          <Typography color="text.secondary">Teilnahmen werden geladen …</Typography>
        ) : (
          <Stack spacing={1}>
            {ATTENDANCE_OPTIONS.map(({ status, label }) => (
              <Typography key={status} variant="body2">
                <strong>{label}:</strong>{' '}
                {participantEvent.attendances?.filter(entry => entry.status === status).map(entry => entry.userName).join(', ') || 'Niemand'}
              </Typography>
            ))}
            <Typography variant="body2">
              <strong>Keine Antwort:</strong> {participantEvent.nonRespondents?.join(', ') || 'Niemand'}
            </Typography>
          </Stack>
        )}
        {canManage && participantEvent && teamMembers.length > 0 && (
          <Stack spacing={1}>
            {teamMembers.map(member => {
              const current = participantEvent?.attendances?.find(a => a.userName === member.userName);
              return (
                <Box
                  key={member.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                    flexWrap: 'wrap',
                    p: 1,
                    borderRadius: 1,
                    bgcolor: 'rgba(255,255,255,0.03)'
                  }}
                >
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body1" sx={{ fontWeight: 'bold' }}>{member.userName}</Typography>
                    <Typography variant="caption" color="text.secondary">{member.role}</Typography>
                  </Box>
                  <Stack direction="row" spacing={0.5}>
                    <Button
                      size="small"
                      variant={current?.status === 'YES' ? 'contained' : 'outlined'}
                      color="success"
                      onClick={() => handleAttendanceForUser(member.id, 'YES')}
                    >
                      Ja
                    </Button>
                    <Button
                      size="small"
                      variant={current?.status === 'NO' ? 'contained' : 'outlined'}
                      color="error"
                      onClick={() => handleAttendanceForUser(member.id, 'NO')}
                    >
                      Nein
                    </Button>
                    <Button
                      size="small"
                      variant={current?.status === 'MAYBE' ? 'contained' : 'outlined'}
                      color="warning"
                      onClick={() => handleAttendanceForUser(member.id, 'MAYBE')}
                    >
                      Vielleicht
                    </Button>
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 3, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
        <Button onClick={onClose} color="inherit">
          Schließen
        </Button>
      </DialogActions>
    </Dialog>
  );
}
