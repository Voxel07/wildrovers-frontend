import { lazy, Suspense } from 'react';
import Modal from '@mui/material/Modal';

const SignIn = lazy(() => import('../../Pages/LogIn/LogIn'));

/**
 * Shown when the session ends while the user is on a page. Logging in here keeps
 * the page (and anything typed into it) instead of navigating away. A click beside the
 * dialog does not close it: on protected pages that would leave the page.
 */
const SessionExpiredDialog = ({ open, onClose }: { open: boolean; onClose: () => void }) => (
  <Modal open={open} onClose={(_event, reason) => { if (reason !== 'backdropClick') onClose(); }} aria-labelledby="session-expired-title">
    <div>
      <Suspense fallback={null}>
        <SignIn
          modal
          keepPage
          callback={onClose}
          notice="Deine Sitzung ist abgelaufen. Melde dich erneut an, um weiterzumachen – deine Eingaben bleiben erhalten. Authentik öffnet sich dafür in einem neuen Tab."
        />
      </Suspense>
    </div>
  </Modal>
);

export default SessionExpiredDialog;
