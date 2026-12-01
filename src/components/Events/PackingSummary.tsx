import { Box, Button, LinearProgress, Typography } from '@mui/material';
import ChecklistIcon from '@mui/icons-material/Checklist';
import { Link } from 'react-router-dom';
import type { WrEvent } from '../../types';

export default function PackingSummary({ event, canAttach }: { event: WrEvent; canAttach: boolean }) {
  const progress = event.packingProgress;
  if (!progress && !canAttach) return null;

  return (
    <Box sx={{ my: 2 }}>
      <Button component={Link} to={`/events/${event.id}/packliste`} startIcon={<ChecklistIcon />} size="small">
        {progress ? `Packliste · ${progress.name}` : 'Packliste anhängen'}
      </Button>
      {progress && progress.sharedRequired > 0 && (
        <Box sx={{ px: 1, maxWidth: 340 }}>
          <Typography variant="caption" color="text.secondary">
            {progress.sharedPacked} von {progress.sharedRequired} gemeinsamen Teilen gepackt
          </Typography>
          <LinearProgress
            variant="determinate"
            value={100 * progress.sharedPacked / progress.sharedRequired}
            aria-label="Gemeinsames Material gepackt"
            sx={{ mt: 0.5, borderRadius: 2 }}
          />
        </Box>
      )}
    </Box>
  );
}
