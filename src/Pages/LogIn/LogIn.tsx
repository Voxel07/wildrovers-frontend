import { forwardRef, useState, useEffect, useReducer, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';

// Mui
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import Container from '@mui/material/Container';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import LoginIcon from '@mui/icons-material/Login';
import CloseIcon from '@mui/icons-material/Close';
import IconButton from '@mui/material/IconButton';
import MarkEmailUnreadIcon from '@mui/icons-material/MarkEmailUnread';

// Auth & OIDC
import useAuth from '../../context/useAuth';
import { redirectToAuthentik, consumeOidcCallback, hasPendingOidcLogin } from '../../helper/oidc';
import api, { extractErrorMessage, getErrorData, getErrorStatus, type SessionInfo } from '../../helper/api';
import { removeQueryParams } from '../../helper/telemetry';

interface LoginState {
  loading: boolean;
  error: string | null;
}

type LoginAction =
  | { type: 'LOGIN_START' | 'LOGIN_SUCCESS' | 'VERIFYING' | 'STOP_LOADING' }
  | { type: 'LOGIN_ERROR'; payload: string };

export interface SignInProps {
  /** Rendered inside a Modal (navbar, expired session) instead of as a page. */
  modal?: boolean;
  /** The page behind the dialog holds unsaved input: whatever would leave it opens a new tab. */
  keepPage?: boolean;
  /** Called when the dialog should close: after a login or when a link leaves it. */
  callback?: () => void;
  /** Extra hint shown below the form. */
  notice?: ReactNode;
}

const initialLoginState: LoginState = { loading: false, error: null };

function loginReducer(state: LoginState, action: LoginAction): LoginState {
  switch (action.type) {
    case 'LOGIN_START':   return { loading: true, error: null };
    case 'LOGIN_SUCCESS': return { loading: false, error: null };
    case 'LOGIN_ERROR':   return { loading: false, error: action.payload };
    case 'VERIFYING':     return { loading: true, error: null };
    case 'STOP_LOADING':  return { ...state, loading: false };
    default: return state;
  }
}

const SignIn = forwardRef<HTMLDivElement, SignInProps>((props, ref) => {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loginState, dispatch] = useReducer(loginReducer, initialLoginState);
  const { loading, error } = loginState;

  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [canResendVerification, setCanResendVerification] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [resendError, setResendError] = useState('');

  const from: string = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || "/";
  const [blockedByAdmin, setBlockedByAdmin] = useState(false);

  // Show blocked banner if redirected here with ?blocked=true
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('blocked') === 'true') {
      setBlockedByAdmin(true);
    }
  }, [location.search]);

  // Authentik redirected back with an authorization code: the backend exchanges it.
  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const code = searchParams.get('code');
    const returnedState = searchParams.get('state');
    if (!code) return;

    // Authorization code and state are single-use secrets: drop them from the URL.
    removeQueryParams('code', 'state', 'session_state', 'iss');
    if (!hasPendingOidcLogin()) return;

    const pending = consumeOidcCallback(returnedState);
    if (!pending) {
      dispatch({ type: 'LOGIN_ERROR', payload: "Anmeldung abgelehnt (ungültiger Sicherheitsparameter). Bitte versuche es erneut." });
      return;
    }

    dispatch({ type: 'VERIFYING' });
    api.post<SessionInfo>('/auth/oidc', { code, codeVerifier: pending.verifier })
      .then((res) => {
        setSession(res.data);
        dispatch({ type: 'LOGIN_SUCCESS' });
        navigate(pending.returnTo, { replace: true });
      })
      .catch((err) => {
        console.error("Authentik login failed", err);
        dispatch({ type: 'LOGIN_ERROR', payload: extractErrorMessage(err) });
      });
  }, [location.search, setSession, navigate]);

  const linkProps = props.keepPage ? { target: '_blank', rel: 'noopener' } : { onClick: () => props.callback?.() };

  const handleLoginClick = async () => {
    if (props.keepPage) {
      // The new tab tells this one about the login (see the channel in helper/api.ts).
      window.open('/Login', '_blank', 'noopener');
      return;
    }
    try {
      dispatch({ type: 'LOGIN_START' });
      // Modal logins return to the page they were opened on.
      await redirectToAuthentik(props.modal ? location.pathname + location.search : from);
    } catch (err) {
      console.error("Redirect to Authentik failed", err);
      dispatch({ type: 'LOGIN_ERROR', payload: "Verbindung zum Authentik-Server fehlgeschlagen." });
    }
  };

  const handleLocalLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!usernameOrEmail || !password) {
      dispatch({ type: 'LOGIN_ERROR', payload: 'Bitte Benutzername/E-Mail und Passwort eingeben.' });
      return;
    }

    dispatch({ type: 'LOGIN_START' });
    setCanResendVerification(false);
    setResendMessage('');
    setResendError('');
    try {
      // The backend sets the session cookies; the body only says who logged in.
      const response = await api.post<SessionInfo>('/auth/login', {
        userName: usernameOrEmail,
        password: password
      });
      setSession(response.data);
      dispatch({ type: 'LOGIN_SUCCESS' });

      if (props.callback) {
        props.callback();
      }
      // A modal login (navbar, expired session) keeps the current page and its unsaved input.
      if (!props.modal) {
        navigate(from, { replace: true });
      }
    } catch (err) {
      console.error("Local login failed", err);
      const errorMsg = extractErrorMessage(err);
      setCanResendVerification(getErrorData<{ code?: string }>(err)?.code === 'ACCOUNT_NOT_VERIFIED');
      dispatch({ type: 'LOGIN_ERROR', payload: errorMsg });
    }
  };

  const handleResendVerification = async () => {
    setResendingVerification(true);
    setResendMessage('');
    setResendError('');
    try {
      const response = await api.post<{ message?: string }>('/user/resend-verification', {
        userName: usernameOrEmail,
        password
      });
      setResendMessage(response.data?.message || 'Ein neuer Verifizierungscode wurde gesendet.');
    } catch (err) {
      console.error('Resending verification code failed', err);
      setResendError(extractErrorMessage(err));
      if (getErrorStatus(err) === 401) {
        setCanResendVerification(false);
      }
    } finally {
      setResendingVerification(false);
    }
  };

  const openVerificationPage = () => {
    if (props.callback) {
      props.callback();
    }
    navigate('/registrieren/erfolgreich', {
      state: { email: usernameOrEmail.includes('@') ? usernameOrEmail.trim() : '' }
    });
  };

  const cardContentInner = (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 2 }}>
      <Typography variant="h5" component="h1" gutterBottom sx={{ fontWeight: 'bold', fontFamily: 'Outfit' }}>
        {loading ? "Verifizierung..." : "Wild Rovers"}
      </Typography>
      <Typography variant="body2" color="text.secondary" align="center" sx={{ mb: 3 }}>
        {loading 
          ? "Der Token wird überprüft. Bitte warten..." 
          : "Melde dich mit deinem Konto an."}
      </Typography>

      {loading ? (
        <CircularProgress color="primary" sx={{ my: 2 }} />
      ) : (
        <Box component="form" onSubmit={handleLocalLogin} sx={{ width: '100%' }}>
          <TextField
            variant="outlined"
            margin="normal"
            required
            fullWidth
            label="Benutzername oder E-Mail"
            value={usernameOrEmail}
            onChange={(e) => {
              setUsernameOrEmail(e.target.value);
              setCanResendVerification(false);
              setResendMessage('');
            }}
            autoComplete="username"
            autoFocus
          />
          <TextField
            variant="outlined"
            margin="normal"
            required
            fullWidth
            label="Passwort"
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setCanResendVerification(false);
              setResendMessage('');
            }}
            autoComplete="current-password"
          />
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 0.5 }}>
            <Link 
              to="/password-reset" 
              {...linkProps}
              style={{ color: '#ff9800', textDecoration: 'none', fontSize: '0.85rem', fontWeight: 500 }}
            >
              Passwort vergessen?
            </Link>
          </Box>
          <Button
            type="submit"
            fullWidth
            variant="contained"
            color="primary"
            sx={{ mt: 3, mb: 2, py: 1.2, fontWeight: 'bold' }}
          >
            Einloggen
          </Button>

          <Box sx={{ display: 'flex', alignItems: 'center', my: 2 }}>
            <Box sx={{ flex: 1, height: '1px', bgcolor: 'divider' }} />
            <Typography variant="body2" color="text.secondary" sx={{ px: 2 }}>
              oder
            </Typography>
            <Box sx={{ flex: 1, height: '1px', bgcolor: 'divider' }} />
          </Box>

          <Button
            variant="outlined"
            color="primary"
            size="large"
            fullWidth
            startIcon={<LoginIcon />}
            onClick={handleLoginClick}
            sx={{ py: 1.2, fontSize: '0.95rem' }}
          >
            Mit Authentik anmelden
          </Button>

          <Box sx={{ mt: 3, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              Noch kein Konto?{' '}
              <Link 
                to="/registrieren" 
                {...linkProps}
                style={{ color: '#ff9800', textDecoration: 'none', fontWeight: 'bold' }}
              >
                Jetzt registrieren
              </Link>
            </Typography>
          </Box>
        </Box>
      )}

      {props.notice && (
        <Alert severity="info" sx={{ width: '100%', mt: 3 }}>
          {props.notice}
        </Alert>
      )}

      {blockedByAdmin && (
        <Alert severity="warning" sx={{ width: '100%', mt: 3 }}>
          Dein Account wurde gesperrt. Bitte wende dich an einen Administrator.
        </Alert>
      )}

      {error && (
        <Alert severity="error" sx={{ width: '100%', mt: 3 }}>
          {error}
        </Alert>
      )}

      {canResendVerification && (
        <Box sx={{ width: '100%', mt: 2 }}>
          <Button
            variant="outlined"
            color="primary"
            fullWidth
            startIcon={resendingVerification ? <CircularProgress size={18} color="inherit" /> : <MarkEmailUnreadIcon />}
            onClick={handleResendVerification}
            disabled={resendingVerification}
          >
            {resendingVerification ? 'Code wird gesendet...' : 'Verifizierungscode erneut senden'}
          </Button>
        </Box>
      )}

      {resendMessage && (
        <Alert severity="success" sx={{ width: '100%', mt: 2 }}>
          {resendMessage}
          <Button color="inherit" size="small" onClick={openVerificationPage} sx={{ ml: 1 }}>
            Code eingeben
          </Button>
        </Alert>
      )}

      {resendError && (
        <Alert severity="error" sx={{ width: '100%', mt: 2 }}>
          {resendError}
        </Alert>
      )}
    </Box>
  );

  if (props.modal) {
    return (
      <Card 
        ref={ref}
        sx={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: { xs: '90%', sm: 400 },
          bgcolor: 'background.paper',
          boxShadow: 24,
          p: 4,
          borderRadius: 3,
          outline: 'none'
        }}
      >
        <IconButton
          color="error"
          onClick={props.callback}
          aria-label="close"
          sx={{ position: 'absolute', right: 8, top: 8 }}
        >
          <CloseIcon />
        </IconButton>
        <CardContent sx={{ width: '100%', p: 0 }}>
          {cardContentInner}
        </CardContent>
      </Card>
    );
  }

  return (
    <Container maxWidth="xs" sx={{ mt: 8 }}>
      <Card sx={{ width: { xs: '90%', sm: 400 }, mx: 'auto', position: 'relative' }}>
        <CardContent sx={{ width: '100%' }}>
          {cardContentInner}
        </CardContent>
      </Card>
    </Container>
  );
});
SignIn.displayName = 'SignIn';

export default SignIn;
