import { Component, type ErrorInfo, type ReactNode } from 'react';

import Container from '@mui/material/Container';
import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';

import { reportError } from '../../helper/telemetry';

const RELOAD_KEY = 'wr-chunk-reload-at';
/** A second missing chunk within this time is not reloaded again (no reload loop). */
const RELOAD_GUARD_MS = 60_000;

/**
 * A page's code chunk could not be loaded: usually a deploy replaced the hashed file names while
 * this tab still runs the old build, sometimes the network dropped the request.
 */
export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading (CSS )?chunk .* failed|Unable to preload CSS/i
    .test(message);
}

/** Reloads the page once for a missing chunk; false when it already did so a moment ago. */
function reloadOnceForNewBuild(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < RELOAD_GUARD_MS) return false;
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return false; // Without storage a reload could loop; show the message instead.
  }
  window.location.reload();
  return true;
}

interface Props {
  children: ReactNode;
}

interface State {
  error: unknown;
  reloading: boolean;
}

/**
 * Catches errors while a page loads or renders, so one broken page shows a message with a
 * retry instead of unmounting the whole app (a blank page). Give it a key per route so
 * navigating elsewhere starts fresh.
 */
export default class PageErrorBoundary extends Component<Props, State> {
  state: State = { error: null, reloading: false };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    const chunk = isChunkLoadError(error);
    reportError(error, { source: 'PageErrorBoundary', chunkLoad: chunk, componentStack: info.componentStack ?? undefined });
    if (chunk && reloadOnceForNewBuild()) this.setState({ reloading: true });
  }

  private retry = () => this.setState({ error: null });

  render() {
    const { error, reloading } = this.state;
    if (!error) return this.props.children;
    if (reloading) return null;
    const chunk = isChunkLoadError(error);
    return (
      <Container maxWidth="sm" sx={{ my: 6 }}>
        <Alert
          severity="error"
          action={(
            <Stack direction="row" spacing={1}>
              {!chunk && <Button color="inherit" size="small" onClick={this.retry}>Erneut versuchen</Button>}
              <Button color="inherit" size="small" onClick={() => window.location.reload()}>Seite neu laden</Button>
            </Stack>
          )}
        >
          <AlertTitle>Diese Seite konnte nicht angezeigt werden</AlertTitle>
          {chunk
            ? 'Die Seite wurde inzwischen aktualisiert oder die Verbindung ist abgebrochen. Bitte lade die Seite neu.'
            : 'Beim Anzeigen ist ein Fehler aufgetreten. Versuche es noch einmal oder lade die Seite neu.'}
        </Alert>
      </Container>
    );
  }
}
