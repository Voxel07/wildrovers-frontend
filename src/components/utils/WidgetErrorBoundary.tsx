import { Component, type ErrorInfo, type ReactNode } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';

import { reportError } from '../../helper/telemetry';

interface Props {
  /** What the widget shows, for the message (e.g. "Umfragen"). */
  name: string;
  children: ReactNode;
}

/**
 * Catches errors of one optional part of a page (fees, polls, orders, packing list), so a broken
 * widget shows a short notice and the rest of the page stays usable.
 */
export default class WidgetErrorBoundary extends Component<Props, { error: unknown }> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    reportError(error, { source: 'WidgetErrorBoundary', widget: this.props.name, componentStack: info.componentStack ?? undefined });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Alert
        severity="warning"
        sx={{ mb: 3 }}
        action={<Button color="inherit" size="small" onClick={() => this.setState({ error: null })}>Erneut versuchen</Button>}
      >
        Dieser Bereich ({this.props.name}) konnte nicht angezeigt werden.
      </Alert>
    );
  }
}
