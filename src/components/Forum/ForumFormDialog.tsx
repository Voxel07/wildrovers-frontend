import type { ReactNode } from 'react';
import Dialog from '@mui/material/Dialog';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';

/**
 * Dialog around the category and topic forms: full screen on phones, so the on-screen keyboard
 * and long forms have room, and a centred, scrollable panel elsewhere.
 */
export default function ForumFormDialog({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  return (
    <Dialog open={open} onClose={onClose} fullScreen={fullScreen} fullWidth maxWidth="sm">
      {children}
    </Dialog>
  );
}
