
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import { version as packageVersion } from '../../../package.json';
import { API_BASE } from '../../helper/api';

const frontendVersion = import.meta.env.VITE_FRONTEND_VERSION || packageVersion;

const Footer = () => {
  const currentYear = new Date().getFullYear();
  const [backendVersion, setBackendVersion] = useState('…');

  useEffect(() => {
    const request = new AbortController();
    const timeout = window.setTimeout(() => {
      request.abort();
      setBackendVersion('nicht verfügbar');
    }, 5000);
    fetch(`${API_BASE.replace(/\/$/, '')}/version`, {
      credentials: 'omit',
      signal: request.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Backend version unavailable');
        const info: { version?: unknown } = await response.json();
        if (typeof info.version !== 'string' || !info.version.trim()) {
          throw new Error('Invalid backend version');
        }
        if (!request.signal.aborted) setBackendVersion(info.version);
      })
      .catch(() => {
        if (!request.signal.aborted) setBackendVersion('nicht verfügbar');
      })
      .finally(() => window.clearTimeout(timeout));

    return () => {
      window.clearTimeout(timeout);
      request.abort();
    };
  }, []);

  return (
    <Box
      component="footer"
      sx={{
        mt: 'auto',
        py: 3,
        px: 2,
        borderTop: '1px solid rgba(255, 255, 255, 0.08)',
        backgroundColor: '#1a1a1a',
      }}
    >
      <Container maxWidth="xl">
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={{ xs: 1, sm: 2 }}
          sx={{
            justifyContent: 'space-between',
            alignItems: { xs: 'center', sm: 'center' },
          }}
        >
          <Typography variant="body2" color="text.secondary">
            &copy; {currentYear} Wild Rovers Württemberg. Alle Rechte vorbehalten.
          </Typography>
          <Typography
            variant="body2"
            component={Link}
            to="/Datenschutz"
            sx={{
              color: 'text.secondary',
              textDecoration: 'none',
              '&:hover': { color: 'primary.main' },
            }}
          >
            Datenschutzerklärung
          </Typography>
          <Typography variant="caption" color="text.secondary" align="center">
            Frontend {frontendVersion} · Backend {backendVersion}
          </Typography>
        </Stack>
      </Container>
    </Box>
  );
};

export default Footer;
